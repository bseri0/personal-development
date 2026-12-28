"""Vehicle log pipeline: raw CSV files -> SQLite -> checked rows -> daily summary -> findings.

Python standard library only, so it runs on an office PC or a small cloud server.
Usage: python pipeline.py raw/ units.csv fleet.db ../data.js

Each stage is a table you can open and query:
  staging    every row exactly as it arrived, as text, with its file and line number
  readings   rows that passed every check
  rejects    rows set aside, each with a reason; nothing is silently dropped
  days       one line per vehicle per file: engine hours, idle hours, idle fuel, battery, charging, temperature
  codes      trouble codes the vehicle reported, by day
  findings   vehicles to check, with the evidence and the date it became clear
"""
import csv, json, sqlite3, sys
from pathlib import Path
from statistics import mean, median, stdev

NUMBERS = ["rpm", "speed_kmh", "coolant_c", "stft_pct", "ltft_pct", "maf_gs", "module_v"]
FIELDS = ["vehicle_id", "timestamp"] + NUMBERS + ["codes"]
# Logger column name -> our name. Add a line here when a new logger names things differently.
ALIASES = {"stft_b1_pct": "stft_pct", "ltft_b1_pct": "ltft_pct", "speed": "speed_kmh", "time": "timestamp", "dtc": "codes"}
LIMITS = {"rpm": (0, 8000), "speed_kmh": (0, 220), "coolant_c": (-35, 130), "stft_pct": (-50, 50),
          "ltft_pct": (-50, 50), "maf_gs": (0, 400), "module_v": (6, 17)}

RUNNING_RPM = 400              # below this the starter is turning; at 0 the engine is off
MAX_GAP_S = 150                # a longer silence means the engine was off, not idling
WARM_AFTER_MIN = 25
AFR, GASOLINE_G_PER_GAL = 14.7, 2835
BASELINE_DAYS, RECENT_DAYS, MIN_DAYS = 10, 5, 18
# Measure -> smallest change worth a person's time, however steady the vehicle normally is.
MEASURES = {"crank_v": 0.8, "volts": 0.5, "coolant_c": 8.0}
DRIFT = {("crank_v", "down"): "battery", ("volts", "down"): "charging", ("volts", "up"): "charging",
         ("coolant_c", "down"): "cool", ("coolant_c", "up"): "hot"}
CODES = {"P0442": "evap", "P0455": "evap", "P0456": "evap", "P0420": "catalyst", "P0430": "catalyst", "P0128": "cool"}
CODE_DAYS, CODE_WINDOW = 3, 10  # a code must show on 3 of the last 10 days; one-offs are only counted
SERVICE_HOURS = 250            # example interval; set it to the manufacturer's

SCHEMA = """
DROP TABLE IF EXISTS staging; DROP TABLE IF EXISTS readings; DROP TABLE IF EXISTS rejects;
DROP TABLE IF EXISTS days; DROP TABLE IF EXISTS codes; DROP TABLE IF EXISTS findings;
CREATE TABLE staging (file TEXT, line INT, %s);
CREATE TABLE readings (file TEXT, vehicle_id TEXT, timestamp TEXT, rpm REAL, speed_kmh REAL,
  coolant_c REAL, stft_pct REAL, ltft_pct REAL, maf_gs REAL, module_v REAL, codes TEXT,
  PRIMARY KEY (vehicle_id, timestamp));
CREATE TABLE rejects (file TEXT, line INT, reason TEXT);
CREATE TABLE days (file TEXT, vehicle_id TEXT, day TEXT, run_h REAL, idle_h REAL, idle_gal REAL,
  crank_v REAL, volts REAL, coolant_c REAL, trim_pct REAL, PRIMARY KEY (file, vehicle_id));
CREATE TABLE codes (vehicle_id TEXT, day TEXT, code TEXT, PRIMARY KEY (vehicle_id, day, code));
CREATE TABLE findings (vehicle_id TEXT, issue TEXT, measure TEXT, baseline REAL, recent REAL,
  codes TEXT, since TEXT, PRIMARY KEY (vehicle_id, issue));
""" % ", ".join(f"{f} TEXT" for f in FIELDS)


