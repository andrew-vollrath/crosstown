const test = require('node:test'), assert = require('node:assert');
const { Planner } = require('../planner.js'), { Places } = require('../places.js');
const P = n => { const p = Places.find(n); assert.ok(p, n); return p; };
const opts = { walk: true, subway: true, maxWalk: 20 };
const base = { start: 540, end: 1140, home: P('Upper West Side'), endHome: true, cushion: 5, travel: opts, events: [], tasks: [] };

// Independent check: every rule a day must follow
function check(inp, r) {
  const cushion = inp.cushion; let t = -1e9, here = inp.home;
  const lates = new Set(r.late.map(l => l.id));
  for (const it of r.items) {
    assert.ok(it.start >= t || (it.type === 'event' && lates.size), `overlap at ${it.start}`);
    assert.ok(it.end >= it.start);
    if (it.type === 'travel') here = it.to;
    if (it.type === 'task') { const q = inp.tasks.find(x => x.id === it.id); assert.equal(it.end - it.start, q.min); assert.ok(it.start >= Math.max(inp.start, q.from ?? 0) && it.end <= Math.min(inp.end, q.to ?? 1440)); if (q.place) assert.equal(Planner.travel(here, q.place, 0, opts).min, 0); }
    if (it.type === 'event') { const e = inp.events.find(x => x.id === it.id); assert.equal(it.start, e.start); }
    t = Math.max(t, it.end);
  }
  assert.equal(r.items.filter(i => i.type === 'event').length, inp.events.length);
  assert.equal(r.items.filter(i => i.type === 'task').length + r.skipped.length, inp.tasks.length);
}
// Brute force: try every order of every subset
function brute(inp) {
  const c = (a, b, t) => { const m = Planner.travel(a, b, t, opts).min; return m && m + inp.cushion; }, five = m => Math.ceil(m / 5) * 5;
  const ev = inp.events; let best = { v: -1, c: 0 };
  const begin = ev.length ? Math.min(inp.start, ev[0].start - c(inp.home, ev[0].place, ev[0].start)) : inp.start;
  (function go(t, p, k, left, v, cost) {
    if (k === ev.length) { const b = c(p, inp.home, t); if (t + b <= inp.end) { const f = cost + b + (t + b - begin) * .1; if (v > best.v || (v === best.v && f < best.c)) best = { v, c: f }; } }
    if (k < ev.length) { const e = ev[k], g = c(p, e.place, t); if (t + g <= e.start) go(e.end, e.place || p, k + 1, left, v, cost + g); }
    for (const q of left) { const g = c(p, q.place, t), s = five(Math.max(t + g, inp.start, q.from ?? 0)); if (s + q.min <= Math.min(inp.end, q.to ?? 1440)) go(s + q.min, q.place || p, k, left.filter(x => x !== q), v + [0, 1, 100, 10000][q.priority], cost + g + [0, .4, 1.5, 4][q.priority] * (s - inp.start) / 60); }
  })(begin, inp.home, 0, inp.tasks, 0, 0);
  return best;
}
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648, Math.floor(seed / 65536) % n);
const spots = ['Chelsea', 'SoHo', 'Harlem', 'Williamsburg', 'Midtown', 'Astoria', 'Tribeca', 'Yorkville'].map(P);
const task = i => { const w = rnd(3) === 0 ? 540 + rnd(6) * 60 : null; return { id: 't' + i, min: 15 + rnd(8) * 15, priority: 1 + rnd(3), place: rnd(5) ? spots[rnd(8)] : null, from: w, to: w && w + 180 }; };

