// The scheduling engine. No screen code here, so it can be tested on its own.
// All times are minutes after midnight. Priority: 3 high, 2 medium, 1 low.
(function (root) {
  const KM = 111.32, COS = Math.cos(40.75 * Math.PI / 180), T = 29 * Math.PI / 180;

  // Distance split along Manhattan's avenues (up) and across them (over)
  function gap(a, b) {
    const n = (b.lat - a.lat) * KM, e = (b.lng - a.lng) * KM * COS;
    return { km: Math.hypot(n, e), up: Math.abs(n * Math.cos(T) + e * Math.sin(T)), over: Math.abs(e * Math.cos(T) - n * Math.sin(T)) };
  }

  // Door-to-door estimate. opts: {walk, subway, bike, taxi, maxWalk, weekend}
  function travel(a, b, at, opts) {
    if (!a || !b) return { min: 0, mode: null, km: 0 };
    const d = gap(a, b), inM = a.area === 'M' && b.area === 'M';
    if (d.km < .08) return { min: 0, mode: null, km: 0 };
    const walk = (inM ? (d.up + d.over) * 1.05 : d.km * 1.28) / .078;
    const c = [];
    if (opts.subway) {
      const r = d.km * 1.25, far = Math.max(0, r - 15);
      c.push(['subway', inM ? 9 + d.up * 2.6 + d.over * 6 : 11 + (r - far) * 2.6 + far * 1.2 + (a.area !== b.area && a.area !== 'M' && b.area !== 'M' ? 5 : 0) + (a.area === 'J' || b.area === 'J' ? 4 : 0)]);
    }
    if (opts.bike && d.km < 16) c.push(['bike', 4 + d.km * 1.25 / .25]);
    if (opts.taxi) {
      const h = at / 60, r = d.km * 1.3, far = Math.max(0, r - 15);
      const kmh = (h >= 7 && h < 19 ? 12 : h >= 19 && h < 22 ? 18 : 24) * (inM ? 1 : 1.35) * (opts.weekend ? 1.2 : 1);
      const m = 5 + (r - far) / kmh * 60 + far / 50 * 60, rest = Math.min(...c.map(x => x[1]), walk);
      if (!c.length || m < rest - 8) c.push(['taxi', m]); // a cab has to save real time
    }
    c.sort((x, y) => x[1] - y[1]);
    const best = c[0];
    const pick = !best || (opts.walk !== false && walk <= opts.maxWalk && walk <= best[1] + 3) ? ['walk', walk] : best;
    return { min: Math.max(2, Math.ceil(pick[1])), mode: pick[0], km: d.km };
  }

  const five = m => Math.ceil(m / 5) * 5;
  const EARLY = [0, .4, 1.5, 4];      // cost per hour of putting off a low, medium or high task
  const LAYER = 3000;                 // states kept per step; below this the search is exhaustive

  /* input: { tasks:[{id, min, priority, place, from, to}], events:[{id, start, end, place}],
              start, end, home, startPlace, endHome, now, cushion, travel:{...} } */
  function plan(input) {
    const { home, endHome, cushion = 0, now = null } = input, opts = input.travel;
    const dayStart = Math.max(input.start, now === null ? 0 : five(now)), dayEnd = input.end;
    const items = [], late = [];
    let from = input.startPlace || home || null;
    let events = input.events.filter(e => now === null || e.end > now).sort((a, b) => a.start - b.start || a.end - b.end);

    const pts = [], idx = p => { if (!p) return -1; let i = pts.findIndex(q => q.lat === p.lat && q.lng === p.lng); return i < 0 ? pts.push(p) - 1 : i; };
    const memo = new Map();
    const trip = (a, b, at) => {
      if (a < 0 || b < 0 || a === b) return { min: 0, mode: null, km: 0 };
      const k = (a * 64 + b) * 32 + Math.min(31, Math.floor(at / 60)); let v = memo.get(k);
      if (!v) memo.set(k, v = travel(pts[a], pts[b], at, opts)); return v;
    };
    const cost = (a, b, at) => { const m = trip(a, b, at).min; return m && m + cushion; };

    // Already in the middle of something: begin when it ends, from where it is
    let begin = dayStart, busy = null;
    while (now !== null && events.length && events[0].start <= now) { const e = events.shift(); items.push({ type: 'event', id: e.id, start: e.start, end: e.end }); begin = Math.max(begin, e.end); if (e.place) from = e.place; busy = e; }
    const at0 = idx(from), homeI = endHome ? idx(home) : -1;
    const E = events.map(e => ({ ...e, p: idx(e.place) })), Q = input.tasks.map(t => ({ ...t, p: idx(t.place) }));
    if (E.length && !busy) { const lead = E[0].start - cost(at0, E[0].p, E[0].start); begin = now === null ? Math.min(begin, lead) : begin; }

    // Follow the calendar alone first. Tasks may never make anything later than this.
    let t = begin, p = at0;
    for (const e of E) {
      const arrive = t + cost(p, e.p, t), real = t + trip(p, e.p, t).min;
      if (real > e.start) late.push({ id: e.id, min: real - e.start });
      e.by = Math.max(e.start, arrive); t = Math.max(e.end, arrive); if (e.p >= 0) p = e.p;
    }
    const homeBy = Math.max(dayEnd, t + cost(p, homeI, t));

    // Build days one stop at a time. A state is: which stops are done, and where you are.
    // For each state keep only days that no other day beats on both time and cost.
    const n = Q.length, value = m => { let v = 0; for (let i = 0; i < n; i++) if (m & (1 << i)) v += [0, 1, 100, 10000][Q[i].priority]; return v; };
    let layer = [{ mask: 0, k: 0, p: at0, t: begin, c: 0, prev: null, i: -1 }], best = null, exact = true;
    const score = (s) => { const back = cost(s.p, homeI, s.t); return s.k === E.length && s.t + back <= homeBy ? { v: value(s.mask), c: s.c + back + (s.t + back - begin) * .1, s } : null; };
    const consider = s => { const f = score(s); if (f && (!best || f.v > best.v || (f.v === best.v && f.c < best.c - 1e-9))) best = f; };
    consider(layer[0]);
    for (let step = 0; step < n + E.length && layer.length; step++) {
      const next = new Map();
      const add = s => {
        const key = s.mask * 4096 + s.k * 64 + s.p + 1, list = next.get(key);
        if (!list) { next.set(key, [s]); return; }
        for (const o of list) if (o.t <= s.t && o.c <= s.c) return;
        const kept = list.filter(o => !(s.t <= o.t && s.c <= o.c)); kept.push(s);
        if (kept.length > 6) { kept.sort((a, b) => a.t - b.t); kept.splice(3, 1); exact = false; }
        next.set(key, kept);
      };
      for (const s of layer) {
        if (s.k < E.length) {
          const e = E[s.k], go = cost(s.p, e.p, s.t), arrive = s.t + go;
          if (arrive <= e.by) add({ mask: s.mask, k: s.k + 1, p: e.p < 0 ? s.p : e.p, t: Math.max(e.end, arrive), c: s.c + go, prev: s, i: n + s.k });
        }
        for (let i = 0; i < n; i++) {
          if (s.mask & (1 << i)) continue;
          const q = Q[i], go = cost(s.p, q.p, s.t), start = five(Math.max(s.t + go, dayStart, q.from ?? 0)), end = start + q.min, at = q.p < 0 ? s.p : q.p;
          if (end > Math.min(dayEnd, q.to ?? 1440)) continue;
          if (s.k < E.length ? end + cost(at, E[s.k].p, end) > E[s.k].by : end + cost(at, homeI, end) > homeBy) continue;
          add({ mask: s.mask | (1 << i), k: s.k, p: at, t: end, c: s.c + go + EARLY[q.priority] * (start - dayStart) / 60, prev: s, i, start });
        }
      }
      layer = [].concat(...next.values());
      if (layer.length > LAYER) {
        exact = false;
        const rank = s => { let r = s.t + s.c; for (let i = 0; i < n; i++) if (s.mask & (1 << i)) r -= Q[i].min + [0, 15, 40, 120][Q[i].priority]; return r - s.k * 60; };
        layer = layer.map(s => [rank(s), s]).sort((a, b) => a[0] - b[0]).slice(0, LAYER).map(x => x[1]);
      }
      layer.forEach(consider);
    }

    // Read the winning day back into a list of steps
    const path = []; for (let s = best && best.s; s && s.prev; s = s.prev) path.unshift(s);
    let clock = begin, here = at0, travelMin = 0;
    const move = (to, arriveBy, floor) => {
      const g = trip(here, to, floor); if (!g.min) return;
      const start = Math.max(floor, arriveBy - g.min - cushion);
      if (start - floor >= 10 && (items.length || floor > begin)) items.push({ type: 'free', start: floor, end: start });
      items.push({ type: 'travel', start, end: start + g.min, min: g.min, mode: g.mode, km: g.km, from: pts[here], to: pts[to] });
      travelMin += g.min; clock = start + g.min; here = to;
    };
    const wait = until => { if (until - clock >= 10 + cushion && items.length && items[items.length - 1].type !== 'travel') items.push({ type: 'free', start: clock, end: until }); };
    for (const s of path) {
      const ev = s.i >= n, x = ev ? E[s.i - n] : Q[s.i], start = ev ? x.start : s.start;
      if (x.p >= 0 && x.p !== here) move(x.p, start, clock); else wait(start);
      items.push({ type: ev ? 'event' : 'task', id: x.id, start, end: ev ? x.end : start + x.min }); clock = Math.max(clock, items[items.length - 1].end);
    }
    if (homeI >= 0 && path.length + (busy ? 1 : 0) && here !== homeI) move(homeI, 0, clock);

    const done = best ? best.s.mask : 0, left = Q.filter((q, i) => !(done & (1 << i)));
    const skipped = left.map(q => {
      if (input.probe) return { id: q.id };
      const alone = plan({ ...input, tasks: [{ ...q }], probe: true });
      if (!alone.skipped.length) return { id: q.id, why: 'full' };
      const open = plan({ ...input, tasks: [{ ...q, from: null, to: null }], probe: true });
      return { id: q.id, why: (q.from != null || q.to != null) && !open.skipped.length ? 'hours' : 'calendar' };
    });

    // What the same stops would cost in the order they were typed
    let listTravel = 0;
    if (!input.probe) {
      let pos = at0, clk = begin, k = 0;
      const go = q => { if (q < 0) return 0; const m = trip(pos, q, clk).min; pos = q; listTravel += m; return m; };
      const event = () => { const e = E[k++]; go(e.p); clk = e.end; };
      Q.forEach((q, i) => {
        if (!(done & (1 << i))) return;
        while (k < E.length && clk + cost(pos, q.p, clk) + q.min > E[k].start) event();
        clk += go(q.p) + q.min;
      });
      while (k < E.length) event();
      go(homeI);
    }
    return { items, skipped, late, travelMin, listTravel, finish: items.length ? items[items.length - 1].end : begin, exact };
  }

  // Reads "Pick up dry cleaning in Chelsea 20 min before 6pm high priority"
  function parse(text, Places) {
    const out = { title: '', min: null, priority: 2, place: null, placeText: '', anywhere: false, atHome: false, from: null, to: null, at: null };
    let s = ' ' + text.trim() + ' ';
    const cut = (re, fn) => { const m = s.match(re); if (m && fn(m) !== false) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); };
    const CLOCK = '(noon|midnight|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a|p)?)(?![\\w:])';
    const clock = (w, after) => {
      if (w === 'noon') return 720; if (w === 'midnight') return 1440;
      const m = w.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?/i); let h = +m[1]; const mm = +(m[2] || 0);
      if (h > 23 || mm > 59) return null;
      if (m[3]) { if (h > 12 || !h) return null; h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); } else if (h >= 1 && h <= 7) h += 12;
      let v = h * 60 + mm; if (after != null && v <= after && v + 720 < 1440) v += 720; return v;
    };
    cut(/\s(?:for )?(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)(?: (?:and )?(\d+)\s*(?:m|min|mins|minutes)?)?(?=[\s,.])/i, m => { out.min = Math.round(m[1] * 60) + +(m[2] || 0); });
    if (out.min === null) cut(/\s(?:for )?(\d+)\s*(?:m|min|mins|minutes)(?=[\s,.])/i, m => { out.min = +m[1]; });
    if (out.min === null) cut(/\s(?:for )?(half an hour|an hour)(?=[\s,.])/i, m => { out.min = /half/i.test(m[1]) ? 30 : 60; });
    cut(new RegExp('\\s(?:between|from) ' + CLOCK + '\\s*(?:-|to|and|until)\\s*' + CLOCK, 'i'), m => { const a = clock(m[1].toLowerCase()), b = clock(m[2].toLowerCase(), a); if (a === null || b === null) return false; out.from = a; out.to = b; });
    cut(new RegExp('\\s(?:before|by|until) ' + CLOCK, 'i'), m => { const v = clock(m[1].toLowerCase()); if (v === null) return false; out.to = v; });
    cut(new RegExp('\\safter ' + CLOCK, 'i'), m => { const v = clock(m[1].toLowerCase()); if (v === null) return false; out.from = v; });
    cut(/\s(?:at|@) ?(noon|\d{1,2}(?::\d{2})\s*(?:am|pm|a|p)?|\d{1,2}\s*(?:am|pm))(?![\w:])/i, m => { const v = clock(m[1].toLowerCase()); if (v === null) return false; out.at = v; });
    cut(/[\s,]+(high|medium|low)(?: priority)?(?=[\s,.]*$)|\s(high|medium|low) priority(?=[\s,.])/i, m => { out.priority = { high: 3, medium: 2, low: 1 }[(m[1] || m[2]).toLowerCase()]; });
    cut(/\s(?:from |at )home(?=[\s,.])/i, () => { out.atHome = true; });
    cut(/\s(?:from )?anywhere(?=[\s,.])/i, () => { out.anywhere = true; });
    if (!out.atHome && !out.anywhere) {
      const where = s.match(/\s(?:at|in|near|on|@)\s+((?:(?!\s(?:at|in|near|on|@)\s).)+?)\s*$/i);
      const tail = where && Places.find(where[1]);
      if (tail) { out.place = tail; out.placeText = where[1].replace(/[\s,.]+$/, ''); s = s.slice(0, where.index); }
      else { const f = Places.find(s); if (f) { out.place = f; out.placeText = f.name; } }
    }
    out.title = s.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[\s,.]+|[\s,.]+$/g, '');
    if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1);
    return out;
  }

  root.Planner = { plan, travel, parse };
})(typeof module === 'object' ? module.exports : window);
