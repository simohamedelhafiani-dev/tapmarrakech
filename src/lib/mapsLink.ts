// Extracts a place's coordinates from a Google Maps URL.
// Keep in sync with supabase/functions/_shared/mapsLink.ts (same rules).

export type MapsCoordinates = { latitude: number; longitude: number; precision: 'place' | 'query' | 'view' };

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';

function valid(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
}

function pick(match: RegExpMatchArray | null, precision: MapsCoordinates['precision']): MapsCoordinates | null {
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return valid(latitude, longitude) ? { latitude, longitude, precision } : null;
}

/** Order matters: the place pin (!3d…!4d…) is exact, "@lat,lng" is only the map view centre. */
export function coordinatesFromMapsUrl(raw: string): MapsCoordinates | null {
  let text = raw;
  try { text = decodeURIComponent(raw); } catch { /* keep raw */ }
  return pick(text.match(new RegExp(`!3d${NUM}!4d${NUM}`)), 'place')
    ?? pick(text.match(new RegExp(`[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?${NUM}(?:,|%2C)\\s*\\+?${NUM}`)), 'query')
    ?? pick(text.match(new RegExp(`/maps/(?:search|place|dir)/${NUM},\\s*\\+?${NUM}`)), 'query')
    ?? pick(text.match(new RegExp(`@${NUM},${NUM}`)), 'view');
}
