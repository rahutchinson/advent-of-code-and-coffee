#!/usr/bin/env python3
"""Private, editable copy of advent of code + coffee.

Serves the same static site as GitHub Pages, but with owner mode on: brew ratings and
puzzle notes can be saved from the page. Saves edit data/<year>.json in this git
checkout, commit, and a background worker pushes to GitHub, which republishes the
public read-only site.

No auth: bind it somewhere only your tailnet/LAN can reach (like the Hub).

env: AOCC_PORT (default 8794), AOCC_BIND (default 0.0.0.0), AOCC_SYNC_SECS (default 300)
"""
import json
import os
import re
import subprocess
import threading
import time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
PORT = int(os.environ.get("AOCC_PORT", "8794"))
BIND = os.environ.get("AOCC_BIND", "0.0.0.0")
SYNC_SECS = int(os.environ.get("AOCC_SYNC_SECS", "300"))

write_lock = threading.Lock()
sync_wake = threading.Event()
status = {"pending": False, "lastPush": None, "lastError": None, "head": None}


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def git(*args, check=True):
    env = dict(os.environ)
    if not subprocess.run(["git", "config", "user.name"], cwd=ROOT, capture_output=True, text=True).stdout.strip():
        env.update(GIT_AUTHOR_NAME="aocc server", GIT_COMMITTER_NAME="aocc server",
                   GIT_AUTHOR_EMAIL="aocc@localhost", GIT_COMMITTER_EMAIL="aocc@localhost")
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, env=env, timeout=120)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {(r.stderr or r.stdout).strip()[:300]}")
    return r


# ── data edits ──

def years():
    return json.loads((DATA / "years.json").read_text(encoding="utf-8"))


def load(year):
    return json.loads((DATA / f"{year}.json").read_text(encoding="utf-8"))


def save(year, data, message):
    path = DATA / f"{year}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    git("add", str(path.relative_to(ROOT)))
    if git("diff", "--cached", "--quiet", check=False).returncode == 0:
        return  # nothing changed
    git("commit", "-q", "-m", message)
    status["pending"] = True
    sync_wake.set()


def entry_for(data, day):
    for e in data["entries"]:
        if e["day"] == day:
            return e
    e = {"day": day}
    data["entries"].append(e)
    data["entries"].sort(key=lambda x: x["day"])
    return e


def text(v, limit=600):
    if v is None:
        return None
    v = str(v).strip()
    return v[:limit] or None


def clean(d):
    return {k: v for k, v in d.items() if v is not None}


def apply_brew(body):
    year, day, idx = int(body["year"]), int(body["day"]), int(body["idx"])
    b = body["brew"]
    rating = int(b["rating"])
    if year not in years() or not 1 <= day <= 31 or idx not in (0, 1, 2) or not 1 <= rating <= 10:
        raise ValueError("year, day, brew number or rating out of range")
    taste = b.get("taste")
    if taste is not None:
        taste = int(taste)
        if not -2 <= taste <= 2:
            raise ValueError("taste must be -2..2")
    brew = clean({
        "date": text(b.get("date"), 10) or time.strftime("%Y-%m-%d"),
        "rating": rating,
        "taste": taste,
        # brews 0-1 are filter (grind/temp/steep/drain); brew 2 is espresso (grind/dose/yield/time)
        **{k: text(b.get(k), 40) for k in ("grind", "temp", "steep", "drain", "dose", "yield", "time", "method")},
        "notes": text(b.get("notes")),
    })
    with write_lock:
        data = load(year)
        e = entry_for(data, day)
        coffee = e.setdefault("coffee", {})
        brews = coffee.get("brews") or []
        while len(brews) < max(2, idx + 1):
            brews.append(None)
        brews[idx] = brew
        coffee["brews"] = brews
        save(year, data, f"Day {day}: {'espresso' if idx == 2 else f'brew {idx + 1}'} rated {rating}/10")
        return data


def apply_aoc(body):
    year, day = int(body["year"]), int(body["day"])
    a = body["aoc"]
    data = load(year)
    if year not in years() or not 1 <= day <= data["aoc"]["days"]:
        raise ValueError("no puzzle on that day")
    stars = int(a.get("stars") or 0)
    diff = a.get("difficulty")
    diff = int(diff) if diff not in (None, "") else None
    if not 0 <= stars <= 2 or (diff is not None and not 1 <= diff <= 10):
        raise ValueError("stars must be 0-2 and difficulty 1-10")
    sol = text(a.get("solution"), 300)
    if sol and not re.match(r"https?://", sol):
        raise ValueError("solution must be a link")
    with write_lock:
        data = load(year)
        e = entry_for(data, day)
        e["aoc"] = clean({
            **(e.get("aoc") or {}),
            "title": text(a.get("title"), 120) or "",
            "stars": stars,
            "difficulty": diff,
            "notes": text(a.get("notes"), 2000) or "",
            "solution": sol or "",
        })
        save(year, data, f"Day {day}: puzzle {'★' * stars or 'notes'}")
        return data


