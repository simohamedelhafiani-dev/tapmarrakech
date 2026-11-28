import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { coordinatesFromGbpLatLng, hasNearbyPoint, nearbyConfigWithGbpPoint } from './nearbyAutofill.ts';
import { resolveMapsLink } from './mapsResolve.ts';

const place = { latitude: 31.6295, longitude: -8.0087, precision: 'place' as const };

Deno.test('reads the Business Information latlng', () => {
  assertEquals(coordinatesFromGbpLatLng({ latitude: 31.6295, longitude: -8.0087 }), place);
  assertEquals(coordinatesFromGbpLatLng({ latitude: 0, longitude: 0 }), null);
  assertEquals(coordinatesFromGbpLatLng({ latitude: 120, longitude: 2 }), null);
  assertEquals(coordinatesFromGbpLatLng(undefined), null);
});

Deno.test('detects an existing merchant point', () => {
  assertEquals(hasNearbyPoint({ latitude: '31.6', longitude: '-8' }), true);
  assertEquals(hasNearbyPoint({ lat: 31.6, lng: -8 }), true);
  assertEquals(hasNearbyPoint({ latitude: '', longitude: '' }), false);
  assertEquals(hasNearbyPoint(null), false);
});

Deno.test('fills an empty config with defaults, never enabling anything', () => {
  const next = nearbyConfigWithGbpPoint(null, place);
  assertEquals(next?.latitude, '31.6295');
  assertEquals(next?.longitude, '-8.0087');
  assertEquals(next?.radius_m, '250');
  assertEquals(next?.location_source, 'google_business');
  assertEquals('enabled' in (next ?? {}), false);
});

Deno.test('keeps the merchant settings and never overwrites their point', () => {
  const next = nearbyConfigWithGbpPoint({ latitude: '', longitude: '', radius_m: '500', message: 'Salut' }, place);
  assertEquals(next?.radius_m, '500');
  assertEquals(next?.message, 'Salut');
  assertEquals(nearbyConfigWithGbpPoint({ latitude: '31.1', longitude: '-8.1' }, place), null);
});

Deno.test('ignores a bare map-view centre', () => {
  assertEquals(nearbyConfigWithGbpPoint(null, { ...place, precision: 'view' }), null);
  assertEquals(nearbyConfigWithGbpPoint(null, null), null);
});

Deno.test('resolves a ?cid= profile link through redirects to the place pin', async () => {
  const calls: string[] = [];
  const fakeFetch = ((input: string) => {
    calls.push(input);
    if (input.startsWith('https://maps.google.com/maps?cid=')) {
      return Promise.resolve(new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps?cid=123' } }));
    }
    return Promise.resolve(new Response('<a href="/maps/place/Kissko/data=!4m6!3m5!1s0x0:0x0!8m2!3d31.6295!4d-8.0087">', { status: 200 }));
  }) as typeof fetch;
  const result = await resolveMapsLink('https://maps.google.com/maps?cid=123', fakeFetch);
  assertEquals(result.status, 'found');
  if (result.status === 'found') assertEquals(result.coordinates.latitude, 31.6295);
  assertEquals(calls.length, 2);
});

Deno.test('ignores a static-map centre in the page (may be the server location)', async () => {
  const fakeFetch = (() => Promise.resolve(new Response('<meta content="https://maps.google.com/maps/api/staticmap?center=39.0267994%2C-77.844326&amp;zoom=11"> @39.02,-77.84', { status: 200 }))) as typeof fetch;
  assertEquals((await resolveMapsLink('https://maps.app.goo.gl/AbC', fakeFetch)).status, 'not_found');
});

Deno.test('never follows a redirect off Google', async () => {
  const fakeFetch = (() => Promise.resolve(new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } }))) as typeof fetch;
  assertEquals((await resolveMapsLink('https://maps.google.com/maps?cid=1', fakeFetch)).status, 'not_found');
  assertEquals((await resolveMapsLink('https://evil.example/maps', fakeFetch)).status, 'invalid');
});

Deno.test('reads a place pin even when the page has a stray % sign', async () => {
  const fakeFetch = (() => Promise.resolve(new Response('100% <a href="data=!3d31.6295!4d-8.0087">', { status: 200 }))) as typeof fetch;
  const result = await resolveMapsLink('https://www.google.com/maps?cid=9', fakeFetch);
  assertEquals(result.status, 'found');
});
