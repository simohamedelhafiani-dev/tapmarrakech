// Fills the Smart Nearby point from the establishment's Google Business Profile.
// Rule: never overwrite a point the merchant already set, never enable Nearby.

import type { MapsCoordinates } from './mapsLink.ts';

/** Same defaults as the Smart Nearby card in SmartMarketingCenter.tsx. */
export const NEARBY_DEFAULTS: Record<string, string> = {
  latitude: '',
  longitude: '',
  radius_m: '250',
  zone_key: 'main',
  target: 'Tous les clients éligibles',
  channel: 'Notification in-app',
  message: 'Tu es tout près de nous ! Passe nous voir aujourd’hui.',
};

function validPoint(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
}

/** Business Information API `latlng` ({ latitude, longitude }) → coordinates, or null. */
export function coordinatesFromGbpLatLng(latlng: unknown): MapsCoordinates | null {
  if (!latlng || typeof latlng !== 'object') return null;
  const { latitude, longitude } = latlng as { latitude?: unknown; longitude?: unknown };
  const lat = Number(latitude), lng = Number(longitude);
  return validPoint(lat, lng) ? { latitude: lat, longitude: lng, precision: 'place' } : null;
}

/** True when the existing Nearby config already holds a usable point. */
export function hasNearbyPoint(config: unknown): boolean {
  if (!config || typeof config !== 'object') return false;
  const c = config as Record<string, unknown>;
  const lat = c.latitude ?? c.lat, lng = c.longitude ?? c.lng;
  if (lat === '' || lat === null || lat === undefined || lng === '' || lng === null || lng === undefined) return false;
  return validPoint(Number(lat), Number(lng));
}

/**
 * Returns the config to save, or null when nothing must change.
 * A bare map-view centre ("@lat,lng", precision "view") is never used: it is not
 * reliable enough to trigger proximity notifications without the merchant checking it.
 */
export function nearbyConfigWithGbpPoint(existing: unknown, point: MapsCoordinates | null): Record<string, unknown> | null {
  if (!point || point.precision === 'view') return null;
  if (hasNearbyPoint(existing)) return null;
  const base = existing && typeof existing === 'object' ? existing as Record<string, unknown> : {};
  return {
    ...NEARBY_DEFAULTS,
    ...base,
    latitude: String(point.latitude),
    longitude: String(point.longitude),
    location_source: 'google_business',
  };
}
