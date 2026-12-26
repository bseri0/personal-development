"""Write a SIMULATED six-van fleet as raw trip CSVs, faults and dirty rows included.

Nothing here is a real vehicle. The random seed is fixed, so every run gives the same files.
Usage: python make_sample.py raw/
"""
import csv, random, sys
from datetime import datetime, timedelta
from pathlib import Path

COLUMNS = ["vehicle_id", "timestamp", "rpm", "speed_kmh", "coolant_c", "stft_pct",
           "ltft_pct", "maf_gs", "module_v"]
VANS = ["VAN-01", "VAN-02", "VAN-03", "VAN-04", "VAN-05", "VAN-06"]
WEEKS, STEP_S = 12, 20


def trip(rng, van, start, progress):
    """One trip, a row every 20 seconds. progress runs 0..1 across the 12 weeks."""
    base_trim = {"VAN-01": 0.5, "VAN-02": 1.5, "VAN-03": 2.0, "VAN-04": -0.8, "VAN-05": 1.0, "VAN-06": 2.8}[van]
    volts, idle_chance = 14.3, 0.18
    if van == "VAN-03":                       # fuel trim climbs from week 5
        base_trim += max(0, progress - 0.38) * 14
    if van == "VAN-05":                       # charging voltage sags from week 7
        volts -= max(0, progress - 0.52) * 2.2
    if van == "VAN-02":                       # left running at job sites
        idle_chance = 0.47
    base_trim += rng.gauss(0, 0.5)            # fuel batch, weather, route
    volts += rng.gauss(0, 0.05)
    coolant, idling = rng.uniform(4, 22), False
    for i in range(rng.randint(70, 110)):
        if i % 6 == 0:
            idling = rng.random() < idle_chance
        coolant += (90 - coolant) * 0.13 + rng.gauss(0, 0.4)
        speed = 0 if idling else max(8, rng.gauss(58, 18))
        rpm = rng.gauss(680, 15) if idling else 900 + speed * 17 + rng.gauss(0, 120)
        maf = rng.gauss(4.2, 0.2) if idling else rpm * 0.0095 + rng.gauss(0, 1.2)
        yield [van, (start + timedelta(seconds=i * STEP_S)).isoformat(), round(rpm), round(speed),
               round(coolant, 1), round(rng.gauss(0, 1.6), 1), round(base_trim + rng.gauss(0, 0.6), 1),
               round(maf, 2), round(volts + rng.gauss(0, 0.06), 2)]


def dirty(rng, rows):
    """Add the problems cheap loggers really produce."""
    for row in rows:
        r = rng.random()
        if r < 0.004:   row[4] = -40                # sensor default
        elif r < 0.007: row[8] = ""                 # dropped reading
        elif r < 0.009: row[2] = 16383              # decode overflow
        elif r < 0.010: row[0] = ""                 # unlabeled row
        yield row
        if r > 0.994:
            yield list(row)                         # resent row


def main(out):
    rng, out = random.Random(7), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    first, n = datetime(2026, 9, 28, 8, 0), 0
    for van in VANS:
        for week in range(WEEKS):
            for day in (0, 2, 4):
                start = first + timedelta(weeks=week, days=day, minutes=rng.randint(0, 90))
                rows = dirty(rng, trip(rng, van, start, (week * 7 + day) / (WEEKS * 7)))
                with open(out / f"{van}_{start:%Y%m%d}.csv", "w", newline="") as f:
                    w = csv.writer(f); w.writerow(COLUMNS); w.writerows(rows)
                n += 1
    print(f"wrote {n} simulated trip files to {out}/")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "raw")
