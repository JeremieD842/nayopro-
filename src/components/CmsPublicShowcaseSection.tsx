import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Megaphone,
  MessageCircle,
  Package,
  PlayCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import { sanitizeSafeHttpUrl } from '../lib/security.ts';
import type { CmsContentType, CmsPublicContent } from '../types.ts';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';

interface CmsPublicShowcaseSectionProps {
  items: CmsPublicContent[];
  supportWhatsapp?: string;
}

function isVideoMediaUrl(url: string, mediaType?: string): boolean {
  if (mediaType === 'VIDEO') return true;
  return /\.(mp4|mov|webm)(\?|$)/i.test(url);
}

function isPdfMediaUrl(url: string): boolean {
  return /\.pdf(\?|$)/i.test(url);
}

export const CmsPublicShowcaseSection: React.FC<CmsPublicShowcaseSectionProps> = ({
  items,
  supportWhatsapp,
}) => {
  const { lang, lightMode } = useLanguage();
  const [filterType, setFilterType] = useState<'ALL' | CmsContentType>('ALL');
  const [selectedItem, setSelectedItem] = useState<CmsPublicContent | null>(null);
  const [cmsMuted, setCmsMuted] = useState(true);

  // Double garde côté client : seuls les contenus PUBLISHED & PUBLIC peuvent être affichés
  const publishedItems = useMemo(
    () => items.filter((item) => item.status === 'PUBLISHED' && item.visibility === 'PUBLIC'),
    [items]
  );

  const visibleItems = useMemo(
    () => (filterType === 'ALL' ? publishedItems : publishedItems.filter((i) => i.contentType === filterType)),
    [publishedItems, filterType]
  );

  if (publishedItems.length === 0) {
    return null;
  }

  const typeLabel = (t: CmsContentType): string => {
    switch (t) {
      case 'PRODUCT':
        return tx(lang, 'Produit', 'Eloko', 'Product', 'Bidhaa');
      case 'AD':
        return tx(lang, 'Publicité', 'Pub', 'Ad', 'Tangazo');
      case 'VIDEO':
        return tx(lang, 'Vidéo', 'Video', 'Video', 'Video');
      case 'COMMERCIAL_SHEET':
        return tx(lang, 'Fiche commerciale', 'Fisi', 'Commercial Sheet', 'Karatasi');
      default:
        return tx(lang, 'Annonce', 'Nsango', 'Announcement', 'Tangazo');
    }
  };

  const phoneRaw = (supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');

  return (
    <section
      aria-label={tx(lang, 'Publications officielles NAYOPRO', 'Biyebisi ya NAYOPRO', 'Official NAYOPRO Publications', 'Machapisho ya NAYOPRO')}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white tracking-tight flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#00C2A8]" />
          {tx(
            lang,
            'Nouveautés & Publications NAYOPRO',
            'Makambo ya Sika na NAYOPRO',
            'NAYOPRO Featured Releases',
            'Machapisho Mapya ya NAYOPRO'
          )}
        </h2>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'PRODUCT', 'AD', 'VIDEO', 'ANNOUNCEMENT', 'COMMERCIAL_SHEET'] as const).map((t) => {
            const count =
              t === 'ALL'
                ? publishedItems.length
                : publishedItems.filter((x) => x.contentType === t).length;
            if (t !== 'ALL' && count === 0) return null;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-colors ${
                  filterType === t
                    ? 'bg-[#071A3E] text-white border-[#071A3E]'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {t === 'ALL' ? tx(lang, 'Tout', 'Nyonso', 'All', 'Yote') : typeLabel(t)} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {visibleItems.map((item) => {
          const primaryUrl = sanitizeSafeHttpUrl(item.mediaUrls?.[0]);
          const isVideo = primaryUrl ? isVideoMediaUrl(primaryUrl, item.mediaType) : false;
          const isPdf = primaryUrl ? isPdfMediaUrl(primaryUrl) : false;
          const safeCtaUrl = sanitizeSafeHttpUrl(item.ctaUrl, { defaultHttps: true });
          const safeWa =
            sanitizeSafeHttpUrl(item.whatsappLink, { defaultHttps: true }) ||
            buildWhatsAppLink(`Bonjour NAYOPRO, je suis intéressé par : ${item.title}`, phoneRaw);

          return (
            <article
              key={item.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs"
            >
              <div>
                {!lightMode && primaryUrl && (
                  <div className="h-44 bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                    {isVideo ? (
                      <NetflixVideoPlayer
                        src={primaryUrl}
                        muted={cmsMuted}
                        onToggleMute={() => setCmsMuted((m) => !m)}
                        initialShowControls={false}
                      />
                    ) : isPdf ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#071A3E] text-white p-4">
                        <FileText className="w-10 h-10 text-[#FFC107]" />
                        <span className="text-xs font-black uppercase tracking-wider">
                          {typeLabel(item.contentType)} (PDF)
                        </span>
                      </div>
                    ) : (
                      <img
                        src={primaryUrl}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                )}

                <div className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#00C2A8]/15 text-[#071A3E] dark:text-[#00C2A8] text-[10px] font-black uppercase">
                      {item.contentType === 'VIDEO' ? (
                        <PlayCircle className="w-3 h-3" />
                      ) : item.contentType === 'PRODUCT' ? (
                        <Package className="w-3 h-3" />
                      ) : item.contentType === 'COMMERCIAL_SHEET' ? (
                        <FileText className="w-3 h-3" />
                      ) : (
                        <Megaphone className="w-3 h-3" />
                      )}
                      {typeLabel(item.contentType)}
                    </span>
                    {item.category && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                        {translateDynamicContent(item.category, lang)}
                      </span>
                    )}
                    {item.priceLabel && (
                      <span className="px-2 py-0.5 rounded-md bg-[#FFC107] text-[#071A3E] text-[10px] font-black ml-auto">
                        {translateDynamicContent(item.priceLabel, lang)}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white leading-snug">
                    {translateDynamicContent(item.title, lang)}
                  </h3>
                  {item.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {translateDynamicContent(item.summary, lang)}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 pb-4 pt-1 flex flex-wrap items-center gap-2">
                {(item.body || (item.mediaUrls && item.mediaUrls.length > 1) || isPdf) && (
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[#071A3E] dark:text-white text-xs font-extrabold"
                  >
                    {tx(lang, 'Voir détails', 'Tala nyonso', 'Details', 'Maelezo')}
                  </button>
                )}

                {safeCtaUrl && (
                  <a
                    href={safeCtaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-black inline-flex items-center gap-1"
                  >
                    <span>{item.ctaLabel || tx(lang, 'Ouvrir', 'Fungola', 'Open', 'Fungua')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                <a
                  href={safeWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1 ml-auto"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </article>
          );
        })}
      </div>

      {selectedItem && (
        <div className="fixed inset-0 z-[125] bg-black/70 flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[88vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-700 shadow-2xl">
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-black text-[#00C2A8] uppercase">
                  {typeLabel(selectedItem.contentType)}
                  {selectedItem.priceLabel ? ` · ${translateDynamicContent(selectedItem.priceLabel, lang)}` : ''}
                </p>
                <h3 className="font-display font-black text-base truncate">{translateDynamicContent(selectedItem.title, lang)}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto overscroll-contain space-y-4 text-xs sm:text-sm">
              {selectedItem.summary && (
                <p className="font-bold text-[#071A3E] dark:text-white">{translateDynamicContent(selectedItem.summary, lang)}</p>
              )}
              {selectedItem.body && (
                <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {translateDynamicContent(selectedItem.body, lang)}
                </p>
              )}

              {(selectedItem.mediaUrls || []).map((raw, idx) => {
                const safe = sanitizeSafeHttpUrl(raw);
                if (!safe) return null;
                if (isVideoMediaUrl(safe, selectedItem.mediaType)) {
                  return (
                    <div key={`${safe}-${idx}`} className="w-full h-72 rounded-2xl overflow-hidden bg-black">
                      <NetflixVideoPlayer
                        src={safe}
                        muted={cmsMuted}
                        onToggleMute={() => setCmsMuted((m) => !m)}
                        initialShowControls
                      />
                    </div>
                  );
                }
                if (isPdfMediaUrl(safe)) {
                  return (
                    <a
                      key={`${safe}-${idx}`}
                      href={safe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#071A3E] dark:text-white"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#FFC107]" />
                        {tx(lang, 'Ouvrir / Télécharger la fiche PDF', 'Fungola / Zwa fisi PDF', 'Open / Download PDF Sheet', 'Fungua / Pakua Karatasi ya PDF')}
                      </span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  );
                }
                return (
                  <img
                    key={`${safe}-${idx}`}
                    src={safe}
                    alt={`${selectedItem.title} ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full rounded-2xl object-cover max-h-80 border border-slate-200 dark:border-slate-700"
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
