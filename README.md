# advent of code + coffee

A terminal-flavoured tracker for doing [Advent of Code](https://adventofcode.com) alongside the
[Onyx Coffee Lab](https://onyxcoffeelab.com) advent coffee calendar. One puzzle, one cup, every day of December.

Live at **https://rahutchinson.github.io/advent-of-code-and-coffee/**

- The tree lights an ornament for each puzzle (gold `*` = both stars).
- The mug fills as coffees get logged.
- Keyboard: `←/→` day, `↑/↓` week, `[` `]` year, `t` today. Vim keys work too.

Solutions live in [rahutchinson/advent-of-code](https://github.com/rahutchinson/advent-of-code).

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
