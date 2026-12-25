// The page: tasks, settings, calendar and drawing the plan. planner.js decides the order.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ZONE = 'America/New_York', CAL = 'Google Calendar', TAG = 'crosstown:';

// ---------- dates and times ----------
const stamp = d => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };
const now = () => stamp(new Date());
const shift = (date, n) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayName = date => { const t = now().date; return date === t ? 'today' : date === shift(t, 1) ? 'tomorrow' : new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' }); };
const longDay = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const clock = m => { m = Math.round(m); const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const span = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return [h && `${h} hr`, (r || !h) && `${r} min`].filter(Boolean).join(' '); };
const toField = m => m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromField = v => v ? +v.slice(0, 2) * 60 + +v.slice(3, 5) : null;
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- saved data: one record per task, one for settings, one per planned day ----------
const DEFAULTS = { kind: 'settings', home: null, homeText: '', endHome: true, start: 540, end: 1140, subway: true, bike: false, taxi: false, maxWalk: 20, cushion: 5, lunch: false, calendar: false, skip: {}, places: {} };
const store = {
  data: new Map(), db: null, base: '', busy: new Map(), KEY: 'crosstown-v1',
  loadLocal() { try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(this.KEY)) || {})) this.data.set(k, v); } catch { } },
  saveLocal() { try { localStorage.setItem(this.KEY, JSON.stringify(Object.fromEntries(this.data))); } catch { } },
  put(id, value) { value ? this.data.set(id, value) : this.data.delete(id); this.db ? this.send(id) : this.saveLocal(); },
  send(id) { // one write at a time per record; the latest value wins
    if (this.busy.has(id)) { this.busy.set(id, 'again'); return; }
    this.busy.set(id, 'on');
    const v = this.data.get(id), ref = this.db.doc(this.base + '/' + id);
    (v ? ref.set(JSON.parse(JSON.stringify(v))) : ref.delete()).then(() => true, () => { toast('That change was not saved. Check your connection.', 'Try again', () => this.send(id)); return false; })
      .then(ok => { const again = this.busy.get(id) === 'again'; this.busy.delete(id); if (again && ok) this.send(id); });
  },
  async connect() {
    if (!window.claude?.use) return;
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); const id = db && user && await user.id(); if (!id) return;
      this.base = 'data/users/' + id; let first = true;
      db.collection(this.base).onSnapshot(snap => {
        if (snap.metadata?.fromCache) return;
        const got = new Map(snap.docs.map(d => [d.id, d.data()]));
        if (first) { // bring along anything added before the saved data arrived
          first = false; this.db = db;
          const mine = [...this.data].filter(([k]) => !got.has(k));
          this.data = got; mine.forEach(([k, v]) => { this.data.set(k, v); this.send(k); });
          try { localStorage.removeItem(this.KEY); } catch { }
          if (this.data.size) leaveSample(); if (settings().calendar) loadCalendar();
        } else { for (const k of this.busy.keys()) this.data.has(k) ? got.set(k, this.data.get(k)) : got.delete(k); this.data = got; }
        render();
      }, () => { if (this.db) toast('Saved data is unavailable right now. Reload to try again.'); });
    } catch { }
  },
};
const settings = () => sample ? SAMPLE.settings : { ...DEFAULTS, ...store.data.get('settings') };
const saveSettings = change => store.put('settings', { ...DEFAULTS, ...store.data.get('settings'), ...change });
const tasksOn = d => sample ? SAMPLE.tasks : [...store.data.values()].filter(v => v.kind === 'task' && v.date === d).sort((a, b) => a.made - b.made);

// ---------- the sample day shown to a first-time visitor ----------
const at = n => Places.find(n);
const st = (id, title, min, priority, place, from = null, to = null) => ({ kind: 'task', id, title, min, priority, where: place ? 'place' : 'any', placeText: place || '', place: place ? at(place) : null, from, to, at: null, done: false, made: +id.slice(1) });
const SAMPLE = {
  settings: { ...DEFAULTS, home: at('Upper West Side'), homeText: 'Upper West Side' },
  tasks: [st('s1', 'Pick up dry cleaning', 15, 3, 'Chelsea', null, 1080), { ...st('s2', 'Finish client presentation', 90, 3), where: 'home' }, st('s3', 'Buy groceries', 35, 1, 'Upper West Side'), st('s4', 'Return shoes', 20, 2, 'SoHo', 660), st('s5', 'Passport photos', 20, 3, 'Midtown', 600, 1020), st('s6', 'Gym', 60, 2, 'Union Square'), st('s7', 'Call the landlord', 15, 2)],
  events: [{ id: 'x1', title: 'Team lunch', start: 750, end: 810, where: 'Flatiron', place: at('Flatiron') }, { id: 'x2', title: 'Dentist', start: 930, end: 975, where: 'Grand Central', place: at('Grand Central') }],
};
let sample = true, day = now().date, plan = null, model = null, lastRoute = '', focus = '';
function leaveSample() { if (!sample) return; sample = false; const n = now(); if (n.min >= settings().end && !tasksOn(n.date).some(t => !t.done)) day = shift(n.date, 1); }

