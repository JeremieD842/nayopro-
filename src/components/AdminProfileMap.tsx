import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getCommuneCoords } from '../lib/geo.ts';

interface AdminProfileMapProps {
  name: string;
  province?: string;
  commune: string;
  quartier?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
}

export const AdminProfileMap: React.FC<AdminProfileMapProps> = ({
  name,
  province,
  commune,
  quartier,
  gpsLat,
  gpsLng,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const hasExactGps =
      typeof gpsLat === 'number' &&
      typeof gpsLng === 'number' &&
      Number.isFinite(gpsLat) &&
      Number.isFinite(gpsLng);
    const point = hasExactGps ? { lat: gpsLat!, lng: gpsLng! } : getCommuneCoords(commune, province);

    const map = L.map(containerRef.current, {
      center: [point.lat, point.lng],
      zoom: hasExactGps ? 14 : 12,
      zoomControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const icon = L.divIcon({
      className: 'nayopro-admin-pin',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#00C2A8;border:3px solid #0A2A5E;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    L.marker([point.lat, point.lng], { icon })
      .addTo(map)
      .bindPopup(
        `<strong>${name.replace(/</g, '&lt;')}</strong><br/>${province || 'Kinshasa'} · ${commune}${
          quartier ? ` · Q/${quartier.replace(/</g, '&lt;')}` : ''
        }`
      )
      .openPopup();

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [name, province, commune, quartier, gpsLat, gpsLng]);

  return (
    <div
      ref={containerRef}
      className="w-full h-52 rounded-2xl border border-slate-200 overflow-hidden z-0"
    />
  );
};
