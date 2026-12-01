# advent of code + coffee

A terminal-flavoured tracker for doing [Advent of Code](https://adventofcode.com) alongside the
[Onyx Coffee Lab](https://onyxcoffeelab.com) advent coffee calendar. One puzzle, one cup, every day of December.

Live at **https://rahutchinson.github.io/advent-of-code-and-coffee/**

- The tree lights an ornament for each puzzle (gold `*` = both stars).
- The mug fills as coffees get logged.
- Keyboard: `←/→` day, `↑/↓` week, `[` `]` year, `t` today. Vim keys work too.

Solutions live in [rahutchinson/advent-of-code](https://github.com/rahutchinson/advent-of-code).

## Rating brews

Each coffee gets two brews. Open a day, hit **Rate brew 1**, and fill in grind, temp, steep, when it
finished, a 1–10 rating and whether it tasted sour or bitter. Brew 2 opens pre-filled with a suggested
adjustment based on brew 1. The coffee's overall rating is the average of its rated brews.

Saving commits straight to `data/<year>.json` through the GitHub API. The first save asks for a
[fine-grained token](https://github.com/settings/personal-access-tokens/new) with **Contents: read and
write** on this repo only. It's kept in that browser's localStorage ("Forget GitHub token" clears it).
Every github.io page under your account shares that storage, which is why the token should be scoped
to this one repo.

## Logging a day

Edit `data/<year>.json` and push. Every field is optional, so log what you have:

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
