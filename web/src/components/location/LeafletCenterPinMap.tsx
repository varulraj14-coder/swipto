'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Minus, Plus } from 'lucide-react';

const GEOAPIFY_MAP_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY || '';

// Neutral India overview used ONLY when the user has not yet chosen or detected a location
const INDIA_CENTER: [number, number] = [20.5937, 78.9629];
const INDIA_ZOOM = 5;

export interface LeafletCenterPinMapProps {
  center: { lat: number; lng: number } | null;
  zoom?: number;
  accuracyMeters?: number | null;
  onUserMoveStart?: () => void;
  onMoveEnd: (lat: number, lng: number) => void;
  onLocateClick?: () => void;
  locating?: boolean;
  className?: string;
}

export default function LeafletCenterPinMap({
  center,
  zoom = 17,
  accuracyMeters = null,
  onUserMoveStart,
  onMoveEnd,
  onLocateClick,
  locating = false,
  className = '',
}: LeafletCenterPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const suppressNextMoveEndRef = useRef(false);
  const onMoveEndRef = useRef(onMoveEnd);
  const onUserMoveStartRef = useRef(onUserMoveStart);
  onMoveEndRef.current = onMoveEnd;
  onUserMoveStartRef.current = onUserMoveStart;

  const lastAppliedCenterRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = center ? [center.lat, center.lng] : INDIA_CENTER;
    const initialZoom = center ? zoom : INDIA_ZOOM;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: true,
      maxZoom: 19,
      minZoom: 4,
    });

    if (GEOAPIFY_MAP_KEY.trim()) {
      L.tileLayer(
        `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(GEOAPIFY_MAP_KEY.trim())}`,
        {
          attribution:
            'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
          maxZoom: 20,
        },
      ).addTo(map);
    } else {
      // Development fallback only when NEXT_PUBLIC_GEOAPIFY_MAP_KEY is not configured
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
    }

    map.on('dragstart', () => {
      onUserMoveStartRef.current?.();
    });

    map.on('moveend', () => {
      if (suppressNextMoveEndRef.current) {
        suppressNextMoveEndRef.current = false;
        return;
      }
      const c = map.getCenter();
      // Preserve high coordinate precision — never prematurely round!
      onMoveEndRef.current(c.lat, c.lng);
    });

    mapRef.current = map;
    if (center) {
      lastAppliedCenterRef.current = { lat: center.lat, lng: center.lng, zoom: initialZoom };
    }

    // Ensure tiles render cleanly inside modal / fullscreen transitions
    const resizeTimer = setTimeout(() => map.invalidateSize(), 120);
    const resizeTimer2 = setTimeout(() => map.invalidateSize(), 360);

    return () => {
      clearTimeout(resizeTimer);
      clearTimeout(resizeTimer2);
      accuracyCircleRef.current?.remove();
      accuracyCircleRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Move map programmatically only when parent supplies a distinctly new coordinate target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center) return;

    const prev = lastAppliedCenterRef.current;
    const sameTarget =
      prev &&
      Math.abs(prev.lat - center.lat) < 1e-7 &&
      Math.abs(prev.lng - center.lng) < 1e-7;
    if (sameTarget) return;

    const cur = map.getCenter();
    const dist = Math.hypot(cur.lat - center.lat, cur.lng - center.lng);
    if (dist > 1e-6 || map.getZoom() < 15) {
      suppressNextMoveEndRef.current = true;
      map.setView([center.lat, center.lng], Math.max(zoom, map.getZoom() >= 15 ? map.getZoom() : zoom), {
        animate: true,
        duration: 0.45,
      });
    }
    lastAppliedCenterRef.current = { lat: center.lat, lng: center.lng, zoom };
  }, [center?.lat, center?.lng, zoom]);

  // Show subtle accuracy circle around GPS reading when accuracy > 20m
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }

    if (center && accuracyMeters && accuracyMeters > 20) {
      accuracyCircleRef.current = L.circle([center.lat, center.lng], {
        radius: Math.min(accuracyMeters, 2000),
        color: '#008749',
        weight: 1.5,
        opacity: 0.45,
        fillColor: '#008749',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(map);
    }
  }, [center?.lat, center?.lng, accuracyMeters]);

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#F0F4F2] ${className}`}>
      <div
        ref={containerRef}
        className="w-full h-full z-0"
        aria-label="Interactive delivery location map. Drag the map to place the green pin at your exact gate or entrance."
      />

      {/* Fixed Swipto Center Pin (drag map underneath to position exact delivery point) */}
      <div
        className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center"
        aria-hidden="true"
      >
        <div className="relative -translate-y-5 flex flex-col items-center">
          <div className="px-2.5 py-1 mb-1 rounded-full bg-[#161616] text-white text-[10px] font-bold shadow-md whitespace-nowrap">
            Move the map to adjust your delivery location
          </div>
          <div className="w-10 h-10 rounded-full bg-[#008749] border-[3px] border-[#FFD600] shadow-lg flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-white" />
          </div>
          <div className="w-1 h-3 bg-[#006B39] rounded-b-full -mt-0.5 shadow" />
          <div className="w-3 h-1 rounded-full bg-black/25 blur-[1px]" />
        </div>
      </div>

      {/* Custom Zoom Controls */}
      <div className="absolute right-3 top-3 z-[401] flex flex-col bg-white rounded-xl border border-[#E8E8E8] shadow-md overflow-hidden">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="w-9 h-9 flex items-center justify-center text-[#161616] hover:bg-[#EFFAF3] hover:text-[#006B39] border-b border-[#E8E8E8] cursor-pointer"
          aria-label="Zoom in"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="w-9 h-9 flex items-center justify-center text-[#161616] hover:bg-[#EFFAF3] hover:text-[#006B39] cursor-pointer"
          aria-label="Zoom out"
        >
          <Minus size={16} />
        </button>
      </div>

      {/* Floating Current Location Button */}
      {onLocateClick && (
        <button
          type="button"
          onClick={onLocateClick}
          disabled={locating}
          className="absolute right-3 bottom-3 z-[401] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#EFFAF3] border border-[#008749]/30 text-[#006B39] text-[12px] font-bold shadow-md cursor-pointer disabled:opacity-60 transition-colors"
          aria-label="Detect my current location"
        >
          <LocateFixed size={15} className={locating ? 'animate-pulse' : ''} />
          <span>{locating ? 'Locating…' : 'Use Current Location'}</span>
        </button>
      )}
    </div>
  );
}
