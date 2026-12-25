// Draws New York (mapdata.js) on a canvas, with the day's route and stops on top. Turned so that uptown is up.
(function (root) {
  const T = 29 * Math.PI / 180, C = Math.cos(T), S = Math.sin(T), $ = id => document.getElementById(id);
  const flat = (lat, lng) => { const n = (lat - 40.75) * 111.32, e = (lng + 73.98) * 84.33; return [e * C - n * S, -(n * C + e * S)]; }; // km
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const AREAS = [['Manhattan', 40.7805, -73.9700], ['Brooklyn', 40.655, -73.945], ['Queens', 40.735, -73.862], ['The Bronx', 40.848, -73.885], ['Staten Island', 40.585, -74.145], ['New Jersey', 40.765, -74.065], ['Hudson River', 40.757, -74.0145], ['East River', 40.7315, -73.9680], ['Central Park', 40.7825, -73.9655]];
  const MIN = 9, MAX = 420; // pixels per km
  let day = { stops: [], legs: [] }, view = null, moved = false, paths = null, queued = 0;

  function build() {
    paths = {};
    for (const [name, lines] of Object.entries(root.MAPDATA || {})) {
      const p = paths[name] = new Path2D(), fill = /land|beyond|parks/.test(name);
      for (const l of lines) { let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; const [a, b] = flat(40.7 + y / 1e5, -74 + x / 1e5); i ? p.lineTo(a, b) : p.moveTo(a, b); } if (fill) p.closePath(); }
    }
  }
  const color = name => { const el = $('map'); el.style.color = `var(${name})`; const c = getComputedStyle(el).color; el.style.color = ''; return c; };

  function fit(W, H) {
    const at = day.stops.length > 1 ? day.stops.map(s => flat(s.lat, s.lng)) : day.stops.length ? [flat(day.stops[0].lat, day.stops[0].lng)] : [flat(40.71, -74), flat(40.79, -73.95)];
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min((W - 2 * Math.min(110, W * .2)) / Math.max(x1 - x0, 1.4), (H - 2 * Math.min(80, H * .16)) / Math.max(y1 - y0, 2));
    view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.max(MIN, Math.min(MAX, k)) };
  }

  function ground(W, H) {
    const c = $('ground'), r = Math.min(2, devicePixelRatio || 1); if (c.width !== W * r || c.height !== H * r) { c.width = W * r; c.height = H * r; }
    const g = c.getContext('2d'), k = view.k; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = color('--water'); g.fillRect(0, 0, W, H);
    g.setTransform(r * k, 0, 0, r * k, r * (W / 2 - view.x * k), r * (H / 2 - view.y * k)); g.lineJoin = g.lineCap = 'round';
    const fill = (p, v) => { if (p) { g.fillStyle = color(v); g.fill(p); } }, line = (p, v, px) => { if (p && px > .25) { g.strokeStyle = color(v); g.lineWidth = px / k; g.stroke(p); } };
    line(paths.land, '--shore', 7); line(paths.beyond, '--shore', 7);
    fill(paths.beyond, '--beyond'); fill(paths.land, '--land'); fill(paths.parks, '--park');
    if (k > 48) line(paths.streets, '--street', Math.min(9, k * .014));
    line(paths.avenues, '--street', Math.max(.7, Math.min(16, k * .026)));
    line(paths.highways, '--road', Math.max(1, Math.min(12, k * .03)));
    line(paths.subway, '--rail', Math.max(.8, Math.min(2.2, k * .02)));
  }

  function paint(fresh) {
    const svg = $('map'), W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
    if (!paths) build(); if (!view || !moved) fit(W, H); ground(W, H);
    const px = (lat, lng) => { const [x, y] = flat(lat, lng); return [W / 2 + (x - view.x) * view.k, H / 2 + (y - view.y) * view.k]; };
    const { stops, legs } = day, wide = s => Math.max(30, 14 + s.text.length * 8), pos = stops.map(s => px(s.lat, s.lng));
    // Nudge pins that would cover each other
    for (let n = 0; n < 60; n++) for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1], ox = (wide(stops[i]) + wide(stops[j])) / 2 + 5 - Math.abs(dx), oy = 35 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      const a = ox < oy ? 0 : 1, push = Math.min(ox, oy) / 2 * ((a ? dy : dx) < 0 ? -1 : 1); pos[i][a] -= push; pos[j][a] += push;
    }
    const pinAt = p => { const i = stops.findIndex(s => s.lat === p.lat && s.lng === p.lng); return i < 0 ? px(p.lat, p.lng) : pos[i]; };

    // Each trip bends slightly to its right, so a trip out and the trip back stay apart
    let casing = '', lines = '', arrows = ''; const track = [];
    legs.forEach((l, i) => {
      const [ax, ay] = pinAt(l.from), [bx, by] = pinAt(l.to), dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, bend = Math.min(34, d * .11);
      const qx = (ax + bx) / 2 - dy / d * bend * 2, qy = (ay + by) / 2 + dx / d * bend * 2, path = `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
      casing += `<path class="m-case" d="${path}"/>`;
      lines += `<path class="m-leg ${l.mode} ${fresh ? 'new' : ''}" ${l.mode === 'walk' ? '' : 'pathLength="1"'} style="animation-delay:${i * .12}s" d="${path}"/>`;
      for (let n = Math.ceil(d / 12), j = 1; j < n; j++) { const t = j / n, u = 1 - t, x = u * u * ax + 2 * u * t * qx + t * t * bx, y = u * u * ay + 2 * u * t * qy + t * t * by; track.push([x - 5, y - 5, x + 5, y + 5]); }
      if (d > 90) arrows += `<path class="m-arrow" transform="translate(${(ax + bx + 2 * qx) / 4} ${(ay + by + 2 * qy) / 4}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})" d="M-7-9 9 0-7 9Z"/>`;
    });

    const boxes = stops.map((s, i) => { const w = wide(s); return [pos[i][0] - w / 2, pos[i][1] - 15, pos[i][0] + w / 2, pos[i][1] + 15]; });
    const clear = b => b[0] > 4 && b[2] < W - 4 && b[1] > 4 && b[3] < H - 42 && !(b[2] > W - 62 && b[1] < 160) && !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    let pins = '', labels = '', names = '';
    stops.forEach((s, i) => {
      const [x, y] = pos[i], w = wide(s), tw = s.label.length * 7.6;
      pins += `<g class="m-pin ${s.kind}" data-ids="${esc(s.ids.join(' '))}"><title>${esc(s.label)}</title><rect x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="${s.kind === 'ev' ? 9 : 15}"/>${s.text ? `<text x="${x}" y="${y + 5}">${esc(s.text)}</text>` : `<path transform="translate(${x - 8} ${y - 8})" d="M8 1 1 7.5h2V14h3.5v-4h3v4H13V7.5h2z"/>`}</g>`;
      const spots = [[x + w / 2 + 6, y, 'start'], [x - w / 2 - 6, y, 'end'], [x, y + 28, 'middle'], [x, y - 27, 'middle']];
      for (const [bx, by, anchor] of spots) {
        const left = anchor === 'start' ? bx : anchor === 'end' ? bx - tw : bx - tw / 2, b = [left, by - 9, left + tw, by + 9];
        if (clear(b)) { boxes.push(b); labels += `<text class="m-label" x="${bx}" y="${by + 5}" text-anchor="${anchor}">${esc(s.label)}</text>`; break; }
      }
    });
    boxes.push(...track); const said = new Set(stops.map(s => s.label)); // names keep clear of the route
    const word = (n, lat, lng, cls) => { if (said.has(n)) return; const [x, y] = px(lat, lng), t = n.length * 3.7, b = [x - t - 5, y - 14, x + t + 5, y + 8]; if (clear(b)) { said.add(n); boxes.push(b); names += `<text class="m-name ${cls}" x="${x}" y="${y}">${esc(n)}</text>`; } };
    AREAS.forEach(([n, lat, lng]) => { const water = /River/.test(n), park = /Park/.test(n); if (view.k < 90 || water || park) word(n, lat, lng, water ? 'water' : park ? 'green' : 'big'); });
    if (view.k > 62) root.Places.LIST.forEach(p => word(p.name, p.lat, p.lng, ''));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = names + casing + lines + arrows + pins + labels;
    $('m-fit').hidden = !moved;
  }
  const soon = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; paint(false); }); };
  function zoom(f, cx, cy) { // keeps the point under the cursor still
    const svg = $('map'), W = svg.clientWidth, H = svg.clientHeight; if (!view) return; cx ??= W / 2; cy ??= H / 2;
    const k = Math.max(Math.min(13, view.k), Math.min(MAX, view.k * f)); view.x += (cx - W / 2) * (1 / view.k - 1 / k); view.y += (cy - H / 2) * (1 / view.k - 1 / k); view.k = k; moved = true; soon();
  }
  function pan(dx, dy) { view.x = Math.max(-45, Math.min(45, view.x - dx / view.k)); view.y = Math.max(-45, Math.min(45, view.y - dy / view.k)); moved = true; soon(); }

  function listen() {
    const el = $('map').parentNode, down = new Map(); let dragged = false;
    const spot = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { if (e.target.closest('button,a') || (e.pointerType === 'mouse' && e.button)) return; down.set(e.pointerId, spot(e)); dragged = false; });
    el.addEventListener('pointermove', e => {
      const was = down.get(e.pointerId); if (!was) return; const at = spot(e), pts = [...down.values()];
      if (down.size === 2) { // two fingers: pinch and move
        const o = pts.find(p => p !== was), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(gap(at, o) / Math.max(1, gap(was, o)), (at[0] + o[0]) / 2, (at[1] + o[1]) / 2); pan((at[0] - was[0]) / 2, (at[1] - was[1]) / 2); down.set(e.pointerId, at); return;
      }
      if (e.pointerType === 'touch') return; // one finger scrolls the page
      if (!dragged && Math.hypot(at[0] - was[0], at[1] - was[1]) < 4) return;
      if (!dragged) { dragged = true; el.setPointerCapture(e.pointerId); el.classList.add('grab'); }
      pan(at[0] - was[0], at[1] - was[1]); down.set(e.pointerId, at);
    });
    const up = e => { down.delete(e.pointerId); el.classList.remove('grab'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    el.addEventListener('click', e => { if (dragged) { e.stopPropagation(); dragged = false; } }, true);
    el.addEventListener('dblclick', e => { if (!e.target.closest('button')) zoom(1.8, ...spot(e)); });
    el.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * .004), ...spot(e)); }, { passive: false });
    $('m-in').onclick = () => zoom(1.5); $('m-out').onclick = () => zoom(1 / 1.5); $('m-fit').onclick = () => { moved = false; soon(); };
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', soon); new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  let ready = false;
  root.CityMap = { draw(stops, legs, fresh) { if (!ready) { ready = true; listen(); } if (fresh) moved = false; day = { stops, legs }; paint(fresh); } };
})(window);
