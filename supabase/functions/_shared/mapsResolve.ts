// Follows a Google Maps link (short links, ?cid= links, consent pages) to the place
// coordinates. Only Google Maps hosts are ever requested (no open proxy / SSRF).
import { coordinatesFromMapsUrl, isAllowedMapsHost, type MapsCoordinates } from './mapsLink.ts';

const MAX_HOPS = 6;

export type MapsResolution =
  | { status: 'found'; coordinates: MapsCoordinates; resolvedUrl: string }
  | { status: 'invalid' }
  | { status: 'not_found' };

export function parseAllowedMapsUrl(raw: string, base?: string): URL | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!isAllowedMapsHost(url.hostname)) return null;
    url.protocol = 'https:';
    return url;
  } catch {
    return null;
  }
}

/** Google may answer server requests with a consent page; the real Maps URL is in `continue`. */
function unwrapConsent(url: URL): URL {
  if (!url.hostname.startsWith('consent.')) return url;
  const next = url.searchParams.get('continue');
  return (next && parseAllowedMapsUrl(next)) || url;
}

export async function resolveMapsLink(raw: string, fetchImpl: typeof fetch = fetch): Promise<MapsResolution> {
  let current = parseAllowedMapsUrl(String(raw ?? '').trim().slice(0, 2048));
  if (!current) return { status: 'invalid' };

  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    current = unwrapConsent(current);
    const found = coordinatesFromMapsUrl(current.toString());
    if (found) return { status: 'found', coordinates: found, resolvedUrl: current.toString() };
    if (hop === MAX_HOPS) break;

    const response = await fetchImpl(current.toString(), {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KELYANI/1.0)', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(8000),
    });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      const next = parseAllowedMapsUrl(location, current.toString());
      await response.body?.cancel();
      if (!next) return { status: 'not_found' };
      current = next;
      continue;
    }
    // Final page: only trust an exact place pin (!3d…!4d…) found in the HTML. Other
    // coordinates in the page (static map "center=", "@lat,lng") can be the map view
    // around the requesting server's IP, which is not the establishment.
    const html = (await response.text()).slice(0, 1_500_000);
    const inPage = coordinatesFromMapsUrl(html);
    if (inPage?.precision === 'place') return { status: 'found', coordinates: inPage, resolvedUrl: current.toString() };
    break;
  }
  return { status: 'not_found' };
}
