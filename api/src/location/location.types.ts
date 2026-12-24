export interface ParsedAddressFields {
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

export interface AutocompleteSuggestion {
  id: string;
  label: string;
  secondary: string;
  lat: number;
  lng: number;
  address: ParsedAddressFields;
}

export interface ReverseGeocodeResult {
  /** Always the exact coordinates requested by the customer — NEVER overwritten by geocoder centroid. */
  lat: number;
  lng: number;
  address: ParsedAddressFields;
  provider: string;
  cached: boolean;
}

export interface RouteResult {
  /** Array of [lat, lng] polyline coordinates ready for Leaflet L.polyline(). */
  geometry: Array<[number, number]>;
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  provider: string;
  cached: boolean;
}

export interface AutocompleteQuery {
  query: string;
  lat?: number;
  lng?: number;
  limit?: number;
}

export interface RouteQuery {
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  mode?: 'drive' | 'motorcycle' | 'scooter' | 'bicycle';
}

export interface GeocodingProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  autocomplete(input: AutocompleteQuery): Promise<AutocompleteSuggestion[]>;
  geocode(input: AutocompleteQuery): Promise<AutocompleteSuggestion[]>;
  reverse(lat: number, lng: number): Promise<ParsedAddressFields>;
  route(input: RouteQuery): Promise<{
    geometry: Array<[number, number]>;
    distanceMeters: number;
    durationSeconds: number;
  }>;
}
