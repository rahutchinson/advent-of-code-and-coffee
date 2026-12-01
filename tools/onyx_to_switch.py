#!/usr/bin/env python3
"""Turn Onyx's advent brew-guide text (rendered page, tags stripped) into
data/<year>.json coffee entries with a Hario Switch conversion.

usage: onyx_to_switch.py <guide.txt> <data/2026.json> [archive.json ...]

Existing entries keep their aoc block, and any coffee already logged
(rating/notes/recipe) is left alone. Only missing coffee data is filled in.
"""
import json, re, sys

SKIP = {"Onyx Overview", "Filter Guide", "Batch Brew Guide", "Traditional", "Modern",
        "Overview", "Filter", "Batch", "Guide", "Pours:", "Aiden Profile →", "Grind Sizes →"}
FIXES = {"Ethiopa": "Ethiopia", "Mullberry": "Mulberry"}


def parse(path):
    lines = [l.strip() for l in open(path, encoding="utf-8") if l.strip() and l.strip() not in SKIP]
    days, cur = [], None
    it = iter(range(len(lines)))
    for i in it:
        l = lines[i]
        if re.fullmatch(r"Day \d+", l) and i + 1 < len(lines) and not re.fullmatch(r"\d+|Day \d+", lines[i + 1]) \
                and lines[i + 1] != "Click a day to open its brew guide":
            cur = {"day": int(l.split()[1]), "name": lines[i + 1], "pours": []}
            days.append(cur)
            continue
        if cur is None:
            continue
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        if " | " in l and "tasting" not in cur:
            cur["tasting"] = [t.strip().lower() for t in l.split("|")]
        elif l in ("Region", "Variety", "Process Method", "Grind") and l.lower() not in cur:
            cur[l.split()[0].lower()] = nxt
        elif m := re.match(r"Water Temp: (\d+)", l):
            cur["temp"] = int(m[1])
        elif m := re.match(r"Dose: (\d+)g", l):
            cur["dose"] = int(m[1])
        elif m := re.match(r"Water: (\d+)g", l):
            cur["water"] = int(m[1])
        elif m := re.match(r"Brewer: (.+)", l):
            cur["brewer"] = m[1]
        elif m := re.match(r"Filter: (.+)", l):
            cur["filter"] = m[1]
        elif m := re.match(r"(\d+:\d\d) - (\w+) - (\d+)g", l):
            cur["pours"].append([m[1], m[2].lower(), int(m[3])])
        elif m := re.match(r"(\d+:\d\d) - Drain", l, re.I):
            cur["drain"] = m[1]
        if cur.get("drain") and l.startswith("56g"):
            cur = None  # batch-brew footer
    for d in days:
        for a, b in FIXES.items():
            d["name"] = d["name"].replace(a, b)
            d["tasting"] = [t.replace(a.lower(), b.lower()) for t in d.get("tasting", [])]
    return days


def secs(t):
    m, s = t.split(":")
    return int(m) * 60 + int(s)


def mmss(n):
    return f"{n // 60}:{n % 60:02d}"


def history(name, archives):
    key = name.lower()
    hits = []
    for arc in archives:
        for e in arc["entries"]:
            c = e.get("coffee") or {}
            n = (c.get("name") or "").lower()
            if n and n == key:
                r = c.get("rating")
                scale = arc["coffee"]["ratingScale"]
                bit = f"day {e['day']} of {arc['year']}"
                if r is not None:
                    bit += f" ({r}/{scale})"
                if c.get("notes"):
                    bit += f": \"{c['notes'].rstrip('.')}\""
                hits.append(bit)
    return hits


