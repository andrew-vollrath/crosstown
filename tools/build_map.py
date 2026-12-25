"""Builds mapdata.js from public map files. Run: python -I tools/build_map.py <folder with the files> mapdata.js
Files, all GeoJSON: boro (NYC Open Data gthc-hcne, boroughs clipped to the shoreline), parks (enfh-gkve),
hwy, st1, st2 (inkn-q76z street centerlines: highways and bridges, Manhattan, wide streets elsewhere),
subway (data.ny.gov s692-irgq), nj (US Census TIGERweb counties)."""
import json, math, sys
src, out = sys.argv[1], sys.argv[2]
W, S, E, N = -74.75, 40.35, -73.45, 41.12
KX, KY = 84330, 111320                       # metres per degree here
load = lambda n: json.load(open(f'{src}/{n}.json', encoding='utf8'))['features']

def simplify(p, tol):
    keep = [False] * len(p); keep[0] = keep[-1] = True; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop(); ax, ay = p[a]; dx, dy = (p[b][0] - ax) * KX, (p[b][1] - ay) * KY; L = dx * dx + dy * dy; far, k = tol * tol, -1
        for i in range(a + 1, b):
            x, y = (p[i][0] - ax) * KX, (p[i][1] - ay) * KY; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
            d = (x - t * dx) ** 2 + (y - t * dy) ** 2
            if d > far: far, k = d, i
        if k > 0: keep[k] = True; todo += [(a, k), (k, b)]
    return [q for q, f in zip(p, keep) if f]

def area(r): return abs(sum((a[0] * b[1] - b[0] * a[1]) for a, b in zip(r, r[1:]))) / 2 * KX * KY
def polys(f):
    g = f['geometry']; return [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g else []
def rings(feats, tol, small):
    r = [ring for f in feats if f['geometry'] for p in polys(f) for ring in p[:1] if area(ring) > small]
    half = lambda q: [c for c in (simplify(q[:len(q) // 2 + 1], tol)[:-1] + simplify(q[len(q) // 2:], tol))]
    return [half([(max(W, min(E, x)), max(S, min(N, y))) for x, y, *_ in q]) for q in r]
def join(feats, tol, short=0):
    """Links street pieces that share a name and an end into long lines."""
    groups = {}
    for f in feats:
        if not f['geometry']: continue
        g = f['geometry']; ls = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        for l in ls: groups.setdefault(f['properties'].get('full_street_name') or f['properties'].get('service'), []).append([tuple(round(v, 6) for v in c[:2]) for c in l])
    done = []
    for ls in groups.values():
        ends = {}
        for i, l in enumerate(ls): ends.setdefault(l[0], []).append(i); ends.setdefault(l[-1], []).append(i)
        used = set()
        for i, l in enumerate(ls):
            if i in used: continue
            used.add(i); line = list(l)
            for _ in range(2):
                while True:
                    j = next((j for j in ends.get(line[-1], []) if j not in used), None)
                    if j is None: break
                    used.add(j); m = ls[j]; line += (m if m[0] == line[-1] else m[::-1])[1:]
                line.reverse()
            length = sum(math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY) for a, b in zip(line, line[1:]))
            if length > short: done.append(simplify(line, tol))
    return done
def pack(lines):
    res = []
    for l in lines:
        px = py = 0; o = []
        for x, y in l:
            x, y = round((x + 74) * 1e5), round((y - 40.7) * 1e5)
            if o and x == px and y == py: continue
            o += [x - px, y - py]; px, py = x, y
        if len(o) >= 4: res.append(o)
    return res

nyc = {'Bronx', 'Kings', 'New York', 'Queens', 'Richmond'}
rest = [f for f in load('nj') if not any(f['properties']['NAME'].startswith(n) for n in nyc)]
st1 = load('st1'); wide = lambda f: float(f['properties'].get('streetwidth') or 0) >= 50
data = {
    'land': pack(rings(load('boro'), 12, 20000)), 'beyond': pack(rings(rest, 25, 50000)),
    'parks': pack(rings(load('parks'), 14, 60000)),
    'highways': pack(join(load('hwy'), 14, 250)), 'avenues': pack(join([f for f in st1 if wide(f)], 6, 150) + join(load('st2'), 12, 700)),
    'streets': pack(join([f for f in st1 if not wide(f)], 5, 90)), 'subway': pack(join(load('subway'), 12, 100)),
}
text = '// Made by tools/build_map.py from NYC Open Data, data.ny.gov and US Census files. Pairs are steps of 0.00001 degree.\nwindow.MAPDATA=' + json.dumps(data, separators=(',', ':')) + ';\n'
open(out, 'w', encoding='utf8', newline='\n').write(text)
print({k: (len(v), sum(map(len, v)) // 2) for k, v in data.items()}, len(text) // 1024, 'KB')
