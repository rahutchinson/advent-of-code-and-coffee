#!/usr/bin/env python3
"""Read Advent of Code progress out of the solutions repo and send it to the aocc server.

Runs on the Optiplex from a systemd timer. For the current year it:
  1. pulls the solutions checkout (rahutchinson/advent-of-code, private),
  2. finds each day's code under <year>/ (dayN/ folders or dayN*.ext files),
  3. counts stars from the parts the code prints ("Part 1", "part2", a day3part2.go file, ...),
  4. reads first/last commit times for that day,
  5. POSTs the summary to the aocc server (/api/aoc-sync), which merges, commits and publishes.

Only metadata leaves the private repo: stars, language, commit times and a link to the solution
folder (the page shows that link only in owner mode).

env: AOC_REPO_DIR (default ~/code/advent-of-code), AOC_REPO (default rahutchinson/advent-of-code),
     AOCC_URL (default http://127.0.0.1:8794), AOCC_DATA (default ../data next to this file)
"""
import json
import os
import re
import subprocess
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_DIR = Path(os.environ.get("AOC_REPO_DIR", "~/code/advent-of-code")).expanduser()
REPO = os.environ.get("AOC_REPO", "rahutchinson/advent-of-code")
AOCC_URL = os.environ.get("AOCC_URL", "http://127.0.0.1:8794")
DATA = Path(os.environ.get("AOCC_DATA", HERE.parent / "data"))

LANGS = {".go": "Go", ".py": "Python", ".kt": "Kotlin", ".rs": "Rust", ".ts": "TypeScript", ".js": "JavaScript",
         ".java": "Java", ".rb": "Ruby", ".c": "C", ".cpp": "C++", ".zig": "Zig", ".swift": "Swift", ".hs": "Haskell"}
DAY_RE = re.compile(r"day[ _-]?0?(\d{1,2})(?!\d)", re.I)
PART_RE = re.compile(r"part[ _-]?([12])(?!\d)", re.I)
LINE_COMMENT = re.compile(r"^\s*(//|#|--)")


def git(*args):
    return subprocess.run(["git", *args], cwd=REPO_DIR, capture_output=True, text=True, check=True).stdout


def ensure_repo():
    if not (REPO_DIR / ".git").exists():
        subprocess.run(["gh", "repo", "clone", REPO, str(REPO_DIR), "--", "-q"], check=True)
        subprocess.run(["git", "config", "credential.helper", "!gh auth git-credential"], cwd=REPO_DIR, check=True)
    git("pull", "-q", "--ff-only")


def parts_in(path):
    """Which parts this file implements: from its name, and from non-comment lines that mention a part."""
    found = {int(m) for m in PART_RE.findall(path.name)}
    try:
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            if not LINE_COMMENT.match(line):
                found.update(int(m) for m in PART_RE.findall(line))
    except OSError:
        pass
    return found


def scan(year):
    root = REPO_DIR / str(year)
    if not root.is_dir():
        return {}
    files = defaultdict(list)
    for p in root.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in LANGS:
            continue
        rel = p.relative_to(root)
        m = None
        for part in rel.parts:  # first path piece that names a day: day3/, Day03.go, ...
            m = DAY_RE.search(part)
            if m:
                break
        if m and 1 <= int(m[1]) <= 25:
            files[int(m[1])].append(p)

    out = {}
    for day, paths in sorted(files.items()):
        parts = set()
        for p in paths:
            parts |= parts_in(p)
        rels = [str(p.relative_to(REPO_DIR)) for p in paths]
        times = git("log", "--format=%aI", "--", *rels).split()
        top = Path(rels[0]).parts[:2]  # <year>/<dayN> folder, or the file itself
        link_path = "/".join(top) if len(Path(rels[0]).parts) > 2 else rels[0]
        kind = "tree" if len(Path(rels[0]).parts) > 2 else "blob"
        lang = max({LANGS[p.suffix.lower()] for p in paths}, key=lambda l: sum(LANGS[p.suffix.lower()] == l for p in paths))
        out[day] = {
            "started": True,
            "stars": 2 if {1, 2} <= parts or 2 in parts else (1 if parts else 0),
            "language": lang,
            "solution": f"https://github.com/{REPO}/{kind}/main/{link_path}",
            "firstCommit": times[-1] if times else None,
            "lastCommit": times[0] if times else None,
        }
    return out


def main():
    year = int(sys.argv[1]) if len(sys.argv) > 1 else json.loads((DATA / "years.json").read_text())[0]
    ensure_repo()
    days = scan(year)
    if not days:
        print(f"no {year} solutions in {REPO_DIR}/{year} yet")
        return
    req = urllib.request.Request(f"{AOCC_URL}/api/aoc-sync", method="POST",
                                 data=json.dumps({"year": year, "days": days}).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.load(r)
    print(f"{year}: {len(days)} day(s) scanned; changed: {res.get('changed') or 'nothing'}")


if __name__ == "__main__":
    main()
