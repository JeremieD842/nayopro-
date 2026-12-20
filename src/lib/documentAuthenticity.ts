import { api } from './api.ts';
import type { DocumentAuthenticityResult } from '../types.ts';

export const NON_AUTHENTIC_DOC_ALERT =
  'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL';

const SUSPECT_AI_FILENAME_REGEX =
  /(midjourney|dall[-_]?e|chatgpt|openai|stable[-_]?diffusion|flux|ideogram|leonardo|firefly|ai[-_]?generated|synthetic|fake[-_]?id|photoshop|canva[-_]?export|faux)/i;

async function inspectImageHeuristics(dataUrl: string, fileName?: string): Promise<string[]> {
  const signals: string[] = [];
  if (fileName && SUSPECT_AI_FILENAME_REGEX.test(fileName)) {
    signals.push('SUSPECT_FILENAME_AI_MARKER');
  }
  if (!dataUrl.startsWith('data:image/')) {
    if (dataUrl.startsWith('data:application/pdf')) {
      signals.push('PDF_DOCUMENT');
    }
    return signals;
  }

  // Inspect raw base64 bytes header for AI / editor software tags
  try {
    const base64Part = dataUrl.split(',')[1] || '';
    const sampleBin = atob(base64Part.slice(0, 4096));
    if (/(Adobe Photoshop|GIMP|Canva|Stable Diffusion|DALL-E|Midjourney|ComfyUI|AUTOMATIC1111)/i.test(sampleBin)) {
      signals.push('SOFTWARE_EDITOR_EXIF_MARKER');
    }
    if (/(Exif|Canon|Nikon|Samsung|iPhone|Apple|TECNO|Infinix|Xiaomi|itel|Huawei|Motorola|SM-)/i.test(sampleBin)) {
      signals.push('CAMERA_EXIF_PRESENT');
    }
  } catch {
    // ignore base64 decode errors
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return signals;
  }

  await new Promise<void>((resolve) => {
    const img = new Image();
    const timeout = setTimeout(() => resolve(), 2500);
    img.onload = () => {
      clearTimeout(timeout);
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w < 160 || h < 120) {
          signals.push('LOW_RESOLUTION_THUMBNAIL');
        }
        if ((w === 1024 && h === 1024) || (w === 512 && h === 512)) {
          signals.push('SQUARE_AI_PRESET_RESOLUTION');
        }
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 48, 48);
          const pixels = ctx.getImageData(0, 0, 48, 48).data;
          let diffSum = 0;
          let flatCount = 0;
          for (let i = 4; i < pixels.length; i += 4) {
            const diff =
              Math.abs(pixels[i] - pixels[i - 4]) +
              Math.abs(pixels[i + 1] - pixels[i - 3]) +
              Math.abs(pixels[i + 2] - pixels[i - 2]);
            diffSum += diff;
            if (diff <= 2) flatCount += 1;
          }
          const avgDiff = diffSum / (48 * 48);
          const flatRatio = flatCount / (48 * 48);
          if (avgDiff < 4 || flatRatio > 0.88) {
            signals.push('SYNTHETIC_FLAT_GRADIENT');
          } else {
            signals.push('NATURAL_TEXTURE_ENTROPY');
          }
        }
      } catch {
        // ignore canvas errors
      }
      resolve();
    };
    img.onerror = () => {
      clearTimeout(timeout);
      signals.push('IMAGE_DECODE_WARNING');
      resolve();
    };
    img.src = dataUrl;
  });

  return signals;
}

