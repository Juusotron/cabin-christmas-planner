-- Shift bookings made on the site (src/bookings.js).
-- npx wrangler d1 execute cabin-christmas --remote --file schema.sql   (--local for npm run dev)
CREATE TABLE IF NOT EXISTS varaukset (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,          -- keittio | sauna
  date TEXT NOT NULL,          -- 2026-12-24
  meal TEXT, time TEXT, role TEXT,      -- keittio: the meal's name and time, and paakokki | apukokki | tiskitonttu
  dishes TEXT,                          -- keittio: the workbook row's dishes, "A, B" (tells apart rows sharing a meal)
  sauna TEXT, alkaa TEXT, loppuu TEXT,  -- sauna: ulkosauna | sisäsauna, 15:30, 16:30
  names TEXT NOT NULL,         -- first names, comma-separated (keittio: one)
  created TEXT NOT NULL
);