def stage(db, folder):
    sql = f"INSERT INTO staging VALUES (?,?{',?' * len(FIELDS)})"
    for path in sorted(Path(folder).glob("*.csv")):
        with open(path, newline="", encoding="utf-8-sig") as f:
            rows = csv.reader(f)
            head = [ALIASES.get(h, h) for h in next(rows, [])]
            where = [head.index(c) if c in head else None for c in FIELDS]
            db.executemany(sql, ([path.name, line] + [r[i] if i is not None and i < len(r) else None for i in where]
                                 for line, r in enumerate(rows, start=2)))


def check(row):
    """row is in FIELDS order. Return (numbers, None) for a good row or (None, reason) for a bad one."""
    if not row[0]:
        return None, "No vehicle ID"
    if not row[1]:
        return None, "No timestamp"
    values = []
    for name, text in zip(NUMBERS, row[2:]):
        try:
            v = float(text)
        except (TypeError, ValueError):
            return None, "Missing reading"
        if not LIMITS[name][0] <= v <= LIMITS[name][1]:
            return None, "Impossible reading"
        values.append(v)
    return values, None


def clean(db):
    seen, good, bad = set(), [], []
    for file, line, *row in db.execute("SELECT * FROM staging ORDER BY file, line"):
        values, reason = check(row)
        if values and (row[0], row[1]) in seen:
            values, reason = None, "Duplicate row"
        if values:
            seen.add((row[0], row[1])); good.append([file, row[0], row[1]] + values + [row[-1] or ""])
        else:
            bad.append([file, line, reason])
    db.executemany(f"INSERT INTO readings VALUES ({','.join('?' * 11)})", good)
    db.executemany("INSERT INTO rejects VALUES (?,?,?)", bad)


def summarize(db):
    db.execute("""
      WITH steps AS (
        SELECT *, (julianday(timestamp) - julianday(LAG(timestamp) OVER w)) * 86400 AS secs,
               (julianday(timestamp) - julianday(FIRST_VALUE(timestamp) OVER w)) * 1440 AS since_start
        FROM readings WINDOW w AS (PARTITION BY file, vehicle_id ORDER BY timestamp)),
      t AS (SELECT *, CASE WHEN secs <= :gap AND rpm >= :run THEN secs / 3600 ELSE 0 END AS h,
                   speed_kmh < 1 AS still, rpm >= :run AS on_, rpm >= :run AND since_start >= :warm AS warm FROM steps)
      INSERT INTO days
      SELECT file, vehicle_id, substr(MIN(timestamp), 1, 10), SUM(h), SUM(h * still),
             SUM(h * still * maf_gs) * 3600 / :afr / :gal,
             MIN(CASE WHEN rpm > 0 AND rpm < :run THEN module_v END), AVG(CASE WHEN on_ THEN module_v END),
             AVG(CASE WHEN warm THEN coolant_c END), AVG(CASE WHEN warm THEN stft_pct + ltft_pct END)
      FROM t GROUP BY file, vehicle_id""",
               {"gap": MAX_GAP_S, "run": RUNNING_RPM, "warm": WARM_AFTER_MIN, "afr": AFR, "gal": GASOLINE_G_PER_GAL})
    for van, day, text in db.execute("SELECT DISTINCT vehicle_id, substr(timestamp, 1, 10), codes FROM readings WHERE codes <> ''").fetchall():
        db.executemany("INSERT OR IGNORE INTO codes VALUES (?,?,?)", [(van, day, c) for c in text.upper().split()])


def limits(history, smallest):
    centre = mean(history)
    spread = max(3 * stdev(history), smallest)
    return centre, centre - spread, centre + spread