// ---------- calendar ----------
const CAN_CAL = !!(window.claude?.use || window.GoogleCal);
const cal = { api: undefined, days: {}, state: 'off', error: '' };
const CALERR = {
  signin: 'Sign in to Google again to read your calendar.',
  needs_reauth: 'Google Calendar needs to be reconnected. Open claude.ai, then Settings, then Connectors.', server_not_connected: 'Google Calendar is not connected to your Claude account. Add it in claude.ai under Settings, then Connectors.',
  selection_required: 'You have more than one Google Calendar connected. Choose one when claude.ai asks, then try again.', approval_required: 'Crosstown needs your permission to use Google Calendar. Try again and choose Allow.', consent_required: 'Crosstown needs your permission to use Google Calendar. Try again and choose Allow.',
  not_in_manifest: 'Google Calendar is turned off for this page.', blocked_by_policy: 'This calendar action is not available for your account.', rate_limited: 'Too many requests. Wait a minute, then try again.', server_unavailable: 'Google Calendar did not answer. Try again in a moment.',
};
const calMessage = e => CALERR[e?.code] || 'Google Calendar could not be reached. Try again in a moment.';
async function calApi() { if (cal.api === undefined) cal.api = window.claude?.use ? await claude.use('mcp').catch(() => null) : window.GoogleCal; return cal.api; }
async function readDay(date) {
  const api = await calApi(); if (!api) throw { code: 'none' };
  const raw = []; let pageToken;
  do {
    const r = await api.callTool(CAL, 'list_events', { startTime: `${date}T00:00:00`, endTime: `${date}T23:59:59`, timeZone: ZONE, orderBy: 'startTime', pageSize: 100, ...(pageToken ? { pageToken } : {}) }, { cache: { refresh: true } });
    let p = r.payload; if (typeof p === 'string') p = JSON.parse(p);
    raw.push(...(p?.events || [])); pageToken = p?.nextPageToken;
  } while (pageToken);
  const out = { events: [], allDay: [], mine: [], at: Date.now() };
  for (const e of raw) {
    if (e.status === 'cancelled' || (e.attendees || []).some(a => a.self && a.responseStatus === 'declined')) continue;
    if (!e.start?.dateTime) { out.allDay.push(e.summary || 'Untitled event'); continue; }
    const a = stamp(new Date(e.start.dateTime)), b = stamp(new Date(e.end.dateTime));
    const ev = { id: e.id, title: e.summary || 'Untitled event', where: e.location || '', start: a.date < date ? 0 : a.min, end: b.date > date ? 1440 : b.min };
    if (a.date > date || b.date < date || ev.end <= ev.start) continue;
    const tag = String(e.description || '').match(/crosstown:([\w-]+)/);
    tag ? out.mine.push({ ...ev, task: tag[1] }) : out.events.push(ev);
  }
  return out;
}
async function loadCalendar() {
  if (sample) return; const date = day; cal.state = 'loading'; showCal();
  try { cal.days[date] = await readDay(date); cal.state = 'on'; cal.error = ''; }
  catch (e) { cal.state = 'error'; cal.error = e.code === 'none' ? 'The calendar connects when you open Crosstown from claude.ai while signed in.' : calMessage(e); if (['needs_reauth', 'server_not_connected', 'not_in_manifest', 'blocked_by_policy', 'signin', 'approval_required', 'consent_required'].includes(e.code)) cal.days = {}; }
  if (date === day) render(); else showCal();
}
function showCal() { $('cal').textContent = sample || !settings().calendar ? 'Connect calendar' : { loading: 'Reading calendar', on: 'Calendar connected', error: cal.error === CALERR.signin ? 'Reconnect calendar' : 'Calendar problem', off: 'Calendar' }[cal.state]; }

