# Cabin Christmas planner

A small website for one family gathering: the timetable, meals, kitchen and sauna
shifts, recipes and a shopping list, all generated from a single spreadsheet.
People can book free kitchen and sauna shifts on the page itself.

It was built for a Finnish family Christmas at a cabin, so the page and the
spreadsheet are in Finnish. Everything in this repository is example data with
invented people.

![The timetable view with example data](docs/screenshot.jpg)

## What it does

- **Aikataulu (timetable):** every day's meals, sauna shifts and other events in time order.
- **Keittiö (kitchen):** who cooks, helps and washes up at each meal.
- **Saunat (saunas):** shifts for two saunas, side by side.
- **Reseptit (recipes):** recipes with a portion scaler.
- **Kauppalista (shopping list):** summed from the recipes used at the meals and scaled
  to the number of eaters, plus things bought ready-made. Tick-offs stay on the device.
- **Booking:** with a shared family code, anyone can take an open kitchen role or
  create a sauna shift, and cancel it again.
- Every view prints cleanly.

## How it works

```
Google Drive: one workbook  --Worker-->  /data.json  -->  static page (vanilla JS)
                                             ^
                              D1 database: bookings made on the page
```

- The workbook is a Google Sheet (or an uploaded `.xlsx`). Edit it and the page
  follows within about a minute. No deploy is needed for content.
- A Cloudflare Worker reads the workbook with a read-only Google service account,
  turns it into JSON and serves the static page.
- Bookings are stored in a Cloudflare D1 database and laid over the workbook's data.
  The workbook itself is never written.
- If the workbook cannot be read, the page serves `site/snapshot.json`, a copy
  bundled at deploy time.

| Path | What it is |
|---|---|
| `site/` | The page: `index.html`, `app.js`, `style.css`, and `snapshot.json` |
| `src/worker.js` | Serves the page, `/data.json` and `/api/*` |
| `src/build.js` | Workbook to JSON. The only file that knows tab and column names |
| `src/bookings.js` | Booking API and the overlay of bookings on the data |
| `src/xlsx.js`, `src/google.js` | A minimal `.xlsx` reader and the service-account token |
| `schema.sql` | The one table bookings live in |
| `scripts/make_example.py` | Writes `example/workbook.xlsx` |
| `scripts/snapshot.mjs` | Builds `site/snapshot.json` from a workbook |
| `docs/workbook.md` | Every tab and column of the workbook, in English |

## Try it locally

You need Node.js 20 or newer. No Google or Cloudflare account is needed for this part.

```
npm install
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```

Open http://127.0.0.1:8777. The page shows the example data, and its footer says
"esimerkkidata". To try booking, open Keittiö, press "Varaa vuoroja" and type the
code from `.dev.vars` (`change-me` unless you changed it).

## Use it for your own gathering

### 1. Make your workbook

1. Upload `example/workbook.xlsx` to a Google Drive folder and open it.
2. Choose File → Save as Google Sheets, then replace the example rows with your own.
   [docs/workbook.md](docs/workbook.md) explains each tab.
3. Copy the file id from the sheet's address: the long part between `/d/` and `/edit`.

### 2. Let the Worker read it

1. In Google Cloud, create a project, enable the Google Drive API and create a
   service account with a JSON key.
2. Share the workbook (or its folder) with the service account's email address as a viewer.

### 3. Deploy to Cloudflare

```
npx wrangler login
npx wrangler d1 create cabin-christmas
```

Put the database id that prints, and your workbook's file id, into `wrangler.jsonc`. Then:

```
npm run db:remote
npx wrangler deploy
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_JSON
npx wrangler secret put FAMILY_CODE
```

For the first secret, paste the whole contents of the service account's key file.
For the second, choose the code your family will type. Without `FAMILY_CODE` the
page is read-only and shows no booking buttons.

To use your own hostname, uncomment `routes` in `wrangler.jsonc`.

### 4. Make it yours

- The title and the dates under it are in `site/index.html`.
- The year used for dates written without one, and the shopping-list categories,
  are at the top of `src/build.js`.
- Colours are CSS variables at the top of `site/style.css`.

## Privacy and security

- **The page is public.** Anyone with the address can read it. It is marked `noindex`,
  but that is a request to search engines, not access control. Use first names only,
  and no addresses or phone numbers. If you need real access control, put the Worker
  behind Cloudflare Access.
- **The family code only guards writing.** Anyone who knows it can book and cancel
  shifts for anyone on the list. It is a shared secret, not a login, and it is stored
  in the browser's local storage on each device.
- **The service account can only read**, and only what you share with it.
- Keep `.dev.vars` and the service-account key out of git. `.gitignore` covers
  `.dev.vars` and any `.xlsx` other than the example.

## Limits worth knowing

- Tab names and header rows in the workbook must stay exactly as they are.
- A dish links to its recipe only when the two names match exactly.
- Dish lists split on commas and on the word "ja" (and), so "Kahvi ja tee" becomes two dishes.
- A booking is tied to a meal's date, name, time and dishes. Change any of those in
  the workbook and the booking drops out of view.
- Sauna shifts run on full hours and cannot overlap in the same sauna.
- A child counts as half a portion.
- The interface is in Finnish only, and there are no automated tests.

## License

MIT. See [LICENSE](LICENSE).
