'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin, Search } from 'lucide-react';

const GEOAPIFY_MAP_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY || '';

interface StoreLocationMapProps {
  lat: number;
  lng: number;
  radiusKm: number;
  storeName: string;
  onChange: (lat: number, lng: number) => void;
}

interface SearchHit {
  id: string;
  label: string;
  secondary: string;
  lat: number;
  lng: number;
}

export default function StoreLocationMap({
  lat,
  lng,
  radiusKm,
  storeName,
  onChange,
}: StoreLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const safeLat = Number.isFinite(lat) ? lat : 13.0067;
    const safeLng = Number.isFinite(lng) ? lng : 80.2572;

    const map = L.map(containerRef.current, {
      center: [safeLat, safeLng],
      zoom: 12,
      zoomControl: true,
      maxZoom: 19,
    });

    if (GEOAPIFY_MAP_KEY.trim()) {
      L.tileLayer(
        `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(GEOAPIFY_MAP_KEY.trim())}`,
        {
          attribution:
            'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | &copy; OpenStreetMap',
          maxZoom: 20,
        },
      ).addTo(map);
    } else {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
    }

    const icon = L.divIcon({
      className: '',
      html: `<div style="width:32px;height:32px;border-radius:9999px;background:#006B39;border:3px solid #FFD600;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;box-shadow:0 3px 10px rgba(0,0,0,0.28);">S</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const marker = L.marker([safeLat, safeLng], { draggable: true, icon })
      .addTo(map)
      .bindPopup(`<strong>${storeName || 'Swipto Store'}</strong>`);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current(e.latlng.lat, e.latlng.lng);
    });

    const circle = L.circle([safeLat, safeLng], {
      radius: Math.max(0.1, radiusKm || 5) * 1000,
      color: '#008749',
      weight: 2,
      fillColor: '#008749',
      fillOpacity: 0.1,
    }).addTo(map);

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    const timer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const cur = markerRef.current.getLatLng();
    if (Math.abs(cur.lat - lat) > 1e-6 || Math.abs(cur.lng - lng) > 1e-6) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.panTo([lat, lng]);
    }
    markerRef.current.bindPopup(`<strong>${storeName || 'Swipto Store'}</strong>`);
    circleRef.current.setLatLng([lat, lng]);
    circleRef.current.setRadius(Math.max(0.1, radiusKm || 5) * 1000);
  }, [lat, lng, radiusKm, storeName]);

  // Debounced Geoapify store address search (min 3 chars, 500ms debounce)
  useEffect(() => {
    const q = query.trim();
    setSearchErr(null);
    if (q.length < 3) {
      setHits([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
        const res = await fetch(
          `${apiBase}/location/autocomplete?q=${encodeURIComponent(q)}&limit=5`,
          { signal: ctrl.signal },
        );
        const body = (await res.json().catch(() => ({}))) as {
          message?: string;
          suggestions?: SearchHit[];
        };
        if (ctrl.signal.aborted) return;
        if (!res.ok) {
          setHits([]);
          setSearchErr(body.message || 'Store address search unavailable.');
          return;
        }
        setHits(body.suggestions ?? []);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setSearchErr('Could not reach address search.');
        }
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  return (
    <div className="space-y-2.5">
      <div className="relative max-w-md">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749]">
          <Search size={15} className="text-[#525252] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search store address to move pin..."
            className="flex-1 min-w-0 bg-transparent text-xs text-[#161616] outline-none"
          />
          {searching && <Loader2 size={14} className="animate-spin text-[#008749] shrink-0" />}
        </div>
        {hits.length > 0 && (
          <div className="absolute left-0 right-0 mt-1 bg-white border border-[#E8E8E8] rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto divide-y divide-[#F0F0F0]">
            {hits.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  onChange(h.lat, h.lng);
                  setHits([]);
                  setQuery(h.label);
                  mapRef.current?.setView([h.lat, h.lng], 14);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#EFFAF3] flex items-start gap-2 cursor-pointer"
              >
                <MapPin size={14} className="text-[#008749] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#161616] truncate">{h.label}</p>
                  <p className="text-[11px] text-[#737373] truncate">{h.secondary}</p>
                </div>
              </button>
            ))}
          </div>
        )}
        {searchErr && <p className="text-[11px] text-[#B91C1C] mt-1">{searchErr}</p>}
      </div>

      <div
        ref={containerRef}
        className="w-full h-[300px] rounded-xl border border-[#E8E8E8] overflow-hidden z-0"
        aria-label="Store location and delivery radius map"
      />
      <p className="text-[11px] text-[#737373]">
        Drag the store pin or click anywhere on the map to update store coordinates. The green circle shows your configured{' '}
        <strong>{radiusKm} km</strong> straight-line delivery radius.
      </p>
    </div>
  );
}