export async function verifyDocumentAuthenticity(
  dataUrl: string,
  docKind: 'IDENTITY' | 'DIPLOMA',
  fileName?: string
): Promise<DocumentAuthenticityResult> {
  const clientSignals = await inspectImageHeuristics(dataUrl, fileName);

  // Fast client hard-fail on blatant AI markers before server check
  if (
    clientSignals.includes('SUSPECT_FILENAME_AI_MARKER') &&
    clientSignals.includes('SOFTWARE_EDITOR_EXIF_MARKER')
  ) {
    return {
      verdict: 'DOCUMENT_NON_AUTHENTIQUE',
      confidence: 0.94,
      message: NON_AUTHENTIC_DOC_ALERT,
      signals: clientSignals,
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const serverRes = await api.analyzeDocumentAuthenticity({
      dataUrl,
      docKind,
      clientSignals,
    });
    return serverRes;
  } catch {
    const suspectScore =
      (clientSignals.includes('SUSPECT_FILENAME_AI_MARKER') ? 2 : 0) +
      (clientSignals.includes('SOFTWARE_EDITOR_EXIF_MARKER') ? 2 : 0) +
      (clientSignals.includes('LOW_RESOLUTION_THUMBNAIL') ? 1 : 0) +
      (clientSignals.includes('SYNTHETIC_FLAT_GRADIENT') ? 1 : 0);

    if (suspectScore >= 2) {
      return {
        verdict: 'DOCUMENT_NON_AUTHENTIQUE',
        confidence: 0.82,
        message: NON_AUTHENTIC_DOC_ALERT,
        signals: clientSignals,
        checkedBy: 'CLIENT_HEURISTICS',
        checkedAt: new Date().toISOString(),
      };
    }
    if (clientSignals.includes('LOW_RESOLUTION_THUMBNAIL') || clientSignals.includes('SQUARE_AI_PRESET_RESOLUTION')) {
      return {
        verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
        confidence: 0.65,
        message: 'EN ATTENTE VÉRIFICATION MANUELLE',
        signals: clientSignals,
        checkedBy: 'CLIENT_HEURISTICS',
        checkedAt: new Date().toISOString(),
      };
    }
    return {
      verdict: 'DOCUMENT_AUTHENTIQUE',
      confidence: 0.8,
      message: 'DOCUMENT AUTHENTIQUE',
      signals: clientSignals,
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: new Date().toISOString(),
    };
  }
}

export const AI_PHOTO_REJECT_MESSAGE =
  'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA';

const SUSPECT_AI_PROFILE_FILENAME_REGEX =
  /(midjourney|dall[-_]?e|chatgpt|openai|stable[-_]?diffusion|flux|ideogram|leonardo|firefly|ai[-_]?generated|generated[-_]?by[-_]?ai|synthetic|bing[-_]?image|copilot|imagen|sora|grok|gemini[-_]?generated|comfyui|automatic1111|craiyon|playground[-_]?ai|krea|recraft)/i;

const SUSPECT_AI_BINARY_REGEX =
  /(Stable Diffusion|DALL[- ]?E|Midjourney|ComfyUI|AUTOMATIC1111|Adobe Firefly|trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|OpenAI|ChatGPT|Ideogram|Leonardo\.Ai|Flux\.1|Google Imagen|C2PA.*AI|AI[- ]Generated)/i;

export interface ProfilePhotoAuthenticityResult {
  allowed: boolean;
  isAiSuspected: boolean;
  message: string;
  signals: string[];
  checkedAt: string;
}

/**
 * Inspects a profile photo or company logo to detect AI-generated images.
 * - For PHOTO (personal photo / selfie / vendor / supplier / client): checks AI filename,
 *   raw EXIF/C2PA AI generator tags, and synthetic texture/dimension heuristics.
 * - For LOGO (company logo): checks AI filename and raw EXIF/C2PA AI generator tags only,
 *   so clean vector-style logos are not falsely rejected for flat colors.
 */
export async function verifyRealProfilePhoto(
  dataUrl: string,
  fileName?: string,
  kind: 'PHOTO' | 'LOGO' = 'PHOTO'
): Promise<ProfilePhotoAuthenticityResult> {
  const signals: string[] = [];
  const checkedAt = new Date().toISOString();

  if (fileName && SUSPECT_AI_PROFILE_FILENAME_REGEX.test(fileName)) {
    signals.push('SUSPECT_AI_FILENAME');
  }

  let hasCameraExif = false;
  let hasAiMetadata = false;

  if (dataUrl.startsWith('data:image/')) {
    try {
      const base64Part = dataUrl.split(',')[1] || '';
      // Inspect header + a small trailing window (some tools write metadata in tail chunks)
      const headBin = atob(base64Part.slice(0, 16384));
      const tailSlice = base64Part.length > 24000 ? base64Part.slice(-16384) : '';
      const tailBin = tailSlice ? atob(tailSlice) : '';
      const combined = `${headBin}\n${tailBin}`;
      if (SUSPECT_AI_BINARY_REGEX.test(combined)) {
        hasAiMetadata = true;
        signals.push('AI_GENERATOR_METADATA');
      }
      if (/(Exif|Canon|Nikon|Samsung|iPhone|Apple|TECNO|Infinix|Xiaomi|itel|Huawei|Motorola|OPPO|vivo|Pixel|SM-)/i.test(combined)) {
        hasCameraExif = true;
        signals.push('CAMERA_EXIF_PRESENT');
      }
    } catch {
      // ignore base64 decode errors
    }
  }

  if (signals.includes('SUSPECT_AI_FILENAME') || hasAiMetadata) {
    return {
      allowed: false,
      isAiSuspected: true,
      message: AI_PHOTO_REJECT_MESSAGE,
      signals,
      checkedAt,
    };
  }

  if (kind === 'PHOTO' && typeof document !== 'undefined' && typeof Image !== 'undefined' && dataUrl.startsWith('data:image/')) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      const timeout = setTimeout(() => resolve(), 2500);
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if ((w === 1024 && h === 1024) || (w === 512 && h === 512) || (w === 1536 && h === 1536)) {
            signals.push('SQUARE_AI_PRESET_RESOLUTION');
          }
          const canvas = document.createElement('canvas');
          canvas.width = 48;
          canvas.height = 48;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 48, 48);
            const pixels = ctx.getImageData(0, 0, 48, 48).data;
            let diffSum = 0;
            let flatCount = 0;
            for (let i = 4; i < pixels.length; i += 4) {
              const diff =
                Math.abs(pixels[i] - pixels[i - 4]) +
                Math.abs(pixels[i + 1] - pixels[i - 3]) +
                Math.abs(pixels[i + 2] - pixels[i - 2]);
              diffSum += diff;
              if (diff <= 2) flatCount += 1;
            }
            const avgDiff = diffSum / (48 * 48);
            const flatRatio = flatCount / (48 * 48);
            if (avgDiff < 4.5 || flatRatio > 0.88) {
              signals.push('SYNTHETIC_FLAT_GRADIENT');
            }
          }
        } catch {
          // ignore canvas errors
        }
        resolve();
      };
      img.onerror = () => {
        clearTimeout(timeout);
        resolve();
      };
      img.src = dataUrl;
    });

    if (
      signals.includes('SYNTHETIC_FLAT_GRADIENT') &&
      !hasCameraExif
    ) {
      return {
        allowed: false,
        isAiSuspected: true,
        message: AI_PHOTO_REJECT_MESSAGE,
        signals,
        checkedAt,
      };
    }
    if (signals.includes('SQUARE_AI_PRESET_RESOLUTION') && !hasCameraExif) {
      // Exact 512x512 / 1024x1024 square with zero camera EXIF is strongly indicative of AI output
      return {
        allowed: false,
        isAiSuspected: true,
        message: AI_PHOTO_REJECT_MESSAGE,
        signals,
        checkedAt,
      };
    }
  }

  return {
    allowed: true,
    isAiSuspected: false,
    message: 'OK',
    signals,
    checkedAt,
  };
}

