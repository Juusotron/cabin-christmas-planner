// Cabin Christmas planner: a public site for one family gathering.
// Static pages come from ./site. /data.json is built from the planning
// workbook in Google Drive, cached for a minute, with
// the shift bookings made on the site (D1, ./bookings.js) laid over it.
// If Drive cannot be read, the snapshot bundled at deploy time is served.
import { buildData } from "./build.js";
import { getAccessToken } from "./google.js";
import { handleApi, overlay } from "./bookings.js";

const CACHE_SECONDS = 60;
const MAX_BYTES = 5 * 1024 * 1024;
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const loadBase = () => baseData(env, ctx, url.origin);
    if (url.pathname.startsWith("/api/varaukset")) return handleApi(request, env, url, loadBase);
    if (url.pathname !== "/data.json") return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const data = await loadBase();
    if (!data) return json({ error: "Tietoja ei saatu ladattua." }, 503, 0);
    // Bookings are read fresh on every request, so the answer itself is not cached.
    return json(await overlay(data, env), 200, 0);
  },
};

// The workbook's data, cached for a minute; a new object on every call.
async function baseData(env, ctx, origin) {
  const cache = caches.default;
  const cacheKey = new Request(origin + "/__base.json");
  const hit = await cache.match(cacheKey);
  if (hit) return hit.json();

  let data;
  try {
    data = await fromDrive(env);
    data.source = "drive";
  } catch (err) {
    // No workbook configured yet: the bundled example is the content, not a failure.
    const configured = Boolean(env.DRIVE_FILE_ID);
    if (configured) console.error("drive read failed:", err.message);
    const snap = await env.ASSETS.fetch(new Request(origin + "/snapshot.json"));
    if (!snap.ok) return null;
    data = await snap.json();
    data.source = configured ? "snapshot" : "example";
  }
  // A failed read is retried sooner than a good one is refreshed.
  ctx.waitUntil(cache.put(cacheKey, json(data, 200, data.source === "drive" ? CACHE_SECONDS : 15)));
  return data;
}

async function fromDrive(env) {
  if (!env.DRIVE_FILE_ID) throw new Error("DRIVE_FILE_ID not configured");
  const token = await getAccessToken(env);
  const base = "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(env.DRIVE_FILE_ID);
  const headers = { authorization: "Bearer " + token };
  const metaRes = await fetch(base + "?fields=modifiedTime,size,mimeType&supportsAllDrives=true", { headers });
  if (!metaRes.ok) throw new Error("drive metadata: " + metaRes.status);
  const meta = await metaRes.json();
  if (Number(meta.size) > MAX_BYTES) throw new Error("workbook too large");
  // A Google Sheet is exported as .xlsx; an uploaded .xlsx is downloaded as it is.
  const fileRes = await fetch(meta.mimeType === SHEET_MIME
    ? base + "/export?mimeType=" + encodeURIComponent(XLSX_MIME)
    : base + "?alt=media&supportsAllDrives=true", { headers });
  if (!fileRes.ok) throw new Error("drive download: " + fileRes.status);
  const bytes = new Uint8Array(await fileRes.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("workbook too large");
  const data = buildData(bytes);
  data.generated = helsinki(new Date(meta.modifiedTime));
  return data;
}

// "2026-12-23T14:05" in Finnish time.
function helsinki(date) {
  return date.toLocaleString("sv-SE", { timeZone: "Europe/Helsinki" }).slice(0, 16).replace(" ", "T");
}

function json(body, status, maxAge) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}