// ---------- build the inputs, run the planner ----------
function calEvents() {
  if (sample) return SAMPLE.events; const s = settings();
  return (cal.days[day]?.events || []).map(e => { const text = s.places[e.id] ?? e.where; return { ...e, where: text, place: Places.find(text), off: !!s.skip[e.id] }; });
}
const placeOf = (t, s) => t.where === 'home' ? s.home : t.where === 'place' ? t.place : null;
function compute() {
  const s = settings(), n = now(), live = !sample && day === n.date, t = live ? n.min : null;
  const all = tasksOn(day), open = all.filter(x => !x.done), events = calEvents(), slots = store.data.get('plan-' + day)?.slots || {};
  const fixed = [], loose = [], waiting = [], seen = [];
  for (const e of events) if (!e.off) { fixed.push({ id: 'c:' + e.id, start: e.start, end: e.end, place: e.place }); if (live && e.end <= t) seen.push([e.end, e.place]); }
  for (const q of open) {
    const place = placeOf(q, s), slot = slots[q.id];
    if (q.at != null) { if (live && q.at + q.min <= t) { waiting.push({ q, end: q.at + q.min }); seen.push([q.at + q.min, place]); } else fixed.push({ id: q.id, start: q.at, end: q.at + q.min, place }); }
    // Ten minutes in, a task counts as started, so changes elsewhere leave it alone
    else if (live && slot && slot[0] <= t - 10) { if (slot[1] > t) fixed.push({ id: q.id, start: slot[0], end: slot[1], place }); else { waiting.push({ q, end: slot[1] }); seen.push([slot[1], place]); } }
    else loose.push({ id: q.id, min: q.min, priority: q.priority, place, from: q.from, to: q.to });
  }
  for (const q of all) if (live && q.done && q.doneAt != null) seen.push([q.doneAt, placeOf(q, s)]);
  if (s.lunch && !(live && t > 825) && !(live && slots.lunch && slots.lunch[0] <= t - 10)) loose.push({ id: 'lunch', min: 45, priority: 2, place: null, from: 690, to: 870 });
  const last = seen.filter(x => x[1]).sort((a, b) => b[0] - a[0])[0], dow = new Date(day + 'T12:00:00Z').getUTCDay();
  const r = Planner.plan({ tasks: loose, events: fixed, start: s.start, end: s.end, home: s.home, startPlace: last?.[1], endHome: s.endHome, now: t, cushion: s.cushion, travel: { walk: true, subway: s.subway, bike: s.bike, taxi: s.taxi, maxWalk: s.maxWalk, weekend: !(dow % 6) } });
  if (!sample) {
    const keep = {}; for (const [id, v] of Object.entries(slots)) if (live && v[0] <= t - 10 && !all.some(q => q.id === id && q.done)) keep[id] = v;
    for (const i of r.items) if (i.type === 'task') keep[i.id] = [i.start, i.end];
    if (day >= n.date && JSON.stringify(keep) !== JSON.stringify(slots)) store.put('plan-' + day, { kind: 'plan', slots: keep });
  }
  return { s, all, open, events, waiting, r, live, t, over: live && t >= s.end };
}