/**
 * Inspects a raw File BEFORE canvas compression strips EXIF / C2PA / PNG tEXt metadata.
 */
export async function verifyRealProfilePhotoFile(
  file: File,
  kind: 'PHOTO' | 'LOGO' = 'PHOTO'
): Promise<ProfilePhotoAuthenticityResult> {
  const checkedAt = new Date().toISOString();
  const signals: string[] = [];

  if (file.name && SUSPECT_AI_PROFILE_FILENAME_REGEX.test(file.name)) {
    return {
      allowed: false,
      isAiSuspected: true,
      message: AI_PHOTO_REJECT_MESSAGE,
      signals: ['SUSPECT_AI_FILENAME'],
      checkedAt,
    };
  }

  let hasCameraExif = false;
  let hasAiMetadata = false;

  try {
    const headBuf = await file.slice(0, 131072).arrayBuffer();
    const tailBuf = file.size > 196608 ? await file.slice(file.size - 65536).arrayBuffer() : new ArrayBuffer(0);
    const decoder = new TextDecoder('latin1');
    const combined = `${decoder.decode(headBuf)}\n${decoder.decode(tailBuf)}`;
    if (SUSPECT_AI_BINARY_REGEX.test(combined)) {
      hasAiMetadata = true;
      signals.push('AI_GENERATOR_METADATA');
    }
    if (/(Exif|Canon|Nikon|Samsung|iPhone|Apple|TECNO|Infinix|Xiaomi|itel|Huawei|Motorola|OPPO|vivo|Pixel|SM-)/i.test(combined)) {
      hasCameraExif = true;
      signals.push('CAMERA_EXIF_PRESENT');
    }
  } catch {
    // ignore slice errors
  }

  if (hasAiMetadata) {
    return {
      allowed: false,
      isAiSuspected: true,
      message: AI_PHOTO_REJECT_MESSAGE,
      signals,
      checkedAt,
    };
  }

  if (kind === 'PHOTO' && typeof document !== 'undefined' && typeof Image !== 'undefined' && typeof URL !== 'undefined') {
    const objUrl = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve) => {
        const img = new Image();
        const timeout = setTimeout(() => resolve(), 2500);
        img.onload = () => {
          clearTimeout(timeout);
          try {
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            if ((w === 1024 && h === 1024) || (w === 512 && h === 512) || (w === 1536 && h === 1536)) {
              signals.push('SQUARE_AI_PRESET_RESOLUTION');
            }
            const canvas = document.createElement('canvas');
            canvas.width = 48;
            canvas.height = 48;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, 48, 48);
              const pixels = ctx.getImageData(0, 0, 48, 48).data;
              let diffSum = 0;
              let flatCount = 0;
              for (let i = 4; i < pixels.length; i += 4) {
                const diff =
                  Math.abs(pixels[i] - pixels[i - 4]) +
                  Math.abs(pixels[i + 1] - pixels[i - 3]) +
                  Math.abs(pixels[i + 2] - pixels[i - 2]);
                diffSum += diff;
                if (diff <= 2) flatCount += 1;
              }
              const avgDiff = diffSum / (48 * 48);
              const flatRatio = flatCount / (48 * 48);
              if (avgDiff < 4.5 || flatRatio > 0.88) {
                signals.push('SYNTHETIC_FLAT_GRADIENT');
              }
            }
          } catch {
            // ignore canvas errors
          }
          resolve();
        };
        img.onerror = () => {
          clearTimeout(timeout);
          resolve();
        };
        img.src = objUrl;
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }

    if ((signals.includes('SYNTHETIC_FLAT_GRADIENT') || signals.includes('SQUARE_AI_PRESET_RESOLUTION')) && !hasCameraExif) {
      return {
        allowed: false,
        isAiSuspected: true,
        message: AI_PHOTO_REJECT_MESSAGE,
        signals,
        checkedAt,
      };
    }
  }

  return {
    allowed: true,
    isAiSuspected: false,
    message: 'OK',
    signals,
    checkedAt,
  };
}


