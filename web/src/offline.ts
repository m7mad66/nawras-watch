// Saves the page and the AI model on the device (see public/sw.js), so the drone page works with no signal.
export function registerOffline() { if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => {}); }

/** Call when everything is loaded. Resolves to true once all needed files are saved on this device. */
export async function saveForOffline(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return false;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 15000))]);
  if (!reg?.active) return false;
  const used = performance.getEntriesByType("resource").map((e) => new URL(e.name)).filter((u) => u.origin === location.origin && !/^\/(api|video)\//.test(u.pathname) && u.pathname !== "/sw.js").map((u) => u.pathname);
  const urls = [...new Set(["/", "/demo/state.json", "/brand/icon.png", ...used])];
  return new Promise((res) => {
    const done = (e: MessageEvent) => { if (e.data?.type === "saved") { navigator.serviceWorker.removeEventListener("message", done); res(e.data.ok); } };
    navigator.serviceWorker.addEventListener("message", done);
    reg.active!.postMessage({ type: "save", urls });
    setTimeout(() => res(false), 120000);
  });
}
