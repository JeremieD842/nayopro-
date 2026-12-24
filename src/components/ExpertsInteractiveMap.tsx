import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  Crosshair,
  Eye,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RotateCcw,
  Route as RouteIcon,
  Star,
  X,
} from 'lucide-react';
import { DRC_PROVINCE_CITIES, DRC_PROVINCES } from '../data/kinshasaData.ts';
import { api, getContactGoUrl } from '../lib/api.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import {
  DRC_CENTER,
  fetchInAppRoute,
  formatDistanceLabel,
  formatDurationLabel,
  formatKmValue,
  getCommuneCoords,
  getProviderCoords,
  haversineDistanceKm,
  type GeoPoint,
  type RouteResult,
} from '../lib/geo.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import type { ExpertProfile } from '../types.ts';

interface ExpertsInteractiveMapProps {
  experts: ExpertProfile[];
  userGps: GeoPoint | null;
  referenceProvince: string;
  referenceCommune: string;
  gpsStatus: 'idle' | 'loading' | 'ok' | 'error';
  onRequestGps: () => void;
  onChangeReferenceProvince: (province: string) => void;
  onChangeReferenceCommune: (commune: string) => void;
  onSelectExpert: (expert: ExpertProfile) => void;
  externalFocusExpertId?: string | null;
  externalRouteExpertId?: string | null;
  externalActionNonce?: number;
  title?: string;
  subtitle?: string;
  heightClass?: string;
}

function escapeHtml(text: string | undefined | null): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Décalage visuel déterministe léger (~120m) si deux experts partagent les mêmes coordonnées de commune
function getJitteredDisplayPoint(expert: ExpertProfile, index: number): GeoPoint {
  const base = getProviderCoords(expert);
  if (
    typeof expert?.gpsLat === 'number' &&
    typeof expert?.gpsLng === 'number' &&
    Number.isFinite(expert.gpsLat) &&
    Number.isFinite(expert.gpsLng)
  ) {
    return base;
  }
  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 0.0022;
  const lat = Number.isFinite(base.lat) ? base.lat : -4.325;
  const lng = Number.isFinite(base.lng) ? base.lng : 15.3222;
  return {
    lat: Number((lat + Math.sin(angle) * radius).toFixed(5)),
    lng: Number((lng + Math.cos(angle) * radius).toFixed(5)),
  };
}

