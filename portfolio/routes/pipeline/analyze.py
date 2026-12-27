"""GPS analysis with GeoPandas: where each van stopped, how long, and what order would have been shorter.

Usage: python analyze.py streets.geojson pings.csv customers.csv ../data.js
"""
import json, sys
from itertools import combinations
from pathlib import Path
import geopandas as gpd, numpy as np, pandas as pd
from streets import Streets, UTM

STOP_RADIUS_M, STOP_MINUTES = 45, 4        # staying inside this circle this long is a stop
MATCH_M = 75                               # a stop this close to a customer counts as a visit
TOO_FAST_MS = 60                           # 134 mph: no van did this, the GPS jumped
MILE = 1609.344


def clean(pings):
    """Return good pings in metres, plus a count of what was set aside and why."""
    counts, df = {}, pings.assign(time=pd.to_datetime(pings["time"]))
    def drop(mask, why):
        nonlocal df
        counts[why] = int(mask.sum()); df = df[~mask]
    drop(df.duplicated(["van", "time"]), "Sent twice")
    drop(df[["lon", "lat"]].isna().any(axis=1) | (df.lon.abs() < 1) | (df.lat.abs() < 1), "No position")
    g = gpd.GeoDataFrame(df, geometry=gpd.points_from_xy(df.lon, df.lat), crs="EPSG:4326").to_crs(UTM)
    g = g.assign(x=g.geometry.x, y=g.geometry.y, day=g.time.dt.date.astype(str)).sort_values(["van", "time"])
    key = [g.van, g.day]
    def jump(k):                                                              # speed to the neighbouring ping
        o = g.groupby(key)[["x", "y"]].shift(k)
        s = (g.time - g.groupby(key).time.shift(k)).dt.total_seconds().abs()
        return np.hypot(g.x - o.x, g.y - o.y) / s > TOO_FAST_MS
    bad = jump(1) & jump(-1)
    counts["Impossible jump"] = int(bad.sum())
    return g[~bad].reset_index(drop=True), counts


def find_stops(trip):
    """Group pings that stay inside a small circle for several minutes."""
    xy, t, rpm = trip[["x", "y"]].to_numpy(), trip.time.to_numpy(), trip.rpm.to_numpy()
    stops, i = [], 0
    while i < len(xy):
        j = i
        while j + 1 < len(xy) and np.hypot(*(xy[j + 1] - xy[i:j + 1].mean(axis=0))) <= STOP_RADIUS_M:
            j += 1
        minutes = (t[j] - t[i]) / np.timedelta64(1, "m")
        if minutes >= STOP_MINUTES:
            gaps = np.diff(t[i:j + 1]) / np.timedelta64(1, "m")
            x, y = np.median(xy[i:j + 1], axis=0)
            stops.append({"i": i, "j": j, "x": x, "y": y, "arrive": t[i], "minutes": minutes, "idle": float(gaps[rpm[i:j] > 300].sum())})
            i = j + 1
        else:
            i += 1
    return stops


def best_order(cost):
    """Shortest round trip from place 0 through every other place. Exact (Held-Karp), fine up to about 12 stops."""
    n = len(cost)
    if n <= 2:
        return list(range(n))
    best = {(1 << k, k): (cost[0][k], 0) for k in range(1, n)}
    for size in range(2, n):
        for group in combinations(range(1, n), size):
            bits = sum(1 << k for k in group)
            for k in group:
                rest = bits ^ (1 << k)
                best[bits, k] = min((best[rest, m][0] + cost[m][k], m) for m in group if m != k)
    bits = (1 << n) - 2
    _, k = min((best[bits, k][0] + cost[k][0], k) for k in range(1, n))
    order = []
    while k:
        order.append(k); bits, k = bits ^ (1 << k), best[bits, k][1]
    return [0] + order[::-1]