def find(db):
    """Two kinds of evidence: a vehicle drifting from its own normal, and a trouble code that keeps coming back."""
    for (van,) in db.execute("SELECT DISTINCT vehicle_id FROM days ORDER BY 1").fetchall():
        found = {}
        for m, smallest in MEASURES.items():
            rows = db.execute(f"SELECT day, {m} FROM days WHERE vehicle_id = ? AND {m} IS NOT NULL ORDER BY day", [van]).fetchall()
            if len(rows) < MIN_DAYS:
                continue
            centre, low, high = limits([r[1] for r in rows[:BASELINE_DAYS]], smallest)
            recent = median(r[1] for r in rows[-RECENT_DAYS:])
            issue = DRIFT.get((m, "down" if recent < low else "up")) if not low <= recent <= high else None
            if issue:
                out = [not low <= r[1] <= high for r in rows]
                since = next((rows[i][0] for i in range(BASELINE_DAYS + 2, len(rows)) if all(out[i-2:i+1])), rows[-1][0])
                found[issue] = [m, centre, recent, "", since]
        days = [r[0] for r in db.execute("SELECT DISTINCT day FROM days WHERE vehicle_id = ? ORDER BY 1", [van])]
        window = days[-CODE_WINDOW:]
        for (code,) in db.execute("SELECT DISTINCT code FROM codes WHERE vehicle_id = ? ORDER BY 1", [van]).fetchall():
            on = [r[0] for r in db.execute("SELECT day FROM codes WHERE vehicle_id = ? AND code = ? ORDER BY day", [van, code])]
            if sum(d in window for d in on) < CODE_DAYS:
                continue
            f = found.setdefault(CODES.get(code, "code"), [None, None, None, "", on[CODE_DAYS - 1]])
            f[3] = f"{f[3]} {code}".strip(); f[4] = min(f[4], on[CODE_DAYS - 1])
        db.executemany("INSERT INTO findings VALUES (?,?,?,?,?,?,?)", [[van, issue] + f for issue, f in found.items()])


def export(db, units_path, path):
    db.row_factory = sqlite3.Row
    q = lambda sql, *a: [dict(r) for r in db.execute(sql, a)]
    r3 = lambda v, n=2: None if v is None else round(v, n)
    with open(units_path, newline="", encoding="utf-8-sig") as f:
        service = {r["vehicle_id"]: r["last_service"] for r in csv.DictReader(f)}
    vehicles = []
    for (van,) in db.execute("SELECT DISTINCT vehicle_id FROM days ORDER BY 1").fetchall():
        days = q("SELECT * FROM days WHERE vehicle_id = ? ORDER BY day", van)
        v = {"id": van, "run_h": r3(sum(d["run_h"] for d in days), 1), "idle_h": r3(sum(d["idle_h"] for d in days), 1),
             "idle_gal": r3(sum(d["idle_gal"] for d in days)), "last_service": service.get(van),
             "since_service": r3(sum(d["run_h"] for d in days if d["day"] > service[van]), 0) if service.get(van) else None,
             "days": [[d["day"], r3(d["idle_h"]), r3(d["crank_v"]), r3(d["volts"]), r3(d["coolant_c"], 1)] for d in days], "limits": {}}
        for m, smallest in MEASURES.items():
            seen = [d[m] for d in days if d[m] is not None]
            if len(seen) >= MIN_DAYS:
                v["limits"][m] = [r3(x) for x in limits(seen[:BASELINE_DAYS], smallest)]
        vehicles.append(v)
    known = {(f["vehicle_id"], c) for f in q("SELECT * FROM findings") for c in f["codes"].split()}
    data = {"vehicles": vehicles, "findings": q("SELECT * FROM findings"), "service_hours": SERVICE_HOURS,
            "one_off_codes": sum((c["vehicle_id"], c["code"]) not in known for c in q("SELECT DISTINCT vehicle_id, code FROM codes")),
            "rows": db.execute("SELECT COUNT(*) FROM staging").fetchone()[0], "kept": db.execute("SELECT COUNT(*) FROM readings").fetchone()[0],
            "rejects": q("SELECT reason, COUNT(*) AS n FROM rejects GROUP BY 1 ORDER BY 2 DESC")}
    Path(path).write_text("window.FLEET=" + json.dumps(data, separators=(",", ":")) + ";\n")
    return data


def run(folder, units_path, db_path, out):
    db = sqlite3.connect(db_path)
    db.executescript(SCHEMA)
    stage(db, folder); clean(db); summarize(db); find(db)
    db.commit()
    data = export(db, units_path, out)
    db.close()
    return data


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit("Usage: python pipeline.py raw/ units.csv fleet.db ../data.js")
    d = run(*sys.argv[1:])
    print(f"{d['rows']} rows in, {d['kept']} kept, {d['rows'] - d['kept']} set aside: {d['rejects']}; one-off codes {d['one_off_codes']}")
    for f in d["findings"]:
        print(f"{f['vehicle_id']} {f['issue']}: {f['measure']} {f['baseline'] and round(f['baseline'], 2)} -> {f['recent'] and round(f['recent'], 2)} {f['codes']} since {f['since']}")