export const ExpertsInteractiveMap: React.FC<ExpertsInteractiveMapProps> = ({
  experts,
  userGps,
  referenceProvince,
  referenceCommune,
  gpsStatus,
  onRequestGps,
  onChangeReferenceProvince,
  onChangeReferenceCommune,
  onSelectExpert,
  externalFocusExpertId,
  externalRouteExpertId,
  externalActionNonce,
  title,
  subtitle,
  heightClass = 'h-[360px] sm:h-[430px]',
}) => {
  const { lang, t } = useLanguage();
  const effectiveTitle = title || t.mapTitle;
  const effectiveSubtitle =
    subtitle ||
    tx(
      lang,
      'Zoomez, déplacez la carte et touchez un point pour voir la fiche, la distance et tracer l’itinéraire ici même.',
      'Zooma, tambwisa carte mpe finika na point moko pona komona fiche, distance mpe nzela awa.',
      'Zoom, pan the map and tap a pin to view the profile, distance and draw the route right here.',
      'Kuza, sogeza ramani na gusa alama kuona wasifu, umbali na kuchora njia hapa hapa.'
    );
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectExpertRef = useRef(onSelectExpert);
  onSelectExpertRef.current = onSelectExpert;
  const safeExperts = useMemo(
    () => (Array.isArray(experts) ? experts.filter((e): e is ExpertProfile => Boolean(e && e.id)) : []),
    [experts]
  );
  const expertsRef = useRef(safeExperts);
  expertsRef.current = safeExperts;

  const availableCities = useMemo(
    () => DRC_PROVINCE_CITIES[referenceProvince] || DRC_PROVINCE_CITIES.Kinshasa,
    [referenceProvince]
  );

  const referencePoint = useMemo(() => {
    const pt = userGps || getCommuneCoords(referenceCommune, referenceProvince);
    return Number.isFinite(pt?.lat) && Number.isFinite(pt?.lng) ? pt : { lat: -4.325, lng: 15.3222 };
  }, [userGps, referenceCommune, referenceProvince]);

  const sortedExperts = useMemo(() => {
    return safeExperts
      .map((expert, idx) => {
        const displayPoint = getJitteredDisplayPoint(expert, idx);
        const distanceKm = haversineDistanceKm(referencePoint, getProviderCoords(expert));
        return { expert, displayPoint, distanceKm };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [safeExperts, referencePoint]);

  const sortedRef = useRef(sortedExperts);
  sortedRef.current = sortedExperts;
  const refPointRef = useRef(referencePoint);
  refPointRef.current = referencePoint;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeRoute, setActiveRoute] = useState<{ expert: ExpertProfile; route: RouteResult } | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const activeSelection = useMemo(() => {
    if (sortedExperts.length === 0) return null;
    return sortedExperts.find((item) => item.expert.id === selectedId) || sortedExperts[0];
  }, [sortedExperts, selectedId]);

  const drawRouteToExpert = useCallback(async (expert: ExpertProfile, displayPoint: GeoPoint) => {
    setSelectedId(expert.id);
    setRouteLoading(true);
    try {
      const start = refPointRef.current;
      const result = await fetchInAppRoute(start, displayPoint);
      setActiveRoute({ expert, route: result });

      const map = mapInstanceRef.current;
      const routeLayer = routeLayerRef.current;
      if (map && routeLayer) {
        routeLayer.clearLayers();
        const outerLine = L.polyline(result.coordinates, {
          color: '#0A2A5E',
          weight: 7,
          opacity: 0.9,
          dashArray: result.isRoadRoute ? undefined : '8 8',
        });
        const innerLine = L.polyline(result.coordinates, {
          color: '#00C2A8',
          weight: 3.5,
          opacity: 1,
          dashArray: result.isRoadRoute ? undefined : '8 8',
        });
        outerLine.addTo(routeLayer);
        innerLine.addTo(routeLayer);

        const bounds = outerLine.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
        }
      }
    } catch (err) {
      console.warn('Impossible de tracer l’itinéraire sur la carte:', err);
    } finally {
      setRouteLoading(false);
    }
  }, []);

  const drawRouteRef = useRef(drawRouteToExpert);
  drawRouteRef.current = drawRouteToExpert;

  const clearRoute = useCallback(() => {
    setActiveRoute(null);
    routeLayerRef.current?.clearLayers();
  }, []);

  // Initialisation unique de la carte Leaflet + OpenStreetMap (gratuit sans clé API)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    let map: L.Map | null = null;
    let container: HTMLElement | null = null;
    let handlePopupButton: ((ev: Event) => void) | null = null;

    try {
      map = L.map(mapContainerRef.current, {
        center: [referencePoint.lat, referencePoint.lng],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      const routeGroup = L.layerGroup().addTo(map);
      const markersGroup = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      routeLayerRef.current = routeGroup;
      markersLayerRef.current = markersGroup;

      // Écoute les boutons "Voir la fiche" et "Itinéraire" à l'intérieur des popups Leaflet (sans quitter NAYOPRO)
      container = map.getContainer();
      handlePopupButton = (ev: Event) => {
        const target = ev.target as HTMLElement | null;
        const ficheBtn = target?.closest('[data-nayo-expert-id]') as HTMLElement | null;
        if (ficheBtn) {
          const id = ficheBtn.getAttribute('data-nayo-expert-id');
          const found = id ? expertsRef.current.find((e) => e.id === id) : undefined;
          if (found) onSelectExpertRef.current(found);
          return;
        }

        const routeBtn = target?.closest('[data-nayo-route-id]') as HTMLElement | null;
        if (routeBtn) {
          const id = routeBtn.getAttribute('data-nayo-route-id');
          const match = id ? sortedRef.current.find((item) => item.expert.id === id) : undefined;
          if (match) {
            void drawRouteRef.current(match.expert, match.displayPoint);
          }
          return;
        }

        const callLink = target?.closest('[data-nayo-call-id]') as HTMLElement | null;
        if (callLink) {
          const id = callLink.getAttribute('data-nayo-call-id');
          const found = id ? expertsRef.current.find((e) => e.id === id) : undefined;
          if (found) {
            api
              .logCall({
                providerId: found.id,
                targetName: found.name || 'Expert NAYOPRO',
                targetMatricule: found.matricule,
                service: found.profession || 'Prestataire',
                sourceBlock: 'map-popup',
              })
              .catch(() => {});
          }
        }
      };
      container.addEventListener('click', handlePopupButton);
    } catch (err) {
      console.warn('Initialisation carte différée:', err);
    }

    return () => {
      try {
        if (container && handlePopupButton) {
          container.removeEventListener('click', handlePopupButton);
        }
        map?.remove();
      } catch {
        // ignore cleanup failure
      }
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      routeLayerRef.current = null;
      markerByIdRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recentrage automatique quand le client partage son GPS ou change sa province/commune de référence
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    try {
      if (activeRoute) {
        const match = sortedExperts.find((item) => item.expert.id === activeRoute.expert.id);
        if (match) {
          void drawRouteToExpert(match.expert, match.displayPoint);
          return;
        }
      }
      map.flyTo([referencePoint.lat, referencePoint.lng], userGps ? 13 : 11, { duration: 0.6 });
    } catch {
      // ignore Leaflet animation errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referencePoint.lat, referencePoint.lng, userGps]);

  // Réaction aux clics "Voir sur Map" ou "Itinéraire" depuis une carte ou fiche Expert
  useEffect(() => {
    if (!externalActionNonce) return;
    try {
      if (externalRouteExpertId) {
        const match = sortedExperts.find((item) => item.expert.id === externalRouteExpertId);
        if (match) {
          void drawRouteToExpert(match.expert, match.displayPoint);
        }
        return;
      }
      if (externalFocusExpertId) {
        const match = sortedExperts.find((item) => item.expert.id === externalFocusExpertId);
        if (match) {
          setSelectedId(match.expert.id);
          const map = mapInstanceRef.current;
          if (map) {
            map.flyTo([match.displayPoint.lat, match.displayPoint.lng], 14, { duration: 0.55 });
            const marker = markerByIdRef.current.get(match.expert.id);
            if (marker) marker.openPopup();
          }
        }
      }
    } catch {
      // ignore Leaflet focus error
    }
  }, [externalFocusExpertId, externalRouteExpertId, externalActionNonce, sortedExperts, drawRouteToExpert]);

  // Mise à jour des marqueurs Experts + marqueur position Client
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapInstanceRef.current;
    if (!layer || !map) return;

    try {
      layer.clearLayers();
      markerByIdRef.current.clear();

      // Point Bleu du Client : "C'est toi, tu es ici"
      const clientIcon = L.divIcon({
        className: 'nayo-client-pin',
        html: `<div style="display:flex;align-items:center;gap:4px;"><div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(37,99,235,0.55);"></div></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const clientMarker = L.marker([referencePoint.lat, referencePoint.lng], {
        icon: clientIcon,
        zIndexOffset: 950,
      });
      clientMarker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:170px;">
          <div style="font-weight:800;color:#2563EB;font-size:12px;">${escapeHtml(
            tx(lang, 'C’est toi, tu es ici', 'Oza yo, oza awa', 'This is you, you are here', 'Ni wewe, upo hapa')
          )}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">${
            userGps
              ? escapeHtml(tx(lang, 'Position GPS active', 'GPS ezali kosala', 'GPS position active', 'GPS inafanya kazi'))
              : `${escapeHtml(referenceProvince)} · ${escapeHtml(referenceCommune)}`
          }</div>
        </div>`
      );
      clientMarker.addTo(layer);

      // Points Verts des Experts & Vendeurs actifs (DISPO en vert vif)
      sortedExperts.forEach(({ expert, displayPoint, distanceKm }) => {
        if (!Number.isFinite(displayPoint?.lat) || !Number.isFinite(displayPoint?.lng)) return;
        const safeName = expert.name || 'Expert NAYOPRO';
        const safeProfession = String(expert.profession || 'Prestataire');
        const isSelected = activeSelection?.expert.id === expert.id;
        const isDispo = Boolean(expert.dispoNow);
        const distLabel = formatDistanceLabel(distanceKm);
        const provPrefix = expert.province ? `${expert.province} · ` : '';
        const activeCommune = expert.currentCommune || expert.commune || 'Gombe';
        const quartierWord = tx(lang, 'Quartier', 'Quartier', 'Area', 'Mtaa');
        const secureAreaLabel = tx(lang, 'quartier sécurisé', 'quartier ya bokengi', 'verified area', 'eneo salama');
        const quartierText = expert.quartier
          ? `${provPrefix}${activeCommune} · ${quartierWord} ${expert.quartier}`
          : `${provPrefix}${activeCommune} (${secureAreaLabel})`;
        const hasDirectPhone = hasCardPhone(expert.whatsapp || expert.phone);
        const waHref = hasDirectPhone
          ? getContactGoUrl(
              'provider',
              expert.id,
              'whatsapp',
              tx(
                lang,
                `Bonjour ${safeName} (NAYOPRO) - ${safeProfession} (${activeCommune}).`,
                `Mbote ${safeName} (NAYOPRO) - ${safeProfession} (${activeCommune}).`,
                `Hello ${safeName} (NAYOPRO) - ${safeProfession} (${activeCommune}).`,
                `Habari ${safeName} (NAYOPRO) - ${safeProfession} (${activeCommune}).`
              ),
              'map-popup'
            )
          : '';
        const telHref = hasDirectPhone ? getContactGoUrl('provider', expert.id, 'tel', undefined, 'map-popup') : '';

        const bgColor = isSelected ? '#071A3E' : isDispo ? '#10B981' : '#00C2A8';
        const fgColor = isSelected ? '#FFFFFF' : '#071A3E';
        const pinPrefix = isDispo ? `${tx(lang, 'DISPO', 'AZALI', 'AVAIL', 'YUKO')} · ` : '';
        const shortProf = safeProfession.split(/[&,]/)[0].trim().slice(0, 14) || 'Expert';

        const expertIcon = L.divIcon({
          className: 'nayo-expert-pin',
          html: `<div style="display:flex;align-items:center;gap:4px;padding:4px 8px;border-radius:9999px;background:${bgColor};color:${fgColor};border:2px solid #FFFFFF;box-shadow:0 3px 10px rgba(7,26,62,0.35);font-family:'Plus Jakarta Sans',sans-serif;font-weight:800;font-size:11px;white-space:nowrap;">
            <span>${escapeHtml(pinPrefix + shortProf)}</span>
          </div>`,
          iconSize: [120, 28],
          iconAnchor: [60, 14],
        });

        const marker = L.marker([displayPoint.lat, displayPoint.lng], {
          icon: expertIcon,
          zIndexOffset: isSelected ? 750 : isDispo ? 550 : 400,
        });

        const dispoSuffix = isDispo ? ` · ${tx(lang, 'DISPO', 'AZALI', 'AVAILABLE', 'YUKO HAPA')}` : '';
        const secureContactTxt = hasDirectPhone
          ? tx(
              lang,
              'Contact sécurisé NAYOPRO',
              'Boyokani ya bokengi NAYOPRO',
              'Verified NAYOPRO contact',
              'Mawasiliano salama NAYOPRO'
            )
          : tx(
              lang,
              'Contact via la plateforme',
              'Boyokani na plateforme',
              'Contact via platform',
              'Wasiliana kupitia jukwaa'
            );
        const viewProfileTxt = tx(lang, 'Voir la fiche', 'Tala fiche', 'View profile', 'Ona wasifu');
        const routeHereTxt = tx(lang, 'Itinéraire ici', 'Nzela awa', 'Route here', 'Njia hapa');
        const callTxt = tx(lang, 'APPELER', 'BENGA', 'CALL', 'PIGA SIMU');
        const contactPlatformTxt = tx(
          lang,
          'Contact via la plateforme',
          'Boyokani na plateforme',
          'Contact via platform',
          'Wasiliana kupitia jukwaa'
        );

        const popupContactRow = hasDirectPhone
          ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:5px;">
              <a href="${escapeHtml(telHref)}" data-nayo-call-id="${escapeHtml(expert.id)}" style="background:#f1f5f9;color:#071A3E;text-decoration:none;border:1px solid #cbd5e1;border-radius:8px;padding:5px 6px;font-weight:700;font-size:11px;text-align:center;">
                ${escapeHtml(callTxt)}
              </a>
              <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" style="background:#e6faf6;color:#071A3E;text-decoration:none;border:1px solid #00C2A8;border-radius:8px;padding:5px 6px;font-weight:700;font-size:11px;text-align:center;">
                ${escapeHtml(t.whatsappBtn)}
              </a>
            </div>`
          : `<div style="margin-top:5px;">
              <button type="button" data-nayo-expert-id="${escapeHtml(expert.id)}" style="width:100%;background:#f1f5f9;color:#071A3E;border:1px solid #cbd5e1;border-radius:8px;padding:5px 6px;font-weight:700;font-size:11px;cursor:pointer;">
                ${escapeHtml(contactPlatformTxt)}
              </button>
            </div>`;

        const popupHtml = `
          <div style="font-family:'DM Sans',sans-serif;min-width:225px;max-width:255px;line-height:1.35;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <strong style="color:#071A3E;font-size:13px;">${escapeHtml(safeName)}</strong>
              <span style="background:${isDispo ? '#10B981' : '#00C2A8'};color:#071A3E;padding:1px 6px;border-radius:6px;font-weight:800;font-size:10px;white-space:nowrap;">${escapeHtml(distLabel)}</span>
            </div>
            <div style="color:#0f172a;font-weight:700;font-size:12px;margin-top:2px;">${escapeHtml(safeProfession)}${escapeHtml(dispoSuffix)}</div>
            <div style="color:#475569;font-size:11px;margin-top:3px;">${escapeHtml(quartierText)}</div>
            <div style="color:#071A3E;font-size:11px;font-weight:600;margin-top:2px;">${escapeHtml(secureContactTxt)} (${escapeHtml(expert.matricule || t.verifiedBadgeLabel)})</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;">
              <button type="button" data-nayo-expert-id="${escapeHtml(expert.id)}" style="background:#00C2A8;color:#071A3E;border:none;border-radius:8px;padding:6px 8px;font-weight:800;font-size:11px;cursor:pointer;">
                ${escapeHtml(viewProfileTxt)}
              </button>
              <button type="button" data-nayo-route-id="${escapeHtml(expert.id)}" style="background:#071A3E;color:#FFFFFF;border:none;border-radius:8px;padding:6px 8px;font-weight:700;font-size:11px;cursor:pointer;">
                ${escapeHtml(routeHereTxt)}
              </button>
            </div>
            ${popupContactRow}
          </div>
        `;

        marker.bindPopup(popupHtml);
        marker.on('click', () => {
          setSelectedId(expert.id);
        });
        marker.addTo(layer);
        markerByIdRef.current.set(expert.id, marker);
      });
    } catch (err) {
      console.warn('Mise à jour des marqueurs carte interrompue:', err);
    }
  }, [sortedExperts, referencePoint, referenceProvince, referenceCommune, userGps, activeSelection?.expert.id, lang, t.verifiedBadgeLabel, t.whatsappBtn]);

  const handleFocusExpert = (item: { expert: ExpertProfile; displayPoint: GeoPoint }) => {
    setSelectedId(item.expert.id);
    const map = mapInstanceRef.current;
    if (map) {
      try {
        map.flyTo([item.displayPoint.lat, item.displayPoint.lng], 14, { duration: 0.55 });
        const marker = markerByIdRef.current.get(item.expert.id);
        if (marker) {
          marker.openPopup();
        }
      } catch {
        // ignore Leaflet error
      }
    }
  };

  const handleResetDrc = () => {
    clearRoute();
    const map = mapInstanceRef.current;
    if (map) {
      try {
        map.flyTo([DRC_CENTER.lat, DRC_CENTER.lng], 5, { duration: 0.5 });
      } catch {
        // ignore Leaflet error
      }
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
      {/* En-tête de la carte interactive */}
      <div className="p-4 sm:p-5 bg-[#071A3E] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold text-[#00C2A8] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            {tx(
              lang,
              'Carte Interactive NAYOPRO · Point Bleu : Toi · Points Verts : Experts DISPO',
              'Carte NAYOPRO · Point Bleu : Yo · Points Vert : Bato ya musala DISPO',
              'NAYOPRO Interactive Map · Blue Dot: You · Green Dots: AVAILABLE Experts',
              'Ramani ya NAYOPRO · Nukta Bluu: Wewe · Nukta Kijani: Wataalamu WALIOPO'
            )}
          </p>
          <h2 className="font-display font-extrabold text-lg sm:text-xl mt-0.5">{effectiveTitle}</h2>
          <p className="text-xs text-slate-200 mt-0.5">{effectiveSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsStatus === 'loading'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
              gpsStatus === 'ok'
                ? 'bg-[#00C2A8] text-[#071A3E]'
                : 'bg-[#FFC107] text-[#071A3E] hover:bg-[#ffca2c]'
            }`}
          >
            <Crosshair className="w-4 h-4" />
            {gpsStatus === 'loading'
              ? tx(lang, 'Localisation...', 'Boluki esika...', 'Locating...', 'Inatafuta eneo...')
              : gpsStatus === 'ok'
                ? tx(lang, 'Ma position GPS active ✓', 'Esika na ngai GPS ezali ✓', 'My GPS location active ✓', 'Mahali pangu pa GPS panatumika ✓')
                : tx(lang, 'Me localiser (GPS)', 'Monisa esika na ngai (GPS)', 'Locate me (GPS)', 'Nionyeshe nilipo (GPS)')}
          </button>

          {!userGps && (
            <>
              <select
                value={referenceProvince}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  onChangeReferenceProvince(nextProv);
                  const nextCities = DRC_PROVINCE_CITIES[nextProv] || [];
                  if (nextCities.length > 0) {
                    onChangeReferenceCommune(nextCities[0]);
                  }
                }}
                aria-label={tx(lang, 'Province de départ', 'Etuka ya ebandeli', 'Starting province', 'Mkoa wa kuanzia')}
                className="h-10 rounded-xl border border-white/20 bg-white/10 text-white px-2.5 text-xs font-semibold focus:outline-none"
              >
                {DRC_PROVINCES.map((p) => (
                  <option key={p} value={p} className="text-slate-900">
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={availableCities.includes(referenceCommune) ? referenceCommune : availableCities[0] || referenceCommune}
                onChange={(e) => onChangeReferenceCommune(e.target.value)}
                aria-label={tx(lang, 'Ville ou commune de départ', 'Engumba to commune ya ebandeli', 'Starting city or area', 'Mji au eneo la kuanzia')}
                className="h-10 rounded-xl border border-white/20 bg-white/10 text-white px-2.5 text-xs font-semibold focus:outline-none"
              >
                {availableCities.map((c) => (
                  <option key={c} value={c} className="text-slate-900">
                    {tx(lang, 'Depuis :', 'Uta :', 'From:', 'Kutoka:')} {c}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={handleResetDrc}
            title={tx(lang, 'Voir toute la RDC', 'Tala RDC mobimba', 'View all DRC', 'Ona DRC nzima')}
            className="h-10 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {tx(lang, 'Toute la RDC', 'RDC mobimba', 'All DRC', 'DRC nzima')}
          </button>
        </div>
      </div>

      {/* Bannière d'itinéraire actif tracé directement sur la carte */}
      {(routeLoading || activeRoute) && (
        <div className="px-4 py-3 bg-[#00C2A8]/15 border-b border-[#00C2A8]/35 flex flex-wrap items-center justify-between gap-3">
          {routeLoading ? (
            <p className="text-xs font-bold text-[#0A2A5E] flex items-center gap-2">
              <RouteIcon className="w-4 h-4 text-[#00C2A8]" />
              {tx(
                lang,
                'Calcul de l’itinéraire sur la carte NAYOPRO...',
                'Kotanga nzela na carte NAYOPRO...',
                'Calculating route on NAYOPRO map...',
                'Inakokotoa njia kwenye ramani ya NAYOPRO...'
              )}
            </p>
          ) : activeRoute ? (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="font-extrabold text-[#0A2A5E] flex items-center gap-1.5">
                  <RouteIcon className="w-4 h-4 text-[#00C2A8]" />
                  {tx(lang, 'Itinéraire vers', 'Nzela ya kokende epai ya', 'Route to', 'Njia kuelekea')} {activeRoute.expert.name} ({activeRoute.expert.quartier || activeRoute.expert.commune})
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#0A2A5E] text-white font-mono-num font-bold">
                  {tx(lang, 'Distance :', 'Mosika :', 'Distance:', 'Umbali:')} {formatKmValue(activeRoute.route.distanceKm)}
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-white border border-[#00C2A8] text-[#0A2A5E] font-bold inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#00C2A8]" />
                  ~{formatDurationLabel(activeRoute.route.durationMinutes)} {tx(lang, 'en voiture', 'na motuka', 'by car', 'kwa gari')} · ~{formatDurationLabel(activeRoute.route.walkingMinutes)} {tx(lang, 'à pied', 'na makolo', 'on foot', 'kwa miguu')}
                </span>
              </div>
              <button
                type="button"
                onClick={clearRoute}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <X className="w-3.5 h-3.5" />
                {tx(lang, 'Effacer la route', 'Longola nzela', 'Clear route', 'Futa njia')}
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Corps Carte + Panneau Experts les plus proches */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Zone Carte Leaflet */}
        <div className="lg:col-span-8 relative border-b lg:border-b-0 lg:border-r border-slate-200">
          <div ref={mapContainerRef} className={`w-full ${heightClass} z-10`} />
          <div className="absolute bottom-3 left-3 z-20 bg-slate-950/85 text-white text-[11px] font-medium px-3 py-1.5 rounded-xl backdrop-blur-sm pointer-events-none">
            {sortedExperts.length} {tx(lang, 'expert(s) actif(s) · Seul le Quartier est affiché (sécurité)', 'bato ya musala · Kaka quartier emonani (bokengi)', 'active expert(s) · Only neighborhood shown (privacy)', 'wataalamu hai · Mtaa pekee huonyeshwa (usalama)')}
          </div>
        </div>

        {/* Colonne latérale : Expert sélectionné + Experts les plus proches */}
        <div className="lg:col-span-4 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
          {activeSelection ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#00C2A8]/15 text-[#0A2A5E] font-mono-num font-bold text-[11px]">
                    {formatDistanceLabel(activeSelection.distanceKm)}
                  </span>
                  <h3 className="font-display font-extrabold text-base text-[#0A2A5E] mt-1 truncate">
                    {activeSelection.expert.name || 'Expert NAYOPRO'}
                  </h3>
                  <p className="text-xs font-bold text-slate-700 truncate">{activeSelection.expert.profession || 'Prestataire'}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2A5E] font-mono-num shrink-0">
                  <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                  {Number(activeSelection.expert.rating || 0) > 0
                    ? Number(activeSelection.expert.rating).toFixed(1)
                    : tx(lang, 'Nouveau', 'Ya sika', 'New', 'Mpya')}
                </span>
              </div>

              <div className="text-xs text-slate-600 space-y-1">
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                  <span>
                    {activeSelection.expert.province ? `${activeSelection.expert.province} · ` : ''}
                    {activeSelection.expert.quartier
                      ? `${activeSelection.expert.commune || 'Gombe'} · ${tx(lang, 'Quartier', 'Quartier', 'Area', 'Mtaa')} ${activeSelection.expert.quartier}`
                      : `${activeSelection.expert.commune || 'Gombe'} (${tx(lang, 'quartier sécurisé', 'quartier ya bokengi', 'verified area', 'eneo salama')})`}
                  </span>
                </p>
                <p className="flex items-center gap-1.5 font-mono-num text-[#0A2A5E] font-semibold">
                  <Phone className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                  <span>
                    {hasCardPhone(activeSelection.expert.whatsapp || activeSelection.expert.phone)
                      ? tx(lang, 'Contact direct protégé', 'Boyokani ya bokengi', 'Protected direct contact', 'Mawasiliano salama')
                      : tx(lang, 'Contact via la plateforme', 'Boyokani na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}{' '}
                    ({activeSelection.expert.matricule || 'NAYOPRO'})
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectExpert(activeSelection.expert)}
                  className="min-h-[38px] rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#00d4b7]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {tx(lang, 'Voir la fiche', 'Tala fiche', 'View profile', 'Ona wasifu')}
                </button>
                <button
                  type="button"
                  onClick={() => void drawRouteToExpert(activeSelection.expert, activeSelection.displayPoint)}
                  className="min-h-[38px] rounded-xl bg-[#0A2A5E] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0D3678]"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#FFC107]" />
                  {tx(lang, 'Itinéraire', 'Nzela', 'Directions', 'Mwelekeo')}
                </button>
                {hasCardPhone(activeSelection.expert.whatsapp || activeSelection.expert.phone) ? (
                  <>
                    <a
                      href={getContactGoUrl('provider', activeSelection.expert.id, 'tel', undefined, 'map-sidebar')}
                      className="min-h-[36px] rounded-xl border border-slate-300 bg-white text-[#0A2A5E] text-xs font-bold flex items-center justify-center gap-1 hover:border-[#00C2A8]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#0A2A5E]" />
                      {tx(lang, 'APPELER', 'BENGA', 'CALL', 'PIGA SIMU')}
                    </a>
                    <a
                      href={getContactGoUrl(
                        'provider',
                        activeSelection.expert.id,
                        'whatsapp',
                        tx(
                          lang,
                          `Bonjour ${activeSelection.expert.name} (NAYOPRO) - ${activeSelection.expert.profession}.`,
                          `Mbote ${activeSelection.expert.name} (NAYOPRO) - ${activeSelection.expert.profession}.`,
                          `Hello ${activeSelection.expert.name} (NAYOPRO) - ${activeSelection.expert.profession}.`,
                          `Habari ${activeSelection.expert.name} (NAYOPRO) - ${activeSelection.expert.profession}.`
                        ),
                        'map-sidebar'
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] rounded-xl border border-[#00C2A8] bg-[#00C2A8]/10 text-[#0A2A5E] text-xs font-bold flex items-center justify-center gap-1 hover:bg-[#00C2A8]/20"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                      {t.whatsappBtn}
                    </a>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectExpert(activeSelection.expert)}
                    className="col-span-2 min-h-[36px] rounded-xl border border-slate-300 bg-white text-[#0A2A5E] text-xs font-bold flex items-center justify-center gap-1.5 hover:border-[#00C2A8]"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                    {tx(lang, 'Contact via la plateforme', 'Boyokani na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-500">
              {tx(
                lang,
                'Aucun expert actif à afficher sur la carte pour ce filtre.',
                'Moto ya musala azali te pona filtre oyo na carte.',
                'No active expert to display on the map for this filter.',
                'Hakuna mtaalamu hai wa kuonyesha kwenye ramani kwa kichujio hiki.'
              )}
            </div>
          )}

          {/* Experts les plus proches (cliquables pour centrer la carte) */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[#0A2A5E]">
              {tx(lang, 'Experts les plus proches', 'Bato ya musala pembeni koleka', 'Closest experts', 'Wataalamu wa karibu zaidi')} ({sortedExperts.length})
            </p>
            <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
              {sortedExperts.slice(0, 6).map((item) => {
                const selected = activeSelection?.expert.id === item.expert.id;
                return (
                  <button
                    key={item.expert.id}
                    type="button"
                    onClick={() => handleFocusExpert(item)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-[#0A2A5E] text-white border-[#0A2A5E]'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-[#00C2A8]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.expert.name}</p>
                      <p className={`text-[11px] truncate ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                        {item.expert.profession} · {item.expert.province ? `${item.expert.province} · ` : ''}
                        {item.expert.quartier || item.expert.commune}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-mono-num font-bold px-2 py-0.5 rounded shrink-0 ${
                        selected ? 'bg-[#00C2A8] text-[#0A2A5E]' : 'bg-slate-100 text-[#0A2A5E]'
                      }`}
                    >
                      {formatDistanceLabel(item.distanceKm)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
