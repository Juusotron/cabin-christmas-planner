// Builds site/snapshot.json from a local copy of the workbook. The snapshot is
// what the site shows if Google Drive cannot be read, and what `npm run dev`
// shows without the service-account secret.
// Usage: node scripts/snapshot.mjs [path-to-xlsx]
import { readFileSync, writeFileSync } from "node:fs";
import { buildData } from "../src/build.js";

const file = process.argv[2] || "example/workbook.xlsx";
const data = buildData(new Uint8Array(readFileSync(file)));
const now = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Helsinki" }).slice(0, 16).replace(" ", "T");
data.generated = now;
writeFileSync("site/snapshot.json", JSON.stringify(data));
console.log(`site/snapshot.json: ${data.days.length} päivää, ${data.meals.length} ateriaa, ${data.saunas.length} saunavuoroa, ` +
  `${data.events.length} muuta tapahtumaa, ${data.recipes.length} reseptiä.`);
for (const w of data.warnings) console.log("  -", w);
