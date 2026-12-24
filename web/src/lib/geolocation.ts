export type AccuracyTier = 'high' | 'good' | 'approximate' | 'low';

export interface GpsReading {
  lat: number;
  lng: number;
  accuracy: number;
  tier: AccuracyTier;
  tierLabel: string;
  timestamp: number;
}

export type GeolocationErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT';

export interface GeolocationFailure {
  code: GeolocationErrorCode;
  message: string;
}

export function classifyAccuracy(meters: number): { tier: AccuracyTier; tierLabel: string } {
  if (meters <= 20) {
    return { tier: 'high', tierLabel: 'High accuracy' };
  }
  if (meters <= 50) {
    return { tier: 'good', tierLabel: 'Good accuracy, confirm map pin' };
  }
  if (meters <= 100) {
    return { tier: 'approximate', tierLabel: 'Approximate location, adjustment recommended' };
  }
  return { tier: 'low', tierLabel: 'Low accuracy, request manual pin adjustment' };
}

export interface WatchBestPositionOptions {
  targetAccuracyMeters?: number;
  timeoutMs?: number;
  onUpdate?: (best: GpsReading, readingCount: number) => void;
  onComplete: (best: GpsReading) => void;
  onError: (err: GeolocationFailure) => void;
}

/**
 * Temporarily watches browser geolocation with high accuracy (maximumAge: 0) to collect
 * multiple readings and pick the most accurate fix. Stops immediately when target accuracy
 * is met, timeout expires, or the returned cancel function is invoked (modal close / manual drag).
 */
export function watchBestPosition(options: WatchBestPositionOptions): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    options.onError({
      code: 'UNSUPPORTED',
      message: 'Location services are not supported in this browser. Please search or place the pin manually.',
    });
    return () => {};
  }

  const targetAcc = options.targetAccuracyMeters ?? 18;
  const timeoutMs = options.timeoutMs ?? 20_000;

  let stopped = false;
  let watchId: number | null = null;
  let best: GpsReading | null = null;
  let readingCount = 0;

  const cleanup = () => {
    stopped = true;
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    clearTimeout(timer);
  };

  const finishWithBest = () => {
    if (stopped) return;
    const result = best;
    cleanup();
    if (result) {
      options.onComplete(result);
    } else {
      options.onError({
        code: 'TIMEOUT',
        message: 'Location request timed out. Please search your address or place the pin manually.',
      });
    }
  };

  const timer = setTimeout(finishWithBest, timeoutMs);

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (stopped) return;
      const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : 9999;
      const { tier, tierLabel } = classifyAccuracy(accuracy);
      const reading: GpsReading = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy,
        tier,
        tierLabel,
        timestamp: pos.timestamp || Date.now(),
      };
      readingCount++;

      // Pick the most accurate reading (or fresher one if tied within 2m)
      if (!best || reading.accuracy < best.accuracy || reading.accuracy <= best.accuracy + 2 && reading.timestamp > best.timestamp) {
        best = reading;
        options.onUpdate?.(best, readingCount);
      }

      // Stop early once we have a reliable high-accuracy GPS lock
      if (best.accuracy <= targetAcc) {
        finishWithBest();
      }
    },
    (err) => {
      if (stopped) return;
      if (err.code === err.PERMISSION_DENIED) {
        cleanup();
        options.onError({
          code: 'PERMISSION_DENIED',
          message: 'Location permission was denied. Please enable GPS access or search your address manually.',
        });
        return;
      }
      // If we already captured a reading and later timeout/unavailable hits, return our best reading
      if (best) {
        finishWithBest();
        return;
      }
      cleanup();
      if (err.code === err.POSITION_UNAVAILABLE) {
        options.onError({
          code: 'POSITION_UNAVAILABLE',
          message: 'GPS location is currently unavailable. Please enable location services or move the map pin manually.',
        });
      } else {
        options.onError({
          code: 'TIMEOUT',
          message: 'Could not obtain a GPS fix in time. Please search your address or adjust the map pin manually.',
        });
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: timeoutMs,
    },
  );

  return cleanup;
}
