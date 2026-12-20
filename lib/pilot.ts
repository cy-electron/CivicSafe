export const category = "Garbage dumping";
export const maxBytes = 20 * 1024 * 1024;
import mumbai from "./mumbai.json" with { type: "json" };

type Region = {
  id: string;
  label: string;
  geometry: { coordinates: number[][][][] };
};
export const regions: Region[] = [
  { id: "IN-MH-MUM", label: "Greater Mumbai", geometry: mumbai.geometries[0] },
];
export const area = regions.map((r) => r.label).join(", ");

function contains(ring: number[][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j],
      [c, d] = ring[i];
    const cross = (x - a) * (d - b) - (y - b) * (c - a);
    if (
      cross === 0 &&
      x >= Math.min(a, c) &&
      x <= Math.max(a, c) &&
      y >= Math.min(b, d) &&
      y <= Math.max(b, d)
    )
      return true;
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b))
      inside = !inside;
  }
  return inside;
}
export function serviceRegion(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return regions.find((region) =>
    region.geometry.coordinates.some(
      ([outer, ...holes]) =>
        contains(outer, lng, lat) && !holes.some((h) => contains(h, lng, lat)),
    ),
  );
}
export function inArea(lat: number, lng: number) {
  return Boolean(serviceRegion(lat, lng));
}
export const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const transitions: Record<string, string[]> = {
  Verified: ["Forwarded"],
  Forwarded: ["Acknowledged", "In progress", "Authority reports resolved"],
  Acknowledged: ["In progress", "Authority reports resolved"],
  "In progress": ["Authority reports resolved"],
  "Authority reports resolved": ["Confirmed resolved", "Disputed"],
  "Confirmed resolved": ["Disputed"],
  Disputed: ["In progress", "Authority reports resolved"],
};
export function weekOf(date: string) {
  const local = new Date(Date.parse(date) + 330 * 60000);
  local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
  return local.toISOString().slice(0, 10);
}
import wards from "./wards.json" with { type: "json" };
export function wardAt(lat: number, lng: number) {
  return wards.find((w) =>
    w.polygons.some(
      ([outer, ...holes]) =>
        contains(outer, lng, lat) && !holes.some((h) => contains(h, lng, lat)),
    ),
  )?.name;
}
