"""SIMULATE one week for three service vans, driven on real streets. No real people, vans or customers.

Writes pings.csv (GPS plus engine speed, every 15 seconds) and customers.csv.
Planted on purpose: stops done out of order, engines left running, two stops nobody planned, and bad GPS rows.
Usage: python make_sample.py streets.geojson out/
"""
import csv, random, sys
from datetime import datetime, timedelta
from pathlib import Path
from analyze import best_order
from streets import Streets

VANS, DAYS, STEP = ["Van 1", "Van 2", "Van 3"], 5, 15
NAMES = """Ames Barlow Castillo Dunn Eckert Fields Garza Huber Ito Jarvis Keller Lentz Moyer Nolan Ortiz Pruitt Quinn Rusk
Sauer Tran Ulrich Voss Weaver Yoder Zook Bishop Cole Drake Engle Frey Graham Hoyt Irwin Jonas Kline Lamb""".split()


def main(streets_path, out):
    rng, streets, out = random.Random(11), Streets(streets_path), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    kinds = {}
    for line, kind in zip(streets.lines.geometry, streets.lines.kind):
        for x, y in line.coords:
            kinds.setdefault((round(x, 6), round(y, 6)), set()).add(kind)
    homes = sorted(n for n in streets.nodes if kinds[n] <= {"residential", "tertiary"})
    far = lambda a, b: ((a[0] - b[0]) * 85) ** 2 + ((a[1] - b[1]) * 111) ** 2          # rough km squared
    picked = []
    while len(picked) < len(NAMES):                                                   # customers spread out
        n = rng.choice(homes)
        if all(far(n, p) > 0.16 for p in picked):
            picked.append(n)
    depot = min((n for n in streets.nodes if kinds[n] & {"secondary", "tertiary"}), key=lambda n: far(n, (-76.80, 40.263)))
    places = {"Shop": depot, **{name: node for name, node in zip(NAMES, picked)}}
    with open(out / "customers.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["name", "lon", "lat"]); w.writerows([k, *v] for k, v in places.items())
    unplanned = [min(homes, key=lambda n: far(n, p)) for p in ((-76.846, 40.279), (-76.775, 40.246))]

    rows = []
    for day in range(DAYS):
        today = NAMES[:]; rng.shuffle(today)
        for v, van in enumerate(VANS):
            todo = ['Shop'] + today[v * 9:v * 9 + 9][:rng.randint(7, 9)]                # a good order as the crow flies ...
            order = [todo[k] for k in best_order([[far(places[a], places[b]) ** .5 for b in todo] for a in todo])][1:]
            if rng.random() < 0.67:                                                   # ... that slips on some days: two nearby stops trade places
                i = rng.randrange(len(order) - 2); order[i], order[i + 2] = order[i + 2], order[i]
            clock = datetime(2026, 11, 30, 7, 30) + timedelta(days=day, minutes=rng.randint(0, 20))
            stops = [(places[c], rng.randint(18, 50)) for c in order]
            if (day, v) in ((1, 0), (3, 2)):
                stops.insert(4, (unplanned[v // 2], 34))
            here = depot

            def ping(point, speed, rpm):
                nonlocal clock
                x, y = point[0] + rng.gauss(0, 5e-5), point[1] + rng.gauss(0, 4e-5)
                r = rng.random()
                if r < 0.003: x, y = 0, 0                                             # lost the satellites
                elif r < 0.006: x += rng.choice((-.06, .06))                          # jumped across town
                rows.append([van, clock.isoformat(), round(x, 6), round(y, 6), round(speed), rpm])
                if r > 0.995: rows.append(list(rows[-1]))                             # sent twice
                clock += timedelta(seconds=STEP)

            for _ in range(8): ping(depot, 0, 700)
            for place, minutes in stops + [(depot, 3)]:
                path, carry = streets.path(here, place), 0.0
                for a, b in zip(path, path[1:]):
                    e = streets.graph[a][b]; secs = e["seconds"] * 1.12; t = carry
                    while t < secs:
                        k = t / secs
                        ping((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k), e["metres"] / secs * 2.23694, rng.randint(1300, 2300))
                        t += STEP
                    carry = t - secs
                running = rng.choice((0, 0, .15, .3, .9 if v == 1 else .3)) * minutes     # Van 2 idles most
                for i in range(int(minutes * 60 / STEP)):
                    ping(place, 0, rng.randint(640, 720) if i * STEP / 60 < running else 0)
                here = place
    with open(out / "pings.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["van", "time", "lon", "lat", "mph", "rpm"]); w.writerows(rows)
    print(len(rows), "simulated pings,", len(places) - 1, "customers")


if __name__ == "__main__":
    main(*sys.argv[1:3])
