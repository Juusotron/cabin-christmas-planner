// Turns the planning workbook into the JSON the site renders.
// The only place that knows the workbook's tab and column names.
import { readWorkbook } from "./xlsx.js";

const YEAR = 2026;
const CHILD_PORTION = 0.5;
const ROLES = [["paakokki", "Pääkokki"], ["apukokki", "Apukokki"], ["tiskitonttu", "Tiskitonttu"]];
// Shopping list order; "kaapista" (check the cupboard first) leads.
const CATEGORIES = ["kaapista", "vihannekset", "hedelmat", "liha", "kala", "maitotuotteet", "leipa",
  "kuivatuotteet", "mausteet", "pakaste", "valmiit", "juomat", "muu"];
// Osasto value for an ingredient that is never bought (water, part of another dish).
const NOT_BOUGHT = "ei kauppaan";

const pad = (n) => String(n).padStart(2, "0");
const text = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

function addDays(isoDate, n) {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function buildData(bytes) {
  const wb = readWorkbook(bytes);
  const warnings = [];
  const warn = (m) => warnings.push(m);

  function parseDate(v, where) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return addDays("1899-12-30", Math.floor(v)); // Excel serial
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})\.(\d{1,2})\.?(\d{4})?$/);
    if (m) return iso(m[3] || YEAR, m[2], m[1]);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return iso(m[1], m[2], m[3]);
    warn(`${where}: päivämäärää '${s}' ei ymmärretty`);
    return null;
  }

  function parseTime(v, where) {
    if (v == null || v === "") return null;
    if (typeof v === "number") {
      const whole = Math.floor(v);
      const frac = v - whole;
      if (whole === 0 || whole > 24) { // Excel time, or date + time
        const mins = Math.round(frac * 1440);
        return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
      }
      const mm = Math.round(frac * 100); // 9 -> 09:00, 9.3 -> 09:30
      return `${pad(whole)}:${pad(mm < 60 ? mm : 0)}`;
    }
    const s = String(v).trim();
    const m = s.match(/^(\d{1,2})(?:[.:](\d{2}))?(?::\d{2})?$/);
    if (m) return `${pad(m[1])}:${m[2] || "00"}`;
    warn(`${where}: kellonaikaa '${s}' ei ymmärretty`);
    return null;
  }

  function parseNumber(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return v;
    const n = Number(String(v).replace(",", ".").trim());
    return Number.isFinite(n) ? n : null;
  }

  const splitList = (v) =>
    v == null ? [] : String(v).split(/\s*[,;]\s*|\s+ja\s+/).map((p) => p.trim()).filter(Boolean);

  const slug = (name) =>
    name.toLowerCase().replace(/[äå]/g, "a").replace(/ö/g, "o").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  // Non-empty rows of a tab as [rowNumber, {header: value}].
  function rows(sheet) {
    const data = wb[sheet];
    if (!data) { warn(`Välilehti '${sheet}' puuttuu`); return []; }
    const headers = (data[0] || []).map(text);
    const out = [];
    for (let i = 1; i < data.length; i++) {
      const r = data[i];
      if (!r || !r.some((c) => text(c) != null)) continue;
      const obj = {};
      headers.forEach((h, c) => { if (h) obj[h] = r[c] ?? null; });
      out.push([i + 1, obj]);
    }
    return out;
  }

  // ---- Väki
  const people = [];
  for (const [n, r] of rows("Väki")) {
    const name = text(r["Nimi"]);
    if (!name) continue;
    people.push({
      name,
      group: text(r["Ryhmä"]) || "aikuinen",
      arrives: parseDate(r["Saapuu"], `Väki rivi ${n}`),
      leaves: parseDate(r["Lähtee"], `Väki rivi ${n}`),
      diet: text(r["Ruokavalio / allergiat"]),
      note: text(r["Huom"]),
    });
  }
  const known = new Map(people.map((p) => [p.name.toLowerCase(), p.name]));

  // Names in a cell -> [names, everyone]
  function who(v, where) {
    const list = splitList(v);
    if (!list.length || list.some((x) => x.toLowerCase() === "kaikki")) return [[], true];
    return [list.map((x) => {
      if (known.has(x.toLowerCase())) return known.get(x.toLowerCase());
      warn(`${where}: nimeä '${x}' ei ole Väki-välilehdellä`);
      return x;
    }), false];
  }

  function portionsOn(day) {
    let total = 0;
    for (const p of people) {
      if (p.arrives && day < p.arrives) continue;
      if (p.leaves && day > p.leaves) continue;
      total += p.group === "lapsi" ? CHILD_PORTION : 1;
    }
    return total;
  }

  // ---- Reseptit + Ainekset
  const recipes = new Map();
  for (const [, r] of rows("Reseptit")) {
    const name = text(r["Resepti"]);
    if (!name) continue;
    recipes.set(name.toLowerCase(), {
      id: slug(name),
      name,
      servings: parseNumber(r["Annoksia"]),
      minutes: parseNumber(r["Valmistusaika (min)"]),
      source: text(r["Lähde / linkki"]),
      steps: String(r["Ohje"] ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      note: text(r["Huom"]),
      ingredients: [],
      meals: [],
    });
  }
  for (const [n, r] of rows("Ainekset")) {
    const rname = text(r["Resepti"]);
    const item = text(r["Aines"]);
    if (!rname || !item) continue;
    const rec = recipes.get(rname.toLowerCase());
    if (!rec) { warn(`Ainekset rivi ${n}: reseptiä '${rname}' ei ole Reseptit-välilehdellä`); continue; }
    let category = (text(r["Osasto"]) || "muu").toLowerCase();
    if (category !== NOT_BOUGHT && !CATEGORIES.includes(category)) {
      warn(`Ainekset rivi ${n}: osasto '${category}' ei ole listalla, käytetään 'muu'`);
      category = "muu";
    }
    rec.ingredients.push({ item, amount: parseNumber(r["Määrä"]), unit: text(r["Yksikkö"]), category, note: text(r["Huom"]) });
  }

  // ---- Ateriat (+ kauppalista)
  const meals = [];
  const shopping = new Map();
  for (const [n, r] of rows("Ateriat")) {
    const where = `Ateriat rivi ${n}`;
    const day = parseDate(r["Pvm"], where);
    if (!day) continue;
    let eaters = parseNumber(r["Syöjiä"]);
    if (eaters == null) eaters = portionsOn(day);
    const meal = {
      date: day,
      meal: text(r["Ateria"]) || "ateria",
      time: parseTime(r["Klo"], where),
      dishes: [],
      eaters,
      note: text(r["Huom"]),
    };
    for (const [key, header] of ROLES) meal[key] = text(r[header]) ? who(r[header], where)[0] : [];
    for (const dish of splitList(r["Ruokalajit"])) {
      const rec = recipes.get(dish.toLowerCase());
      meal.dishes.push({ name: rec ? rec.name : dish, recipe: rec ? rec.id : null });
      if (!rec) continue; // bought ready or needs no recipe: shown by name only
      rec.meals.push({ date: day, meal: meal.meal, eaters });
      const factor = rec.servings ? eaters / rec.servings : 1;
      for (const ing of rec.ingredients) {
        if (ing.category === NOT_BOUGHT) continue;
        const key = [ing.category, ing.item.toLowerCase(), (ing.unit || "").toLowerCase()].join("|");
        if (!shopping.has(key)) shopping.set(key, { category: ing.category, item: ing.item, unit: ing.unit, amount: null, recipes: [] });
        const line = shopping.get(key);
        if (ing.amount != null) line.amount = (line.amount || 0) + ing.amount * factor;
        if (!line.recipes.includes(rec.name)) line.recipes.push(rec.name);
      }
    }
    meals.push(meal);
  }

  // ---- Ostokset: things to buy that belong to no recipe (optional tab)
  for (const [n, r] of wb["Ostokset"] ? rows("Ostokset") : []) {
    const item = text(r["Aines"]);
    if (!item) continue;
    let category = (text(r["Osasto"]) || "muu").toLowerCase();
    if (!CATEGORIES.includes(category)) {
      warn(`Ostokset rivi ${n}: osasto '${category}' ei ole listalla, käytetään 'muu'`);
      category = "muu";
    }
    const unit = text(r["Yksikkö"]);
    const key = [category, item.toLowerCase(), (unit || "").toLowerCase()].join("|");
    if (!shopping.has(key)) shopping.set(key, { category, item, unit, amount: null, recipes: [] });
    const line = shopping.get(key);
    const amount = parseNumber(r["Määrä"]);
    if (amount != null) line.amount = (line.amount || 0) + amount;
    const note = text(r["Huom"]);
    if (note && !line.recipes.includes(note)) line.recipes.push(note);
  }

  // ---- Saunat
  const saunas = [];
  for (const [n, r] of rows("Saunat")) {
    const where = `Saunat rivi ${n}`;
    const day = parseDate(r["Pvm"], where);
    if (!day) continue;
    const sauna = (text(r["Sauna"]) || "").toLowerCase();
    if (sauna !== "ulkosauna" && sauna !== "sisäsauna") warn(`${where}: sauna '${sauna}' ei ole ulkosauna eikä sisäsauna`);
    const [names, everyone] = who(r["Ketkä"], where);
    saunas.push({
      date: day, sauna,
      start: parseTime(r["Alkaa"], where), end: parseTime(r["Loppuu"], where),
      who: names, everyone,
      heater: text(r["Lämmittäjä"]) ? who(r["Lämmittäjä"], where)[0] : [],
      note: text(r["Huom"]),
    });
  }

  // ---- Ohjelma
  const events = [];
  for (const [n, r] of rows("Ohjelma")) {
    const where = `Ohjelma rivi ${n}`;
    const day = parseDate(r["Pvm"], where);
    const title = text(r["Tapahtuma"]);
    if (!day || !title) continue;
    const [names, everyone] = who(r["Ketkä"], where);
    events.push({
      date: day, title,
      start: parseTime(r["Alkaa"], where), end: parseTime(r["Loppuu"], where),
      type: text(r["Tyyppi"]) || "muu", place: text(r["Paikka"]),
      who: names, everyone, note: text(r["Huom"]),
    });
  }

  const dates = [...meals, ...saunas, ...events].map((x) => x.date).sort();
  const first = dates[0] || iso(YEAR, 12, 23);
  const last = dates[dates.length - 1] || iso(YEAR, 12, 28);
  const days = [];
  for (let d = first; d <= last && days.length < 31; d = addDays(d, 1)) days.push(d);

  const shop = [];
  for (const category of CATEGORIES) {
    const items = [...shopping.values()].filter((v) => v.category === category)
      .sort((a, b) => a.item.localeCompare(b.item, "fi"))
      .map(({ item, unit, amount, recipes: used }) => ({ item, unit, amount, recipes: used }));
    if (items.length) shop.push({ category, items });
  }

  return {
    days, people, meals, saunas, events,
    recipes: [...recipes.values()].sort((a, b) => a.name.localeCompare(b.name, "fi")),
    shopping: shop,
    warnings,
  };
}
