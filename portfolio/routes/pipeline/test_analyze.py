"""Run with: python -m unittest"""
import itertools, random, tempfile, unittest
from pathlib import Path
import pandas as pd
import analyze, make_sample

HERE = Path(__file__).parent


def pings(points, minutes=0.25, rpm=1500):
    t = pd.Timestamp("2026-01-05 08:00")
    return pd.DataFrame([{"van": "A", "time": (t + pd.Timedelta(minutes=minutes * i)).isoformat(), "lon": x, "lat": y, "mph": 0, "rpm": rpm}
                         for i, (x, y) in enumerate(points)])


class AnalyzeTest(unittest.TestCase):
    def test_best_order_matches_trying_every_order(self):
        rng = random.Random(1)
        for n in (2, 3, 5, 7):
            cost = [[0 if a == b else rng.random() for b in range(n)] for a in range(n)]          # one-way streets: a to b is not b to a
            length = lambda o: sum(cost[a][b] for a, b in zip(o, o[1:] + [0]))
            brute = min(length([0, *p]) for p in itertools.permutations(range(1, n)))
            order = analyze.best_order(cost)
            self.assertEqual(sorted(order), list(range(n))); self.assertAlmostEqual(length(order), brute)

    def test_bad_gps_rows_are_set_aside_with_a_reason(self):
        p = pings([(-76.80, 40.26)] * 5 + [(-76.70, 40.26)] + [(-76.80, 40.26)] * 3 + [(0, 0)])
        good, counts = analyze.clean(pd.concat([p, p.iloc[[2]]]))
        self.assertEqual(counts, {"Sent twice": 1, "No position": 1, "Impossible jump": 1}); self.assertEqual(len(good), 8)

    def test_stop_needs_minutes_not_a_red_light(self):
        moving = [(-76.80 + i * .002, 40.26) for i in range(10)]
        red_light = pings(moving + [moving[-1]] * 8)                 # two minutes
        parked = pings(moving + [moving[-1]] * 40)                   # ten minutes
        self.assertEqual(len(analyze.find_stops(analyze.clean(red_light)[0])), 0)
        stops = analyze.find_stops(analyze.clean(parked)[0])
        self.assertEqual(len(stops), 1); self.assertAlmostEqual(stops[0]["minutes"], 10, delta=.5); self.assertAlmostEqual(stops[0]["idle"], 10, delta=.5)

    def test_simulated_week(self):
        with tempfile.TemporaryDirectory() as d:
            make_sample.main(HERE / "streets.geojson", d)
            _, data = analyze.analyze(HERE / "streets.geojson", f"{d}/pings.csv", f"{d}/customers.csv")
        self.assertEqual(len(data["trips"]), 15)
        self.assertEqual(sum(s["name"] is None for t in data["trips"] for s in t["stops"]), 2)      # the two planted ones
        for t in data["trips"]:
            self.assertEqual(sorted(t["actual"]["order"]), sorted(t["better"]["order"]))
            self.assertLessEqual(t["better"]["miles"], t["actual"]["miles"] + 1e-9)
            if t["unknown_min"] == 0:                                # GPS distance and street distance agree
                self.assertAlmostEqual(t["gps_miles"] / t["actual"]["miles"], 1, delta=.08)


if __name__ == "__main__":
    unittest.main()
