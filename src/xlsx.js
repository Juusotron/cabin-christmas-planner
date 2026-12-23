// Minimal .xlsx reader: sheet name -> array of rows -> array of cell values
// (string | number | boolean | null). Styles are ignored on purpose: the
// caller knows from the column header whether a number is a date or a time.
import { unzipSync, strFromU8 } from "fflate";

const decode = (s) =>
  s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (m, e) => {
    if (e[0] === "#") {
      return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e];
  });

const attr = (tag, name) => {
  const m = tag.match(new RegExp("\\b" + name + '="([^"]*)"'));
  return m ? decode(m[1]) : null;
};

// All <t> runs of a string item, phonetic runs (<rPh>) excluded.
const richText = (xml) => {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of clean.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) out += decode(m[1]);
  return out;
};

const colIndex = (ref) => {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
};

export function readWorkbook(bytes) {
  const zip = unzipSync(bytes, {
    filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name),
  });
  const file = (name) => (zip[name] ? strFromU8(zip[name]) : "");

  const shared = [];
  for (const m of file("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(richText(m[1]));

  const rels = {};
  for (const m of file("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)) {
    rels[attr(m[0], "Id")] = attr(m[0], "Target");
  }

  const sheets = {};
  for (const m of file("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], "name");
    let target = rels[attr(m[0], "r:id")] || "";
    target = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    sheets[name] = parseSheet(file(target), shared);
  }
  return sheets;
}

function parseSheet(xml, shared) {
  const rows = [];
  for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const r = parseInt(attr("<row " + rm[1] + ">", "r") || String(rows.length + 1), 10) - 1;
    const row = [];
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = "<c " + cm[1] + ">";
      const inner = cm[2] || "";
      const ref = attr(tag, "r");
      const type = attr(tag, "t");
      const vm = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
      const raw = vm ? decode(vm[1]) : null;
      let value = null;
      if (type === "s") value = raw != null ? shared[parseInt(raw, 10)] ?? null : null;
      else if (type === "inlineStr") value = richText(inner);
      else if (type === "str" || type === "d" || type === "e") value = type === "e" ? null : raw;
      else if (type === "b") value = raw === "1";
      else if (raw != null && raw !== "") value = Number(raw);
      if (typeof value === "string" && value.trim() === "") value = null;
      row[ref ? colIndex(ref) : row.length] = value;
    }
    rows[r] = row;
  }
  return rows;
}
