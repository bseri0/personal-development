"""Run with: python -m unittest"""
import csv, tempfile, unittest
from datetime import datetime, timedelta
from pathlib import Path
import make_sample, pipeline


def write(folder, name, rows, header=pipeline.FIELDS):
    with open(Path(folder) / name, "w", newline="") as f:
        w = csv.writer(f); w.writerow(header); w.writerows(rows)


def row(i=0, van="A", rpm=700, speed=0, volts=14.2, coolant=90, day=0, codes="", maf=8.0):
    t = datetime(2026, 1, 1) + timedelta(days=day, minutes=i)
    return [van, t.isoformat(), rpm, speed, coolant, 0, 0, maf, volts, codes]


class PipelineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name) / "raw"; self.dir.mkdir(); self.units = Path(self.tmp.name) / "units.csv"
        self.units.write_text("vehicle_id,last_service\nA,2026-01-02\n")

    def run_it(self):
        return pipeline.run(self.dir, self.units, ":memory:", Path(self.tmp.name) / "out.js")

    def found(self):
        return {(f["vehicle_id"], f["issue"]) for f in self.run_it()["findings"]}

    def test_every_row_is_kept_or_given_a_reason(self):
        bad_temp, blank, no_id = row(1), row(2), row(3)
        bad_temp[4], blank[8], no_id[0] = -40, "", ""
        write(self.dir, "a.csv", [row(0), row(0), bad_temp, blank, no_id, row(4)])
        d = self.run_it()
        self.assertEqual(d["kept"], 2)
        self.assertEqual({r["reason"]: r["n"] for r in d["rejects"]},
                         {"Duplicate row": 1, "Impossible reading": 1, "Missing reading": 1, "No vehicle ID": 1})

    def test_idle_hours_and_fuel(self):
        write(self.dir, "a.csv", [row(i) for i in range(61)] + [row(i, speed=50, rpm=1800) for i in range(61, 121)])
        v = self.run_it()["vehicles"][0]
        self.assertAlmostEqual(v["run_h"], 2, 1); self.assertAlmostEqual(v["idle_h"], 1, 1)
        self.assertAlmostEqual(v["idle_gal"], 8 * 3600 / 14.7 / 2835, 2)          # about 0.69 gallons in an hour

    def test_engine_off_time_is_not_run_time(self):
        write(self.dir, "a.csv", [row(0), row(1), row(90), row(91), row(92, rpm=0), row(93, rpm=0)])
        self.assertAlmostEqual(self.run_it()["vehicles"][0]["run_h"], 2 / 60, 1)

    def test_hours_since_service_count_only_later_days(self):
        for d in range(4):
            write(self.dir, f"a{d}.csv", [row(i, day=d) for i in range(121)])     # Jan 1 to 4, serviced Jan 2
        self.assertEqual(self.run_it()["vehicles"][0]["since_service"], 4)

    def test_drift_finds_battery_and_charging_but_not_a_steady_vehicle(self):
        for d in range(25):
            late = max(0, d - 12)
            for van, crank, volts in (("STEADY", 10.3, 14.2), ("BATTERY", 10.3 - late * .15, 14.2), ("CHARGING", 10.3, 14.2 - late * .1)):
                write(self.dir, f"{van}{d:02}.csv", [row(0, van, rpm=190, volts=crank, day=d)] + [row(i, van, volts=volts, day=d) for i in range(1, 5)])
        self.assertEqual(self.found(), {("BATTERY", "battery"), ("CHARGING", "charging")})

    def test_a_code_must_keep_coming_back(self):
        for d in range(20):
            write(self.dir, f"a{d:02}.csv", [row(i, "ONCE", day=d, codes="P0442" if d == 15 else "") for i in range(3)])
            write(self.dir, f"b{d:02}.csv", [row(i, "REPEAT", day=d, codes="P0420" if d > 13 else "") for i in range(3)])
        d = self.run_it()
        self.assertEqual([(f["vehicle_id"], f["issue"], f["since"]) for f in d["findings"]], [("REPEAT", "catalyst", "2026-01-17")])
        self.assertEqual(d["one_off_codes"], 1)

    def test_too_little_history_gives_no_drift_finding(self):
        for d in range(12):
            write(self.dir, f"a{d:02}.csv", [row(i, volts=14.2 - d * .2, day=d) for i in range(5)])
        self.assertEqual(self.found(), set())

    def test_logger_without_codes_or_with_other_names_still_loads(self):
        header = ["dtc" if c == "codes" else "speed" if c == "speed_kmh" else c for c in pipeline.FIELDS]
        write(self.dir, "a.csv", [row(0), row(1)], header); write(self.dir, "b.csv", [row(5)[:-1]], pipeline.FIELDS[:-1])
        self.assertEqual(self.run_it()["kept"], 3)

    def test_sample_fleet_finds_exactly_the_planted_faults(self):
        make_sample.main(self.dir, self.units)
        self.assertEqual(self.found(), {("Unit 104", "evap"), ("Unit 107", "battery"), ("Unit 112", "charging"),
                                        ("Unit 118", "catalyst"), ("Unit 121", "cool")})


if __name__ == "__main__":
    unittest.main()
