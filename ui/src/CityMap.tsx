/**
 * Real-city map (MODULE_UI, richiesta utente): dark OSM tiles via Leaflet, with small
 * elegant club-coloured markers for the stadium and the training ground.
 */

import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { addBasemap, plainDarkFilter } from './basemap';
import { type ClubIdentity, spreadLat } from './identity';

function dot(color: string, size: number, ring = false): L.DivIcon {
  const s = size;
  const html = ring
    ? `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="none" stroke="${color}" stroke-width="3"/><circle cx="10" cy="10" r="2.5" fill="${color}"/></svg>`
    : `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" rx="3" fill="${color}" opacity="0.9"/></svg>`;
  return L.divIcon({ html, className: '', iconSize: [s, s], iconAnchor: [s / 2, s / 2] });
}

export function CityMap({ id }: { id: ClubIdentity }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, {
      center: [id.city.lat, id.city.lon],
      zoom: 12,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(''); // togli "Leaflet |"; ©OSM deve restare (licenza tile)
    addBasemap(map);
    const pane = map.getPane('tilePane');
    if (pane) pane.style.filter = plainDarkFilter();

    const [stadium, training] = spreadLat(
      [id.stadium, id.training].map((g) => ({ ...g })),
      0.0075,
    );
    L.marker([stadium!.lat, stadium!.lon], { icon: dot(id.accent, 18, true) })
      .addTo(map)
      .bindTooltip('Stadio', {
        permanent: true,
        direction: 'right',
        offset: [10, 0],
        className: 'city-label',
      });
    L.marker([training!.lat, training!.lon], { icon: dot(id.primary, 14) })
      .addTo(map)
      .bindTooltip('Centro sportivo', {
        permanent: true,
        direction: 'right',
        offset: [8, 0],
        className: 'city-label',
      });

    return () => {
      map.remove();
    };
  }, [id]);

  return (
    <div className="theme-dark overflow-hidden rounded-lg">
      <div className="bg-[#141414] px-3 py-1.5 font-[Barlow_Condensed] text-xs font-extrabold uppercase tracking-[0.12em] text-[#f5c518]">
        {id.city.name} — la casa del club
      </div>
      <div ref={ref} className="h-56 w-full" />
    </div>
  );
}