test('matches brute force on 150 random days', () => {
  for (let r = 0; r < 150; r++) {
    const size = r < 120 ? 5 : 7;
    const inp = { ...base, tasks: Array.from({ length: size }, (_, i) => task(i)), events: rnd(2) ? [{ id: 'e1', start: 720, end: 780, place: spots[rnd(8)] }] : [] };
    const got = Planner.plan(inp), want = brute(inp); check(inp, got);
    const v = got.items.filter(i => i.type === 'task').reduce((s, i) => s + [0, 1, 100, 10000][inp.tasks.find(q => q.id === i.id).priority], 0);
    assert.equal(v, want.v, 'day ' + r);
    // total cost, recomputed from the finished day
    let c = 0, last = 0; for (const i of got.items) { if (i.type === 'travel') c += i.min + 5; if (i.type === 'task') { const q = inp.tasks.find(q => q.id === i.id); c += [0, .4, 1.5, 4][q.priority] * (i.start - 540) / 60; } last = i.end; if (i.type === 'travel' && i === got.items.at(-1)) last += 5; }
    const begin = inp.events.length ? Math.min(540, 720 - Planner.travel(inp.home, inp.events[0].place, 720, opts).min - 5) : 540;
    assert.ok(Math.abs(c + (last - begin) * .1 - want.c) < .01, `day ${r}: ${c + (last - begin) * .1} vs ${want.c}`);
  }
});
test('large days stay valid and quick', () => {
  for (const n of [12, 16, 24]) { const inp = { ...base, tasks: Array.from({ length: n }, (_, i) => task(i)), events: [{ id: 'e', start: 780, end: 840, place: spots[0] }] }; const t = Date.now(), r = Planner.plan(inp); check(inp, r); console.log(n, 'tasks', Date.now() - t, 'ms, placed', n - r.skipped.length, r.exact); assert.ok(Date.now() - t < 2500); }
});
test('overlapping and unreachable events are reported, never dropped', () => {
  const inp = { ...base, events: [{ id: 'a', start: 600, end: 660, place: P('Harlem') }, { id: 'b', start: 630, end: 700, place: P('Tribeca') }], tasks: [{ id: 't', min: 30, priority: 3, place: P('SoHo') }] };
  const r = Planner.plan(inp); check(inp, r); assert.equal(r.late[0].id, 'b'); assert.equal(r.skipped.length, 0);
});
test('reasons for leaving things out', () => {
  const r = Planner.plan({ ...base, tasks: [{ id: 'x', min: 60, priority: 3, place: P('SoHo'), to: 580 }, { id: 'y', min: 700, priority: 3 }] });
  assert.deepEqual(r.skipped.map(s => s.why), ['hours', 'calendar']);
});
test('starts from now', () => {
  const r = Planner.plan({ ...base, now: 903, events: [{ id: 'e', start: 880, end: 930, place: P('Chelsea') }, { id: 'old', start: 600, end: 630 }], tasks: [{ id: 't', min: 30, priority: 1 }] });
  assert.equal(r.items[0].id, 'e'); assert.equal(r.items[1].start, 930);
});
test('late evening events outside hours', () => { const inp = { ...base, events: [{ id: 'd', start: 1200, end: 1320, place: P('SoHo') }], tasks: [{ id: 't', min: 30, priority: 1 }] }; check(inp, Planner.plan(inp)); });
test('travel estimates are sensible', () => {
  const m = (a, b, o = opts) => Planner.travel(P(a), P(b), 600, o);
  for (const [a, b, lo, hi] of [['Union Square', 'Times Square', 14, 24], ['Upper West Side', 'Upper East Side', 14, 26], ['Williamsburg', 'Midtown', 24, 40], ['Astoria', 'Park Slope', 45, 70], ['Flatiron', 'NoMad', 3, 9], ['Harlem', 'Financial District', 35, 52], ['Parsippany', 'Midtown', 70, 110]]) { const r = m(a, b); assert.ok(r.min >= lo && r.min <= hi, `${a} to ${b}: ${r.min} ${r.mode}`); }
});
test('addresses', () => {
  const near = (t, lat, lng) => { const p = Places.find(t); assert.ok(p, t); const km = Math.hypot((p.lat - lat) * 111, (p.lng - lng) * 84); assert.ok(km < .45, `${t} is ${km.toFixed(2)} km off`); };
  near('350 5th Ave, New York, NY 10118', 40.7484, -73.9857); near('30 W 26th St', 40.7440, -73.9905); near('520 Madison Avenue', 40.7597, -73.9740); near('1 E 161st St, Bronx, Yankee Stadium', 40.8296, -73.9262);
  near('1535 Broadway', 40.7585, -73.9860); near('200 E 86th St', 40.7785, -73.9550); near('W 72nd St & Columbus Ave', 40.7775, -73.9785); near('Suite 4, 10014', 40.735, -74.004);
  assert.equal(Places.find('https://zoom.us/j/1'), null); assert.equal(Places.find('Conference room B'), null); assert.equal(Places.find('123 5th Ave, Brooklyn'), null);
});
test('typed tasks', () => {
  const g = t => Planner.parse(t, Places);
  let r = g('Pick up dry cleaning in Chelsea 20 min before 6pm high priority'); assert.deepEqual([r.title, r.min, r.to, r.priority, r.place.name], ['Pick up dry cleaning', 20, 1080, 3, 'Chelsea']);
  r = g('Dentist at 2:30pm at 200 E 86th St for 1 hour'); assert.deepEqual([r.title, r.at, r.min, r.placeText], ['Dentist', 870, 60, '200 E 86th St']);
  r = g('Finish the deck from home 90 min'); assert.deepEqual([r.title, r.atHome, r.min], ['Finish the deck', true, 90]);
  r = g('Return shoes at Macys between 10 and 4'); assert.deepEqual([r.title, r.from, r.to, r.place.name], ['Return shoes', 600, 960, 'Herald Square']);
  r = g('Call mom'); assert.deepEqual([r.title, r.min, r.place], ['Call mom', null, null]);
  r = g('Buy 2 lamps in SoHo'); assert.equal(r.title, 'Buy 2 lamps');
  r = g('Gym 1.5 hours, Union Square, low'); assert.deepEqual([r.min, r.priority, r.place.name], [90, 1, 'Union Square']);
});
