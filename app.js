// advent of code & coffee — static, reads data/<year>.json
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = { years: [], year: null, data: null, byDay: new Map(), sel: 1, cache: new Map(), editing: null, editingAoc: false, open: 0 };

  // ── time: doors open at midnight US Eastern (UTC-5 in December) ──
  const EST_OFFSET = 5 * 3600e3;
  const estNow = () => new Date(Date.now() - EST_OFFSET);
  function unlockedThrough(year, maxDay) {
    const n = estNow();
    const y = n.getUTCFullYear();
    if (year < y) return maxDay;
    if (year > y || n.getUTCMonth() < 11) return 0;
    return Math.min(n.getUTCDate(), maxDay);
  }
  function todayDay(year) {
    const n = estNow();
    return n.getUTCFullYear() === year && n.getUTCMonth() === 11 ? n.getUTCDate() : null;
  }

  // ── data helpers ──
  const totalDays = () => Math.max(state.data.aoc.days, state.data.coffee.days);
  const entry = (d) => state.byDay.get(d) || { day: d };
  const hasCoffee = (c) => c && (c.name || c.notes || c.rating != null || brewsOf(c).length);
  // "Drunk" means you've actually had it: a rated brew, an overall rating, or tasting notes.
  // Imported brew-guide info alone doesn't count.
  const drank = (c) => !!c && (c.rating != null || !!c.notes || brewsOf(c).some((b) => b.rating != null));
  const brewsOf = (c) => ((c && c.brews) || []).filter(Boolean);
  // Overall cup rating in the year's scale: explicit rating, else the average of rated brews.
  function cupRating(c) {
    if (!c) return null;
    if (c.rating != null) return c.rating;
    const rs = brewsOf(c).filter((b) => b.rating != null);
    if (!rs.length) return null;
    const avg10 = rs.reduce((s, b) => s + b.rating, 0) / rs.length;
    return Math.round((avg10 / 10) * state.data.coffee.ratingScale * 10) / 10;
  }
  const isSolvedOnly = (a) => a && a.solved && a.stars == null;
  function starCount(a) {
    if (!a) return 0;
    if (a.stars != null) return a.stars;
    return a.solved ? 2 : 0; // archive years: solved, stars unrecorded
  }
  const rating10 = (r) => (r == null ? null : (r / state.data.coffee.ratingScale) * 10);

  function bar(value, max, width, cls) {
    if (value == null) return `<span class="bar"><span class="off">${"·".repeat(width)}</span></span>`;
    const on = Math.round((value / max) * width);
    return `<span class="bar"><span class="${cls}">${"■".repeat(on)}</span><span class="off">${"·".repeat(width - on)}</span></span>`;
  }

  function starsHTML(a, day) {
    if (day > state.data.aoc.days) return `<span class="t-shut">  </span>`;
    if (isSolvedOnly(a)) return `<span class="k-green">✓</span>`;
    const s = starCount(a);
    if (s >= 2) return `<span class="k-gold">★★</span>`;
    if (s === 1) return `<span class="k-silver">★</span><span class="t-shut">☆</span>`;
    if (a && a.started) return `<span class="k-silver" title="in progress">··</span>`;
    return `<span class="t-shut">☆☆</span>`;
  }

  // "first commit 2h 14m after unlock" (puzzles drop at midnight US Eastern)
  function commitLine(day, x) {
    const t = Date.parse(x.firstCommit);
    if (isNaN(t)) return esc(x.firstCommit);
    const unlock = Date.UTC(state.year, 11, day) + EST_OFFSET;
    const mins = Math.round((t - unlock) / 60000);
    const when = new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (mins < 0) return esc(when);
    const h = Math.floor(mins / 60), m = mins % 60;
    const after = h >= 48 ? `${Math.round(h / 24)} days` : h ? `${h}h ${m}m` : `${m}m`;
    return `${esc(when)} <span class="dim">${after} after unlock</span>`;
  }

  // ── tree: one ornament per puzzle day ──
  function renderTree() {
    const days = state.data.aoc.days;
    const open = unlockedThrough(state.year, days);
    let rows = 1;
    while ((rows * (rows + 1)) / 2 < days) rows++;
    rows = Math.max(rows, 4);
    const width = rows * 2 + 1;
    const lines = [];
    const allDone = days > 0 && [...Array(days)].every((_, i) => starCount(entry(i + 1).aoc) >= 2);
    lines.push(" ".repeat(rows) + `<span class="${allDone ? "t-star" : "t-shut"}">★</span>`);
    let d = 1;
    for (let r = 1; r <= rows; r++) {
      let s = " ".repeat(rows - r) + `<span class="t-pine">/</span>`;
      for (let i = 0; i < 2 * r - 1; i++) {
        if (i % 2 === 0 && d <= days) {
          const a = entry(d).aoc;
          const st = starCount(a);
          let cls = "t-shut", ch = "·";
          if (d <= open) { cls = "t-open"; ch = "o"; }
          if (st === 1) { cls = "t-silv"; ch = "+"; }
          if (st >= 2) { cls = isSolvedOnly(a) ? "t-done" : "t-star"; ch = "*"; }
          if (d === state.sel) cls += " t-sel";
          s += `<span class="${cls}" data-day="${d}" title="Day ${d}">${ch}</span>`;
          d++;
        } else {
          s += `<span class="t-pine">${i % 2 ? "~" : "^"}</span>`;
        }
      }
      lines.push(s + `<span class="t-pine">\\</span>`);
    }
    const trunk = " ".repeat(rows - 1) + `<span class="t-trunk">|_|</span>`;
    lines.push(trunk);
    void width;
    $("#tree").innerHTML = `<span class="art-in">${lines.join("\n")}</span>`;

    const ents = [...Array(days)].map((_, i) => entry(i + 1).aoc);
    if (ents.some(isSolvedOnly)) {
      const solved = ents.filter((a) => a && a.solved).length;
      $("#tree-caption").innerHTML = `<b>${solved}</b> of ${days} puzzles solved`;
    } else {
      const got = ents.reduce((n, a) => n + starCount(a), 0);
      $("#tree-caption").innerHTML = `<b>${got}</b> of ${days * 2} stars`;
    }
  }

  // ── mug: fills as coffees are logged ──
  let steamTimer = null;
  function renderMug() {
    const cd = state.data.coffee.days;
    const logged = [...Array(cd)].filter((_, i) => drank(entry(i + 1).coffee)).length;
    const R = 5;
    const fill = logged === 0 ? 0 : Math.max(1, Math.round((logged / cd) * R));
    const handle = ["__ ", "  |", "  |", "__|", "   "];
    const body = [];
    for (let r = 0; r < R; r++) {
      const filled = R - r <= fill;
      const top = R - r === fill;
      const inner = filled
        ? `<span class="${top ? "m-crema" : "m-fill"}">${(top ? "~" : "▓").repeat(9)}</span>`
        : " ".repeat(9);
      body.push(`<span class="m-cup">  |</span>${inner}<span class="m-cup">|${handle[r]}</span>`);
    }
    const frames = [
      ["   (  )  (    ", "    )  (  )   "],
      ["    )  (  )   ", "   (  )  (    "],
      ["   ( (  ) )   ", "    ) )  (    "],
    ];
    const draw = (f) => {
      const steam = fill ? frames[f].map((l) => `<span class="m-steam">${l}</span>`) : ["              ", "              "];
      $("#mug").innerHTML = `<span class="art-in">${[
        ...steam,
        `<span class="m-cup">  .---------.   </span>`,
        ...body,
        `<span class="m-cup">  '---------'   </span>`,
      ].join("\n")}</span>`;
    };
    clearInterval(steamTimer);
    let f = 0;
    draw(f);
    if (fill && !reduceMotion) steamTimer = setInterval(() => draw((f = (f + 1) % frames.length)), 700);
    $("#mug-caption").innerHTML = `<b>${logged}</b> of ${cd} coffees drunk`;
  }

  // ── stats ──
  function renderStats() {
    const { aoc, coffee } = state.data;
    const ents = [...state.byDay.values()];
    const cups = ents.filter((e) => drank(e.coffee)).map((e) => ({ day: e.day, ...e.coffee }));
    const rated = cups.filter((c) => cupRating(c) != null);
    const avg = rated.length ? rated.reduce((s, c) => s + rating10(cupRating(c)), 0) / rated.length : null;
    const best = rated.slice().sort((a, b) => cupRating(b) - cupRating(a))[0];
    const diffs = ents.filter((e) => e.aoc && e.aoc.difficulty != null);
    const hardest = diffs.slice().sort((a, b) => b.aoc.difficulty - a.aoc.difficulty)[0];
    const solved = ents.filter((e) => e.day <= aoc.days && starCount(e.aoc) >= 2).length;

    const tally = (key) => {
      const m = new Map();
      cups.forEach((c) => c[key] && m.set(c[key], (m.get(c[key]) || 0) + 1));
      return [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
    };
    const origins = tally("origin");
    const maxO = origins[0]?.[1] || 1;

    const row = (k, v) => `<dl class="stat"><dt>${k}</dt><dd>${v}</dd></dl>`;
    let html = "";
    html += row("solved", `${bar(solved, aoc.days, 12, "on-grn")} ${solved}/${aoc.days}`);
    html += row("cups", `${bar(cups.length, coffee.days, 12, "on-gold")} ${cups.length}/${coffee.days}`);
    html += row("avg cup", avg == null ? `<span class="dim">no ratings yet</span>` : `${bar(avg, 10, 12, "on-red")} ${avg.toFixed(1)}/10`);
    html += row("best cup", best ? `${esc(best.name)} <span class="dim">d${best.day}</span>` : `<span class="dim">—</span>`);
    html += row("hardest", hardest ? `day ${hardest.day} <span class="dim">${hardest.aoc.difficulty}/10</span>` : `<span class="dim">—</span>`);
    html += row("lang", esc(aoc.language || "—"));
    if (origins.length) {
      html += `<p class="stats-sub">origins</p><div class="hist">`;
      origins.forEach(([o, n]) => {
        html += `<span>${esc(o)}</span>${bar(n, maxO, 10, "on-plm")}<span>${n}</span>`;
      });
      html += `</div>`;
    }
    $("#stats").innerHTML = html;
  }

  // ── calendar ──
  function renderCalendar() {
    const n = totalDays();
    const open = unlockedThrough(state.year, n);
    const today = todayDay(state.year);
    let html = "";
    for (let d = 1; d <= n; d++) {
      const e = entry(d);
      const sealed = d > open;
      const c = e.coffee;
      let cup = "";
      if (d <= state.data.coffee.days && drank(c)) {
        cup = cupRating(c) != null ? bar(rating10(cupRating(c)), 10, 5, "on-red") : `<span class="dim">☕</span>`;
      }
      const cls = ["door", sealed && "sealed", d === today && "today"].filter(Boolean).join(" ");
      html += `<button class="${cls}" role="gridcell" data-day="${d}" aria-selected="${d === state.sel}" ${sealed ? 'aria-disabled="true"' : ""} aria-label="December ${d}${sealed ? ", sealed" : ""}">
        <span class="num">${pad(d)}</span>
        <span class="st">${sealed ? "" : starsHTML(e.aoc, d)}</span>
        <span class="cup">${sealed ? "░░░░░" : cup}</span>
      </button>`;
    }
    $("#calendar").innerHTML = html;
    $("#cal-hint").textContent = state.data.coffee.calendar || "";
  }

  // ── detail panes ──
  function renderDetail() {
    const d = state.sel;
    const e = entry(d);
    const { aoc, coffee } = state.data;
    const open = d <= unlockedThrough(state.year, totalDays());

    // aoc pane
    let a = `<fieldset class="pane pane-aoc"><legend>advent of code <span class="dim">day ${pad(d)}</span></legend>`;
    if (d > aoc.days) {
      a += `<p class="title-big">No puzzle</p><p class="empty">Advent of Code ${state.year} runs ${aoc.days} days, so this one's just coffee.</p>`;
    } else if (!open) {
      a += `<p class="title-big">Sealed</p><p class="empty">Unlocks at midnight Eastern on December ${d}.</p>`;
    } else {
      const x = e.aoc || {};
      if (OWNER && state.editingAoc) {
        a += `<p class="title-big">${esc(x.title || `Day ${d}`)}</p>${aocForm(d, x)}`;
      } else {
      a += `<p class="title-big">${esc(x.title || `Day ${d}`)}</p><dl class="kv">`;
      a += `<dt>stars</dt><dd>${isSolvedOnly(x) ? '<span class="k-green">✓ solved</span>' : starsHTML(x, d)}</dd>`;
      a += `<dt>difficulty</dt><dd>${x.difficulty != null ? `${bar(x.difficulty, 10, 10, "on-blu")} ${x.difficulty}/10` : '<span class="dim">not rated</span>'}</dd>`;
      if (x.firstCommit) a += `<dt>committed</dt><dd>${commitLine(d, x)}</dd>`;
      if (x.language && x.language !== aoc.language) a += `<dt>language</dt><dd>${esc(x.language)}</dd>`;
      if (x.solution && (OWNER || !aoc.repoPrivate)) a += `<dt>solution</dt><dd><a href="${esc(x.solution)}" rel="noopener">${esc(x.solution.replace(/^https?:\/\/(www\.)?github\.com\//, ""))}</a></dd>`;
      a += `<dt>puzzle</dt><dd><a href="https://adventofcode.com/${state.year}/day/${d}" rel="noopener">adventofcode.com/${state.year}/day/${d}</a></dd>`;
      a += `</dl>`;
      a += x.notes ? `<p class="notes">${esc(x.notes)}</p>` : `<p class="empty">No notes yet.</p>`;
      if (OWNER) a += `<button type="button" class="ghost a-edit" data-aoc-edit>Edit puzzle</button>`;
      }
    }
    a += `</fieldset>`;

    // coffee pane
    let c = `<fieldset class="pane pane-coffee"><legend>coffee <span class="dim">day ${pad(d)}</span></legend>`;
    if (d > coffee.days) {
      c += `<p class="title-big">No coffee</p><p class="empty">The coffee calendar stops at ${coffee.days}.</p>`;
    } else if (!open) {
      c += `<p class="title-big">Sealed</p><p class="empty">Door ${d} stays shut until December ${d}.</p>`;
    } else if (!hasCoffee(e.coffee)) {
      c += `<p class="title-big">Unopened</p><p class="empty">Nothing logged for this cup yet.</p>`;
    } else {
      const x = e.coffee;
      const scale = coffee.ratingScale;
      c += `<p class="title-big">${esc(x.name || "Unnamed cup")}</p><dl class="kv">`;
      if (x.origin) c += `<dt>origin</dt><dd>${esc(x.origin)}${x.region ? ` <span class="dim">${esc(x.region)}</span>` : ""}</dd>`;
      if (x.variety) c += `<dt>variety</dt><dd>${esc(x.variety)}</dd>`;
      if (x.process) c += `<dt>process</dt><dd>${esc(x.process)}</dd>`;
      if (x.tasting?.length) c += `<dt>tasting</dt><dd class="chips">${x.tasting.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</dd>`;
      if (x.aroma) c += `<dt>aroma</dt><dd>${esc(x.aroma)}</dd>`;
      if (x.brew) c += `<dt>brew</dt><dd>${esc(x.brew)}</dd>`;
      const cr = cupRating(x);
      c += `<dt>rating</dt><dd>${cr != null ? `${bar(cr, scale, 10, "on-red")} ${cr}/${scale}${x.rating == null ? ' <span class="dim">avg of brews</span>' : ""}` : '<span class="dim">not rated</span>'}</dd>`;
      c += `</dl>`;
      if (x.notes) c += `<p class="notes">${esc(x.notes)}</p>`;
    }
    c += `</fieldset>`;

    // recipe pane
    let r = "";
    const rec = open && d <= coffee.days && e.coffee?.recipe;
    if (rec) {
      const spec = [["dose", rec.dose], ["water", rec.water], ["temp", rec.temp], ["grind", rec.grind], ["bloom", rec.bloom], ["steep", rec.steep]]
        .filter(([, v]) => v)
        .map(([k, v]) => `<div class="spec"><span class="dim">${k}</span><b>${esc(v)}</b></div>`).join("");
      const steps = (rec.steps || [])
        .map(([t, s], i, arr) => `<li><span class="r-t">${esc(t)}</span><span class="r-rail">${i === arr.length - 1 ? "└─" : "├─"}</span><span>${esc(s)}</span></li>`).join("");
      const o = rec.onyx;
      const orig = o
        ? `<div class="r-orig"><p class="r-head">onyx original <span class="dim">${esc(o.brewer)}${o.filter ? `, ${esc(o.filter)} filter` : ""}</span></p>
            <p class="dim">${esc(o.dose)} : ${esc(o.water)}, ${esc(o.temp)}, ${esc(o.grind)}</p>
            <ol class="steps">${o.pours
              .map(([t, kind, g]) => `<li><span class="r-t">${esc(t)}</span><span class="r-rail">├─</span><span>${esc(kind)} to ${g}g</span></li>`)
              .join("")}<li><span class="r-t">${esc(o.drain)}</span><span class="r-rail">└─</span><span>drained</span></li></ol></div>`
        : "";
      r = `<fieldset class="pane pane-recipe"><legend>recipe <span class="dim">${esc(rec.brewer || "")}</span></legend>
        <div class="specs">${spec}</div>
        <div class="r-cols"><div><p class="r-head">switch</p><ol class="steps">${steps}</ol></div>${orig}</div>
        ${rec.why ? `<p class="notes">${esc(rec.why)}</p>` : ""}
        ${rec.source ? `<p class="r-src dim">converted from ${esc(rec.source)}</p>` : ""}
      </fieldset>`;
    }
    const showBrews = open && d <= coffee.days && hasCoffee(e.coffee) &&
      (OWNER ? state.year === state.years[0] || brewsOf(e.coffee).length : brewsOf(e.coffee).length);
    $("#detail").innerHTML = a + c + r + (showBrews ? brewsPane(e.coffee) : "");
  }

  // ── owner mode: served by the private Optiplex server, which sets window.AOCC ──
  const OWNER = window.AOCC?.mode === "owner";
  const TASTE = [[-2, "sour"], [-1, "a bit sour"], [0, "balanced"], [1, "a bit bitter"], [2, "bitter"]];
  const num = (s) => { const m = String(s ?? "").match(/\d+(\.\d+)?/); return m ? +m[0] : null; };
  const toSecs = (t) => { const m = String(t ?? "").match(/(\d+):(\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
  const mmss = (n) => `${Math.floor(n / 60)}:${pad(n % 60)}`;

  // Brews 1-2 are the Switch filter brews; brew 3 is a small Picopresso shot on the hand grinder.
  const ESPRESSO = 2;
  const FILTER_FIELDS = [["grind", "grind", "720μm"], ["temp", "temp", "206°F"], ["steep", "steep", "2:00"], ["drain", "done at", "3:15"]];
  const ESPRESSO_FIELDS = [["grind", "grind", "12 clicks"], ["dose", "dose", "10g"], ["yield", "yield", "20g"], ["time", "time", "0:28"]];
  const fieldsFor = (i) => (i === ESPRESSO ? ESPRESSO_FIELDS : FILTER_FIELDS);
  const brewLabel = (i) => (i === ESPRESSO ? "Espresso" : `Brew ${i + 1}`);
  // How a filter brew was made. Brews saved before this existed have no method: they were Switch brews.
  const METHODS = [["switch", "Hario Switch"], ["batch", "batch brew"]];
  const methodName = (m) => (METHODS.find(([k]) => k === m) || METHODS[0])[1];

  function recipeDefaults(rec) {
    return { grind: (rec?.grind || "").replace(/^~/, ""), temp: rec?.temp || "", steep: rec?.steep || "", drain: "" };
  }

  // What to change for brew 2, based on how brew 1 tasted.
  function suggestion(prev, rec) {
    if (!prev || prev.taste == null) return null;
    const base = { ...recipeDefaults(rec), ...prev, drain: "" };
    const g = num(base.grind), t = num(base.temp), s = toSecs(base.steep);
    const n = Math.abs(prev.taste);
    if (prev.taste < 0) {
      return {
        text: `Brew 1 tasted ${TASTE[prev.taste + 2][1]}, so it under-extracted. Grind ${20 * n}μm finer and go 2°F hotter.`,
        grind: g ? `${g - 20 * n}μm` : base.grind, temp: t ? `${Math.min(212, t + 2)}°F` : base.temp, steep: base.steep,
      };
    }
    if (prev.taste > 0) {
      return {
        text: `Brew 1 tasted ${TASTE[prev.taste + 2][1]}, so it over-extracted. Grind ${20 * n}μm coarser and open the valve 15s sooner.`,
        grind: g ? `${g + 20 * n}μm` : base.grind, temp: base.temp, steep: s ? mmss(Math.max(60, s - 15)) : base.steep,
      };
    }
    return {
      text: "Brew 1 was balanced. Repeat it to confirm, or steep 15s longer for more sweetness.",
      grind: base.grind, temp: base.temp, steep: base.steep,
    };
  }

  function tasteLine(v) {
    const dots = TASTE.map(([k]) => (k === v ? `<span class="b-mark">●</span>` : `<span class="off">·</span>`)).join(`<span class="off">─</span>`);
    return `<span class="dim">sour</span> ${dots} <span class="dim">bitter</span>`;
  }

  const cells = (name, max, value, from = 1) => [...Array(max - from + 1)].map((_, k) => {
    const n = k + from;
    return `<label class="cell${value != null && n <= value && n > 0 ? " on" : ""}"><input type="radio" name="${name}" value="${n}" ${value === n ? "checked" : ""}><span>${n}</span></label>`;
  }).join("");

  function brewCard(i, c) {
    const rec = c.recipe;
    const saved = (c.brews || [])[i];
    const prev = i === 1 ? (c.brews || [])[0] : null;
    const hint = OWNER && i === 1 && !saved ? suggestion(prev, rec) : null;
    const label = brewLabel(i);
    const espresso = i === ESPRESSO;
    const cls = espresso ? " brew-espresso" : "";
    const sub = espresso ? ` <span class="dim">Picopresso · hand grinder</span>`
      : saved && !(OWNER && state.editing === i) ? ` <span class="dim">${esc(methodName(saved.method))}</span>` : "";

    if (OWNER && state.editing === i) {
      const v = saved || (hint ? { ...hint } : espresso ? {} : recipeDefaults(rec));
      const field = (name, text, ph) =>
        `<label class="b-field"><span>${text}</span><input name="${name}" value="${esc(v[name] || "")}" placeholder="${ph}" autocomplete="off"></label>`;
      const taste = TASTE.map(([k, t]) =>
        `<label class="t-opt"><input type="radio" name="taste" value="${k}" ${saved && saved.taste === k ? "checked" : ""}><span>${t}</span></label>`).join("");
      const method = espresso ? "" : `<fieldset class="b-group"><legend>method</legend><div class="t-opts">${METHODS.map(([k, t]) =>
        `<label class="t-opt"><input type="radio" name="method" value="${k}" ${(v.method || "switch") === k ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>`;
      return `<form class="brew brew-form${cls}" data-brew-form="${i}">
        <p class="b-head">${label}${sub}</p>
        ${hint ? `<p class="b-hint">${esc(hint.text)}</p>` : ""}
        ${method}
        <div class="b-fields">${fieldsFor(i).map(([k, t, ph]) => field(k, t, ph)).join("")}</div>
        <fieldset class="b-group"><legend>rating</legend><div class="cells">${cells("rating", 10, saved?.rating ?? null)}</div></fieldset>
        <fieldset class="b-group"><legend>taste</legend><div class="t-opts">${taste}</div></fieldset>
        <label class="b-field b-notes"><span>notes</span><textarea name="notes" rows="2">${esc(v.notes || "")}</textarea></label>
        <div class="b-actions"><button type="submit">Save ${label.toLowerCase()}</button><button type="button" class="ghost" data-brew-cancel>Cancel</button><span class="b-status" role="status"></span></div>
      </form>`;
    }

    if (saved) {
      const kv = fieldsFor(i).map(([k, t]) => [t, saved[k]])
        .filter(([, x]) => x).map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join("");
      return `<div class="brew${cls}">
        <p class="b-head">${label}${sub} <span class="dim">${esc(saved.date || "")}</span></p>
        <p class="b-score">${bar(saved.rating, 10, 10, "on-red")} <b>${saved.rating}</b><span class="dim">/10</span></p>
        ${saved.taste != null ? `<p class="b-taste">${tasteLine(saved.taste)}</p>` : ""}
        <dl class="kv">${kv}</dl>
        ${saved.notes ? `<p class="notes">${esc(saved.notes)}</p>` : ""}
        ${OWNER ? `<button type="button" class="ghost" data-brew-edit="${i}">Edit ${label.toLowerCase()}</button>` : ""}
      </div>`;
    }

    if (!OWNER) return `<div class="brew brew-empty${cls}"><p class="b-head">${label}${sub}</p><p class="empty">Not brewed yet.</p></div>`;
    const emptyText = espresso ? "Pull a small shot on the Picopresso, then rate it."
      : i === 0 ? "Brew it to the recipe above, then rate it." : "Not brewed yet. Rate brew 1 first to get a suggestion.";
    return `<div class="brew brew-empty${cls}">
      <p class="b-head">${label}${sub}</p>
      ${hint ? `<p class="b-hint">${esc(hint.text)}</p>` : `<p class="empty">${emptyText}</p>`}
      <button type="button" data-brew-edit="${i}">Rate ${label.toLowerCase()}</button>
    </div>`;
  }

  function brewsPane(c) {
    return `<fieldset class="pane pane-brews"><legend>brews <span class="dim">two filter + one espresso</span></legend>
      <div class="brews">${brewCard(0, c)}${brewCard(1, c)}${brewCard(ESPRESSO, c)}</div>
    </fieldset>`;
  }

  function aocForm(d, x) {
    const stars = [0, 1, 2].map((n) =>
      `<label class="t-opt"><input type="radio" name="stars" value="${n}" ${(x.stars || 0) === n ? "checked" : ""}><span>${n ? "★".repeat(n) : "none"}</span></label>`).join("");
    return `<form class="brew-form aoc-form" data-aoc-form="${d}">
      <label class="b-field"><span>puzzle title</span><input name="title" value="${esc(x.title || "")}" placeholder="Day ${d}" autocomplete="off"></label>
      <fieldset class="b-group"><legend>stars</legend><div class="t-opts">${stars}</div></fieldset>
      <fieldset class="b-group"><legend>difficulty</legend><div class="cells">${cells("difficulty", 10, x.difficulty ?? null)}</div></fieldset>
      <label class="b-field b-notes"><span>notes</span><textarea name="notes" rows="3">${esc(x.notes || "")}</textarea></label>
      <label class="b-field b-notes"><span>solution link</span><input name="solution" value="${esc(x.solution || "")}" placeholder="https://github.com/…" autocomplete="off"></label>
      <div class="b-actions"><button type="submit">Save puzzle</button><button type="button" class="ghost" data-aoc-cancel>Cancel</button><span class="b-status" role="status"></span></div>
    </form>`;
  }

  async function post(path, body) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({ ok: false, error: `server answered ${res.status}` }));
    if (!out.ok) throw new Error(out.error || `server answered ${res.status}`);
    return out.data;
  }

  async function submitForm(form, path, body, done) {
    const status = form.querySelector(".b-status");
    form.querySelectorAll("button").forEach((b) => (b.disabled = true));
    status.textContent = "Saving…";
    try {
      const data = await post(path, body);
      state.cache.set(state.year, data);
      state.data = data;
      state.editing = null;
      state.editingAoc = false;
      applyVisibility();
      renderAll();
      done();
      pollSync();
    } catch (err) {
      form.querySelectorAll("button").forEach((b) => (b.disabled = false));
      status.textContent = `Couldn't save: ${err.message}. Your entry is still in the form, so try again.`;
    }
  }

  function onBrewSubmit(form) {
    const i = +form.dataset.brewForm;
    const fd = new FormData(form);
    const rating = +fd.get("rating");
    if (!rating) { form.querySelector(".b-status").textContent = "Pick a rating from 1 to 10."; return; }
    const brew = { rating };
    for (const [k] of fieldsFor(i)) brew[k] = String(fd.get(k) || "");
    brew.notes = String(fd.get("notes") || "");
    brew.method = i === ESPRESSO ? "picopresso" : String(fd.get("method") || "switch");
    if (fd.get("taste") !== null) brew.taste = +fd.get("taste");
    const old = (entry(state.sel).coffee?.brews || [])[i];
    if (old?.date) brew.date = old.date;
    submitForm(form, "/api/brew", { year: state.year, day: state.sel, idx: i, brew }, () => {
      document.querySelector(`.pane-brews .brews > :nth-child(${i + 1}) .b-head`)
        ?.insertAdjacentHTML("afterend", `<p class="b-saved" role="status">Saved ${brewLabel(i).toLowerCase()}.</p>`);
    });
  }

  function onAocSubmit(form) {
    const fd = new FormData(form);
    const aoc = {
      title: fd.get("title"), stars: +(fd.get("stars") || 0),
      difficulty: fd.get("difficulty") ? +fd.get("difficulty") : null,
      notes: fd.get("notes"), solution: fd.get("solution"),
    };
    submitForm(form, "/api/aoc", { year: state.year, day: state.sel, aoc }, () => {});
  }

  // Sync badge: has the Optiplex pushed our saves to GitHub (and so to the public site) yet?
  let syncTimer = null;
  async function pollSync() {
    if (!OWNER) return;
    clearTimeout(syncTimer);
    const el = $("#sync");
    try {
      const s = await (await fetch("/api/status", { cache: "no-store" })).json();
      if (s.lastError) { el.className = "sb-sync bad"; el.textContent = "not published"; el.title = s.lastError; }
      else if (s.pending) { el.className = "sb-sync busy"; el.textContent = "publishing…"; el.title = "Pushing to GitHub"; }
      else { el.className = "sb-sync ok"; el.textContent = "published"; el.title = s.lastPush ? `Last push ${s.lastPush}` : "Up to date with GitHub"; }
      syncTimer = setTimeout(pollSync, s.pending || s.lastError ? 4000 : 60000);
    } catch {
      el.className = "sb-sync bad"; el.textContent = "server offline"; el.title = "";
      syncTimer = setTimeout(pollSync, 15000);
    }
  }

  // ── ledger ──
  function renderLedger() {
    const n = totalDays();
    const open = unlockedThrough(state.year, n);
    const scale = state.data.coffee.ratingScale;
    let rows = "";
    for (let d = 1; d <= n; d++) {
      const e = entry(d);
      if (d > open && !state.byDay.has(d)) continue;
      const a = e.aoc || {};
      const c = e.coffee || {};
      if (!state.byDay.has(d) && d !== todayDay(state.year)) continue;
      rows += `<tr class="row" data-day="${d}" aria-selected="${d === state.sel}">
        <td class="c-day">${pad(d)}</td>
        <td>${starsHTML(a, d)}</td>
        <td class="c-name">${esc(a.title || (d <= state.data.aoc.days ? "" : "—"))}</td>
        <td>${a.difficulty != null ? bar(a.difficulty, 10, 5, "on-blu") : ""}</td>
        <td class="c-name">${esc(c.name || (c.notes ? "(unnamed)" : ""))}</td>
        <td class="dim">${esc(c.origin || "")}</td>
        <td>${cupRating(c) != null ? `${bar(cupRating(c), scale, 5, "on-red")} <span class="dim">${cupRating(c)}/${scale}</span>` : ""}</td>
      </tr>`;
    }
    $("#ledger").innerHTML = rows
      ? `<table><thead><tr><th>day</th><th>★</th><th>puzzle</th><th>diff</th><th>coffee</th><th>origin</th><th>rating</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<p class="empty">Nothing logged for ${state.year} yet.</p>`;
  }

  // ── chrome ──
  function renderYears() {
    $("#years").innerHTML = state.years
      .map((y) => `<button data-year="${y}" aria-current="${y === state.year}">${y}</button>`)
      .join("");
  }
  function renderTagline() {
    const { aoc, coffee } = state.data;
    $("#tagline").innerHTML = `December ${state.year}: <b>${aoc.days}</b> puzzles from Advent of Code in ${esc(aoc.language || "?")}, <b>${coffee.days}</b> coffees from Onyx.`;
  }
  function tick() {
    const el = $("#countdown");
    if (!state.data) return;
    if (unlockedThrough(state.year, totalDays()) !== state.open) {
      applyVisibility();
      renderAll();
      return;
    }
    const n = estNow();
    const y = n.getUTCFullYear();
    const max = totalDays();
    let target = null;
    if (state.year === y && n.getUTCMonth() === 11 && n.getUTCDate() < max) {
      target = Date.UTC(y, 11, n.getUTCDate() + 1) + EST_OFFSET;
    } else if (state.year === y && n.getUTCMonth() < 11) {
      target = Date.UTC(y, 11, 1) + EST_OFFSET;
    }
    if (!target) {
      el.innerHTML = state.year < y ? `archive · ${state.year}` : `all doors open`;
      return;
    }
    let s = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60); s %= 60;
    el.innerHTML = `next door <b>${pad(h)}:${pad(m)}:${pad(s)}</b>`;
  }

  function renderAll() {
    renderYears(); renderTagline(); renderTree(); renderMug(); renderStats();
    renderCalendar(); renderDetail(); renderLedger(); tick();
  }
  function renderSelection() {
    renderTree(); renderCalendar(); renderDetail(); renderLedger();
  }

  function select(d) {
    const n = totalDays();
    d = Math.max(1, Math.min(n, d));
    state.sel = d;
    state.editing = null;
    state.editingAoc = false;
    history.replaceState(null, "", `#${state.year}/${d}`);
    renderSelection();
  }

  // Sealed days may already be in the data file (brew guides are published up front).
  // Drop them so nothing downstream can render a spoiler.
  function applyVisibility() {
    const open = unlockedThrough(state.year, totalDays());
    state.open = open;
    state.byDay = new Map(state.data.entries.filter((e) => e.day <= open).map((e) => [e.day, e]));
  }

  async function loadYear(year, day) {
    state.editing = null;
    if (!state.cache.has(year)) {
      const res = await fetch(`data/${year}.json`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`data/${year}.json: ${res.status}`);
      state.cache.set(year, await res.json());
    }
    state.year = year;
    state.data = state.cache.get(year);
    applyVisibility();
    const n = totalDays();
    const today = todayDay(year);
    const lastLogged = Math.max(1, ...state.byDay.keys());
    state.sel = Math.max(1, Math.min(n, day || today || lastLogged));
    history.replaceState(null, "", `#${year}/${state.sel}`);
    renderAll();
  }

  // ── events ──
  document.addEventListener("click", (ev) => {
    const be = ev.target.closest("[data-brew-edit]");
    if (be) {
      state.editing = +be.dataset.brewEdit;
      renderDetail();
      document.querySelector(".brew-form input")?.focus();
      return;
    }
    if (ev.target.closest("[data-brew-cancel]")) { state.editing = null; renderDetail(); return; }
    if (ev.target.closest("[data-aoc-edit]")) { state.editingAoc = true; renderDetail(); document.querySelector(".aoc-form input")?.focus(); return; }
    if (ev.target.closest("[data-aoc-cancel]")) { state.editingAoc = false; renderDetail(); return; }
    const y = ev.target.closest("[data-year]");
    if (y) return loadYear(+y.dataset.year);
    const d = ev.target.closest("[data-day]");
    if (d && d.getAttribute("aria-disabled") !== "true") select(+d.dataset.day);
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target.closest("[data-brew-form]");
    if (f) { ev.preventDefault(); onBrewSubmit(f); return; }
    const g = ev.target.closest("[data-aoc-form]");
    if (g) { ev.preventDefault(); onAocSubmit(g); }
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.name !== "rating" && ev.target.name !== "difficulty") return;
    const v = +ev.target.value;
    ev.target.closest(".cells").querySelectorAll(".cell").forEach((c, k) => c.classList.toggle("on", k < v));
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || !state.data) return;
    if (ev.target.closest("input, textarea, select, .brew-form")) return;
    const k = ev.key;
    const yi = state.years.indexOf(state.year);
    const open = Math.max(1, unlockedThrough(state.year, totalDays()));
    const go = (d) => { ev.preventDefault(); select(Math.min(open, d)); };
    if (k === "ArrowRight" || k === "l") go(state.sel + 1);
    else if (k === "ArrowLeft" || k === "h") go(state.sel - 1);
    else if (k === "ArrowDown" || k === "j") go(state.sel + 6);
    else if (k === "ArrowUp" || k === "k") go(state.sel - 6);
    else if (k === "t") go(todayDay(state.year) || open);
    else if (k === "[" && yi < state.years.length - 1) loadYear(state.years[yi + 1]);
    else if (k === "]" && yi > 0) loadYear(state.years[yi - 1]);
  });

  async function boot() {
    try {
      state.years = await (await fetch("data/years.json", { cache: "no-cache" })).json();
      const m = location.hash.match(/^#(\d{4})(?:\/(\d+))?/);
      const y = m && state.years.includes(+m[1]) ? +m[1] : state.years[0];
      await loadYear(y, m && m[2] ? +m[2] : null);
      setInterval(tick, 1000);
      if (OWNER) {
        document.body.classList.add("owner");
        $("#sync").hidden = false;
        $(".sb-app").textContent = "aoc+coffee · owner";
        pollSync();
      }
    } catch (err) {
      $("#detail").innerHTML = `<fieldset class="pane"><legend>error</legend><p class="empty">Couldn't load the data files (${esc(err.message)}). Serve this folder over HTTP, e.g. <code>python3 -m http.server</code>.</p></fieldset>`;
    }
  }
  boot();
})();
