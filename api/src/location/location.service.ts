import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EnvService } from '../config/env.module';
import type {
  AutocompleteQuery,
  AutocompleteSuggestion,
  GeocodingProvider,
  ParsedAddressFields,
  ReverseGeocodeResult,
  RouteQuery,
  RouteResult,
} from './location.types';

const CACHE_MAX_ENTRIES = 600;
const AUTOCOMPLETE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const GEOCODE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const REVERSE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const ROUTE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

function cleanStr(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const t = val.trim();
  return t.length > 0 ? t : null;
}

function extractIndianPincode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = raw.match(/\b(\d{6})\b/);
  return match ? match[1] : null;
}

/**
 * Geoapify single external mapping provider (server-side API key, India-restricted).
 * Supports Map Tiles (via client restricted key), Address Autocomplete, Geocoding,
 * Reverse Geocoding, and Road Routing.
 */
export class GeoapifyGeocodingProvider implements GeocodingProvider {
  readonly name = 'geoapify';

  constructor(private readonly apiKey: string) {}

  get isConfigured(): boolean {
    return this.apiKey.trim().length > 0;
  }

  private mapProperties(props: Record<string, unknown>): ParsedAddressFields {
    const houseNumber = cleanStr(props.housenumber);
    const street = cleanStr(props.street);
    const neighbourhood = cleanStr(props.neighbourhood) ?? cleanStr(props.quarter);
    const locality = cleanStr(props.suburb) ?? cleanStr(props.district);
    const area =
      cleanStr(props.suburb) ??
      cleanStr(props.neighbourhood) ??
      cleanStr(props.quarter) ??
      street;
    const city =
      cleanStr(props.city) ??
      cleanStr(props.town) ??
      cleanStr(props.village) ??
      cleanStr(props.county);
    const district = cleanStr(props.county) ?? cleanStr(props.state_district);
    const state = cleanStr(props.state);
    const pincode = extractIndianPincode(props.postcode);
    const country = cleanStr(props.country);

    const formatted =
      cleanStr(props.formatted) ??
      [houseNumber, street, area, city, state, pincode].filter(Boolean).join(', ');

    return {
      formatted,
      houseNumber,
      street,
      neighbourhood,
      locality,
      area,
      city,
      district,
      state,
      pincode,
      country,
    };
  }

  private parseFeatures(data: {
    features?: Array<{
      properties?: Record<string, unknown>;
      geometry?: { coordinates?: [number, number] };
    }>;
  }): AutocompleteSuggestion[] {
    const features = Array.isArray(data.features) ? data.features : [];
    const results: AutocompleteSuggestion[] = [];

    for (const f of features) {
      const props = f.properties ?? {};
      // GeoJSON coordinates are [lon, lat] — assign explicitly in correct order!
      const coords = f.geometry?.coordinates;
      const lng = typeof coords?.[0] === 'number' ? coords[0] : Number(props.lon);
      const lat = typeof coords?.[1] === 'number' ? coords[1] : Number(props.lat);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const address = this.mapProperties(props);
      const primary =
        cleanStr(props.address_line1) ??
        cleanStr(props.name) ??
        address.street ??
        address.area ??
        address.city ??
        address.formatted;
      const secondary =
        cleanStr(props.address_line2) ??
        [address.area, address.city, address.state, address.pincode]
          .filter(Boolean)
          .join(', ');

      results.push({
        id: cleanStr(props.place_id) ?? `${lat.toFixed(6)},${lng.toFixed(6)}`,
        label: primary || address.formatted,
        secondary: secondary || '',
        lat,
        lng,
        address,
      });
    }
    return results;
  }

