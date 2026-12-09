#!/usr/bin/env python3
"""
Build the real-street candidate pool for the simulated issue seed.

Reads a Geofabrik Greater London extract and the app's borough boundaries,
keeps named public roads, clips them to each borough, and writes a compact
candidate pool (about 40 streets per borough) plus place names for
neighbourhoods. The app never reads OSM at runtime: scripts/seed-streets.mjs
turns this pool into src/data/streetSeed.ts.

    curl -L -o /tmp/greater-london.osm.pbf \
      https://download.geofabrik.de/europe/united-kingdom/england/greater-london-latest.osm.pbf
    pip install osmium shapely
    python3 scripts/extract-osm-streets.py /tmp/greater-london.osm.pbf

Data (c) OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
"""
import gzip, json, math, re, sys, time
from pathlib import Path
import numpy as np
import osmium
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
PBF = sys.argv[1] if len(sys.argv) > 1 else '/tmp/greater-london.osm.pbf'
OUT = ROOT / 'scripts/osm/london-streets.json.gz'

RANK = {'trunk': 3.0, 'primary': 3.0, 'secondary': 2.6, 'tertiary': 2.2, 'unclassified': 1.2, 'residential': 1.0, 'living_street': 0.9}
MAIN = {'trunk', 'primary', 'secondary', 'tertiary'}
SKIP = re.compile(r'bridge|roundabout|flyover|underpass|tunnel|interchange|slip road|link road|gyratory|approach road|service road|car park|^the$|^a\d+', re.I)
HIGH = re.compile(r'high street|high road|broadway|parade|market|the mall', re.I)
PARK = re.compile(r'carriage drive|outer circle|inner circle|park road$', re.I)
PLACE_KINDS = {'suburb', 'town', 'village', 'quarter', 'neighbourhood'}

geo = json.loads((ROOT / 'public/geo/london-boroughs.geojson').read_text())
boroughs = [(f['properties']['name'], shape(f['geometry'])) for f in geo['features']]
for _, g in boroughs:
    shapely.prepare(g)


