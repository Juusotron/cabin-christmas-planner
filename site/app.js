"use strict";
(function () {
  const app = document.getElementById("app");
  let D = null;

  const WEEKDAYS = ["Sunnuntai", "Maanantai", "Tiistai", "Keskiviikko", "Torstai", "Perjantai", "Lauantai"];
  const WD_SHORT = ["su", "ma", "ti", "ke", "to", "pe", "la"];
  const SPECIAL = { "12-24": "Jouluaatto", "12-25": "Joulupäivä", "12-26": "Tapaninpäivä" };
  const ROLES = [["paakokki", "Pääkokki"], ["apukokki", "Apukokki"], ["tiskitonttu", "Tiskitonttu"]];
  const CATS = {
    vihannekset: "Vihannekset", hedelmat: "Hedelmät", liha: "Liha", kala: "Kala",
    maitotuotteet: "Maitotuotteet", leipa: "Leipä", kuivatuotteet: "Kuivatuotteet",
    mausteet: "Mausteet", pakaste: "Pakasteet", valmiit: "Valmiit ruoat", juomat: "Juomat", muu: "Muut",
    kaapista: "Kaapista (tarkista)",
  };

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const dt = (iso) => new Date(iso + "T12:00:00");
  const dm = (iso) => { const d = dt(iso); return d.getDate() + "." + (d.getMonth() + 1) + "."; };
  const dayLong = (iso) => WEEKDAYS[dt(iso).getDay()] + " " + dm(iso);
  const dayShort = (iso) => WD_SHORT[dt(iso).getDay()] + " " + dm(iso);
  const special = (iso) => SPECIAL[iso.slice(5)] || "";
  const clock = (t) => (t ? String(parseInt(t.slice(0, 2), 10)) + "." + t.slice(3) : "");
  const span = (a, b) => (a ? clock(a) + (b ? "–" + clock(b) : "") : "");
  const num = (x) => {
    if (x == null) return "";
    const r = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
    return String(r).replace(".", ",");
  };
  const todayIso = () => {
    const n = new Date();
    return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  // Booking mode: off until "Varaa vuoroja" is pressed and the family code is accepted.
  // The name picker and the booking buttons show only in it.
  let mode = false;
  let me = "";
  const canBook = () => Boolean(D && D.booking && mode);

  const person = (n) => (n === me ? '<span class="me">' + esc(n) + "</span>" : esc(n));
  const names = (list) => list.map(person).join(", ");
  const group = (x) => (x.everyone ? "kaikki" : names(x.who));
  const printBtn = '<button type="button" data-print>Tulosta</button>';

  function mePicker() {
    if (!D.booking) return "";
    if (!mode) return '<button type="button" class="no-print" data-mode>Varaa vuoroja</button>';
    const opts = ['<option value="">valitse</option>'].concat(D.people.map((p) =>
      '<option' + (p.name === me ? " selected" : "") + ">" + esc(p.name) + "</option>"));
    return '<label class="pick">Kuka olet? <select id="me">' + opts.join("") + "</select></label>" +
      '<button type="button" class="no-print" data-mode-off>Valmis</button>';
  }
  // ---------- Varaukset ----------
  let flash = "";
  function notice() {
    const f = flash;
    flash = "";
    return f ? '<p class="flash no-print" role="status">' + esc(f) + "</p>" : "";
  }
  function familyCode() {
    let c = store.get("joulu.koodi");
    if (!c) {
      c = (window.prompt("Perhekoodi (kysytään vain kerran tällä laitteella):") || "").trim();
      if (c) store.set("joulu.koodi", c);
    }
    return c;
  }
  function send(method, path, body) {
    const code = familyCode();
    if (!code) return;
    fetch(path, {
      method,
      headers: { "content-type": "application/json", "x-perhekoodi": encodeURIComponent(code) },
      body: body ? JSON.stringify(body) : undefined,
    })
      .then((r) => r.json().catch(() => ({})).then((j) => ({ status: r.status, j })))
      .then((res) => {
        if (res.status === 403) store.set("joulu.koodi", "");
        flash = res.j.ok ? (method === "DELETE" ? "Varaus peruttu." : "Varattu.") : (res.j.error || "Varaus ei onnistunut.");
        return load();
      })
      .catch(() => { flash = "Varaus ei onnistunut. Yritä uudelleen."; render(); });
  }
  function enterMode() {
    const code = familyCode();
    if (!code) return;
    fetch("api/varaukset/koodi", { method: "POST", headers: { "x-perhekoodi": encodeURIComponent(code) } })
      .then((r) => r.json().catch(() => ({})).then((j) => ({ status: r.status, j })))
      .then((res) => {
        if (res.j.ok) { mode = true; me = store.get("joulu.me") || ""; }
        else {
          if (res.status === 403) store.set("joulu.koodi", "");
          flash = res.j.error || "Varaaminen ei onnistunut.";
        }
        render();
      })
      .catch(() => { flash = "Varaaminen ei onnistunut. Yritä uudelleen."; render(); });
  }
  const cancelBtn = (id, label) => (canBook() ? ' <button type="button" class="x no-print" data-del="' + id +
    '" title="Peru varaus" aria-label="Peru varaus: ' + esc(label) + '">×</button>' : "");

  function toolbar(title, extra) {
    return notice() + '<div class="toolbar"><h2>' + esc(title) + '</h2><div class="tools">' + (extra || "") + printBtn + "</div></div>";
  }
  function dishes(meal) {
    if (!meal.dishes.length) return '<span class="empty">ruokalaji päättämättä</span>';
    return meal.dishes.map((d) =>
      d.recipe ? '<a href="#resepti/' + esc(d.recipe) + '">' + esc(d.name) + "</a>" : esc(d.name)).join(", ");
  }

  // ---------- Aikataulu ----------
  function itemsFor(day) {
    const items = [];
    // Workbook rows with the same meal name and time are one meal here; each row is a part of it.
    const groups = new Map();
    D.meals.filter((m) => m.date === day).forEach((m) => {
      const key = m.meal + "|" + (m.time || "");
      if (!groups.has(key)) {
        groups.set(key, { kind: "ateria", t: m.time, x: { meal: m.meal, time: m.time, parts: [] } });
        items.push(groups.get(key));
      }
      groups.get(key).x.parts.push(m);
    });
    D.saunas.filter((s) => s.date === day).forEach((s) => items.push({ kind: "sauna", t: s.start, x: s }));
    D.events.filter((e) => e.date === day).forEach((e) => items.push({ kind: "muu", t: e.start, x: e }));
    return items.sort((a, b) => (a.t || "99").localeCompare(b.t || "99"));
  }
  function involves(it) {
    const x = it.x;
    if (it.kind === "ateria") return x.parts.some((p) => ROLES.some((r) => p[r[0]].includes(me)));
    if (it.kind === "sauna") return x.everyone || x.who.includes(me) || x.heater.includes(me);
    return x.everyone || x.who.includes(me);
  }
  function rowHtml(it) {
    const x = it.x;
    let time, title, detail = "";
    if (it.kind === "ateria") {
      time = clock(x.time);
      title = '<span class="chip chip-ateria">Ateria</span>' + esc(cap(x.meal));
      const part = (p) => {
        const roles = ROLES.filter((r) => p[r[0]].length).map((r) =>
          '<span><span class="lbl">' + r[1] + "</span>" + names(p[r[0]]) + "</span>");
        return '<div class="detail">' + dishes(p) + "</div>" +
          (roles.length ? '<div class="roles">' + roles.join("") + "</div>" : "") +
          (p.note ? '<div class="note">' + esc(p.note) + "</div>" : "");
      };
      detail = x.parts.length === 1 ? part(x.parts[0])
        : '<ul class="parts">' + x.parts.map((p) => "<li>" + part(p) + "</li>").join("") + "</ul>";
    } else if (it.kind === "sauna") {
      time = span(x.start, x.end);
      title = '<span class="chip chip-sauna">Sauna</span>' + esc(cap(x.sauna));
      detail = '<div class="detail">' + group(x) +
        (x.heater.length ? ' <span class="note">· lämmittää ' + names(x.heater) + "</span>" : "") + "</div>";
    } else {
      time = span(x.start, x.end);
      title = '<span class="chip chip-muu">' + esc(x.type) + "</span>" + esc(x.title);
      const bits = [];
      if (x.place) bits.push(esc(x.place));
      if (!x.everyone) bits.push(names(x.who));
      if (bits.length) detail = '<div class="detail">' + bits.join(" · ") + "</div>";
    }
    if (x.note) detail += '<div class="note">' + esc(x.note) + "</div>";
    let cls = "row";
    if (me) cls += involves(it) ? (it.kind === "ateria" || !x.everyone ? " mine" : "") : (it.kind === "ateria" ? "" : " dim");
    return '<li class="' + cls + '"><div class="time">' + (time || "&nbsp;") + '</div><div><div class="title">' + title + "</div>" + detail + "</div></li>";
  }
  function viewAikataulu() {
    const today = todayIso();
    let html = toolbar("Aikataulu", mode ? mePicker() : ""); // booking starts from Keittiö or Saunat
    D.days.forEach((day) => {
      const items = itemsFor(day);
      html += '<section class="card' + (day === today ? " today" : "") + '" id="d-' + day + '"><h3>' + esc(dayLong(day)) +
        (special(day) ? ' <span class="special">' + special(day) + "</span>" : "") + "</h3>" +
        (items.length ? '<ul class="rows">' + items.map(rowHtml).join("") + "</ul>" : '<p class="pad empty">Ei ohjelmaa.</p>') +
        "</section>";
    });
    app.innerHTML = html;
    const el = document.getElementById("d-" + today);
    if (el && !viewAikataulu.scrolled) { el.scrollIntoView(); viewAikataulu.scrolled = true; }
  }

  // ---------- Keittiö ----------
  function viewKeittio() {
    let html = toolbar("Keittiövuorot", mePicker());
    if (canBook()) html += '<p class="hint no-print">Valitse nimesi kohdasta ”Kuka olet?” ja paina haluamasi vuoron kohdalta Varaa. Oman varauksen voi perua rastista.</p>';
    const roleCell = (m, r) => {
      const list = m[r[0]];
      const booked = (m.booked || []).filter((b) => b.role === r[0]);
      let h = list.map((n) => {
        const b = booked.find((x) => x.name === n);
        return person(n) + (b ? cancelBtn(b.id, n) : "");
      }).join(", ") || "avoin";
      if (canBook() && !(me && list.includes(me))) {
        h += ' <button type="button" class="book no-print" data-book="' +
          esc(JSON.stringify({ date: m.date, meal: m.meal, time: m.time, dishes: m.dishes.map((d) => d.name).join(", "), role: r[0] })) + '">Varaa</button>';
      }
      return "<td" + (list.length ? "" : ' class="open"') + ">" + h + "</td>";
    };
    html += '<section class="card"><div class="scroll"><table><thead><tr><th>Päivä</th><th>Ateria</th><th>Klo</th><th>Ruokalajit</th>' +
      ROLES.map((r) => "<th>" + r[1] + "</th>").join("") + "</tr></thead><tbody>";
    let prev = "";
    D.meals.forEach((m) => {
      const first = m.date !== prev;
      prev = m.date;
      html += "<tr" + (first ? ' class="daystart"' : "") + '><td class="day">' + (first ? esc(dayShort(m.date)) : "") + "</td><td>" +
        esc(cap(m.meal)) + "</td><td>" + clock(m.time) + "</td><td>" + dishes(m) + "</td>" +
        ROLES.map((r) => roleCell(m, r)).join("") + "</tr>";
    });
    html += "</tbody></table></div></section>";

    const diets = D.people.filter((p) => p.diet);
    if (diets.length) {
      html += '<section class="card"><h3>Ruokavaliot</h3><div class="pad">' +
        diets.map((p) => "<div><strong>" + esc(p.name) + ":</strong> " + esc(p.diet) + "</div>").join("") + "</div></section>";
    }
    app.innerHTML = html;
  }

  // ---------- Saunat ----------
  function viewSaunat() {
    let html = toolbar("Saunavuorot", mePicker());
    const hours = (from, to, pick) => {
      let o = "";
      for (let h = from; h <= to; h++) o += '<option value="' + String(h).padStart(2, "0") + ':00"' + (h === pick ? " selected" : "") + ">" + h + ".00</option>";
      return o;
    };
    if (canBook()) {
      html += '<section class="card no-print"><h3>Varaa saunavuoro</h3><div class="pad bookform" id="sauna-form">' +
        '<label>Päivä <select name="date">' + D.days.map((d) => '<option value="' + d + '">' + esc(dayShort(d)) + "</option>").join("") + "</select></label>" +
        '<label>Sauna <select name="sauna"><option value="ulkosauna">Ulkosauna</option><option value="sisäsauna">Sisäsauna</option></select></label>' +
        '<label>Alkaa <select name="start">' + hours(6, 23, 18) + "</select></label>" +
        '<label>Loppuu <select name="end">' + hours(7, 24, 19) + "</select></label>" +
        '<fieldset><legend>Ketkä</legend>' + D.people.map((p) => '<label class="who"><input type="checkbox" name="who" value="' + esc(p.name) + '"' +
          (p.name === me ? " checked" : "") + "> " + esc(p.name) + "</label>").join("") + "</fieldset>" +
        '<button type="button" data-sauna-book>Varaa vuoro</button></div></section>';
    }
    const col = (day, sauna) => {
      const list = D.saunas.filter((s) => s.date === day && s.sauna === sauna)
        .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
      return "<div><h4>" + cap(sauna) + "</h4>" + (list.length ? list.map((s) =>
        '<div class="shift"><span class="time">' + span(s.start, s.end) + "</span> " + group(s) +
        (s.id ? cancelBtn(s.id, span(s.start, s.end)) : "") +
        (s.heater.length ? '<div class="note">Lämmittää ' + names(s.heater) + "</div>" : "") +
        (s.note ? '<div class="note">' + esc(s.note) + "</div>" : "") + "</div>").join("") : '<p class="empty">Ei vuoroja.</p>') + "</div>";
    };
    D.days.forEach((day) => {
      html += '<section class="card"><h3>' + esc(dayLong(day)) +
        (special(day) ? ' <span class="special">' + special(day) + "</span>" : "") +
        '</h3><div class="saunas">' + col(day, "ulkosauna") + col(day, "sisäsauna") + "</div></section>";
    });
    app.innerHTML = html;
  }

  // ---------- Reseptit ----------
  function viewReseptit() {
    let html = toolbar("Reseptit");
    if (!D.recipes.length) {
      html += '<p class="empty">Reseptejä ei ole vielä lisätty.</p>';
    } else {
      html += '<ul class="recipe-list">' + D.recipes.map((r) =>
        '<li><a href="#resepti/' + esc(r.id) + '"><strong>' + esc(r.name) + '</strong><span class="note">' +
        [r.servings ? num(r.servings) + " annosta" : "", r.minutes ? num(r.minutes) + " min" : "",
          r.meals.map((m) => dayShort(m.date) + " " + m.meal).join(", ")].filter(Boolean).map(esc).join(" · ") +
        "</span></a></li>").join("") + "</ul>";
    }
    app.innerHTML = html;
  }
  function viewResepti(id) {
    const r = D.recipes.find((x) => x.id === id);
    if (!r) { app.innerHTML = '<p class="empty">Reseptiä ei löytynyt.</p><p><a href="#reseptit">← Reseptit</a></p>'; return; }
    const base = r.servings || 1;
    let portions = base;
    const ingredients = () => r.ingredients.map((i) =>
      '<li><span class="amt">' + (i.amount != null ? num(i.amount * portions / base) + " " + esc(i.unit || "") : "") + "</span><span>" +
      esc(i.item) + (i.note ? ' <span class="note">(' + esc(i.note) + ")</span>" : "") + "</span></li>").join("");
    app.innerHTML =
      '<p class="no-print"><a href="#reseptit">← Reseptit</a></p><article class="recipe"><div class="toolbar"><h2>' + esc(r.name) +
      '</h2><div class="tools">' + printBtn + "</div></div>" +
      '<p class="note">' + [r.minutes ? "Valmistusaika " + num(r.minutes) + " min" : "", r.note ? esc(r.note) : ""].filter(Boolean).join(" · ") + "</p>" +
      '<div class="portions"><label class="pick">Annoksia <input type="number" id="portions" min="1" step="1" value="' + num(base).replace(",", ".") + '"></label>' +
      r.meals.map((m) => '<button type="button" class="no-print" data-portions="' + m.eaters + '">' + esc(dayShort(m.date) + " " + m.meal) + ": " + num(m.eaters) + "</button>").join("") +
      '</div><div class="recipe-cols"><section class="card"><h3>Ainekset</h3><div class="pad"><ul class="ingredients" id="ings">' + ingredients() +
      '</ul></div></section><section class="card"><h3>Ohje</h3><div class="pad">' +
      (r.steps.length ? '<ol class="steps">' + r.steps.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ol>" : '<p class="empty">Ohje puuttuu.</p>') +
      (r.source ? '<p class="note">Lähde: ' + (/^https?:\/\//.test(r.source) ? '<a href="' + esc(r.source) + '" rel="noopener noreferrer">' + esc(r.source) + "</a>" : esc(r.source)) + "</p>" : "") +
      "</div></section></div></article>";
    const input = document.getElementById("portions");
    const update = () => { portions = parseFloat(input.value) || base; document.getElementById("ings").innerHTML = ingredients(); };
    input.addEventListener("input", update);
    app.querySelectorAll("[data-portions]").forEach((b) => b.addEventListener("click", () => { input.value = b.dataset.portions; update(); }));
  }

  // ---------- Kauppalista ----------
  function viewKauppalista() {
    let html = toolbar("Kauppalista");
    if (!D.shopping.length) {
      html += '<p class="empty">Kauppalista on tyhjä: aterioille ei ole vielä valittu reseptejä, joilla on ainekset.</p>';
    } else {
      html += '<p class="hint">Laskettu aterioiden resepteistä ja skaalattu syöjämäärään (lapsi = puoli annosta), lisäksi valmiina ostettavat. Rastit tallentuvat vain tälle laitteelle.</p>';
      D.shopping.forEach((c) => {
        html += '<section class="card"><h3>' + esc(CATS[c.category] || c.category) + '</h3><ul class="shop">' + c.items.map((i) => {
          const key = "joulu.shop." + c.category + "|" + i.item + "|" + (i.unit || "");
          return '<li><label><input type="checkbox" data-key="' + esc(key) + '"' + (store.get(key) === "1" ? " checked" : "") + '><span class="amt">' +
            (i.amount != null ? num(i.amount) + " " + esc(i.unit || "") : "") + "</span><span>" + esc(i.item) +
            "<small>" + esc(i.recipes.join(", ")) + "</small></span></label></li>";
        }).join("") + "</ul></section>";
      });
    }
    app.innerHTML = html;
  }

  // ---------- router ----------
  // ---------- Huomiot (for whoever edits the workbook) ----------
  function viewHuomiot() {
    const w = D.warnings || [];
    app.innerHTML = '<div class="toolbar"><h2>Huomiot</h2></div><p class="hint">Excelin rivit, joita sivu ei osannut tulkita tai joista puuttuu jotain.</p>' +
      (w.length ? '<section class="card"><div class="pad">' + w.map((x) => "<div>" + esc(x) + "</div>").join("") + "</div></section>"
        : '<p class="empty">Ei huomioita.</p>');
  }

  const VIEWS = { aikataulu: viewAikataulu, keittio: viewKeittio, saunat: viewSaunat, reseptit: viewReseptit, kauppalista: viewKauppalista, huomiot: viewHuomiot };
  function render() {
    if (!D) return;
    const hash = decodeURIComponent(location.hash.slice(1)) || "aikataulu";
    const parts = hash.split("/");
    const view = parts[0] === "resepti" ? "reseptit" : (VIEWS[parts[0]] ? parts[0] : "aikataulu");
    document.querySelectorAll(".tabs a").forEach((a) => {
      if (a.dataset.view === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (parts[0] === "resepti") viewResepti(parts[1]); else VIEWS[view]();
    if (render.last && render.last !== hash) window.scrollTo(0, 0);
    render.last = hash;
  }
  app.addEventListener("click", (e) => {
    if (e.target.closest("[data-print]")) window.print();
    if (e.target.closest("[data-mode]")) { enterMode(); return; }
    if (e.target.closest("[data-mode-off]")) { mode = false; me = ""; render(); return; }
    const book = e.target.closest("[data-book]");
    if (book) {
      if (!me) { flash = "Valitse ensin nimesi kohdasta ”Kuka olet?”."; render(); window.scrollTo(0, 0); return; }
      const b = JSON.parse(book.dataset.book);
      send("POST", "api/varaukset", { kind: "keittio", date: b.date, meal: b.meal, time: b.time, dishes: b.dishes, role: b.role, name: me });
    }
    if (e.target.closest("[data-sauna-book]")) {
      const f = document.getElementById("sauna-form");
      const val = (n) => f.querySelector('[name="' + n + '"]').value;
      const who = Array.from(f.querySelectorAll('[name="who"]:checked')).map((c) => c.value);
      if (!who.length) { flash = "Valitse saunojat."; render(); return; }
      send("POST", "api/varaukset", { kind: "sauna", date: val("date"), sauna: val("sauna"), start: val("start"), end: val("end"), names: who });
    }
    const del = e.target.closest("[data-del]");
    if (del && window.confirm("Perutaanko varaus?")) send("DELETE", "api/varaukset/" + del.dataset.del);
  });
  app.addEventListener("change", (e) => {
    if (e.target.id === "me") { me = e.target.value; store.set("joulu.me", me); render(); }
    if (e.target.dataset.key) store.set(e.target.dataset.key, e.target.checked ? "1" : "0");
  });
  window.addEventListener("hashchange", render);

  function load() {
    return fetch("data.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      D = data;
      const g = D.generated || "";
      const n = (D.warnings || []).length;
      document.getElementById("updated").innerHTML =
        (g ? "Päivitetty " + esc(dm(g.slice(0, 10)) + g.slice(0, 4) + " klo " + clock(g.slice(11))) : "") +
        (D.source === "snapshot" ? " · varmuuskopio, tuoreinta versiota ei saatu ladattua" : "") +
        (D.source === "example" ? " · esimerkkidata" : "") +
        (n ? ' · <a href="#huomiot">' + n + (n === 1 ? " huomio" : " huomiota") + "</a>" : "");
      render();
    });
  }
  load().catch(() => { app.innerHTML = '<p class="empty">Tietojen lataus ei onnistunut. Yritä hetken päästä uudelleen.</p>'; });
})();
