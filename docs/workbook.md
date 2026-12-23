# The workbook

The page is built from one workbook with eight tabs. `src/build.js` finds tabs and
columns by name, so the Finnish tab names and header rows must stay as they are.
`example/workbook.xlsx` has every tab filled with example rows.

General rules:

- Dates are written `23.12.2026` (or as real date cells); times `9:00`.
- A date without a year gets the year set at the top of `src/build.js`.
- Several names in one cell are separated by commas.
- An empty `Ketkä` (who) cell, or `kaikki`, means everyone.
- Rows the build cannot interpret are listed on the page under the footer link "huomiot".

## Väki (people)

| Column | Meaning |
|---|---|
| `Nimi` | First name. Other tabs must use exactly this spelling |
| `Ryhmä` | `aikuinen` (adult) or `lapsi` (child, counts as half a portion) |
| `Saapuu`, `Lähtee` | Arrival and departure dates. They decide how many eat at each meal |
| `Ruokavalio / allergiat` | Diet or allergies, shown on the kitchen view |
| `Huom` | Note |

## Ohjelma (programme)

Everything that is not a meal or a sauna shift.

| Column | Meaning |
|---|---|
| `Pvm` | Date |
| `Alkaa`, `Loppuu` | Start and end time. Without a start time the event shows last in its day |
| `Tapahtuma` | Title |
| `Tyyppi` | `meno`, `vierailu`, `perinne`, `ulkoilu` or `muu`. Shown as a label |
| `Paikka` | Place |
| `Ketkä` | Who takes part |
| `Huom` | Note |

## Ateriat (meals)

One row per meal, or several rows for one meal.

| Column | Meaning |
|---|---|
| `Pvm` | Date |
| `Ateria` | The meal's name, for example `aamiainen`, `lounas`, `päivällinen`, `jouluateria` |
| `Klo` | Time |
| `Ruokalajit` | Dishes, comma-separated. A dish named exactly like a recipe links to it, and its ingredients go on the shopping list. Other dishes show by name only |
| `Pääkokki`, `Apukokki`, `Tiskitonttu` | Head cook, assistant and dishwasher. Leave empty for people to book on the page |
| `Syöjiä` | Number of eaters. Leave empty to count from `Väki` |
| `Huom` | Note |

Rows with the same `Pvm`, `Ateria` and `Klo` are shown as one meal in the timetable,
with each row as a line inside it. The kitchen view keeps them as separate rows, so
each dish can have its own cooks.

## Saunat (sauna shifts)

| Column | Meaning |
|---|---|
| `Pvm` | Date |
| `Sauna` | `ulkosauna` (outdoor) or `sisäsauna` (indoor) |
| `Alkaa`, `Loppuu` | Start and end time |
| `Ketkä` | Who |
| `Lämmittäjä` | Who heats it |
| `Huom` | Note |

Shifts booked on the page appear beside these and cannot overlap them.

## Reseptit (recipes)

| Column | Meaning |
|---|---|
| `Resepti` | Name. `Ateriat` and `Ainekset` refer to it |
| `Annoksia` | Servings the ingredient amounts are for. Leave empty and the amounts are used unscaled |
| `Valmistusaika (min)` | Time in minutes |
| `Lähde / linkki` | Source. A web address becomes a link |
| `Ohje` | Steps, one per line inside the cell (Alt+Enter) |
| `Huom` | Note |

## Ainekset (ingredients)

One row per ingredient per recipe.

| Column | Meaning |
|---|---|
| `Resepti` | The recipe's name |
| `Aines` | Ingredient. The same name and unit in several recipes sum to one shopping line |
| `Määrä`, `Yksikkö` | Amount and unit. Leave the amount empty for "some" |
| `Osasto` | Shopping-list section, see below |
| `Huom` | Note |

## Ostokset (other purchases)

Things to buy that belong to no recipe, such as ready-made dishes and breakfast
supplies. The columns are `Aines`, `Määrä`, `Yksikkö`, `Osasto` and `Huom`. These rows
go on the shopping list as they are, and `Huom` is shown under the item. The tab is optional.

## Shopping-list sections (`Osasto`)

| Value | Shown as |
|---|---|
| `kaapista` | Kaapista (tarkista): check the cupboard first. Always the first card |
| `vihannekset` | Vegetables |
| `hedelmat` | Fruit |
| `liha` | Meat |
| `kala` | Fish |
| `maitotuotteet` | Dairy |
| `leipa` | Bread |
| `kuivatuotteet` | Dry goods |
| `mausteet` | Spices |
| `pakaste` | Frozen |
| `valmiit` | Ready-made food |
| `juomat` | Drinks |
| `muu` | Other |
| `ei kauppaan` | Not bought (water). Shown in the recipe, left off the list. `Ainekset` only |

The list is in this order. To change it, edit `CATEGORIES` in `src/build.js` and the
labels in `CATS` in `site/app.js`.

## How amounts are scaled

For each meal, every recipe's ingredient amounts are multiplied by
eaters ÷ `Annoksia`. Eaters is the `Syöjiä` cell or, if it is empty, the people
present that day, with a child as half. A recipe used at two meals is counted twice.
If one cooking covers two meals, set `Annoksia` to the eaters of both meals together.
