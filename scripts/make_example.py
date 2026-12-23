# Writes example/workbook.xlsx: a planning workbook filled with invented people
# and food, in exactly the layout src/build.js reads. Use it as the template for
# your own workbook (upload it to Google Drive and edit it there).
# Usage: python scripts/make_example.py   (needs: pip install openpyxl)
from datetime import datetime, time
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

YEAR = 2026
HEAD = PatternFill("solid", fgColor="1D4A39")
D, T = "d.m.yyyy", "h:mm"
CATEGORIES = ["kaapista", "vihannekset", "hedelmat", "liha", "kala", "maitotuotteet", "leipa",
              "kuivatuotteet", "mausteet", "pakaste", "valmiit", "juomat", "muu"]


def day(d):
    return datetime(YEAR, 12, d)


def t(s):
    h, m = s.split(":")
    return time(int(h), int(m))


wb = Workbook()


def sheet(name, headers, widths, rows, formats=None, lists=None):
    ws = wb.active if not wb.active.max_column > 1 and wb.active.title == "Sheet" else wb.create_sheet()
    ws.title = name
    ws.append(headers)
    for c, w in enumerate(widths, 1):
        cell = ws.cell(1, c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = HEAD
        ws.column_dimensions[get_column_letter(c)].width = w
    for r in rows:
        ws.append(list(r))
    for row in ws.iter_rows(min_row=2, max_row=max(ws.max_row, 2)):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    for col, fmt in (formats or {}).items():
        for r in range(2, 300):
            ws[f"{col}{r}"].number_format = fmt
    for col, options in (lists or {}).items():
        dv = DataValidation(type="list", formula1='"' + ",".join(options) + '"', allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(f"{col}2:{col}300")
    ws.freeze_panes = "A2"
    return ws


# ---------------------------------------------------------------- Ohje (help)
sheet("Ohje", ["Mökkijoulu – suunnittelutiedosto"], [120], [
    ["Tämä tiedosto on joulusivun ainoa lähde. Muokkaa välilehtiä: sivu päivittyy itsestään noin minuutissa."],
    [None],
    ["Väki – osallistujat, saapuminen ja lähtö, ruokavaliot. Nimiä käytetään muilla välilehdillä täsmälleen samassa muodossa."],
    ["Ohjelma – muut tapahtumat (joulupukki, ulkoilu jne.). Ateriat ja saunat EIVÄT tule tänne, ne ovat omilla välilehdillään."],
    ["Ateriat – yksi rivi per ateria. Ruokalajit pilkulla erotettuna. Jos nimi on sama kuin Reseptit-välilehdellä, ruokalaji "
     "linkittyy reseptiin ja sen ainekset tulevat kauppalistalle. Muut (valmiina ostettavat) näkyvät pelkkänä nimenä."],
    ["Sama ateria usealla rivillä – rivit, joilla on sama Pvm, Ateria ja Klo, näkyvät aikataulussa yhtenä ateriana. "
     "Näin jokaiselle ruokalajille saa omat keittiövuorot."],
    ["Keittiövuorot – Pääkokki, Apukokki ja Tiskitonttu: nimet pilkulla erotettuna. Vuoroja voi varata myös suoraan sivulta."],
    ["Syöjiä – jätä tyhjäksi, niin määrä lasketaan Väki-välilehdestä (lapsi = puoli annosta). Kauppalista skaalautuu tämän mukaan."],
    ["Saunat – yksi rivi per saunavuoro. Sauna on joko ulkosauna tai sisäsauna. Vuoroja voi varata myös suoraan sivulta."],
    ["Reseptit – yksi rivi per resepti: annosmäärä, lähde ja ohje (vaiheet omille riveilleen solun sisällä, Alt+Enter)."],
    ["Ainekset – yksi rivi per aines per resepti. Kauppalista lasketaan näistä, skaalattuna aterian syöjämäärään. "
     "Osasto 'ei kauppaan' = aines näkyy reseptissä mutta ei kauppalistalla (esim. vesi)."],
    ["Ostokset – valmiina ostettavat ja muut ostokset, jotka eivät kuulu mihinkään reseptiin. Tulevat kauppalistalle sellaisenaan."],
    [None],
    ["Päivämäärät muodossa 23.12.2026, kellonajat muodossa 9:00. Jos Ketkä-sarake on tyhjä tai 'kaikki', tapahtuma koskee kaikkia."],
    ["Älä nimeä välilehtiä tai otsikkorivejä uudelleen: sivun rakentaja lukee ne nimen perusteella."],
])

# ---------------------------------------------------------------- Väki (people)
ADULTS = ["Aino", "Eero", "Helmi", "Onni", "Liisa", "Matti", "Saara", "Ville"]
people = [[n, "aikuinen", day(23), day(27), None, None] for n in ADULTS]
people[4][4] = "kasvissyöjä"
people[6][2] = day(24)
people[6][5] = "Tulee aattoaamuna."
people += [["Lumi", "lapsi", day(23), day(27), None, None], ["Otso", "lapsi", day(23), day(27), None, None]]
sheet("Väki", ["Nimi", "Ryhmä", "Saapuu", "Lähtee", "Ruokavalio / allergiat", "Huom"], [16, 12, 12, 12, 28, 30],
      people, {"C": D, "D": D}, {"B": ["aikuinen", "lapsi"]})

# ---------------------------------------------------------------- Ohjelma (programme)
sheet("Ohjelma", ["Pvm", "Alkaa", "Loppuu", "Tapahtuma", "Tyyppi", "Paikka", "Ketkä", "Huom"],
      [12, 8, 8, 40, 12, 22, 24, 36], [
    [day(23), t("15:00"), None, "Saapuminen ja mökin lämmitys", "meno", None, "kaikki", None],
    [day(24), t("12:00"), t("12:30"), "Joulurauhan julistus", "perinne", "olohuone, TV", "kaikki", None],
    [day(24), t("14:00"), t("15:00"), "Ulkoilua ja kuusen koristelu", "ulkoilu", "piha", "kaikki", None],
    [day(24), t("19:30"), t("20:00"), "Joulupukki", "perinne", "olohuone", "kaikki", None],
    [day(25), t("11:30"), t("13:00"), "Hiihtolenkki", "ulkoilu", "järven jää", "Eero, Helmi, Matti, Lumi", "Sään salliessa."],
    [day(26), t("13:00"), t("16:00"), "Vierailu naapurissa", "vierailu", None, "kaikki", None],
    [day(27), t("12:00"), t("14:00"), "Siivous ja lähtö", "meno", None, "kaikki", None],
], {"A": D, "B": T, "C": T}, {"E": ["meno", "vierailu", "perinne", "ulkoilu", "muu"]})

# ---------------------------------------------------------------- Ateriat (meals)
BREAKFAST = "Leipä, Juusto, Kurkku, Jugurtti, Kahvi ja tee"
sheet("Ateriat", ["Pvm", "Ateria", "Klo", "Ruokalajit", "Pääkokki", "Apukokki", "Tiskitonttu", "Syöjiä", "Huom"],
      [12, 14, 8, 48, 18, 18, 18, 9, 44], [
    [day(23), "päivällinen", t("18:00"), "Lohikeitto, Ruisleipä", "Onni", "Aino", None, None, "Saara tulee vasta aattona."],
    [day(24), "aamiainen", t("8:00"), BREAKFAST, None, None, None, None, "Omatoiminen."],
    [day(24), "aamupuuro", t("10:00"), "Riisipuuro, Luumukiisseli", "Helmi", None, "Matti", None, "Manteli puuroon."],
    # One meal on several rows: same date, name and time. Each row gets its own kitchen roles.
    [day(24), "jouluateria", t("17:30"), "Rosolli", "Aino", None, None, None, None],
    [day(24), "jouluateria", t("17:30"), "Graavilohi, Saaristolaisleipä", None, None, None, None, None],
    [day(24), "jouluateria", t("17:30"), "Joulukinkku, Sinappi", "Eero", None, None, None, "Kinkku paistetaan edellisenä yönä."],
    [day(24), "jouluateria", t("17:30"), "Uunijuurekset", "Liisa", "Ville", None, None, "Kasvispääruoka."],
    [day(24), "jouluateria", t("17:30"), "Lanttulaatikko, Porkkanalaatikko", None, None, None, None, "Ostetaan valmiina."],
    [day(24), "iltapala", t("21:00"), "Joulutortut, Glögi", None, None, None, None, None],
    [day(25), "aamiainen", t("9:00"), BREAKFAST, None, None, None, None, None],
    [day(25), "lounas", t("13:30"), "Aaton jouluruoat", None, None, None, None, None],
    [day(25), "päivällinen", t("18:00"), "Aaton jouluruoat, Uunijuurekset", None, None, None, None, None],
    [day(26), "aamiainen", t("9:00"), BREAKFAST, None, None, None, None, None],
    [day(26), "päivällinen", t("18:00"), "Lohikeitto, Ruisleipä", None, None, None, None, None],
    [day(27), "aamiainen", t("9:00"), "Riisipuuro, Luumukiisseli", None, None, None, None, None],
], {"A": D, "C": T},
      {"B": ["aamiainen", "aamupuuro", "lounas", "päivällinen", "jouluateria", "iltapala", "välipala", "kahvit"]})

# ---------------------------------------------------------------- Saunat
sheet("Saunat", ["Pvm", "Sauna", "Alkaa", "Loppuu", "Ketkä", "Lämmittäjä", "Huom"], [12, 12, 8, 8, 30, 16, 30], [
    [day(23), "ulkosauna", t("19:00"), t("21:00"), "kaikki", "Matti", None],
    [day(24), "ulkosauna", t("15:00"), t("16:00"), "Eero, Onni, Matti, Ville", "Eero", "Joulusauna."],
    [day(24), "sisäsauna", t("15:00"), t("16:00"), "Aino, Helmi, Lumi, Otso", "Aino", "Joulusauna."],
], {"A": D, "C": T, "D": T}, {"B": ["ulkosauna", "sisäsauna"]})

# ---------------------------------------------------------------- Reseptit + Ainekset
RECIPES = [  # name, servings, minutes, steps, note, ingredients (item, amount, unit, category, note)
    ("Riisipuuro", 6, 60, [
        "Kiehauta vesi kattilassa, lisää riisi ja keitä, kunnes vesi on imeytynyt.",
        "Lisää maito ja kuumenna kiehuvaksi koko ajan sekoittaen.",
        "Hauduta miedolla lämmöllä kannen alla noin 45 min, sekoita välillä.",
        "Mausta suolalla. Tarjoa kanelin ja sokerin kanssa.",
    ], "Piilota puuroon yksi manteli.", [
        ("puuroriisi", 2.5, "dl", "kuivatuotteet", None), ("vesi", 2.5, "dl", "ei kauppaan", None),
        ("maito", 1, "l", "maitotuotteet", None), ("suola", 0.5, "tl", "kaapista", None),
        ("kaneli", None, None, "mausteet", "tarjoiluun"), ("sokeri", None, None, "kaapista", "tarjoiluun"),
        ("manteli", 1, "kpl", "kuivatuotteet", None),
    ]),
    ("Lohikeitto", 4, 40, [
        "Kuori ja kuutioi perunat ja porkkanat. Hienonna sipuli.",
        "Kuullota sipuli voissa kattilassa. Lisää perunat, porkkanat ja vesi ja keitä noin 15 min, kunnes kasvikset ovat kypsiä.",
        "Lisää kuutioitu lohi ja kerma. Kuumenna kiehumispisteeseen ja anna lohen kypsyä 5 min.",
        "Mausta suolalla, pippurilla ja tillillä.",
    ], None, [
        ("lohifilee", 400, "g", "kala", None), ("peruna", 600, "g", "vihannekset", None),
        ("porkkana", 2, "kpl", "vihannekset", None), ("sipuli", 1, "kpl", "vihannekset", None),
        ("voi", 1, "rkl", "maitotuotteet", None), ("vesi", 8, "dl", "ei kauppaan", None),
        ("ruokakerma", 2, "dl", "maitotuotteet", None), ("tilli", 1, "ruukku", "vihannekset", None),
        ("suola", 1, "tl", "kaapista", None), ("mustapippuri", None, None, "kaapista", None),
    ]),
    ("Rosolli", 8, 30, [
        "Kuutioi keitetyt punajuuret, porkkanat ja perunat sekä omena, suolakurkku ja sipuli.",
        "Sekoita kuutiot varovasti kulhossa.",
        "Vatkaa kerma löysäksi vaahdoksi ja mausta etikalla, sokerilla ja punajuuriliemellä. Tarjoa kastike erikseen.",
    ], "Kasvikset voi keittää edellisenä päivänä.", [
        ("punajuuri, keitetty", 500, "g", "vihannekset", None), ("porkkana", 3, "kpl", "vihannekset", None),
        ("peruna", 3, "kpl", "vihannekset", None), ("omena", 1, "kpl", "hedelmat", None),
        ("suolakurkku", 2, "kpl", "kuivatuotteet", None), ("sipuli", 1, "kpl", "vihannekset", None),
        ("kuohukerma", 2, "dl", "maitotuotteet", "kastike"), ("etikka", 1, "tl", "kaapista", "kastike"),
        ("sokeri", 1, "tl", "kaapista", "kastike"),
    ]),
    ("Uunijuurekset", 6, 60, [
        "Kuumenna uuni 200 asteeseen.",
        "Kuori ja lohko juurekset ja sipulit. Sekoita öljyyn, hunajaan ja mausteisiin.",
        "Levitä uunipellille ja paahda noin 45 min, kääntele kerran.",
    ], None, [
        ("lanttu", 500, "g", "vihannekset", None), ("porkkana", 4, "kpl", "vihannekset", None),
        ("palsternakka", 3, "kpl", "vihannekset", None), ("punasipuli", 2, "kpl", "vihannekset", None),
        ("rypsiöljy", 3, "rkl", "kaapista", None), ("hunaja", 1, "rkl", "mausteet", None),
        ("timjami, kuivattu", 1, "tl", "mausteet", None), ("suola", 1, "tl", "kaapista", None),
    ]),
    ("Joulutortut", 16, 45, [
        "Sulata torttutaikinalevyt ja leikkaa jokainen neljään neliöön.",
        "Leikkaa kulmista viillot keskustaa kohti ja taita joka toinen kärki keskelle tähdeksi.",
        "Nosta keskelle nokare luumumarmeladia. Paista 225 asteessa noin 10 min.",
        "Sihtaa jäähtyneiden torttujen päälle tomusokeria.",
    ], None, [
        ("torttutaikinalevyt", 1, "pkt", "pakaste", None), ("luumumarmeladi", 1, "prk", "kuivatuotteet", None),
        ("tomusokeri", None, None, "kuivatuotteet", "koristeluun"),
    ]),
]
sheet("Reseptit", ["Resepti", "Annoksia", "Valmistusaika (min)", "Lähde / linkki", "Ohje", "Huom"],
      [26, 10, 12, 30, 80, 36], [[n, s, m, None, "\n".join(steps), note] for n, s, m, steps, note, _ in RECIPES])
sheet("Ainekset", ["Resepti", "Aines", "Määrä", "Yksikkö", "Osasto", "Huom"], [26, 28, 9, 10, 16, 30],
      [[n, *ing] for n, *_, ings in RECIPES for ing in ings], lists={"E": CATEGORIES + ["ei kauppaan"]})

# ---------------------------------------------------------------- Ostokset (extra purchases)
sheet("Ostokset", ["Aines", "Määrä", "Yksikkö", "Osasto", "Huom"], [38, 9, 10, 16, 44], [
    ["kinkku", 4, "kg", "liha", "jouluateria 24.12."],
    ["sinappi", 1, "prk", "mausteet", "kinkulle"],
    ["graavilohi", 400, "g", "kala", "jouluateria 24.12."],
    ["saaristolaisleipä", 1, "kpl", "leipa", "jouluateria 24.12."],
    ["lanttulaatikko, valmis", 700, "g", "valmiit", "jouluateria 24.12."],
    ["porkkanalaatikko, valmis", 700, "g", "valmiit", "jouluateria 24.12."],
    ["luumukiisseli", 2, "l", "valmiit", "puuron kanssa 24. ja 27.12."],
    ["glögi", 3, "l", "juomat", "iltapala 24.12."],
    ["ruisleipä", 3, "pkt", "leipa", "keitolle ja aamiaisille"],
    ["juusto leivälle", 500, "g", "maitotuotteet", "aamiaiset"],
    ["kurkku", 3, "kpl", "vihannekset", "aamiaiset"],
    ["jugurtti", 3, "kg", "maitotuotteet", "aamiaiset"],
    ["maito", 3, "l", "maitotuotteet", "kahviin ja juotavaksi"],
    ["kahvi", 1, "pkt", "juomat", None],
    ["tee", 1, "pkt", "juomat", None],
], lists={"D": CATEGORIES})

out = Path(__file__).resolve().parent.parent / "example" / "workbook.xlsx"
out.parent.mkdir(exist_ok=True)
wb.save(out)
print(f"{out}: {len(people)} people, {len(RECIPES)} recipes")
