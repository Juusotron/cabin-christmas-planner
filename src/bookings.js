// Shift bookings made on the site itself: kitchen roles and sauna shifts.
// They live in D1 and are laid over the workbook's data; the workbook is never
// written. Writing needs the shared family code (secret FAMILY_CODE).
const ROLES = ["paakokki", "apukokki", "tiskitonttu"];
const SAUNAS = ["ulkosauna", "sisäsauna"];
// Sauna shifts run on full hours; a shift may end at midnight.
const START = /^([01]\d|2[0-3]):00$/;
const END = /^(([01]\d|2[0-3])|24):00$/;
const MAX_ROWS = 400;
const MAX_BODY = 2000;

export const bookingsOn = (env) => Boolean(env.DB && env.FAMILY_CODE);

async function readRows(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, kind, date, meal, time, dishes, role, sauna, alkaa, loppuu, names FROM varaukset ORDER BY id").all();
  return results;
}

// A kitchen booking belongs to one workbook row. Several rows may share a meal's
// name and time (one row per dish), so the row's dishes tell them apart.
const dishKey = (m) => m.dishes.map((d) => d.name).join(", ");
function findMeal(data, date, meal, time, dishes) {
  const same = data.meals.filter((m) => m.date === date && m.meal === meal && (m.time || null) === (time || null));
  if (dishes == null || same.length === 1) return same[0] || null;
  return same.find((m) => dishKey(m) === dishes) || null;
}

// Adds the bookings to data built from the workbook. A booking whose meal has
// since changed in the workbook (other time, name or dishes) is left out.
function apply(data, rows) {
  for (const r of rows) {
    const names = r.names.split(",");
    if (r.kind === "keittio") {
      const meal = findMeal(data, r.date, r.meal, r.time, r.dishes);
      if (!meal || !ROLES.includes(r.role)) continue;
      if (!meal[r.role].includes(names[0])) meal[r.role].push(names[0]);
      (meal.booked = meal.booked || []).push({ id: r.id, role: r.role, name: names[0] });
    } else if (r.kind === "sauna") {
      data.saunas.push({ id: r.id, date: r.date, sauna: r.sauna, start: r.alkaa, end: r.loppuu,
        who: names, everyone: false, heater: [], note: null });
    }
  }
}

export async function overlay(data, env) {
  data.booking = bookingsOn(env);
  if (!env.DB) return data;
  try {
    apply(data, await readRows(env));
  } catch (err) {
    console.error("bookings read failed:", err.message);
    data.booking = false;
  }
  return data;
}

const reply = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});
const fail = (status, error) => reply(status, { ok: false, error });

async function codeOk(given, expected) {
  let code = "";
  try { code = decodeURIComponent(given || ""); } catch { return false; }
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(code)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// POST /api/varaukset, DELETE /api/varaukset/<id>. loadBase() gives the workbook data.
export async function handleApi(request, env, url, loadBase) {
  if (request.method !== "POST" && request.method !== "DELETE") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "POST, DELETE" } });
  }
  if (!bookingsOn(env)) return fail(503, "Varaaminen ei ole vielä käytössä.");
  if (!(await codeOk(request.headers.get("x-perhekoodi"), env.FAMILY_CODE))) {
    await new Promise((r) => setTimeout(r, 400));
    return fail(403, "Väärä perhekoodi.");
  }

  // The page checks the code here before it shows the booking buttons.
  if (request.method === "POST" && url.pathname === "/api/varaukset/koodi") return reply(200, { ok: true });

  if (request.method === "DELETE") {
    const id = Number(url.pathname.split("/").pop());
    if (!Number.isInteger(id) || id < 1) return fail(400, "Virheellinen varaus.");
    await env.DB.prepare("DELETE FROM varaukset WHERE id = ?").bind(id).run();
    return reply(200, { ok: true });
  }
  if (url.pathname !== "/api/varaukset") return fail(404, "Ei löydy.");

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(400, "Virheellinen pyyntö.");
  let b;
  try { b = JSON.parse(raw); } catch { return fail(400, "Virheellinen pyyntö."); }
  if (!b || typeof b !== "object") return fail(400, "Virheellinen pyyntö.");

  const rows = await readRows(env);
  if (rows.length >= MAX_ROWS) return fail(409, "Varauksia on jo enimmäismäärä.");
  const data = await loadBase();
  apply(data, rows);
  const people = new Set(data.people.map((p) => p.name));
  const now = new Date().toISOString();

  if (b.kind === "keittio") {
    const time = b.time || null;
    const meal = findMeal(data, b.date, b.meal, time, typeof b.dishes === "string" ? b.dishes : null);
    if (!meal) return fail(409, "Ateriaa ei löytynyt. Päivitä sivu ja yritä uudelleen.");
    if (!ROLES.includes(b.role)) return fail(400, "Virheellinen rooli.");
    if (!people.has(b.name)) return fail(400, "Nimeä ei ole osallistujalistalla.");
    if (meal[b.role].includes(b.name)) return fail(409, b.name + " on jo tässä vuorossa.");
    await env.DB.prepare(
      "INSERT INTO varaukset (kind, date, meal, time, dishes, role, names, created) VALUES ('keittio', ?, ?, ?, ?, ?, ?, ?)")
      .bind(meal.date, meal.meal, time, dishKey(meal), b.role, b.name, now).run();
    return reply(200, { ok: true });
  }

  if (b.kind === "sauna") {
    if (!data.days.includes(b.date)) return fail(400, "Virheellinen päivä.");
    if (!SAUNAS.includes(b.sauna)) return fail(400, "Virheellinen sauna.");
    if (!START.test(b.start || "") || !END.test(b.end || "")) return fail(400, "Anna alkamis- ja loppumisaika tasatunteina.");
    if (b.start >= b.end) return fail(400, "Vuoron pitää loppua alkamisen jälkeen.");
    const names = Array.isArray(b.names) ? [...new Set(b.names)] : [];
    if (!names.length) return fail(400, "Valitse ainakin yksi saunoja.");
    if (!names.every((n) => people.has(n))) return fail(400, "Nimeä ei ole osallistujalistalla.");
    const clash = data.saunas.find((s) => s.date === b.date && s.sauna === b.sauna && s.start &&
      (s.end || s.start) > b.start && s.start < b.end);
    if (clash) {
      return fail(409, "Sauna on jo varattu klo " + clash.start + (clash.end ? "–" + clash.end : "") + ".");
    }
    await env.DB.prepare(
      "INSERT INTO varaukset (kind, date, sauna, alkaa, loppuu, names, created) VALUES ('sauna', ?, ?, ?, ?, ?, ?)")
      .bind(b.date, b.sauna, b.start, b.end, names.join(","), now).run();
    return reply(200, { ok: true });
  }
  return fail(400, "Virheellinen pyyntö.");
}