// ---------- draw ----------
const NAME = { walk: 'Walk', subway: 'Subway', bike: 'Bike', taxi: 'Taxi' }, GMODE = { walk: 'walking', subway: 'transit', bike: 'bicycling', taxi: 'driving' };
const TICK = '<svg viewBox="0 0 16 16"><path d="m3 8.500 3.500 3.500L13 4.500"/></svg>'.replace(/\.500/g, '.5');
const HOUSE = '<svg viewBox="0 0 16 16"><path d="M8 1 1 7.5h2V14h3.5v-4h3v4H13V7.5h2z"/></svg>';
const spot = p => p.area === 'J' ? `${p.lat},${p.lng}` : p.name + ', New York, NY';
const directions = i => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(spot(i.from))}&destination=${encodeURIComponent(spot(i.to))}&travelmode=${GMODE[i.mode]}`;
const isHome = (p, s) => p && s.home && p.lat === s.home.lat && p.lng === s.home.lng;
const whereText = q => q.where === 'home' ? 'Home' : q.where === 'place' ? q.placeText || q.place?.name : 'Anywhere';
const limits = q => q.at != null ? `at ${clock(q.at)}` : q.from != null && q.to != null ? `${clock(q.from)} to ${clock(q.to)}` : q.to != null ? `by ${clock(q.to)}` : q.from != null ? `after ${clock(q.from)}` : '';
const taskRow = q => `<div class="task ${q.done ? 'done' : ''}"><button class="tick" data-done="${esc(q.id)}" aria-label="${q.done ? 'Mark not done' : 'Mark done'}: ${esc(q.title)}"><i>${TICK}</i></button><button class="open" data-edit="${esc(q.id)}"><b>${esc(q.title)}</b><span>${q.priority === 3 ? '<span class="hi">High</span>, ' : q.priority === 1 ? 'Low, ' : ''}${[span(q.min), esc(whereText(q)), limits(q)].filter(Boolean).join(', ')}</span></button></div>`;

function render() {
  model = compute(); const { s, all, open, events, waiting, r, live, t, over } = model;
  const task = id => id === 'lunch' ? { title: 'Lunch', id, where: 'any', lunch: true } : all.find(q => q.id === id), event = id => events.find(e => 'c:' + e.id === id);
  $('date').value = day; $('begin').hidden = !sample; $('days').hidden = sample; showCal();

  // Heading
  const placed = r.items.filter(i => i.type === 'task' || i.type === 'event'), nTask = placed.filter(i => task(i.id)).length, nEv = placed.length - nTask, saved = r.listTravel - r.travelMin;
  $('title').textContent = sample ? 'Your day, in the best order.' : longDay(day);
  const back = s.endHome && s.home && r.items.at(-1)?.type === 'travel';
  $('summary').textContent = (sample ? 'Sample day: ' : '') + (placed.length ? `${[nTask && count(nTask, 'task'), nEv && count(nEv, 'event')].filter(Boolean).join(' and ')}, ${span(r.travelMin)} of travel${saved >= 5 ? `, ${span(saved)} less than in the order listed` : ''}. ${back ? 'Back' : 'Finished'} by ${clock(r.finish)}.` : 'Nothing planned yet.');

  // Tasks
  const old = sample ? [] : [...store.data.values()].filter(v => v.kind === 'task' && !v.done && v.date < now().date);
  const done = all.filter(q => q.done);
  $('tasks').innerHTML = (old.length && live ? `<div class="note" style="margin-top:14px">${count(old.length, 'unfinished task')} from earlier days.<div class="row"><button class="link" data-act="bring">Bring to today</button></div></div>` : '') +
    (open.length ? open.map(taskRow).join('') : done.length ? '' : `<p class="group">Try one of these</p><div class="tries">${['Gym at Union Square, 1 hour', 'Pick up package in Midtown, 15 min, before 5pm, high', 'Call the bank from anywhere, 20 min'].map(x => `<button data-try="${x}">${x}</button>`).join('')}</div>`) +
    (done.length ? `<p class="group">Done</p>${done.map(taskRow).join('')}` : '');

  // Notes above the plan
  const notes = [];
  if (!sample && !s.home) notes.push(`Set where your day starts to include the first and last trips.<div class="row"><button class="link" data-act="prefs">Set starting place</button></div>`);
  if (over && open.length > waiting.length) notes.push(`Today's hours ended at ${clock(s.end)}.<div class="row"><button class="link" data-act="rest">Move the rest to tomorrow</button><button class="link" data-act="prefs">Change hours</button></div>`);
  waiting.forEach(({ q, end }) => notes.push(`<b>${esc(q.title)}</b> was planned until ${clock(end)}. Did you finish?<div class="row"><button class="link" data-done="${esc(q.id)}">Finished</button><button class="link" data-again="${esc(q.id)}">Still to do</button></div>`));
  r.late.forEach(l => { const x = task(l.id) || event(l.id); if (x) notes.push(`<b>${esc(x.title)}</b> is hard to reach on time. You would be about ${span(l.min)} late.`); });
  if (!sample && cal.state === 'error' && s.calendar) notes.push(`${esc(cal.error)}<div class="row"><button class="link" data-act="recal">Try again</button></div>`);
  const ad = cal.days[day]?.allDay || []; if (!sample && ad.length) notes.push(`All day: ${ad.map(esc).join('; ')}`);
  $('notes').innerHTML = notes.map(n => `<div class="note">${n}</div>`).join('');

  // Steps, and the matching pins
  const pins = new Map(), pin = (p, kind, n, id) => { if (!p) return; const k = p.lat + ',' + p.lng, h = isHome(p, s); let o = pins.get(k); if (!o) pins.set(k, o = { lat: p.lat, lng: p.lng, label: h ? 'Home' : p.name, kind: h ? 'home' : kind, nums: [], ids: [] }); if (n) { o.nums.push(n); o.ids.push(id); if (!h && kind === 'task') o.kind = 'task'; } };
  if (s.home) pin(s.home, 'home');
  let n = 0, here = r.items.find(i => i.type === 'travel')?.from || s.home;
  const rows = r.items.map((i, k) => {
    if (i.type === 'travel') { here = i.to; const end = k === r.items.length - 1; pin(i.from, 'task'); const to = isHome(i.to, s) ? 'home' : i.to.name;
      return `<li class="go ${i.mode}" data-s="${i.start}" data-e="${i.end}"><time>${clock(i.start)}</time><span></span><div><span>${NAME[i.mode]}, ${span(i.min)}, to ${esc(to)}</span><a href="${esc(directions(i))}" target="_blank" rel="noopener noreferrer">Directions</a></div></li>` + (end ? `<li><time>${clock(i.end)}</time><span class="dot">${HOUSE}</span><div class="stop"><span class="open"><b>${isHome(i.to, s) ? 'Home' : esc(i.to.name)}</b></span></div></li>` : ''); }
    if (i.type === 'free') return `<li class="free"><time>${clock(i.start)}</time><span></span><div>${span(i.end - i.start)} free</div></li>`;
    n++; const q = task(i.id), e = q ? null : event(i.id), x = q || e; if (!x) return '';
    const own = q ? (q.lunch ? null : placeOf(q, s)) : e.place; if (own) here = own; pin(here, e ? 'ev' : 'task', n, i.id);
    const place = q ? (q.lunch ? '' : whereText(q)) : e.where ? (e.place ? e.where : 'Place not recognized') : 'No place';
    return `<li class="${e ? 'event' : ''}" data-s="${i.start}" data-e="${i.end}" data-row="${esc(i.id)}"><time>${clock(i.start)}</time><span class="dot">${n}</span><div class="stop ${focus === i.id ? 'on' : ''}"><button class="open" ${q ? (q.lunch ? 'data-act="prefs"' : `data-edit="${esc(q.id)}"`) : `data-event="${esc(e.id)}"`}><b>${esc(x.title)}</b><span>Until ${clock(i.end)}${place ? ', ' + esc(place) : ''}</span></button>${q && !q.lunch ? `<button class="tick" data-done="${esc(q.id)}" aria-label="Mark done: ${esc(q.title)}"><i>${TICK}</i></button>` : ''}</div></li>`;
  });
  $('steps').innerHTML = rows.join('');
  if (!rows.length && !notes.length || !rows.length && !open.length) $('steps').innerHTML = `<div class="empty"><b>${done.length ? 'All done for the day' : 'An open day'}</b>${done.length ? '' : 'Add a task and your plan appears here, in order, with travel included.'}</div>`;

  if (live) mark(t);

  // What did not fit
  const WHY = { hours: 'It could not be reached within the times you set for it.', calendar: 'There is no gap long enough for it.', full: 'The day is full with other tasks.' };
  const left = r.skipped.map(k => ({ q: task(k.id), why: over ? 'Your hours for today are over.' : WHY[k.why] })).filter(k => k.q), off = events.filter(e => e.off);
  $('after').innerHTML = (left.length ? `<div class="left"><h2>Did not fit</h2><ul>${left.map(({ q, why }) => `<li><b>${esc(q.title)}</b><span>${why}</span>${q.lunch || sample ? '' : `<button class="link" data-move="${esc(q.id)}">Move to ${dayName(shift(day, 1))}</button>`}</li>`).join('')}</ul></div>` : '') +
    (off.length ? `<div class="left"><h2>Events left out</h2><ul>${off.map(e => `<li><button class="link" data-event="${esc(e.id)}">${esc(e.title)}</button><span>${clock(e.start)}</span></li>`).join('')}</ul></div>` : '') +
    (placed.length && !sample ? `<div class="end">${CAN_CAL ? '<button class="plain" data-act="write">Add plan to calendar</button>' : ''}<button class="plain" data-act="copy">Copy plan</button></div>` : '');

  // Comparison
  const top = Math.max(r.listTravel, r.travelMin, 1);
  $('bars').innerHTML = r.travelMin ? `<div><b>${span(r.listTravel)}</b>of travel in the order listed<i style="width:${r.listTravel / top * 100}%"></i></div><div class="best"><b>${span(r.travelMin)}</b>in Crosstown's order<i style="width:${r.travelMin / top * 100}%"></i></div>` : '';

  plan = { stops: [...pins.values()].map(o => ({ ...o, text: o.nums.length > 3 ? `${o.nums[0]}+${o.nums.length - 1}` : o.nums.join(', ') })).map(o => o.kind === 'home' ? { ...o, text: '' } : o), legs: r.items.filter(i => i.type === 'travel') };
  const route = JSON.stringify(plan.legs.map(l => [l.from.lat, l.to.lat, l.mode])); CityMap.draw(plan.stops, plan.legs, route !== lastRoute); lastRoute = route;
}
const resize = new ResizeObserver(() => plan && CityMap.draw(plan.stops, plan.legs, false)); resize.observe($('map'));

