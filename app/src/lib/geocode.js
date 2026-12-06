/**
 * Address → coordinates via OpenStreetMap Nominatim.
 *
 * Used only as a fallback when GPS is denied or unavailable. Nominatim's
 * usage policy asks for a real User-Agent and low volume — a handful of
 * searches per SOS session is well inside that. Results are never stored.
 */

const ENDPOINT = 'https://nominatim.openstreetmap.org';

export async function searchAddress(query, locale = 'tr', signal) {
  const q = String(query ?? '').trim();
  if (q.length < 3) return [];
  const url =
    `${ENDPOINT}/search?format=jsonv2&limit=5` +
    `&accept-language=${encodeURIComponent(locale === 'en' ? 'en' : 'tr')}` +
    `&q=${encodeURIComponent(q)}`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`geocode ${response.status}`);
  const rows = await response.json();
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      lat: Number(row.lat),
      lng: Number(row.lon),
      label: String(row.display_name ?? ''),
    }))
    .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng));
}

export async function reverseGeocode(lat, lng, locale = 'tr', signal) {
  const url =
    `${ENDPOINT}/reverse?format=jsonv2` +
    `&accept-language=${encodeURIComponent(locale === 'en' ? 'en' : 'tr')}` +
    `&lat=${lat}&lon=${lng}`;
  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  const row = await response.json();
  return row?.display_name ? String(row.display_name) : null;
}
