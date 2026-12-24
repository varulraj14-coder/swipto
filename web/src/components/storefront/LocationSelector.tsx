'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  Home,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { watchBestPosition, type AccuracyTier } from '@/lib/geolocation';
import type { CustomerAddressDto, ServiceabilityResultDto, UserDto } from '@/shared/types';

const LeafletCenterPinMap = dynamic(
  () => import('@/components/location/LeafletCenterPinMap'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-[#F0F4F2] flex items-center justify-center text-[12px] text-[#525252]">
        <Loader2 size={16} className="animate-spin mr-2 text-[#008749]" />
        Loading map…
      </div>
    ),
  },
);

type DropdownView = 'list' | 'map' | 'save';
type LocSource = 'GPS' | 'MAP_PIN' | 'SEARCH' | 'SAVED' | 'MANUAL';

interface ParsedAddress {
  formatted: string;
  houseNumber: string | null;
  street: string | null;
  neighbourhood: string | null;
  locality: string | null;
  area: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
}

interface AutocompleteSuggestion {
  id: string;
  label: string;
  secondary: string;
  lat: number;
  lng: number;
  address: ParsedAddress;
}

const ACCURACY_STYLES: Record<AccuracyTier, string> = {
  high: 'bg-[#EFFAF3] text-[#006B39] border-[#B7E4C7]',
  good: 'bg-[#EFFAF3] text-[#006B39] border-[#D0EBDC]',
  approximate: 'bg-[#FFFBE6] text-[#8A5A00] border-[#FFE58F]',
  low: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
};

function buildLabel(parts: {
  houseNo?: string;
  area?: string;
  city?: string;
  pincode?: string;
  fallback?: string;
}): string {
  const main = [parts.houseNo, parts.area, parts.city]
    .map((v) => (v ?? '').trim())
    .filter(Boolean)
    .join(', ');
  const pin = (parts.pincode ?? '').trim();
  if (main && pin) return `${main} ${pin}`;
  return main || pin || (parts.fallback ?? '').trim();
}

function AddressTypeIcon({ label }: { label: string }) {
  const norm = label.toLowerCase();
  if (norm === 'home') return <Home size={18} className="text-[#008749] shrink-0" strokeWidth={1.8} />;
  if (norm === 'work' || norm === 'office') {
    return <Briefcase size={18} className="text-[#008749] shrink-0" strokeWidth={1.8} />;
  }
  return <MapPin size={18} className="text-[#008749] shrink-0" strokeWidth={1.8} />;
}

