// Where was the photo taken? Real drones and phones write GPS into the photo file (EXIF). If it's missing, the phone's
// own GPS can be used. If neither is available the site keeps its simulated point on the route.
import exifr from "exifr";

export interface Gps { lat: number; lon: number; source: "photo" | "phone"; }
const valid = (lat: unknown, lon: unknown) => typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);

export async function gpsFromPhoto(f: Blob): Promise<Gps | null> {
  try { const g = await exifr.gps(f); return g && valid(g.latitude, g.longitude) ? { lat: g.latitude, lon: g.longitude, source: "photo" } : null; } catch { return null; }
}

/** Asks the phone for its position (the browser asks the user first). */
export function gpsFromPhone(): Promise<Gps> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("This device has no GPS."));
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, source: "phone" }),
      (e) => rej(new Error(e.code === 1 ? "Location is blocked for this site. The simulated point is used." : "No GPS position yet. The simulated point is used.")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
  });
}
