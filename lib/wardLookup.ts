import { contains } from "./pilot";
import wards from "./wards.json" with { type: "json" };
export function wardAt(lat: number, lng: number) {
  return wards.find((w) =>
    w.polygons.some(
      ([outer, ...holes]) =>
        contains(outer, lng, lat) && !holes.some((h) => contains(h, lng, lat)),
    ),
  )?.name;
}