def switch(g, archives):
    proc = g.get("process", "").lower()
    fruity = any(k in proc for k in ("natural", "anaerobic", "ferment"))
    origami = int(g["grind"].rstrip("μm"))
    drain = secs(g["drain"])
    slow = drain >= secs("3:40")

    if fruity:
        temp, bump, steep = g["temp"], 40, secs("1:45")
        why = (f"{g['process']} coffees extract fast. With the valve closed the grounds sit in water the whole "
               f"time, so keep Onyx's {g['temp']}°F, grind about 40μm coarser, and drain early at {mmss(steep)} "
               f"so the fruit stays bright and doesn't go muddy.")
    else:
        temp, bump, steep = g["temp"] + 2, 60 if slow else 50, secs("2:15") if slow else secs("2:00")
        why = (f"Onyx's Origami takes {g['drain']} to finish. The Switch steeps with the valve closed, so the "
               f"water cools in the cone and nothing agitates the bed. Run {temp}°F to make up for that, and grind "
               f"{bump}μm coarser so the paper doesn't choke when you open the valve.")
        if slow:
            why += " This one drains slowly even on the Origami, so give it a longer 2:15 steep."
    grind = int(round((origami + bump) / 5) * 5)
    done = steep + 75
    past = history(g["name"], archives)
    if past:
        why += " You've had this before: " + "; ".join(past) + "."

    bloom = g["pours"][0][2] if g["pours"] else 40
    pours = ", ".join(f"{p[2]}g at {p[0]}" for p in g["pours"])
    return {
        "brewer": "Hario Switch",
        "dose": f"{g['dose']}g",
        "water": f"{g['water']}g",
        "temp": f"{temp}°F",
        "grind": f"~{grind}μm",
        "bloom": f"{bloom}g / 30s",
        "steep": mmss(steep),
        "steps": [
            ["0:00", f"Valve closed. Pour {bloom}g, swirl to wet all the grounds."],
            ["0:30", f"Pour to {g['water']}g in one steady spiral. Gentle swirl."],
            [mmss(steep), "Open the valve and let it drain."],
            [f"~{mmss(done)}", f"Done. If the drain runs past {mmss(done + 30)}, go coarser next time."],
        ],
        "why": why,
        "source": f"{g['brewer']} · {g['dose']}g : {g['water']}g · {g['temp']}°F · {g['grind']} · {g['drain']}",
        "onyx": {
            "brewer": g["brewer"], "filter": g.get("filter"), "temp": f"{g['temp']}°F",
            "dose": f"{g['dose']}g", "water": f"{g['water']}g", "grind": g["grind"],
            "pours": g["pours"], "drain": g["drain"], "pourSummary": pours,
        },
    }


def main():
    guide, data_path, *arcs = sys.argv[1:]
    archives = [json.load(open(a, encoding="utf-8")) for a in arcs]
    data = json.load(open(data_path, encoding="utf-8"))
    by_day = {e["day"]: e for e in data["entries"]}
    for g in parse(guide):
        coffee = {
            "name": g["name"],
            "origin": next((c for c in COUNTRIES if g["name"].startswith(c)), ""),
            "region": g.get("region", ""),
            "variety": g.get("variety", ""),
            "process": g.get("process", ""),
            "tasting": g.get("tasting", []),
            "brew": f"Hario Switch, {g['dose']}g : {g['water']}g",
            "rating": None,
            "notes": "",
        }
        if not coffee["origin"]:
            coffee["origin"] = ORIGIN_BY_NAME.get(g["name"], "")
        coffee["recipe"] = switch(g, archives)
        e = by_day.setdefault(g["day"], {"day": g["day"]})
        old = e.get("coffee") or {}
        if old.get("recipe"):  # already hand-tuned: just attach the Onyx original
            old["recipe"].setdefault("onyx", coffee["recipe"]["onyx"])
            continue
        for k, v in old.items():
            if v not in (None, "", []):
                coffee[k] = v
        e["coffee"] = coffee
    data["entries"] = [by_day[d] for d in sorted(by_day)]
    with open(data_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{len(by_day)} entries written to {data_path}")


COUNTRIES = ["Colombia", "Ethiopia", "Kenya", "India", "Costa Rica", "El Salvador", "Honduras",
             "Mexico", "Panama", "Guatemala", "Burundi", "Rwanda", "Peru", "Brazil"]
ORIGIN_BY_NAME = {"Framily": "Ethiopia", "Krampus": "Kenya"}

if __name__ == "__main__":
    main()
