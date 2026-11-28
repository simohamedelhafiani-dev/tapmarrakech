import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { coordinatesFromMapsUrl, isAllowedMapsHost } from './mapsLink.ts';

Deno.test('prefers the place pin over the map view centre', () => {
  const c = coordinatesFromMapsUrl('https://www.google.com/maps/place/Caf%C3%A9/@31.6300000,-8.0100000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d31.6295123!4d-8.0087456');
  assertEquals(c, { latitude: 31.6295123, longitude: -8.0087456, precision: 'place' });
});

Deno.test('reads q= and search links', () => {
  assertEquals(coordinatesFromMapsUrl('https://maps.google.com/?q=31.63,-8.008')?.latitude, 31.63);
  assertEquals(coordinatesFromMapsUrl('https://www.google.com/maps/search/31.6295,+-8.0087?entry=tts')?.longitude, -8.0087);
});

Deno.test('falls back to the view centre', () => {
  assertEquals(coordinatesFromMapsUrl('https://www.google.com/maps/@31.6301,-8.0102,15z')?.precision, 'view');
});

Deno.test('returns null when there is no point', () => {
  assertEquals(coordinatesFromMapsUrl('https://maps.app.goo.gl/AbCdEf123'), null);
  assertEquals(coordinatesFromMapsUrl('https://www.google.com/maps/search/cafe+marrakech'), null);
  assertEquals(coordinatesFromMapsUrl('https://www.google.com/maps/@0,0,3z'), null);
});

Deno.test('only Google Maps hosts are followed', () => {
  assert(isAllowedMapsHost('maps.app.goo.gl'));
  assert(isAllowedMapsHost('www.google.com'));
  assert(isAllowedMapsHost('www.google.co.ma'));
  assert(isAllowedMapsHost('consent.google.com'));
  assert(!isAllowedMapsHost('evil.com'));
  assert(!isAllowedMapsHost('google.com.evil.com'));
  assert(!isAllowedMapsHost('notgoogle.com'));
  assert(!isAllowedMapsHost('169.254.169.254'));
  assert(!isAllowedMapsHost('localhost'));
});