def analyze(streets_path, pings_path, customers_path):
    streets = Streets(streets_path)
    pings, set_aside = clean(pd.read_csv(pings_path))
    c = pd.read_csv(customers_path)
    places = gpd.GeoDataFrame(c[["name"]], geometry=gpd.points_from_xy(c.lon, c.lat), crs="EPSG:4326")
    node = dict(zip(places.name, streets.nearest(places.geometry)))
    trips = []
    for (day, van), trip in pings.groupby(["day", "van"]):
        trip = trip.reset_index(drop=True)
        stops = find_stops(trip)
        if not stops:
            continue
        s = gpd.GeoDataFrame(stops, geometry=gpd.points_from_xy([p["x"] for p in stops], [p["y"] for p in stops]), crs=UTM)
        near = gpd.sjoin_nearest(s, places.to_crs(UTM), how="left", max_distance=MATCH_M, distance_col="metres")
        near = near.sort_values("metres").groupby(level=0).first().sort_index()          # one match per stop
        s["name"] = near["name"]
        moving = np.ones(len(trip) - 1, bool)
        for p in stops:
            moving[p["i"]:p["j"]] = False
        step_m = np.hypot(np.diff(trip.x), np.diff(trip.y)); step_min = np.diff(trip.time) / np.timedelta64(1, "m")
        visits = [n for n in s.name if isinstance(n, str) and n != "Shop"]
        todo = list(dict.fromkeys(visits))                                               # each customer once
        names = ["Shop"] + todo
        paths = {(a, b): streets.path(node[a], node[b]) for a in names for b in names if a != b}
        miles = lambda order: sum(streets.total(paths[a, b], "metres") for a, b in zip(order, order[1:])) / MILE
        mins = lambda order: sum(streets.total(paths[a, b], "seconds") for a, b in zip(order, order[1:])) / 60
        cost = [[0 if a == b else streets.total(paths[a, b], "metres") for b in names] for a in names]
        actual = names + ["Shop"]
        better = [names[k] for k in best_order(cost)] + ["Shop"]
        where = s.to_crs("EPSG:4326").geometry
        line = gpd.GeoSeries(trip.geometry, crs=UTM).to_crs("EPSG:4326")
        t0 = trip.time.iloc[0].normalize()
        trips.append({
            "day": day, "van": van, "gps_miles": step_m[moving].sum() / MILE,
            "drive_min": step_min[moving].sum(), "stop_min": float(s.minutes[s.name.notna()].sum()),
            "unknown_min": float(s.minutes[s.name.isna()].sum()), "idle_min": float(s.idle.sum()),
            "actual": {"order": actual, "miles": miles(actual), "min": mins(actual)},
            "better": {"order": better, "miles": miles(better), "min": mins(better),
                       "line": [[round(y, 5), round(x, 5)] for a, b in zip(better, better[1:]) for x, y in paths[a, b]]},
            "stops": [{"at": [round(p.y, 5), round(p.x, 5)], "name": n if isinstance(n, str) else None,
                       "arrive": int((pd.Timestamp(a) - t0).total_seconds() // 60), "min": round(m), "idle": round(i)}
                      for p, n, a, m, i in zip(where, s.name, s.arrive, s.minutes, s.idle)],
            "track": [[round(p.y, 5), round(p.x, 5), int((a - t0).total_seconds())] for p, a, k in
                      zip(line, trip.time, np.r_[True, moving]) if k]})
    return streets, {"pings": sum(set_aside.values()) + len(pings), "set_aside": set_aside, "trips": trips,
                     "shop": list(node["Shop"][::-1])}


def main(streets_path, pings_path, customers_path, out):
    streets, data = analyze(streets_path, pings_path, customers_path)
    data = json.loads(json.dumps(data), parse_float=lambda x: round(float(x), 5))
    lines = streets.lines.to_crs(UTM)
    lines["geometry"] = lines.simplify(4)
    big = {"motorway": 3, "trunk": 3, "primary": 2, "secondary": 2, "tertiary": 1}
    data["streets"] = [[big.get(k, 0), [[round(y, 5), round(x, 5)] for x, y in g.coords]] for k, g in zip(lines.kind, lines.to_crs("EPSG:4326").geometry)]
    Path(out).write_text("window.ROUTES=" + json.dumps(data, separators=(",", ":")) + ";\n")
    a, b = (sum(t[k]["miles"] for t in data["trips"]) for k in ("actual", "better"))
    print(f"{data['pings']} pings, set aside {data['set_aside']}, {len(data['trips'])} trips, {sum(len(t['stops']) for t in data['trips'])} stops")
    print(f"as driven {a:.1f} mi, better order {b:.1f} mi, {100 * (1 - b / a):.0f}% less; GPS odometer {sum(t['gps_miles'] for t in data['trips']):.1f} mi")
    return data


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(*sys.argv[1:])
