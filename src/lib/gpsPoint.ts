/** Reads "31.6295, -8.0087" as copied from Google Maps; null when it is not one valid point. */
export function parseGpsPoint(text: string): { latitude: number; longitude: number } | null {
  const match = text.trim().match(/^\(?\s*(-?\d{1,3}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*\)?$/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
