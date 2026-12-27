export const categories = [
  "Garbage dumping",
  "Overflowing bin",
  "Construction debris",
  "Plastic waste",
];
export function metres(lat: number, lng: number, y: number, x: number) {
  const rad = Math.PI / 180;
  return (
    12742000 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          Math.sin(((lat - y) * rad) / 2) ** 2 +
            Math.cos(lat * rad) *
              Math.cos(y * rad) *
              Math.sin(((lng - x) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
export type CasePin = {
  id: string;
  area: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  sample: boolean;
  radius_m: number;
  status: string;
  photo: boolean;
};
export const shortId = (id: string) => "CS-" + id.slice(0, 8).toUpperCase();
export const mumbaiSamples: [string, number, number, number][] = [
  ["Fort", 18.934, 72.835, 0],
  ["Colaba", 18.915, 72.825, 1],
  ["Bandra", 19.06, 72.836, 3],
  ["Bandra", 19.064, 72.832, 1],
  ["Andheri", 19.1197, 72.8464, 2],
  ["Andheri", 19.113, 72.842, 0],
  ["Andheri", 19.125, 72.85, 0],
  ["Chembur", 19.06, 72.9, 3],
  ["Mulund", 19.172, 72.956, 2],
  ["Borivali", 19.23, 72.856, 0],
  ["Dahisar", 19.25, 72.86, 1],
  ["Dadar", 19.0178, 72.8478, 0],
];
export const channels = [
  "Instagram",
  "Facebook",
  "X",
  "Threads",
  "WhatsApp",
  "Telegram",
  "YouTube",
  "LinkedIn",
  "Bluesky",
  "Mastodon",
  "Reddit",
  "Other",
];
