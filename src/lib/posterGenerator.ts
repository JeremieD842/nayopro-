import type { PosterFormat, PosterTemplate } from '../types.ts';

export const POSTER_DIMENSIONS: Record<PosterFormat, { width: number; height: number; label: string }> = {
  '1080x1080': { width: 1080, height: 1080, label: 'Carré WhatsApp (1080x1080)' },
  '1080x1920': { width: 1080, height: 1920, label: 'Vertical Facebook / TikTok (1080x1920)' },
  '1240x1754': { width: 1240, height: 1754, label: 'A4 Haute Résolution Impression (1240x1754)' },
};

export const POSTER_TEMPLATES: Record<
  PosterTemplate,
  { badge: string; label: string; accent: string; defaultSubtitle: string }
> = {
  RECHERCHE_EXPERT: {
    badge: 'EXPERT VÉRIFIÉ DISPO',
    label: 'Recherche Expert',
    accent: '#00C2A8',
    defaultSubtitle: 'Intervention rapide dans votre commune en RDC.',
  },
  PROMO_MATERIAUX: {
    badge: 'PROMO MATÉRIAUX BTP',
    label: 'Promo Matériaux',
    accent: '#F59E0B',
    defaultSubtitle: 'Stock réel garanti • Livraison rapide sur chantier.',
  },
  LOCATION_ENGINS: {
    badge: 'LOCATION ENGINS PRO',
    label: 'Location Engins',
    accent: '#0EA5E9',
    defaultSubtitle: 'Grue, bétonnière, camion benne, tracteur & groupe.',
  },
  RECRUTEMENT_EMPLOI: {
    badge: 'OFFRE EMPLOI / STAGE',
    label: 'Recrutement / Emploi',
    accent: '#10B981',
    defaultSubtitle: 'Postulez dès maintenant avec votre matricule NAYOPRO.',
  },
  NOUVEAU_PARTENAIRE: {
    badge: 'PARTENAIRE OFFICIEL',
    label: 'Nouveau Partenaire',
    accent: '#00C2A8',
    defaultSubtitle: 'Alliance officielle de confiance NAYOPRO RDC.',
  },
};

export interface PosterRenderOptions {
  template: PosterTemplate;
  format: PosterFormat;
  title: string;
  subtitle: string;
  priceLabel?: string;
  whatsapp: string;
  matricule?: string;
  photoDataUrl?: string;
  siteLogoDataUrl?: string;
  siteName?: string;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        for (let j = i + 1; j < words.length; j += 1) {
          const next = `${current} ${words[j]}`;
          if (ctx.measureText(next).width <= maxWidth) current = next;
          else break;
        }
        lines.push(current);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderMarketingPosterCanvas(
  canvas: HTMLCanvasElement,
  opts: PosterRenderOptions
): Promise<string> {
  const dim = POSTER_DIMENSIONS[opts.format] || POSTER_DIMENSIONS['1080x1080'];
  canvas.width = dim.width;
  canvas.height = dim.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const W = dim.width;
  const H = dim.height;
  const tpl = POSTER_TEMPLATES[opts.template] || POSTER_TEMPLATES.RECHERCHE_EXPERT;
  const pad = Math.round(W * 0.065);

  // Fond Bleu Profond NAYOPRO
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#05122B');
  bgGrad.addColorStop(0.55, '#071A3E');
  bgGrad.addColorStop(1, '#0B285B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Halos géométriques discrets
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#00C2A8';
  ctx.beginPath();
  ctx.arc(W * 0.9, H * 0.12, W * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W * 0.08, H * 0.88, W * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // En-tête Logo NAYOPRO + Slogan
  const headerY = pad;
  const logoImg = opts.siteLogoDataUrl ? await loadImg(opts.siteLogoDataUrl) : null;
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, pad, headerY, 84, 84, 20);
    ctx.clip();
    ctx.drawImage(logoImg, pad, headerY, 84, 84);
    ctx.restore();
  } else {
    drawRoundedRect(ctx, pad, headerY, 84, 84, 20);
    ctx.fillStyle = '#00C2A8';
    ctx.fill();
    ctx.fillStyle = '#071A3E';
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', pad + 42, headerY + 44);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.fillText(opts.siteName || 'NAYOPRO', pad + 104, headerY + 6);
  ctx.fillStyle = '#00C2A8';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.fillText("L'EXPERTISE SANS FRONTIÈRES", pad + 104, headerY + 54);

  // Badge Modèle à droite
  const badgeY = headerY + 12;
  ctx.font = '900 20px Inter, system-ui, sans-serif';
  const badgeTextWidth = ctx.measureText(tpl.badge).width;
  const badgeW = Math.min(W * 0.42, badgeTextWidth + 44);
  const badgeX = W - pad - badgeW;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 52, 26);
  ctx.fillStyle = tpl.accent;
  ctx.fill();
  ctx.fillStyle = '#071A3E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tpl.badge, badgeX + badgeW / 2, badgeY + 27);

  // Zone Photo Centrale ou Carte Visuelle
  const photoTop = headerY + 116;
  const photoH = Math.round(H * (opts.format === '1080x1080' ? 0.40 : 0.44));
  const photoW = W - pad * 2;
  drawRoundedRect(ctx, pad, photoTop, photoW, photoH, 32);
  ctx.fillStyle = '#0D2553';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0, 194, 168, 0.45)';
  ctx.stroke();

