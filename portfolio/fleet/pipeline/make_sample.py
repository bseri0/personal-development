"""Write 12 working weeks of SIMULATED logs for a 24-vehicle fleet, faults and dirty rows included.

Nothing here is a real vehicle. The random seed is fixed, so every run gives the same files.
Idle fuel use is set between about 0.55 and 0.85 gallons an hour. The US Department of Energy lists 0.84 for a
medium-duty gasoline truck with no load: https://www.energy.gov/node/1017831
Usage: python make_sample.py raw/ units.csv
"""
import csv, random, sys
from datetime import datetime, timedelta
from pathlib import Path

COLUMNS = ["vehicle_id", "timestamp", "rpm", "speed_kmh", "coolant_c", "stft_pct", "ltft_pct", "maf_gs", "module_v", "codes"]
UNITS = [f"Unit {n}" for n in range(101, 125)]
HEAVY_IDLERS = {"Unit 102", "Unit 109", "Unit 115", "Unit 120"}
WEEKS, FIRST = 12, datetime(2026, 9, 28)


def day_log(rng, unit, start, p, idle_share, idle_maf):
    """One vehicle for one day. p runs from 0 to 1 across the 12 weeks."""
    ramp = lambda begin: max(0, p - begin) / (1 - begin)
    crank = 10.3 - 0.25 * p + rng.gauss(0, 0.1) - (1.6 * ramp(0.45) if unit == "Unit 107" else 0)      # battery wearing out
    volts = 14.2 + rng.gauss(0, 0.05) - (1.3 * ramp(0.5) if unit == "Unit 112" else 0)                  # charging fault
    warm = 90 + rng.gauss(0, 0.8) - (16 if unit == "Unit 121" and p > 0.6 else 0)                       # thermostat stuck open
    codes = []
    if unit == "Unit 104" and p > 0.6 and rng.random() < 0.6: codes.append("P0442")                     # small evap leak
    if unit == "Unit 118" and p > 0.65 and rng.random() < 0.7: codes.append("P0420")                    # catalyst below threshold
    if unit == "Unit 121" and p > 0.65 and rng.random() < 0.6: codes.append("P0128")                    # engine running cool
    if unit == "Unit 111" and start.date() == datetime(2026, 11, 18).date(): codes.append("P0456")      # seen once, never again
    code, trim, coolant = " ".join(codes), rng.gauss(1, 1), rng.uniform(2, 20)
    row = lambda t, rpm, speed, maf, v: [unit, t.isoformat(), round(rpm), round(speed), round(coolant, 1), round(rng.gauss(0, 1.5), 1),
                                         round(trim + rng.gauss(0, 0.5), 1), round(maf, 2), round(v, 2), code]
    yield row(start, 0, 0, 0, 12.55 + rng.gauss(0, 0.04))                  # key on, engine off
    yield row(start + timedelta(seconds=2), 190, 0, 2, crank)              # starter turning: the hardest moment for a battery
    t, idling = start + timedelta(seconds=20), True
    for i in range(int(rng.uniform(4.2, 6.8) * 60)):                       # a row a minute while the engine runs
        if i % 10 == 0:
            idling = rng.random() < idle_share
        coolant += (warm - coolant) * 0.18 + rng.gauss(0, 0.4)
        speed = 0 if idling else max(6, rng.gauss(52, 18))
        rpm = rng.gauss(680, 20) if idling else 950 + speed * 16 + rng.gauss(0, 120)
        yield row(t, rpm, speed, rng.gauss(idle_maf, 0.3) if idling else rpm * 0.016 + rng.gauss(0, 2), volts + rng.gauss(0, 0.05))
        t += timedelta(minutes=1)
        if i and i % 45 == 0:
            t += timedelta(minutes=rng.randint(8, 25))                     # parked with the engine off


def dirty(rng, rows):
    """Add the problems real loggers produce."""
    for n, row in enumerate(rows):
        r = rng.random() if n > 1 else 0.5
        if r < 0.0010:   row[4] = -40                # sensor default
        elif r < 0.0018: row[8] = ""                 # dropped reading
        elif r < 0.0024: row[2] = 16383              # decode overflow
        elif r < 0.0027: row[0] = ""                 # unlabeled row
        yield row
        if r > 0.9985:
            yield list(row)                          # sent twice


def main(out, units_path):
    rng, out = random.Random(7), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    files, units = 0, []
    for unit in UNITS:
        idle_share = rng.uniform(0.46, 0.55) if unit in HEAVY_IDLERS else rng.uniform(0.22, 0.38)
        idle_maf = rng.uniform(6.4, 9.8)             # grams of air a second: about 0.55 to 0.85 gallons an hour
        units.append([unit, (FIRST + timedelta(days=rng.randint(12, 78))).date().isoformat()])
        for week in range(WEEKS):
            for day in range(5):
                start = FIRST + timedelta(weeks=week, days=day, hours=6, minutes=rng.randint(20, 100))
                rows = dirty(rng, day_log(rng, unit, start, (week * 7 + day) / (WEEKS * 7 - 3), idle_share, idle_maf))
                with open(out / f"{unit.replace(' ', '')}_{start:%Y%m%d}.csv", "w", newline="") as f:
                    w = csv.writer(f); w.writerow(COLUMNS); w.writerows(rows)
                files += 1
    with open(units_path, "w", newline="") as f:
        w = csv.writer(f); w.writerow(["vehicle_id", "last_service"]); w.writerows(units)
    print(f"wrote {files} simulated daily logs to {out}/")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python make_sample.py raw/ units.csv")
    main(*sys.argv[1:])