// ---------- toast with undo ----------
let toastTimer;
function toast(text, action, fn) {
  const el = $('toast'); el.textContent = text + ' '; if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { el.classList.remove('show'); fn(); }; el.append(b); }
  el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 7000);
}
function change(list, text) { // list of [id, newValue]; keeps the old values for undo
  const before = list.map(([id]) => [id, store.data.get(id)]); list.forEach(([id, v]) => store.put(id, v)); render();
  toast(text, 'Undo', () => { before.forEach(([id, v]) => store.put(id, v)); render(); });
}
const own = () => { if (!sample) return true; startOwn(); return false; };
function startOwn() { openPrefs(true); }

// ---------- adding and editing ----------
const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const describe = p => [p.min ? span(p.min) : '30 min', p.atHome ? 'at home' : p.place ? p.place.name : 'anywhere', limits(p), { 3: 'high', 2: 'medium', 1: 'low' }[p.priority] + ' priority'].filter(Boolean).join(', ');
$('line').oninput = () => { const v = $('line').value.trim(); $('read').textContent = v ? describe(Planner.parse(v, Places)) : ''; };
$('quick').onsubmit = e => {
  e.preventDefault(); const v = $('line').value.trim(); if (!v) { $('line').focus(); return; }
  if (!own()) return;
  const p = Planner.parse(v, Places);
  if (!p.title) { $('read').textContent = 'Give the task a name too.'; return; }
  const id = newId();
  store.put(id, { kind: 'task', id, title: p.title.slice(0, 120), min: Math.min(720, Math.max(5, p.min || 30)), priority: p.priority, where: p.atHome ? 'home' : p.place ? 'place' : 'any', placeText: p.placeText, place: p.place, from: p.from, to: p.to, at: p.at, date: day, done: false, doneAt: null, made: Date.now() });
  $('line').value = ''; $('read').textContent = ''; render();
};
let editing = null;
const pick = (name, v) => { document.querySelector(`[name="${name}"][value="${v}"]`).checked = true; }, picked = name => document.querySelector(`[name=${name}]:checked`).value;
const found = (input, hint) => { const v = $(input).value.trim(), p = Places.find(v); $(hint).textContent = !v ? '' : p ? `Found in ${p.area === 'J' ? p.name : { M: 'Manhattan', B: 'Brooklyn', Q: 'Queens', X: 'the Bronx', S: 'Staten Island' }[p.area]}.` : 'Not found. Try the neighborhood.'; return p; };
function toggles() { $('f-placebox').hidden = picked('where') !== 'place'; $('f-flex').hidden = picked('when') !== 'flex'; $('f-fixed').hidden = picked('when') !== 'fixed'; }
function openTask(q) {
  editing = q || null; const typed = !q && $('line').value.trim() ? Planner.parse($('line').value, Places) : null;
  const v = q || { title: typed?.title || '', min: typed?.min || 30, priority: typed?.priority || 2, where: typed?.atHome ? 'home' : typed?.place ? 'place' : 'any', placeText: typed?.placeText || '', from: typed?.from, to: typed?.to, at: typed?.at, date: day };
  $('taskhead').textContent = q ? 'Edit task' : 'Add a task'; $('f-save').textContent = q ? 'Save' : 'Add'; $('f-delete').hidden = !q; $('f-error').textContent = '';
  $('f-title').value = v.title; $('f-min').value = v.min; $('f-date').value = v.date; $('f-place').value = v.placeText || ''; $('f-from').value = toField(v.from); $('f-to').value = toField(v.to); $('f-at').value = toField(v.at);
  pick('pri', v.priority); pick('where', v.where); pick('when', v.at != null ? 'fixed' : 'flex'); toggles(); found('f-place', 'f-found'); $('taskbox').showModal();
}
$('taskform').onchange = toggles; $('f-place').oninput = () => found('f-place', 'f-found');
$('taskform').onsubmit = e => {
  e.preventDefault(); const bad = m => { $('f-error').textContent = m; };
  const where = picked('where'), place = where === 'place' ? found('f-place', 'f-found') : null, fixed = picked('when') === 'fixed', min = +$('f-min').value;
  const from = fixed ? null : fromField($('f-from').value), to = fixed ? null : fromField($('f-to').value), when = fixed ? fromField($('f-at').value) : null, title = $('f-title').value.trim();
  if (!title) return bad('Give the task a name.');
  if (where === 'place' && !place) return bad('Enter a Manhattan street address or a neighborhood.');
  if (where === 'home' && !settings().home) return bad('Set your home in Settings first, or choose another place.');
  if (fixed && when === null) return bad('Choose a start time.');
  if (fixed && when + min > 1439) return bad('The task has to end before midnight.');
  if (to !== null && to - (from ?? 0) < min) return bad('There is not enough time between those hours.');
  const base = editing || { kind: 'task', id: newId(), done: false, doneAt: null, made: Date.now() };
  if (editing && slotOf(editing.id) && (editing.min !== min || editing.date !== $('f-date').value || editing.at !== when)) dropSlot(editing.id);
  store.put(base.id, { ...base, title, min, priority: +picked('pri'), where, placeText: where === 'place' ? $('f-place').value.trim() : '', place, from, to, at: when, date: $('f-date').value });
  if (!editing) { $('line').value = ''; $('read').textContent = ''; }
  $('taskbox').close(); render();
};
const slotOf = id => store.data.get('plan-' + day)?.slots?.[id];
function dropSlot(id) { const p = store.data.get('plan-' + day); if (!p?.slots?.[id]) return; const slots = { ...p.slots }; delete slots[id]; store.put('plan-' + day, { ...p, slots }); }
$('f-delete').onclick = () => { const q = editing; $('taskbox').close(); change([[q.id, null]], 'Task deleted.'); };
$('detail').onclick = () => own() && openTask();