  const mainPhoto = opts.photoDataUrl ? await loadImg(opts.photoDataUrl) : null;
  if (mainPhoto) {
    ctx.save();
    drawRoundedRect(ctx, pad, photoTop, photoW, photoH, 32);
    ctx.clip();
    const scale = Math.max(photoW / mainPhoto.width, photoH / mainPhoto.height);
    const drawW = mainPhoto.width * scale;
    const drawH = mainPhoto.height * scale;
    const dx = pad + (photoW - drawW) / 2;
    const dy = photoTop + (photoH - drawH) / 2;
    ctx.drawImage(mainPhoto, dx, dy, drawW, drawH);
    ctx.restore();
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0, 194, 168, 0.22)';
    ctx.font = '900 54px Inter, system-ui, sans-serif';
    ctx.fillText(tpl.label.toUpperCase(), W / 2, photoTop + photoH / 2 - 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText('Réseau Officiel NAYOPRO RDC', W / 2, photoTop + photoH / 2 + 34);
  }

  // Pastille Prix Réel si renseigné
  if (opts.priceLabel && opts.priceLabel.trim()) {
    ctx.font = '900 32px Inter, system-ui, sans-serif';
    const priceW = Math.min(photoW - 48, ctx.measureText(opts.priceLabel.trim()).width + 56);
    const priceX = W - pad - priceW - 24;
    const priceY = photoTop + photoH - 86;
    drawRoundedRect(ctx, priceX, priceY, priceW, 64, 18);
    ctx.fillStyle = '#00C2A8';
    ctx.fill();
    ctx.fillStyle = '#071A3E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.priceLabel.trim(), priceX + priceW / 2, priceY + 33);
  }

  // Titre & Sous-titre
  let textY = photoTop + photoH + 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  const titleFontSize = opts.format === '1080x1080' ? 54 : 62;
  ctx.font = `900 ${titleFontSize}px Inter, system-ui, sans-serif`;
  const titleLines = wrapTextLines(ctx, opts.title || tpl.label, photoW, 3);
  for (const line of titleLines) {
    ctx.fillText(line, pad, textY);
    textY += Math.round(titleFontSize * 1.15);
  }

  textY += 10;
  ctx.fillStyle = '#CBE4FF';
  const subFontSize = opts.format === '1080x1080' ? 28 : 32;
  ctx.font = `600 ${subFontSize}px Inter, system-ui, sans-serif`;
  const subLines = wrapTextLines(ctx, opts.subtitle || tpl.defaultSubtitle, photoW, 3);
  for (const line of subLines) {
    ctx.fillText(line, pad, textY);
    textY += Math.round(subFontSize * 1.32);
  }

  // Pied de page officiel : Badge WhatsApp + Matricule + URL www.nayopro.pro
  const footerH = 148;
  const footerY = H - pad - footerH;
  drawRoundedRect(ctx, pad, footerY, photoW, footerH, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0, 194, 168, 0.55)';
  ctx.stroke();

  // Bouton WhatsApp vert émeraude à gauche
  const waBoxW = Math.round(photoW * 0.60);
  drawRoundedRect(ctx, pad + 20, footerY + 22, waBoxW, footerH - 44, 20);
  ctx.fillStyle = '#00C2A8';
  ctx.fill();
  ctx.fillStyle = '#071A3E';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.fillText('WHATSAPP DIRECT', pad + 44, footerY + 38);
  ctx.font = '900 34px Inter, system-ui, sans-serif';
  ctx.fillText(opts.whatsapp || '+243 821 338 794', pad + 44, footerY + 72);

  // Bloc Matricule & Web à droite
  const rightX = pad + waBoxW + 44;
  ctx.fillStyle = '#00C2A8';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.fillText(opts.matricule ? `MATRICULE : ${opts.matricule}` : 'PLATEFORME NAYOPRO', rightX, footerY + 38);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 26px Inter, system-ui, sans-serif';
  ctx.fillText('www.nayopro.pro', rightX, footerY + 78);

  return canvas.toDataURL('image/png', 0.95);
}
