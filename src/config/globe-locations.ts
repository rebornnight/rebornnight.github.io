export type GlobePhoto = { src: string; alt: string; width: number; height: number };
// Approximate coordinates for Chongqing and Jiangxi.
// User-supplied city photos; empty arrays render a text-only coordinate record.
export const globeLocations: {id: string; name: string; english: string; lat: number; lon: number; timeZone: string; photos: GlobePhoto[]}[] = [
  {id: "chongqing", name: "Chongqing", english: "Chongqing", lat: 29.5630, lon: 106.5516, timeZone: "Asia/Shanghai", photos: []},
  {id: "jiangxi", name: "Jiangxi", english: "Jiangxi", lat: 28.6829, lon: 115.8582, timeZone: "Asia/Shanghai", photos: []}
];