// ---------- settings ----------
let firstRun = false;
function openPrefs(first) {
  firstRun = !!first; const s = { ...DEFAULTS, ...store.data.get('settings') };
  $('prefhead').textContent = first ? 'Set up your day' : 'Settings'; $('s-save').textContent = first ? 'Start planning' : 'Save'; $('s-error').textContent = '';
  $('s-home').value = s.homeText; $('s-back').checked = s.endHome; $('s-start').value = toField(s.start); $('s-end').value = toField(s.end);
  $('s-subway').checked = s.subway; $('s-bike').checked = s.bike; $('s-taxi').checked = s.taxi; $('s-walk').value = s.maxWalk; $('s-cushion').value = s.cushion; $('s-lunch').checked = s.lunch;
  found('s-home', 's-found'); $('prefbox').showModal();
}
$('s-home').oninput = () => found('s-home', 's-found');
$('prefform').onsubmit = e => {
  e.preventDefault(); const text = $('s-home').value.trim(), home = text ? found('s-home', 's-found') : null, start = fromField($('s-start').value), end = fromField($('s-end').value);
  if (text && !home) { $('s-error').textContent = 'Enter a Manhattan street address or a neighborhood.'; return; }
  if (!(end - start >= 60)) { $('s-error').textContent = 'The day has to end at least an hour after it starts.'; return; }
  saveSettings({ home, homeText: text, start, end, endHome: $('s-back').checked, subway: $('s-subway').checked, bike: $('s-bike').checked, taxi: $('s-taxi').checked, maxWalk: +$('s-walk').value, cushion: +$('s-cushion').value, lunch: $('s-lunch').checked });
  $('prefbox').close(); const go = firstRun; leaveSample(); render();
  if (go) { if ($('line').value.trim()) $('quick').requestSubmit(); else $('line').focus(); }
};

