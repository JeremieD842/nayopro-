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
