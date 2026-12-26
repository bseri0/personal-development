"""Run with: python -m unittest"""
import csv, tempfile, unittest
from datetime import datetime, timedelta
from pathlib import Path
import make_sample, pipeline


def write(folder, name, rows, header=pipeline.FIELDS):
    with open(Path(folder) / name, "w", newline="") as f:
        w = csv.writer(f); w.writerow(header); w.writerows(rows)


def row(i=0, van="A", trim=0, speed=0, volts=14.2, coolant=90, day=0):
    t = datetime(2026, 1, 1) + timedelta(days=day, seconds=20 * i)
    return [van, t.isoformat(), 700, speed, coolant, 0, trim, 4.2, volts]


class PipelineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.dir = self.tmp.name
        self.addCleanup(self.tmp.cleanup)

    def run_it(self):
        return pipeline.run(self.dir, ":memory:", Path(self.dir) / "out.js")

    def test_every_row_is_kept_or_given_a_reason(self):
        bad_temp, blank, no_id = row(1), row(2), row(3)
        bad_temp[4], blank[8], no_id[0] = -40, "", ""
        write(self.dir, "a.csv", [row(0), row(0), bad_temp, blank, no_id, row(4)])
        d = self.run_it()
        self.assertEqual(d["kept"], 2)
        self.assertEqual({r["reason"]: r["n"] for r in d["rejects"]},
                         {"Duplicate row": 1, "Impossible reading": 1, "Missing reading": 1, "No vehicle ID": 1})

    def test_idle_fuel_arithmetic(self):
        write(self.dir, "a.csv", [row(i) for i in range(181)])      # one hour at 4.2 g/s
        t = self.run_it()["vehicles"][0]["trips"][0]
        self.assertAlmostEqual(t["minutes"], 60, 1)
        self.assertAlmostEqual(t["idle_gal"], 4.2 * 3600 / 14.7 / 2835, 3)

    def test_logging_gap_is_not_counted_as_idling(self):
        write(self.dir, "a.csv", [row(0), row(1), row(1000), row(1001)])
        self.assertAlmostEqual(self.run_it()["vehicles"][0]["trips"][0]["minutes"], 40 / 60, 2)

    def test_steady_vehicle_is_not_flagged_and_drifting_one_is(self):
        for d in range(25):
            write(self.dir, f"a{d:02}.csv", [row(i, "STEADY", day=d) for i in range(5)])
            write(self.dir, f"b{d:02}.csv", [row(i, "DRIFT", trim=max(0, d - 12), day=d) for i in range(5)])
        self.assertEqual([(f["vehicle_id"], f["metric"]) for f in self.run_it()["flags"]], [("DRIFT", "trim_pct")])

    def test_too_little_history_gives_no_flag(self):
        for d in range(12):
            write(self.dir, f"a{d:02}.csv", [row(i, trim=d * 2, day=d) for i in range(5)])
        self.assertEqual(self.run_it()["flags"], [])

    def test_trip_that_never_warms_up_does_not_break_the_run(self):
        write(self.dir, "a.csv", [row(i, coolant=30) for i in range(5)])
        self.assertIsNone(self.run_it()["vehicles"][0]["trips"][0]["trim_pct"])

    def test_other_logger_column_names(self):
        header = ["stft_b1_pct" if c == "stft_pct" else c for c in pipeline.FIELDS]
        write(self.dir, "a.csv", [row(0), row(1)], header)
        self.assertEqual(self.run_it()["kept"], 2)

    def test_sample_fleet_finds_only_the_two_planted_faults(self):
        make_sample.main(self.dir)
        self.assertEqual({(f["vehicle_id"], f["metric"]) for f in self.run_it()["flags"]},
                         {("VAN-03", "trim_pct"), ("VAN-05", "volts")})


if __name__ == "__main__":
    unittest.main()