// ---------- one calendar event ----------
let evId = null;
function openEvent(id) {
  const e = calEvents().find(x => x.id === id); if (!e || sample) { if (sample) startOwn(); return; }
  evId = id; $('e-title').textContent = e.title; $('e-time').textContent = `${clock(e.start)} to ${clock(e.end)}`; $('e-use').checked = !e.off; $('e-place').value = e.where; found('e-place', 'e-found'); $('eventbox').showModal();
}
$('e-place').oninput = () => found('e-place', 'e-found');
$('eventform').onsubmit = e => { e.preventDefault(); const s = settings(); saveSettings({ skip: { ...s.skip, [evId]: !$('e-use').checked }, places: { ...s.places, [evId]: $('e-place').value.trim() } }); $('eventbox').close(); render(); };

// ---------- writing the plan to the calendar, always after a list and a confirm ----------
let pending = null, lastRead = 0;
const dayTime = m => `${day}T${toField(m)}:00`;
function calDialog(head, body, go, fn) { $('c-head').textContent = head; $('c-body').innerHTML = body; $('c-go').hidden = !go; $('c-go').disabled = false; $('c-go').textContent = go || ''; $('c-go').onclick = fn; $('c-off').hidden = !settings().calendar || !!pending || sample; if (!$('calbox').open) $('calbox').showModal(); }
async function connect() {
  pending = null; const api = await calApi();
  if (!api) return calDialog('Connect Google Calendar', '<p>The calendar connects when you open Crosstown from claude.ai while signed in.</p>');
  try { await api.signIn?.(); } catch (e) { return calDialog('Connect Google Calendar', `<p>${esc(calMessage(e))}</p>`, 'Try again', () => { $('calbox').close(); connect(); }); }
  if (sample) leaveSample();
  saveSettings({ calendar: true }); await loadCalendar();
  if (cal.state === 'on') { const c = cal.days[day]; toast(c.events.length ? `Calendar connected. ${count(c.events.length, 'event')} added to your plan.` : 'Calendar connected. No timed events on this day.'); } else { saveSettings({ calendar: false }); render(); calDialog('Connect Google Calendar', `<p>${esc(cal.error)}</p>`, 'Try again', () => { $('calbox').close(); connect(); }); }
}
async function review() {
  if (!settings().calendar) { await connect(); if (!settings().calendar) return; }
  await loadCalendar(); if (cal.state !== 'on') return;
  const mine = [...cal.days[day].mine], jobs = [], items = model.r.items.filter(i => i.type === 'task' || (i.type === 'event' && !i.id.startsWith('c:')));
  for (const i of items) {
    const q = i.id === 'lunch' ? { title: 'Lunch', where: 'any' } : model.all.find(x => x.id === i.id); if (!q) continue;
    const k = mine.findIndex(m => m.task === i.id), had = k >= 0 ? mine.splice(k, 1)[0] : null, loc = q.where === 'place' ? q.placeText : q.where === 'home' ? model.s.homeText : '';
    if (!had) jobs.push({ do: 'Add', title: q.title, i, tool: 'create_event', input: { summary: q.title, startTime: dayTime(i.start), endTime: dayTime(i.end), timeZone: ZONE, location: loc, description: `Planned with Crosstown.\n${TAG}${i.id}`, notificationLevel: 'NONE' } });
    else if (had.start !== i.start || had.end !== i.end || had.title !== q.title || had.where !== loc) jobs.push({ do: 'Change', title: q.title, i, tool: 'update_event', input: { eventId: had.id, summary: q.title, startTime: dayTime(i.start), endTime: dayTime(i.end), timeZone: ZONE, location: loc, notificationLevel: 'NONE' } });
  }
  for (const m of mine) if (!model.all.some(q => q.id === m.task && q.done)) jobs.push({ do: 'Remove', title: m.title, i: m, tool: 'delete_event', input: { eventId: m.id, notificationLevel: 'NONE' } });
  if (!jobs.length) { pending = true; calDialog('Your calendar is up to date', '<p>Every planned task is already there.</p>'); return; }
  pending = jobs;
  calDialog(`Update ${longDay(day)}`, `<p>These changes will be made to your Google Calendar.</p><ul>${jobs.map(j => `<li>${j.do} ${esc(j.title)}<span>${clock(j.i.start)}</span></li>`).join('')}</ul>`, `Make ${count(jobs.length, 'change')}`, write);
}
async function write() {
  const jobs = pending, api = await calApi(); let n = 0; $('c-go').disabled = true;
  try { for (const j of jobs) { $('c-go').textContent = `Saving ${n + 1} of ${jobs.length}`; await api.callTool(CAL, j.tool, j.input); n++; } $('calbox').close(); toast(`Calendar updated. ${count(n, 'change')} made.`); }
  catch (e) { calDialog('The calendar was not fully updated', `<p>${count(n, 'change')} of ${jobs.length} made. ${esc(calMessage(e))}</p><p>Review again to see what is left.</p>`, 'Review again', () => { $('calbox').close(); review(); }); }
  pending = null; loadCalendar();
}
$('cal').onclick = () => {
  if (sample || !settings().calendar || cal.state === 'error') return connect(); pending = null;
  const c = cal.days[day]; calDialog('Google Calendar', `<p>${cal.state === 'error' ? esc(cal.error) : c ? `${count(c.events.length, 'timed event')} on ${longDay(day)}. Last read at ${clock(stamp(new Date(c.at)).min)}.` : 'Reading your calendar.'}</p>`, 'Read again', () => { $('calbox').close(); loadCalendar(); });
};
$('c-off').onclick = () => { window.GoogleCal?.signOut(); saveSettings({ calendar: false }); cal.days = {}; cal.state = 'off'; $('calbox').close(); render(); toast('Calendar disconnected from Crosstown.'); };