  private async runSearch(
    endpoint: 'autocomplete' | 'search',
    input: AutocompleteQuery,
  ): Promise<AutocompleteSuggestion[]> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Geoapify API key is not configured on the backend. Set GEOAPIFY_API_KEY in api/.env or drag the map pin manually.',
      );
    }

    const params = new URLSearchParams({
      text: input.query,
      filter: 'countrycode:in',
      limit: String(Math.min(8, Math.max(1, input.limit ?? 6))),
      lang: 'en',
      apiKey: this.apiKey,
    });

    if (
      typeof input.lat === 'number' &&
      Number.isFinite(input.lat) &&
      typeof input.lng === 'number' &&
      Number.isFinite(input.lng)
    ) {
      // Geoapify bias expects lon,lat ordering!
      params.set('bias', `proximity:${input.lng},${input.lat}`);
    }

    const res = await fetch(
      `https://api.geoapify.com/v1/geocode/${endpoint}?${params.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (res.status === 429) {
      throw new HttpException(
        'Address search quota temporarily exceeded. Please adjust the pin directly on the map.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!res.ok) {
      throw new ServiceUnavailableException(
        'Address search service is temporarily unavailable. Please try again or move the map pin manually.',
      );
    }

    const data = (await res.json()) as {
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: { coordinates?: [number, number] };
      }>;
    };
    return this.parseFeatures(data);
  }

  autocomplete(input: AutocompleteQuery): Promise<AutocompleteSuggestion[]> {
    return this.runSearch('autocomplete', input);
  }

  geocode(input: AutocompleteQuery): Promise<AutocompleteSuggestion[]> {
    return this.runSearch('search', input);
  }

  async reverse(lat: number, lng: number): Promise<ParsedAddressFields> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Reverse geocoding is not configured yet. Set GEOAPIFY_API_KEY in api/.env or enter your address details manually.',
      );
    }

    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      lang: 'en',
      apiKey: this.apiKey,
    });

    const res = await fetch(
      `https://api.geoapify.com/v1/geocode/reverse?${params.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (res.status === 429) {
      throw new HttpException(
        'Geocoding quota temporarily exceeded. Your exact map pin is preserved — please enter your address manually.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!res.ok) {
      throw new ServiceUnavailableException(
        'Could not look up street address for this pin. Your exact map pin is preserved — please enter address details manually.',
      );
    }

    const data = (await res.json()) as {
      features?: Array<{ properties?: Record<string, unknown> }>;
    };
    const props = data.features?.[0]?.properties ?? {};
    return this.mapProperties(props);
  }

  async route(input: RouteQuery): Promise<{
    geometry: Array<[number, number]>;
    distanceMeters: number;
    durationSeconds: number;
  }> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Road routing is not configured yet. Set GEOAPIFY_API_KEY in api/.env.',
      );
    }

    const mode = input.mode ?? 'motorcycle';
    // Geoapify Routing API expects waypoints as lat,lon|lat,lon!
    const params = new URLSearchParams({
      waypoints: `${input.fromLat},${input.fromLng}|${input.toLat},${input.toLng}`,
      mode,
      apiKey: this.apiKey,
    });

    const res = await fetch(
      `https://api.geoapify.com/v1/routing?${params.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (res.status === 429) {
      throw new HttpException(
        'Routing API quota temporarily exceeded.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!res.ok) {
      throw new ServiceUnavailableException('Unable to calculate road route right now.');
    }

    const data = (await res.json()) as {
      features?: Array<{
        properties?: { distance?: number; time?: number };
        geometry?: {
          type?: string;
          coordinates?: number[][][] | number[][];
        };
      }>;
    };

    const feature = data.features?.[0];
    if (!feature?.geometry?.coordinates) {
      throw new ServiceUnavailableException('No road route found between these coordinates.');
    }

    // Geoapify returns MultiLineString [[[lng, lat], ...]] or LineString [[lng, lat], ...]
    const latLngs: Array<[number, number]> = [];
    if (feature.geometry.type === 'MultiLineString') {
      for (const seg of feature.geometry.coordinates as number[][][]) {
        for (const pair of seg) {
          if (pair.length >= 2) latLngs.push([pair[1], pair[0]]);
        }
      }
    } else {
      for (const pair of feature.geometry.coordinates as number[][]) {
        if (pair.length >= 2) latLngs.push([pair[1], pair[0]]);
      }
    }

    return {
      geometry: latLngs,
      distanceMeters: Math.round(Number(feature.properties?.distance ?? 0)),
      durationSeconds: Math.round(Number(feature.properties?.time ?? 0)),
    };
  }
}

@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);
  private readonly autocompleteCache = new TtlCache<AutocompleteSuggestion[]>();
  private readonly geocodeCache = new TtlCache<AutocompleteSuggestion[]>();
  private readonly reverseCache = new TtlCache<ParsedAddressFields>();
  private readonly routeCache = new TtlCache<{
    geometry: Array<[number, number]>;
    distanceMeters: number;
    durationSeconds: number;
  }>();

  private readonly usage = {
    autocompleteCalls: 0,
    geocodeCalls: 0,
    reverseCalls: 0,
    routeCalls: 0,
    cacheHits: 0,
    errors: 0,
    rateLimited: 0,
  };

  constructor(private readonly env: EnvService) {}

  private getProvider(): GeocodingProvider | null {
    const providerName = (this.env.get('GEOCODING_PROVIDER') || 'geoapify').toLowerCase();
    if (providerName === 'none') return null;
    return new GeoapifyGeocodingProvider(this.env.get('GEOAPIFY_API_KEY') || '');
  }

  getPublicConfig() {
    const provider = this.getProvider();
    return {
      provider: provider?.name ?? 'none',
      geocodingConfigured: Boolean(provider?.isConfigured),
      routingConfigured: Boolean(provider?.isConfigured),
      country: 'IN',
      attribution: 'Powered by Geoapify | © OpenStreetMap contributors',
    };
  }

  getUsageStats() {
    return { ...this.usage };
  }

  async autocomplete(input: AutocompleteQuery): Promise<{
    suggestions: AutocompleteSuggestion[];
    provider: string;
    cached: boolean;
  }> {
    const q = input.query.trim();
    if (q.length < 3) {
      return { suggestions: [], provider: this.getProvider()?.name ?? 'none', cached: true };
    }

    const provider = this.getProvider();
    if (!provider || !provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Address autocomplete is not configured. Set GEOAPIFY_API_KEY in api/.env or drag the map pin manually.',
      );
    }

    const latBucket =
      typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat.toFixed(2) : '';
    const lngBucket =
      typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng.toFixed(2) : '';
    const cacheKey = `${provider.name}:ac:${q.toLowerCase()}:${latBucket}:${lngBucket}`;
    const hit = this.autocompleteCache.get(cacheKey);
    if (hit) {
      this.usage.cacheHits++;
      return { suggestions: hit, provider: provider.name, cached: true };
    }

    this.usage.autocompleteCalls++;
    try {
      const suggestions = await provider.autocomplete({
        query: q,
        lat: input.lat,
        lng: input.lng,
        limit: input.limit,
      });
      this.autocompleteCache.set(cacheKey, suggestions, AUTOCOMPLETE_TTL_MS);
      return { suggestions, provider: provider.name, cached: false };
    } catch (err) {
      this.usage.errors++;
      if ((err as HttpException)?.getStatus?.() === HttpStatus.TOO_MANY_REQUESTS) {
        this.usage.rateLimited++;
      }
      this.logger.warn(
        `[${provider.name}] autocomplete failed for query len=${q.length}: ${(err as Error)?.name || 'Error'}`,
      );
      throw err;
    }
  }

  async geocode(input: AutocompleteQuery): Promise<{
    suggestions: AutocompleteSuggestion[];
    provider: string;
    cached: boolean;
  }> {
    const q = input.query.trim();
    if (q.length < 3) {
      return { suggestions: [], provider: this.getProvider()?.name ?? 'none', cached: true };
    }

    const provider = this.getProvider();
    if (!provider || !provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Geocoding is not configured. Set GEOAPIFY_API_KEY in api/.env.',
      );
    }

    const cacheKey = `${provider.name}:geo:${q.toLowerCase()}`;
    const hit = this.geocodeCache.get(cacheKey);
    if (hit) {
      this.usage.cacheHits++;
      return { suggestions: hit, provider: provider.name, cached: true };
    }

    this.usage.geocodeCalls++;
    try {
      const suggestions = await provider.geocode({
        query: q,
        lat: input.lat,
        lng: input.lng,
        limit: input.limit,
      });
      this.geocodeCache.set(cacheKey, suggestions, GEOCODE_TTL_MS);
      return { suggestions, provider: provider.name, cached: false };
    } catch (err) {
      this.usage.errors++;
      if ((err as HttpException)?.getStatus?.() === HttpStatus.TOO_MANY_REQUESTS) {
        this.usage.rateLimited++;
      }
      this.logger.warn(`[${provider.name}] geocode failed: ${(err as Error)?.name || 'Error'}`);
      throw err;
    }
  }

  async reverse(lat: number, lng: number): Promise<ReverseGeocodeResult> {
    const provider = this.getProvider();
    if (!provider || !provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Reverse geocoding is not configured. Set GEOAPIFY_API_KEY in api/.env or enter your address details manually.',
      );
    }

    // 4-decimal cache key (~11m grid) reduces API credit burn on tiny GPS jitter;
    // IMPORTANT: we ALWAYS return the customer's exact original lat/lng untouched!
    const cacheKey = `${provider.name}:rev:${lat.toFixed(4)}:${lng.toFixed(4)}`;
    const hit = this.reverseCache.get(cacheKey);
    if (hit) {
      this.usage.cacheHits++;
      return { lat, lng, address: hit, provider: provider.name, cached: true };
    }

    this.usage.reverseCalls++;
    try {
      const address = await provider.reverse(lat, lng);
      this.reverseCache.set(cacheKey, address, REVERSE_TTL_MS);
      return { lat, lng, address, provider: provider.name, cached: false };
    } catch (err) {
      this.usage.errors++;
      if ((err as HttpException)?.getStatus?.() === HttpStatus.TOO_MANY_REQUESTS) {
        this.usage.rateLimited++;
      }
      this.logger.warn(`[${provider.name}] reverse failed: ${(err as Error)?.name || 'Error'}`);
      throw err;
    }
  }

  async route(input: RouteQuery): Promise<RouteResult> {
    const provider = this.getProvider();
    if (!provider || !provider.isConfigured) {
      throw new ServiceUnavailableException(
        'Routing is not configured. Set GEOAPIFY_API_KEY in api/.env.',
      );
    }

    // ~110m origin/dest bucket prevents burning routing credits on tiny GPS drift
    const mode = input.mode ?? 'motorcycle';
    const cacheKey = `${provider.name}:rt:${mode}:${input.fromLat.toFixed(3)},${input.fromLng.toFixed(3)}:${input.toLat.toFixed(3)},${input.toLng.toFixed(3)}`;
    const hit = this.routeCache.get(cacheKey);
    if (hit) {
      this.usage.cacheHits++;
      return {
        ...hit,
        distanceKm: Math.round((hit.distanceMeters / 1000) * 100) / 100,
        durationMinutes: Math.max(1, Math.round(hit.durationSeconds / 60)),
        provider: provider.name,
        cached: true,
      };
    }

    this.usage.routeCalls++;
    try {
      const r = await provider.route({ ...input, mode });
      this.routeCache.set(cacheKey, r, ROUTE_TTL_MS);
      return {
        ...r,
        distanceKm: Math.round((r.distanceMeters / 1000) * 100) / 100,
        durationMinutes: Math.max(1, Math.round(r.durationSeconds / 60)),
        provider: provider.name,
        cached: false,
      };
    } catch (err) {
      this.usage.errors++;
      if ((err as HttpException)?.getStatus?.() === HttpStatus.TOO_MANY_REQUESTS) {
        this.usage.rateLimited++;
      }
      this.logger.warn(`[${provider.name}] route failed: ${(err as Error)?.name || 'Error'}`);
      throw err;
    }
  }
}
