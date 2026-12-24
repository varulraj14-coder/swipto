'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Coords {
  lat: number;
  lng: number;
}

interface LiveTrackingMapProps {
  store: Coords & { name: string };
  customer?: (Coords & { label?: string }) | null;
  rider?: (Coords & { name?: string; lastLocationAt?: string | null }) | null;
  showRider?: boolean;
  staleGpsThresholdSec?: number;
  tileUrl?: string | null;
  recenterSignal?: number;
  heightClass?: string;
}

const GEOAPIFY_MAP_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY || '';
const ROUTE_DEVIATION_THRESHOLD_KM = 0.15; // Only recalculate road route when moved > 150m

function approxDistanceKm(a: Coords, b: Coords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)));
}

function makeBadgeIcon(bg: string, border: string, color: string, html: string, size = 34) {
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid ${border};color:${color};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.22);font-size:15px;font-weight:800;">${html}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function LiveTrackingMap({
  store,
  customer,
  rider,
  showRider = true,
  staleGpsThresholdSec = 60,
  tileUrl,
  recenterSignal = 0,
  heightClass = 'h-[360px] lg:h-[420px]',
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const storeMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);
  const lastRoutedRef = useRef<{ origin: Coords; dest: Coords } | null>(null);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number | null>(null);
  const [routeDurationMin, setRouteDurationMin] = useState<number | null>(null);
  const [userMoved, setUserMoved] = useState(false);

  const effectiveTileUrl =
    tileUrl?.trim() ||
    (GEOAPIFY_MAP_KEY.trim()
      ? `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(GEOAPIFY_MAP_KEY.trim())}`
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');

  const attribution = GEOAPIFY_MAP_KEY.trim()
    ? 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
    : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

  const hasRider = showRider && rider && Number.isFinite(rider.lat) && Number.isFinite(rider.lng);
  const hasCustomer = customer && Number.isFinite(customer.lat) && Number.isFinite(customer.lng);

  const isStale = Boolean(
    hasRider &&
      rider?.lastLocationAt &&
      Date.now() - new Date(rider.lastLocationAt).getTime() > staleGpsThresholdSec * 1000,
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [store.lat, store.lng],
      zoom: 14,
      zoomControl: true,
    });
    L.tileLayer(effectiveTileUrl, {
      attribution,
      maxZoom: GEOAPIFY_MAP_KEY.trim() ? 20 : 19,
    }).addTo(map);
    map.on('dragstart', () => setUserMoved(true));
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      storeMarkerRef.current = null;
      customerMarkerRef.current = null;
      riderMarkerRef.current = null;
      routeLayerRef.current = null;
    };
  }, [effectiveTileUrl, attribution, store.lat, store.lng]);

  // Update markers cleanly without recreating map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const storeIcon = makeBadgeIcon('#006B39', '#FFFFFF', '#FFD600', 'S', 34);
    if (!storeMarkerRef.current) {
      storeMarkerRef.current = L.marker([store.lat, store.lng], { icon: storeIcon })
        .addTo(map)
        .bindPopup(`<strong>${store.name}</strong><br/>Dark Store`);
    } else {
      storeMarkerRef.current.setLatLng([store.lat, store.lng]);
    }

    if (hasCustomer && customer) {
      const custIcon = makeBadgeIcon('#008749', '#FFFFFF', '#FFFFFF', 'H', 34);
      if (!customerMarkerRef.current) {
        customerMarkerRef.current = L.marker([customer.lat, customer.lng], { icon: custIcon })
          .addTo(map)
          .bindPopup(`<strong>${customer.label || 'Delivery Location'}</strong>`);
      } else {
        customerMarkerRef.current.setLatLng([customer.lat, customer.lng]);
      }
    } else if (customerMarkerRef.current) {
      customerMarkerRef.current.remove();
      customerMarkerRef.current = null;
    }

    if (hasRider && rider) {
      const riderIcon = makeBadgeIcon('#FFD600', '#008749', '#161616', '🛵', 38);
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker([rider.lat, rider.lng], { icon: riderIcon, zIndexOffset: 500 })
          .addTo(map)
          .bindPopup(`<strong>${rider.name || 'Delivery Partner'}</strong>`);
      } else {
        riderMarkerRef.current.setLatLng([rider.lat, rider.lng]);
      }
    } else if (riderMarkerRef.current) {
      riderMarkerRef.current.remove();
      riderMarkerRef.current = null;
    }

    if (!userMoved) {
      const pts: L.LatLngExpression[] = [[store.lat, store.lng]];
      if (hasCustomer && customer) pts.push([customer.lat, customer.lng]);
      if (hasRider && rider) pts.push([rider.lat, rider.lng]);
      if (pts.length > 1) {
        map.fitBounds(L.latLngBounds(pts), { padding: [46, 46], maxZoom: 16 });
      } else {
        map.setView([store.lat, store.lng], 14);
      }
    }
  }, [store.lat, store.lng, store.name, customer, rider, hasCustomer, hasRider, userMoved]);

  // Recenter trigger
  useEffect(() => {
    if (recenterSignal === 0) return;
    setUserMoved(false);
    const map = mapRef.current;
    if (!map) return;
    const pts: L.LatLngExpression[] = [[store.lat, store.lng]];
    if (hasCustomer && customer) pts.push([customer.lat, customer.lng]);
    if (hasRider && rider) pts.push([rider.lat, rider.lng]);
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [46, 46], maxZoom: 16 });
    } else {
      map.setView([store.lat, store.lng], 14);
    }
  }, [recenterSignal, store.lat, store.lng, customer, rider, hasCustomer, hasRider]);

  // Road routing via backend Geoapify Routing API — ONLY recalculated on significant deviation (>150m)!
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const origin: Coords = hasRider && rider ? { lat: rider.lat, lng: rider.lng } : { lat: store.lat, lng: store.lng };
    if (!hasCustomer || !customer) {
      if (routeLayerRef.current) {
        routeLayerRef.current.remove();
        routeLayerRef.current = null;
      }
      lastRoutedRef.current = null;
      setRouteDistanceKm(null);
      setRouteDurationMin(null);
      return;
    }

    const prev = lastRoutedRef.current;
    if (
      prev &&
      approxDistanceKm(prev.origin, origin) < ROUTE_DEVIATION_THRESHOLD_KM &&
      approxDistanceKm(prev.dest, customer) < 0.02
    ) {
      return;
    }

    let cancelled = false;
    lastRoutedRef.current = { origin, dest: { lat: customer.lat, lng: customer.lng } };

    const drawFallback = () => {
      if (cancelled || !mapRef.current) return;
      if (routeLayerRef.current) routeLayerRef.current.remove();
      routeLayerRef.current = L.polyline(
        [
          [origin.lat, origin.lng],
          [customer.lat, customer.lng],
        ],
        { color: '#008749', weight: 4, dashArray: '8 6', opacity: 0.9 },
      ).addTo(mapRef.current);
      setRouteDistanceKm(Math.round(approxDistanceKm(origin, customer) * 100) / 100);
      setRouteDurationMin(null);
    };

    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
    const params = new URLSearchParams({
      fromLat: String(origin.lat),
      fromLng: String(origin.lng),
      toLat: String(customer.lat),
      toLng: String(customer.lng),
      mode: 'motorcycle',
    });

    fetch(`${apiBase}/location/route?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('route unavailable'))))
      .then((data: { geometry?: Array<[number, number]>; distanceKm?: number; durationMinutes?: number }) => {
        if (cancelled || !mapRef.current) return;
        if (!data?.geometry?.length) {
          drawFallback();
          return;
        }
        if (routeLayerRef.current) routeLayerRef.current.remove();
        routeLayerRef.current = L.polyline(data.geometry, {
          color: '#008749',
          weight: 5,
          opacity: 0.92,
        }).addTo(mapRef.current);
        if (typeof data.distanceKm === 'number') setRouteDistanceKm(data.distanceKm);
        if (typeof data.durationMinutes === 'number') setRouteDurationMin(data.durationMinutes);
      })
      .catch(() => drawFallback());

    return () => {
      cancelled = true;
    };
  }, [hasRider, rider?.lat, rider?.lng, hasCustomer, customer?.lat, customer?.lng, store.lat, store.lng]);

  return (
    <div className={`relative w-full ${heightClass} rounded-[12px] bg-[#EFFAF3] border border-[#E8E8E8] overflow-hidden`}>
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top status badge overlay */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2">
        {!hasRider && showRider ? (
          <div className="px-3 py-1.5 rounded-full bg-white/95 border border-[#E8E8E8] shadow-sm text-[11px] font-semibold text-[#525252]">
            Waiting for delivery partner location.
          </div>
        ) : isStale && rider?.lastLocationAt ? (
          <div className="px-3 py-1.5 rounded-full bg-[#FFFBE6] border border-[#F5E066] shadow-sm text-[11px] font-semibold text-[#8A6D00]">
            GPS delayed · last updated{' '}
            {new Date(rider.lastLocationAt).toLocaleTimeString('en-IN', {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </div>
        ) : hasRider ? (
          <div className="px-3 py-1.5 rounded-full bg-[#EFFAF3]/95 border border-[#008749]/40 shadow-sm text-[11px] font-bold text-[#006B39] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#008749] animate-pulse" />
            Live GPS active
            {routeDistanceKm !== null ? ` • ${routeDistanceKm.toFixed(1)} km` : ''}
            {routeDurationMin !== null ? ` • ~${routeDurationMin} min` : ''}
          </div>
        ) : null}
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-1.5 text-[10px] font-bold">
        <span className="px-2 py-1 rounded-full bg-white/95 border border-[#E8E8E8] text-[#006B39]">
          ● Store
        </span>
        {hasCustomer && (
          <span className="px-2 py-1 rounded-full bg-white/95 border border-[#E8E8E8] text-[#008749]">
            ● Delivery Pin
          </span>
        )}
        {hasRider && (
          <span className="px-2 py-1 rounded-full bg-white/95 border border-[#E8E8E8] text-[#161616]">
            ● Partner
          </span>
        )}
      </div>
    </div>
  );
}