// ---------- buttons ----------
$('prefs').onclick = () => openPrefs(sample); $('begin').onclick = startOwn;
const go = d => { if (!d) return; day = d; focus = ''; render(); if (!sample && settings().calendar) loadCalendar(); };
$('prev').onclick = () => go(shift(day, -1)); $('next').onclick = () => go(shift(day, 1)); $('date').onchange = () => go($('date').value);
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-ids]'); if (!b) return; const d = b.dataset, get = id => store.data.get(id);
  if ('close' in d) b.closest('dialog').close();
  else if (d.ids !== undefined) { focus = d.ids.split(' ')[0]; if (!focus) return; document.querySelectorAll('.stop').forEach(x => x.classList.toggle('on', d.ids.split(' ').includes(x.parentNode.dataset.row))); document.querySelector(`[data-row="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'nearest' }); }
  else if (d.try) { $('line').value = d.try; $('line').oninput(); $('line').focus(); }
  else if (d.done || d.edit || d.move || d.again || d.event) {
    if (!own()) return; const id = d.done || d.edit || d.move || d.again, q = get(id);
    if (d.event) return openEvent(d.event); if (!q) return;
    if (d.edit) openTask(q);
    if (d.done) change([[id, { ...q, done: !q.done, doneAt: q.done ? null : now().min }]], q.done ? 'Back on your list.' : 'Marked done.');
    if (d.move) change([[id, { ...q, date: shift(day, 1) }]], `Moved to ${dayName(shift(day, 1))}.`);
    if (d.again) { if (q.at != null) store.put(id, { ...q, at: null }); dropSlot(id); render(); }
  }
  else if (d.act === 'prefs') sample ? startOwn() : openPrefs();
  else if (d.act === 'recal') connect();
  else if (d.act === 'write') review();
  else if (d.act === 'bring') change([...store.data].filter(([, v]) => v.kind === 'task' && !v.done && v.date < now().date).map(([id, v]) => [id, { ...v, date: now().date }]), 'Brought to today.');
  else if (d.act === 'rest') change(model.r.skipped.filter(k => get(k.id)).map(k => [k.id, { ...get(k.id), date: shift(day, 1) }]), 'Moved to tomorrow.');
  else if (d.act === 'copy') {
    const lines = [...document.querySelectorAll('#steps li:not(.free)')].map(li => { const go = li.querySelector('.go div span,div>span'), t = li.querySelector('time').textContent, b = li.querySelector('b'); return `${t}  ${b ? b.textContent + (li.querySelector('b+span') ? ` (${li.querySelector('b+span').textContent})` : '') : go.textContent}`; });
    navigator.clipboard.writeText(`${longDay(day)}\n${lines.join('\n')}`).then(() => toast('Plan copied.'), () => toast('This browser blocked copying.'));
  }
});

// ---------- start ----------
// index.html describes the plain public version. These lines add what this copy can also do.
if (CAN_CAL) { $('cal').hidden = false; $('calfaq').hidden = false; $('calfaq').open = true; }
if (window.claude?.use) $('savefaq').textContent = 'Only you. When you are signed in they are saved to your private space. Otherwise they stay in this browser.';
$('places').innerHTML = Places.LIST.map(p => `<option value="${esc(p.name)}">`).join('');
let tick = now();
function mark(t) { document.querySelectorAll('#steps li[data-s]').forEach(li => li.classList.toggle('now', t >= +li.dataset.s && t < +li.dataset.e)); }
// The plan stays put as time passes. It is worked out again only when a task settles in or its time is up.
setInterval(() => {
  const n = now(), was = tick; if (document.querySelector('dialog[open]')) return; tick = n;
  if (n.date !== was.date) { if (day === was.date) day = n.date; return render(); }
  if (sample || day !== n.date) return;
  const passed = m => m > was.min && m <= n.min;
  model.r.items.some(i => i.type === 'task' && (passed(i.start + 10) || passed(i.end))) || model.r.items.some(i => i.type === 'event' && !i.id.startsWith('c:') && passed(i.end)) ? render() : mark(n.min);
}, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sample && settings().calendar && !document.querySelector('dialog[open]') && Date.now() - (cal.days[day]?.at || 0) > 120000) loadCalendar(); });
function start(saved) {
  store.loadLocal(); if (store.data.size) leaveSample();
  if (saved?.day && !sample) day = saved.day; if (saved?.line) { $('line').value = saved.line; $('line').oninput(); }
  render(); if (!sample && settings().calendar) loadCalendar(); store.connect();
}
window.claude?.hot?.snapshot(() => ({ day, line: $('line').value }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