def apply_aoc_sync(body):
    """Merge what tools/aoc_track.py read from the solutions repo. Hand-entered title/notes/difficulty
    are kept; stars only go up (so a manual ★★ isn't undone by a missed "part 2" marker)."""
    year = int(body["year"])
    if year not in years():
        raise ValueError("unknown year")
    changed = []
    with write_lock:
        data = load(year)
        for day_s, info in body["days"].items():
            day = int(day_s)
            if not 1 <= day <= data["aoc"]["days"]:
                continue
            e = entry_for(data, day)
            old = dict(e.get("aoc") or {})
            new = dict(old)
            stars = int(info.get("stars") or 0)
            if not 0 <= stars <= 2:
                continue
            new["stars"] = max(int(old.get("stars") or 0), stars)
            new["started"] = True
            for k in ("language", "solution", "firstCommit", "lastCommit"):
                v = text(info.get(k), 300)
                if v:
                    new[k] = v
            if new != old:
                e["aoc"] = new
                changed.append(f"day {day} {'★' * new['stars'] or 'started'}")
        if changed:
            save(year, data, "AoC sync: " + ", ".join(changed))
        return {"changed": changed}


# ── git sync worker: push our commits, pull anything pushed from elsewhere ──

def sync_loop():
    while True:
        sync_wake.wait(SYNC_SECS)
        sync_wake.clear()
        with write_lock:
            try:
                git("pull", "--rebase", "-q")
            except RuntimeError as err:
                git("rebase", "--abort", check=False)
                status["lastError"] = f"pull failed: {err}"
                log(status["lastError"])
                continue
            ahead = git("rev-list", "--count", "@{u}..HEAD", check=False).stdout.strip()
            if ahead and ahead != "0":
                try:
                    git("push", "-q")
                    status["lastPush"] = time.strftime("%Y-%m-%d %H:%M:%S")
                    status["lastError"] = None
                    log("pushed", ahead, "commit(s)")
                except RuntimeError as err:
                    status["lastError"] = f"push failed: {err}"
                    log(status["lastError"])
                    continue
            status["pending"] = False
            status["head"] = git("rev-parse", "--short", "HEAD").stdout.strip()


# ── http ──

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):
        if not self.path.startswith(("/api/status",)):
            log(self.address_string(), fmt % args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, obj, code=HTTPStatus.OK):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/config.js":
            body = b'window.AOCC = { mode: "owner" };\n'
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if p == "/api/status":
            return self.send_json(status)
        parts = Path(p).parts
        if any(x.startswith(".") for x in parts) or (len(parts) > 1 and parts[1] in ("server", "tools")):
            return self.send_error(HTTPStatus.NOT_FOUND)
        return super().do_GET()

    def do_POST(self):
        routes = {"/api/brew": apply_brew, "/api/aoc": apply_aoc, "/api/aoc-sync": apply_aoc_sync}
        fn = routes.get(self.path)
        if not fn:
            return self.send_error(HTTPStatus.NOT_FOUND)
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n > 100000:
                raise ValueError("request too large")
            body = json.loads(self.rfile.read(n) or b"{}")
            result = fn(body)
            if fn is apply_aoc_sync:
                return self.send_json({"ok": True, **result})
            self.send_json({"ok": True, "data": result})
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as err:
            self.send_json({"ok": False, "error": str(err)}, HTTPStatus.BAD_REQUEST)
        except RuntimeError as err:
            log("save failed:", err)
            self.send_json({"ok": False, "error": str(err)}, HTTPStatus.INTERNAL_SERVER_ERROR)


def main():
    status["head"] = git("rev-parse", "--short", "HEAD", check=False).stdout.strip()
    threading.Thread(target=sync_loop, daemon=True).start()
    sync_wake.set()  # pull once at startup
    srv = ThreadingHTTPServer((BIND, PORT), Handler)
    log(f"aocc owner site on http://{BIND}:{PORT}/ serving {ROOT}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