export function LocationSelector({
  open,
  onClose,
  anchorRef,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
}) {
  const { user, isAuthenticated, selectedLocation, setSelectedLocation, refreshUser } = useStore();
  const panelRef = useRef<HTMLDivElement | null>(null);

  const [mobileTop, setMobileTop] = useState<number>(72);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [view, setView] = useState<DropdownView>('list');

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Authoritative coordinates — NEVER overwritten by geocoder centroid
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapTarget, setMapTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<LocSource>('MAP_PIN');
  const [gpsAccuracy, setGpsAccuracy] = useState<{
    meters: number;
    tier: AccuracyTier;
    label: string;
  } | null>(null);

  const [locating, setLocating] = useState(false);
  const [detectedLocality, setDetectedLocality] = useState<string | null>(null);
  const [hasPendingGps, setHasPendingGps] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [checkingService, setCheckingService] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Address fields
  const [formattedAddress, setFormattedAddress] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');

  // Save complete address fields
  const [addrLabel, setAddrLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [floor, setFloor] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [landmark, setLandmark] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);

  const [serviceability, setServiceability] = useState<ServiceabilityResultDto | null>(null);

  const cancelGpsRef = useRef<(() => void) | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const userHasAdjustedRef = useRef(false);

  const stopAllPending = useCallback(() => {
    cancelGpsRef.current?.();
    cancelGpsRef.current = null;
    setLocating(false);
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    reverseAbortRef.current?.abort();
    reverseAbortRef.current = null;
  }, []);

  // Measure header bottom on mobile so dropdown sits cleanly below header (never covers it)
  useEffect(() => {
    if (!open) return;
    const updateMobilePos = () => {
      setIsMobile(window.innerWidth < 640);
      const headerEl = anchorRef?.current?.closest('header');
      if (headerEl) {
        const rect = headerEl.getBoundingClientRect();
        setMobileTop(Math.max(56, Math.round(rect.bottom + 6)));
      }
    };
    updateMobilePos();
    window.addEventListener('resize', updateMobilePos);
    return () => window.removeEventListener('resize', updateMobilePos);
  }, [open, anchorRef]);

  // Close on Escape and click-outside (ignoring trigger button so clicking it toggles)
  useEffect(() => {
    if (!open) {
      stopAllPending();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, onClose, anchorRef, stopAllPending]);

  // Reset transient state when dropdown opens
  useEffect(() => {
    if (!open) return;
    userHasAdjustedRef.current = false;
    setView('list');
    setSearchQuery('');
    setSuggestions([]);
    setLocationError(null);
    setSearchError(null);
    setHasPendingGps(false);
    setServiceability(null);
    setReceiverName(user?.name || '');
    setReceiverPhone(user?.phone?.replace(/^\+91/, '') || '');

    if (
      selectedLocation &&
      typeof selectedLocation.lat === 'number' &&
      typeof selectedLocation.lng === 'number'
    ) {
      const c = { lat: selectedLocation.lat, lng: selectedLocation.lng };
      setPinCoords(c);
      setMapTarget(c);
      setArea(selectedLocation.area ?? '');
      setCity(selectedLocation.city ?? '');
      setStateName(selectedLocation.state ?? '');
      setPincode(selectedLocation.pincode ?? '');
      setFormattedAddress(selectedLocation.label ?? '');
      setDetectedLocality(
        selectedLocation.locationSource === 'GPS' ? (selectedLocation.area || selectedLocation.city || null) : null,
      );
      setHouseNo(selectedLocation.houseNo ?? '');
      setFloor(selectedLocation.floor ?? '');
      setLandmark(selectedLocation.landmark ?? '');
      setLocationSource(selectedLocation.locationSource ?? 'MAP_PIN');
    } else {
      setPinCoords(null);
      setMapTarget(null);
      setArea('');
      setCity('');
      setStateName('');
      setPincode('');
      setFormattedAddress('');
      setDetectedLocality(null);
      setHouseNo('');
      setFloor('');
      setLandmark('');
    }
  }, [open, selectedLocation, user?.name, user?.phone]);

  const checkServiceability = useCallback(
    async (input: { pincode?: string; lat?: number; lng?: number }) => {
      setCheckingService(true);
      try {
        const res = await customerApi.post<{
          success: true;
          result: ServiceabilityResultDto;
        }>('/checkout/serviceability-check', input);
        setServiceability(res.result);
        return res.result;
      } catch {
        setServiceability(null);
        return null;
      } finally {
        setCheckingService(false);
      }
    },
    [],
  );

  // Reverse geocode exact coordinates (NEVER replaces pinCoords!)
  const reverseGeocodeCoords = useCallback(
    async (lat: number, lng: number, isFromGps = false) => {
      reverseAbortRef.current?.abort();
      const ctrl = new AbortController();
      reverseAbortRef.current = ctrl;
      setReversing(true);
      setLocationError(null);

      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
        const res = await fetch(
          `${apiBase}/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
          { signal: ctrl.signal },
        );
        const body = (await res.json().catch(() => ({}))) as {
          message?: string;
          address?: ParsedAddress;
        };
        if (ctrl.signal.aborted) return;

        if (!res.ok) {
          setLocationError(
            res.status === 429
              ? 'Geoapify quota exceeded. Enter address manually or adjust pin.'
              : body.message || 'Could not look up street address for these coordinates.',
          );
          await checkServiceability({ lat, lng, pincode: pincode.length === 6 ? pincode : undefined });
          return;
        }

        const addr = body.address;
        if (addr) {
          const detArea = addr.area || addr.neighbourhood || addr.locality || addr.street || '';
          const detStreet = addr.street || addr.neighbourhood || detArea;
          const detCity = addr.city || '';
          const detState = addr.state || '';
          const detPin = addr.pincode || '';
          setFormattedAddress(addr.formatted || '');
          setStreet(detStreet);
          setArea(detArea);
          setCity(detCity);
          setStateName(detState);
          setPincode(detPin);
          if (isFromGps && (detArea || detCity)) {
            setDetectedLocality(detArea || detCity);
          }
          if (addr.houseNumber && !houseNo) setHouseNo(addr.houseNumber);
          await checkServiceability({
            lat,
            lng,
            pincode: detPin.length === 6 ? detPin : undefined,
          });
        } else {
          await checkServiceability({ lat, lng });
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setLocationError('Address lookup unavailable right now. You can adjust on the map or enter manually.');
        await checkServiceability({ lat, lng });
      } finally {
        if (reverseAbortRef.current === ctrl) setReversing(false);
      }
    },
    [checkServiceability, houseNo, pincode],
  );

  // Debounced Geoapify autocomplete (500ms, min 3 chars, AbortController)
  useEffect(() => {
    if (!open) return;
    const q = searchQuery.trim();
    searchAbortRef.current?.abort();
    setSearchError(null);

    if (q.length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      const ctrl = new AbortController();
      searchAbortRef.current = ctrl;
      setSearching(true);
      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
        const params = new URLSearchParams({ q, limit: '5' });
        if (pinCoords) {
          params.set('lat', String(pinCoords.lat));
          params.set('lng', String(pinCoords.lng));
        }
        const res = await fetch(`${apiBase}/location/autocomplete?${params.toString()}`, {
          signal: ctrl.signal,
        });
        const body = (await res.json().catch(() => ({}))) as {
          message?: string;
          suggestions?: AutocompleteSuggestion[];
        };
        if (ctrl.signal.aborted) return;

        if (!res.ok) {
          setSuggestions([]);
          setSearchError(
            res.status === 429
              ? 'Search quota exceeded temporarily.'
              : body.message || 'Address search unavailable.',
          );
          return;
        }
        setSuggestions(body.suggestions ?? []);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setSearchError('Could not reach address search.');
      } finally {
        if (searchAbortRef.current === ctrl) setSearching(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [open, searchQuery, pinCoords]);

  const handleUseCurrentLocation = useCallback(() => {
    cancelGpsRef.current?.();
    setLocationError(null);
    setLocating(true);
    setHasPendingGps(true);
    userHasAdjustedRef.current = false;

    cancelGpsRef.current = watchBestPosition({
      targetAccuracyMeters: 18,
      timeoutMs: 20_000,
      onUpdate: (best) => {
        if (userHasAdjustedRef.current) return;
        setGpsAccuracy({ meters: best.accuracy, tier: best.tier, label: best.tierLabel });
        setLocationSource('GPS');
        setPinCoords({ lat: best.lat, lng: best.lng });
        setMapTarget({ lat: best.lat, lng: best.lng });
      },
      onComplete: (best) => {
        cancelGpsRef.current = null;
        setLocating(false);
        if (userHasAdjustedRef.current) return;
        setGpsAccuracy({ meters: best.accuracy, tier: best.tier, label: best.tierLabel });
        setLocationSource('GPS');
        setPinCoords({ lat: best.lat, lng: best.lng });
        setMapTarget({ lat: best.lat, lng: best.lng });
        void reverseGeocodeCoords(best.lat, best.lng, true);
      },
      onError: (err) => {
        cancelGpsRef.current = null;
        setLocating(false);
        setHasPendingGps(false);
        setLocationError(err.message);
      },
    });
  }, [reverseGeocodeCoords]);

  const handleUserMoveStart = useCallback(() => {
    userHasAdjustedRef.current = true;
    setLocationSource('MAP_PIN');
    if (cancelGpsRef.current) {
      cancelGpsRef.current();
      cancelGpsRef.current = null;
      setLocating(false);
    }
  }, []);

  const handleMapMoveEnd = useCallback(
    (lat: number, lng: number) => {
      setPinCoords({ lat, lng });
      setLocationSource('MAP_PIN');
      setGpsAccuracy(null);
      void reverseGeocodeCoords(lat, lng, false);
    },
    [reverseGeocodeCoords],
  );

  const handlePickSuggestion = useCallback(
    async (s: AutocompleteSuggestion) => {
      handleUserMoveStart();
      setSuggestions([]);
      setSearchQuery('');
      setLocationError(null);
      setGpsAccuracy(null);
      setLocationSource('SEARCH');
      setHasPendingGps(true);

      const detArea = s.address.area || s.address.neighbourhood || s.address.locality || s.address.street || '';
      setPinCoords({ lat: s.lat, lng: s.lng });
      setMapTarget({ lat: s.lat, lng: s.lng });
      setFormattedAddress(s.address.formatted || s.label);
      setStreet(s.address.street || detArea);
      setArea(detArea);
      setCity(s.address.city || '');
      setStateName(s.address.state || '');
      setPincode(s.address.pincode || '');

      await checkServiceability({
        lat: s.lat,
        lng: s.lng,
        pincode: s.address.pincode?.length === 6 ? s.address.pincode : undefined,
      });
    },
    [checkServiceability, handleUserMoveStart],
  );

  const confirmCurrentPin = async () => {
    setLocationError(null);
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    if (!pinCoords && !area.trim() && cleanPin.length !== 6) {
      setLocationError('Please select or detect a delivery location first.');
      return;
    }

    const svc = await checkServiceability({
      lat: pinCoords?.lat,
      lng: pinCoords?.lng,
      pincode: cleanPin.length === 6 ? cleanPin : undefined,
    });
    if (svc && !svc.serviceable) {
      setLocationError(
        svc.reason || "Sorry, we don't deliver to this location yet. Please select another delivery location.",
      );
      return;
    }

    const label = buildLabel({
      houseNo,
      area,
      city,
      pincode: cleanPin,
      fallback: formattedAddress || (pinCoords ? `${pinCoords.lat.toFixed(5)}, ${pinCoords.lng.toFixed(5)}` : ''),
    });

    setSelectedLocation({
      label,
      houseNo: houseNo.trim() || undefined,
      floor: floor.trim() || undefined,
      landmark: landmark.trim() || undefined,
      area: area.trim() || undefined,
      city: city.trim() || undefined,
      state: stateName.trim() || undefined,
      pincode: cleanPin || undefined,
      lat: pinCoords?.lat,
      lng: pinCoords?.lng,
      locationAccuracy: gpsAccuracy?.meters ?? null,
      locationSource,
      confirmedAt: new Date().toISOString(),
      serviceable: svc?.serviceable ?? true,
      estimatedMinutes: svc?.estimatedMinutes ?? null,
      deliveryFeePaise: svc?.deliveryFeePaise ?? null,
      distanceKm: svc?.distanceKm ?? null,
      zoneName: svc?.zoneName ?? null,
    });
    setHasPendingGps(false);
    onClose();
    toast.success('Delivery location updated');
  };

  const handleSelectSaved = async (addr: CustomerAddressDto) => {
    setLocationError(null);
    const svc = await checkServiceability({
      pincode: addr.pincode,
      lat: addr.lat ?? undefined,
      lng: addr.lng ?? undefined,
    });
    if (svc && !svc.serviceable) {
      setLocationError(
        svc.reason || "Sorry, we don't deliver to this location yet. Please select another delivery location.",
      );
      return;
    }
    setSelectedLocation({
      label: buildLabel({
        houseNo: addr.houseNo ?? undefined,
        area: addr.area || addr.street,
        city: addr.city,
        pincode: addr.pincode,
      }),
      houseNo: addr.houseNo ?? undefined,
      floor: addr.floor ?? undefined,
      landmark: addr.landmark ?? undefined,
      area: addr.area || addr.street,
      city: addr.city,
      state: addr.state ?? undefined,
      pincode: addr.pincode,
      lat: addr.lat ?? undefined,
      lng: addr.lng ?? undefined,
      locationAccuracy: addr.locationAccuracy ?? null,
      locationSource: 'SAVED',
      confirmedAt: new Date().toISOString(),
      serviceable: svc?.serviceable ?? true,
      estimatedMinutes: svc?.estimatedMinutes ?? null,
      deliveryFeePaise: svc?.deliveryFeePaise ?? null,
      distanceKm: svc?.distanceKm ?? null,
      zoneName: svc?.zoneName ?? null,
    });
    onClose();
    toast.success('Delivery location updated');
  };

  const handleSaveCompleteAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocationError(null);
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    if (!street.trim() && !area.trim()) {
      setLocationError('Please enter your street or area name.');
      return;
    }
    if (!city.trim()) {
      setLocationError('Please enter your city.');
      return;
    }
    if (cleanPin.length !== 6) {
      setLocationError('Please enter a valid 6-digit PIN code.');
      return;
    }

    setSavingAddr(true);
    try {
      const confirmedAt = new Date().toISOString();
      await customerApi.post<{ success: true; user: UserDto }>('/users/addresses', {
        label: addrLabel,
        recipientName: receiverName.trim() || null,
        phone: receiverPhone.trim() || null,
        houseNo: houseNo.trim() || null,
        floor: floor.trim() || null,
        buildingName: buildingName.trim() || null,
        street: street.trim() || area.trim(),
        area: area.trim() || null,
        landmark: landmark.trim() || null,
        city: city.trim(),
        state: stateName.trim() || null,
        pincode: cleanPin,
        formattedAddress: formattedAddress.trim() || null,
        lat: pinCoords?.lat ?? null,
        lng: pinCoords?.lng ?? null,
        locationAccuracy: gpsAccuracy?.meters ?? null,
        locationSource,
        confirmedAt,
        isDefault: makeDefault || (user?.addresses?.length ?? 0) === 0,
      });
      await refreshUser();

      setSelectedLocation({
        label: buildLabel({ houseNo, area: area || street, city, pincode: cleanPin }),
        houseNo: houseNo.trim() || undefined,
        floor: floor.trim() || undefined,
        landmark: landmark.trim() || undefined,
        area: area.trim() || street.trim() || undefined,
        city: city.trim(),
        state: stateName.trim() || undefined,
        pincode: cleanPin,
        lat: pinCoords?.lat,
        lng: pinCoords?.lng,
        locationAccuracy: gpsAccuracy?.meters ?? null,
        locationSource,
        confirmedAt,
        serviceable: serviceability?.serviceable ?? true,
        estimatedMinutes: serviceability?.estimatedMinutes ?? null,
        deliveryFeePaise: serviceability?.deliveryFeePaise ?? null,
        distanceKm: serviceability?.distanceKm ?? null,
        zoneName: serviceability?.zoneName ?? null,
      });
      onClose();
      toast.success('Address saved & selected');
    } catch (err) {
      setLocationError((err as Error).message || 'Could not save delivery address.');
    } finally {
      setSavingAddr(false);
    }
  };

  if (!open) return null;

  const savedAddresses = isAuthenticated ? (user?.addresses ?? []) : [];
  const isAddressSelected = (addr: CustomerAddressDto) => {
    if (!selectedLocation) return false;
    if (
      selectedLocation.lat != null &&
      selectedLocation.lng != null &&
      addr.lat != null &&
      addr.lng != null
    ) {
      return (
        Math.abs(selectedLocation.lat - addr.lat) < 0.0001 &&
        Math.abs(selectedLocation.lng - addr.lng) < 0.0001 &&
        selectedLocation.pincode === addr.pincode
      );
    }
    return selectedLocation.pincode === addr.pincode && selectedLocation.city === addr.city;
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Select Delivery Location"
      style={isMobile ? { top: `${mobileTop}px` } : undefined}
      className={[
        // Mobile: anchored right below header, full width with 12px side margins, NO dark overlay
        'fixed left-3 right-3 z-50',
        // Desktop: anchored directly below the header location selector (~360px wide, expands nicely for map view)
        view === 'list'
          ? 'sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-[360px]'
          : 'sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-[440px]',
        'bg-white rounded-[14px] border border-[#E8E8E8] shadow-[0_12px_36px_rgba(22,22,22,0.14)]',
        'p-4 flex flex-col gap-3 max-h-[480px] overflow-y-auto',
        'transition-all duration-150 ease-out origin-top',
      ].join(' ')}
    >
      {/* TOP SECTION */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {view !== 'list' && (
            <button
              type="button"
              onClick={() => setView(view === 'save' ? 'map' : 'list')}
              className="w-7 h-7 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <h2 className="text-[15px] font-bold text-[#161616] truncate">
            {view === 'map'
              ? 'Adjust Delivery Pin'
              : view === 'save'
                ? 'Save New Address'
                : 'Select Delivery Location'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full hover:bg-[#F7F8FA] text-[#525252] flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Close location dropdown"
        >
          <X size={17} />
        </button>
      </div>

      {/* VIEW 1: COMPACT DROPDOWN LIST */}
      {view === 'list' && (
        <>
          {/* Current Location Button */}
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-[#EFFAF3] hover:bg-[#E2F5EA] text-[#006B39] text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-70 shrink-0"
          >
            {locating ? (
              <Loader2 size={17} className="animate-spin shrink-0" />
            ) : (
              <LocateFixed size={17} className="shrink-0" />
            )}
            <span className="truncate">
              {locating
                ? 'Detecting your location...'
                : detectedLocality
                  ? `Use Current Location (${detectedLocality})`
                  : 'Use Current Location'}
            </span>
          </button>

          {/* Compact Search Input */}
          <div className="relative shrink-0">
            <div className="h-[40px] flex items-center gap-2 px-3 rounded-[10px] border border-[#E8E8E8] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/15 transition-colors">
              <Search size={15} className="text-[#737373] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area, street or PIN code"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none"
              />
              {searching && <Loader2 size={14} className="animate-spin text-[#008749] shrink-0" />}
              {searchQuery && !searching && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSuggestions([]);
                  }}
                  aria-label="Clear search"
                  className="text-[#737373] hover:text-[#161616] cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {searchError && (
            <p className="text-[11px] text-[#B91C1C] flex items-center gap-1.5 -mt-1">
              <AlertCircle size={13} className="shrink-0" />
              <span>{searchError}</span>
            </p>
          )}

          {/* Inline Autocomplete Suggestions */}
          {suggestions.length > 0 && (
            <div className="flex flex-col border border-[#E8E8E8] rounded-[12px] overflow-hidden divide-y divide-[#F0F0F0] shrink-0">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handlePickSuggestion(s)}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#EFFAF3] flex items-start gap-2.5 cursor-pointer transition-colors"
                >
                  <MapPin size={15} className="text-[#008749] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#161616] truncate">{s.label}</p>
                    {s.secondary && (
                      <p className="text-[11px] text-[#737373] truncate">{s.secondary}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Error Banner */}
          {locationError && (
            <div className="flex items-start gap-2 p-2.5 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12px]">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{locationError}</span>
            </div>
          )}

          {/* Detected GPS / Searched Location Confirmation Card */}
          {hasPendingGps && pinCoords && (
            <div className="p-3 rounded-[12px] border border-[#008749]/40 bg-[#EFFAF3]/50 flex flex-col gap-2 shrink-0">
              <div className="flex items-start gap-2">
                <MapPin size={16} className="text-[#008749] mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-[#161616] truncate">
                    {reversing
                      ? 'Detecting address...'
                      : area || city || 'Detected Location'}
                  </p>
                  <p className="text-[11px] text-[#525252] truncate">
                    {formattedAddress || `${pinCoords.lat.toFixed(5)}, ${pinCoords.lng.toFixed(5)}`}
                  </p>
                  {gpsAccuracy && (
                    <span
                      className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${ACCURACY_STYLES[gpsAccuracy.tier]}`}
                    >
                      ±{gpsAccuracy.meters}m — {gpsAccuracy.label}
                    </span>
                  )}
                  {serviceability && (
                    <p
                      className={`mt-1 text-[11px] font-semibold flex items-center gap-1 ${
                        serviceability.serviceable ? 'text-[#006B39]' : 'text-[#DC2626]'
                      }`}
                    >
                      {serviceability.serviceable ? (
                        <CheckCircle2 size={12} />
                      ) : (
                        <AlertCircle size={12} />
                      )}
                      <span>
                        {serviceability.serviceable
                          ? `Serviceable${serviceability.estimatedMinutes ? ` • ${serviceability.estimatedMinutes} mins` : ''}${typeof serviceability.deliveryFeePaise === 'number' ? (serviceability.deliveryFeePaise === 0 ? ' • Free' : ` • ₹${Math.round(serviceability.deliveryFeePaise / 100)}`) : ''}`
                          : serviceability.reason || 'Not serviceable yet'}
                      </span>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void confirmCurrentPin()}
                  disabled={checkingService || (serviceability !== null && !serviceability.serviceable)}
                  className="flex-1 py-2 rounded-[10px] bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] text-white text-[12px] font-bold cursor-pointer transition-colors"
                >
                  {checkingService ? 'Checking…' : 'Confirm Location'}
                </button>
                <button
                  type="button"
                  onClick={() => setView('map')}
                  className="px-3 py-2 rounded-[10px] bg-white border border-[#008749]/40 text-[#006B39] hover:bg-[#EFFAF3] text-[12px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Adjust Location
                </button>
              </div>
            </div>
          )}

          {/* Saved Addresses Section */}
          <div className="flex flex-col gap-2 pt-0.5">
            <p className="text-[12px] text-[#737373] font-medium">Saved Addresses</p>
            {savedAddresses.length > 0 ? (
              <div className="flex flex-col gap-2">
                {savedAddresses.map((addr) => {
                  const active = isAddressSelected(addr);
                  const subtitle = [
                    addr.houseNo,
                    addr.floor,
                    addr.buildingName,
                    addr.street,
                    addr.area,
                    addr.city,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => void handleSelectSaved(addr)}
                      className={`w-full text-left p-3 rounded-[12px] border flex items-start gap-2.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#008749] bg-[#EFFAF3]'
                          : 'border-[#E8E8E8] bg-white hover:border-[#008749]/60'
                      }`}
                    >
                      <div className="mt-0.5">
                        <AddressTypeIcon label={addr.label} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold text-[#161616] truncate">
                          {addr.label} • {addr.area || addr.city}
                        </p>
                        <p className="text-[12px] text-[#737373] truncate mt-0.5">
                          {subtitle} {addr.pincode}
                        </p>
                      </div>
                      {active && (
                        <Check size={16} className="text-[#008749] mt-0.5 shrink-0" strokeWidth={2.5} />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-[#737373] py-1">
                {isAuthenticated
                  ? 'No saved addresses yet.'
                  : 'Log in to view your saved delivery addresses.'}
              </p>
            )}
          </div>

          {/* Bottom Section */}
          <div className="pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLocationError(null);
                setView('map');
              }}
              className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#006B39] hover:text-[#008749] cursor-pointer"
            >
              <Plus size={16} strokeWidth={2.4} />
              <span>Add New Address</span>
            </button>
            {isAuthenticated && (
              <Link
                href="/account/addresses"
                onClick={onClose}
                className="text-[11px] font-semibold text-[#737373] hover:text-[#161616]"
              >
                Manage
              </Link>
            )}
          </div>
        </>
      )}

      {/* VIEW 2: EXPANDED MAP SELECTION (only opened intentionally via Adjust Location or Add New Address) */}
      {view === 'map' && (
        <div className="flex flex-col gap-2.5">
          <div className="h-[240px] w-full rounded-[12px] overflow-hidden border border-[#E8E8E8]">
            <LeafletCenterPinMap
              center={mapTarget}
              accuracyMeters={gpsAccuracy?.meters ?? null}
              onUserMoveStart={handleUserMoveStart}
              onMoveEnd={handleMapMoveEnd}
              onLocateClick={handleUseCurrentLocation}
              locating={locating}
            />
          </div>

          {locationError && (
            <div className="flex items-start gap-2 p-2 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px]">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{locationError}</span>
            </div>
          )}

          <div className="flex items-start gap-2">
            <MapPin size={16} className="text-[#008749] mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-[#161616] truncate">
                {reversing ? 'Finding address…' : area || city || 'Move map to pick pin'}
              </p>
              <p className="text-[11px] text-[#737373] truncate">
                {formattedAddress ||
                  (pinCoords
                    ? `${pinCoords.lat.toFixed(6)}, ${pinCoords.lng.toFixed(6)}`
                    : 'Drag the map pin to your exact gate or entrance.')}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void confirmCurrentPin()}
              disabled={
                checkingService ||
                (!pinCoords && !area.trim() && pincode.replace(/\D/g, '').length !== 6) ||
                (serviceability !== null && !serviceability.serviceable)
              }
              className="flex-1 py-2.5 rounded-[10px] bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] text-white text-[13px] font-bold cursor-pointer"
            >
              {checkingService ? 'Checking…' : 'Confirm Location'}
            </button>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setView('save')}
                disabled={!pinCoords && !area.trim()}
                className="px-3 py-2.5 rounded-[10px] border border-[#008749] text-[#006B39] hover:bg-[#EFFAF3] text-[12px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Save Details
              </button>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: SAVE COMPLETE ADDRESS FORM */}
      {view === 'save' && (
        <form onSubmit={handleSaveCompleteAddress} className="flex flex-col gap-2.5">
          {locationError && (
            <div className="flex items-start gap-2 p-2 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px]">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{locationError}</span>
            </div>
          )}

          <div className="flex gap-1.5">
            {(['Home', 'Work', 'Other'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAddrLabel(t)}
                className={`px-3.5 py-1 rounded-full text-[12px] font-bold border cursor-pointer ${
                  addrLabel === t
                    ? 'bg-[#008749] border-[#008749] text-white'
                    : 'bg-white border-[#E8E8E8] text-[#525252] hover:border-[#008749]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={houseNo}
              onChange={(e) => setHouseNo(e.target.value)}
              placeholder="House / Flat No."
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              placeholder="Floor (optional)"
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              value={buildingName}
              onChange={(e) => setBuildingName(e.target.value)}
              placeholder="Apartment / Building"
              className="col-span-2 px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              required
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="Street *"
              className="col-span-2 px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area / Locality"
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="Landmark"
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City *"
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="PIN code *"
              className="px-2.5 py-2 text-[12px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:border-[#008749] outline-none tabular-nums"
            />
          </div>

          <label className="flex items-center gap-2 text-[11px] text-[#525252] cursor-pointer">
            <input
              type="checkbox"
              checked={makeDefault}
              onChange={(e) => setMakeDefault(e.target.checked)}
              className="accent-[#008749]"
            />
            <span>Set as default address</span>
          </label>

          <button
            type="submit"
            disabled={savingAddr}
            className="w-full py-2.5 rounded-[10px] bg-[#008749] hover:bg-[#006B39] disabled:opacity-60 text-white text-[13px] font-bold cursor-pointer"
          >
            {savingAddr ? 'Saving…' : 'Save & Use Address'}
          </button>
        </form>
      )}
    </div>
  );
}