class Handler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways = []
        self.places = []

    def node(self, n):
        kind = n.tags.get('place')
        if kind in PLACE_KINDS and n.tags.get('name'):
            self.places.append((n.tags['name'], kind, n.location.lon, n.location.lat))

    def way(self, w):
        hw = w.tags.get('highway')
        name = w.tags.get('name')
        if hw not in RANK or not name or SKIP.search(name):
            return
        if w.tags.get('bridge') not in (None, 'no') or w.tags.get('tunnel') not in (None, 'no'):
            return
        if w.tags.get('access') in ('private', 'no'):
            return
        try:
            pts = [(n.lon, n.lat) for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        if len(pts) >= 2:
            self.ways.append((name, hw, pts))


t0 = time.time()
h = Handler()
h.apply_file(PBF, locations=True)
print(f'read {len(h.ways)} ways, {len(h.places)} places in {time.time() - t0:.0f}s')


def metres(a, b):
    lat = math.radians((a[1] + b[1]) / 2)
    dx = (b[0] - a[0]) * 111_320 * math.cos(lat)
    dy = (b[1] - a[1]) * 110_574
    return math.hypot(dx, dy)


pool = {name: {} for name, _ in boroughs}
for name, hw, pts in h.ways:
    arr = np.array(pts)
    for bname, g in boroughs:
        minx, miny, maxx, maxy = g.bounds
        if arr[:, 0].max() < minx or arr[:, 0].min() > maxx or arr[:, 1].max() < miny or arr[:, 1].min() > maxy:
            continue
        inside = shapely.contains_xy(g, arr[:, 0], arr[:, 1])
        if not inside.any():
            continue
        # Keep contiguous runs whose vertices are all inside the borough.
        runs, run = [], []
        for p, ok in zip(pts, inside):
            if ok:
                run.append((round(p[0], 6), round(p[1], 6)))
            else:
                if len(run) >= 2:
                    runs.append(run)
                run = []
        if len(run) >= 2:
            runs.append(run)
        for r in runs:
            length = sum(metres(r[i], r[i + 1]) for i in range(len(r) - 1))
            if length < 15:
                continue
            entry = pool[bname].setdefault(name, {'name': name, 'highway': hw, 'length': 0.0, 'lines': []})
            if RANK[hw] > RANK[entry['highway']]:
                entry['highway'] = hw
            entry['length'] += length
            entry['lines'].append(r)


def centroid(entry):
    xs = [p[0] for line in entry['lines'] for p in line]
    ys = [p[1] for line in entry['lines'] for p in line]
    return (sum(xs) / len(xs), sum(ys) / len(ys))


def components(entry, join=120):
    """Split same-named lines into connected stretches (London has many High Streets)."""
    lines = entry['lines']
    parent = list(range(len(lines)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    ends = [(l[0], l[-1]) for l in lines]
    for i in range(len(lines)):
        for j in range(i + 1, len(lines)):
            if min(metres(a, b) for a in ends[i] for b in ends[j]) <= join:
                parent[find(i)] = find(j)
    groups = {}
    for i, line in enumerate(lines):
        groups.setdefault(find(i), []).append(line)
    out = []
    for group in groups.values():
        length = sum(metres(l[k], l[k + 1]) for l in group for k in range(len(l) - 1))
        out.append({**entry, 'lines': group, 'length': length})
    return out


place_pts = [(lon, lat) for _, kind, lon, lat in h.places if kind in ('suburb', 'town', 'village')]


def urban(c):
    best = min((metres(c, p) for p in place_pts), default=9e9)
    return 1.0 if best <= 1500 else 0.45


def spread_pick(cands, n, gap):
    chosen = []
    for c in cands:
        if len(chosen) >= n:
            break
        if all(metres(c['centroid'], o['centroid']) >= gap for o in chosen):
            chosen.append(c)
    for c in cands:  # top up if the spread rule was too strict
        if len(chosen) >= n:
            break
        if c not in chosen:
            chosen.append(c)
    return chosen


out = {
    'attribution': 'Street geometry and place names (c) OpenStreetMap contributors, ODbL 1.0',
    'source': Path(PBF).name,
    'generated': time.strftime('%Y-%m-%d'),
    'boroughs': {},
    'places': [],
}
for bname, streets in pool.items():
    cands = []
    for whole in streets.values():
        if whole['length'] < 150:
            continue
        # One stretch per name, so name + borough stays a single place.
        parts = sorted(components(whole), key=lambda e: -e['length'])
        e = parts[0]
        if e['length'] < 150:
            continue
        e['centroid'] = centroid(e)
        main = e['highway'] in MAIN
        if main:
            score = RANK[e['highway']] * math.sqrt(min(e['length'], 3000))
            if HIGH.search(e['name']):
                score *= 1.6
        else:
            score = (1.3 if e['highway'] == 'residential' else 0.9) * math.sqrt(min(e['length'], 1100)) * urban(e['centroid'])
            if HIGH.search(e['name']):
                score *= 1.3
        if PARK.search(e['name']):
            score *= 0.3
        e['main'] = main
        e['score'] = score
        cands.append(e)
    cands.sort(key=lambda e: -e['score'])
    mains = spread_pick([c for c in cands if c['main']], 16, 600)
    rest = spread_pick([c for c in cands if not c['main']], 40 - len(mains), 450)
    picked = mains + rest
    out['boroughs'][bname] = [
        {
            'name': c['name'],
            'highway': c['highway'],
            'main': c['main'],
            'length': round(c['length']),
            'score': round(c['score'], 2),
            'centroid': [round(c['centroid'][0], 5), round(c['centroid'][1], 5)],
            'lines': [[[round(x, 6), round(y, 6)] for x, y in line] for line in c['lines']],
        }
        for c in picked
    ]
    print(f'{bname}: {len(cands)} candidate streets, kept {len(mains)} main + {len(rest)} other')

for name, kind, lon, lat in h.places:
    for bname, g in boroughs:
        if shapely.contains_xy(g, lon, lat):
            out['places'].append({'name': name, 'place': kind, 'lon': round(lon, 6), 'lat': round(lat, 6), 'borough': bname})
            break
print('places inside boroughs:', len(out['places']))
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_bytes(gzip.compress(json.dumps(out, separators=(',', ':')).encode()))
print('wrote', OUT, OUT.stat().st_size // 1024, 'KB')
