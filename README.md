# advent of code + coffee

A terminal-flavoured tracker for doing [Advent of Code](https://adventofcode.com) alongside the
[Onyx Coffee Lab](https://onyxcoffeelab.com) advent coffee calendar. One puzzle, one cup, every day of December.

Live at **https://rahutchinson.github.io/advent-of-code-and-coffee/**

- The tree lights an ornament for each puzzle (gold `*` = both stars).
- The mug fills as coffees get logged.
- Keyboard: `←/→` day, `↑/↓` week, `[` `]` year, `t` today. Vim keys work too.

Solutions live in [rahutchinson/advent-of-code](https://github.com/rahutchinson/advent-of-code).

## Two versions

| | where | what it does |
|---|---|---|
| **public** | https://rahutchinson.github.io/advent-of-code-and-coffee/ | Read-only. Anyone can look. |
| **private** | http://ryan-optiplex-3080:8794/ (Tailscale/LAN only) | Same page with owner mode on: rate brews, log puzzles. |

The private site is `server/aocc_server.py` (Python stdlib) running from a git checkout on the Optiplex
as the `aocc` systemd user service. Saves edit `data/<year>.json`, commit, and a background worker pushes
to GitHub, which republishes the public site. The badge in the status bar shows whether your latest
save is out yet. It also pulls every 5 minutes, so edits pushed from elsewhere show up.

### Puzzle tracking

`tools/aoc_track.py` runs on the Optiplex every 10 minutes in December (`aoc-track.timer`). It pulls the
private solutions repo [rahutchinson/advent-of-code](https://github.com/rahutchinson/advent-of-code) and
reads `<year>/dayN/`:

- a day folder (or `dayN*.go` file) with code = started
- code that prints or names `Part 1` = ★, `Part 2` = ★★ (commented-out lines don't count)
- first commit time = when you solved it, shown as time after unlock

It sends that to the private server, which merges it (stars only go up, your notes are kept) and
publishes. Only stars, times and language go public. Solution links show only on the private site.

Deploy or update it with `server/deploy.sh` (needs Tailscale SSH approval the first time).

## Rating brews

Each coffee gets two brews. On the private site, open a day and hit **Rate brew 1**: grind, temp,
steep, when it finished, a 1–10 rating, and whether it tasted sour or bitter. Brew 2 opens pre-filled
with a suggested adjustment based on brew 1. A third slot, **Espresso**, logs a small Picopresso
shot on the hand grinder: grind (clicks), dose, yield and shot time, plus the same rating and taste.
The coffee's overall rating is the average of all its rated brews, espresso included.
**Edit puzzle** on the same page logs the title, stars, difficulty, notes and solution link.

## Logging a day

Use the private site, or edit `data/<year>.json` by hand and push. Every field is optional:

```json
{
  "day": 3,
  "aoc": {
    "title": "Mull It Over",
    "stars": 2,
    "difficulty": 3,
    "notes": "regex all the way down",
    "solution": "https://github.com/rahutchinson/advent-of-code/tree/main/2026/day3"
  },
  "coffee": {
    "name": "Ethiopia Something Natural",
    "origin": "Ethiopia",
    "process": "Natural",
    "tasting": ["blueberry", "jasmine"],
    "aroma": "fruity",
    "brew": "V60, 20g : 320g",
    "rating": 8,
    "notes": "best cup so far"
  }
}
```

`stars` is 0–2. `difficulty` is out of 10. `rating` is out of the year's `coffee.ratingScale`.
Doors unlock at midnight US Eastern, the same moment the puzzle drops.

## New year

Add `data/<year>.json` (copy the current one) and put the year first in `data/years.json`.

## Run locally

```sh
python3 -m http.server
```

## Brew guides → Hario Switch

`tools/onyx_to_switch.py` takes the text of Onyx's advent brew-guide page and fills each day's coffee
(name, region, variety, process, tasting notes) plus a Switch conversion of the Origami recipe. It never
overwrites a coffee you've already rated, noted, or hand-tuned.

```sh
python3 tools/onyx_to_switch.py guide.txt data/2026.json data/2023.json data/2024.json
```

All 24 days are in the data file, but the page hides each one until its door opens.
