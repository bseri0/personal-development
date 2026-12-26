"""Vehicle log pipeline: raw CSV files -> SQLite -> checked rows -> trip metrics -> flags.

Python standard library only, so it runs on a laptop, an office PC or a small cloud server.
Usage: python pipeline.py raw/ fleet.db ../data.js

Stages (each is a table you can open and query):
  staging    every row exactly as it arrived, as text, with its file and line number
  readings   rows that passed every check
  rejects    rows set aside, each with a reason; nothing is silently dropped
  trips      one line per file: fuel trim, voltage, coolant, idling, fuel burned while idling
  flags      vehicles whose recent trips have moved away from their own baseline
"""
import csv, json, sqlite3, sys
from pathlib import Path
from statistics import mean, median, stdev

FIELDS = ["vehicle_id", "timestamp", "rpm", "speed_kmh", "coolant_c", "stft_pct",
          "ltft_pct", "maf_gs", "module_v"]
# Logger column name -> our name. Add a line here when a new logger names things differently.
ALIASES = {"stft_b1_pct": "stft_pct", "ltft_b1_pct": "ltft_pct", "speed": "speed_kmh", "time": "timestamp"}
LIMITS = {"rpm": (0, 8000), "speed_kmh": (0, 220), "coolant_c": (-35, 130), "stft_pct": (-50, 50),
          "ltft_pct": (-50, 50), "maf_gs": (0, 400), "module_v": (6, 17)}

BASELINE_TRIPS, RECENT_TRIPS, MIN_TRIPS = 10, 5, 18
WARM_C = 75
MAX_GAP_S = 60                 # a longer silence is a logging gap, not idling
AFR, GASOLINE_G_PER_GAL = 14.7, 2835
# Metric -> smallest change worth a person's time, however steady the vehicle normally is.
METRICS = {"trim_pct": 4.0, "volts": 0.4, "coolant_c": 6.0}

SCHEMA = """
DROP TABLE IF EXISTS staging; DROP TABLE IF EXISTS readings; DROP TABLE IF EXISTS rejects;
DROP TABLE IF EXISTS trips; DROP TABLE IF EXISTS flags;
CREATE TABLE staging (file TEXT, line INT, %s);
CREATE TABLE readings (file TEXT, vehicle_id TEXT, timestamp TEXT, rpm REAL, speed_kmh REAL,
  coolant_c REAL, stft_pct REAL, ltft_pct REAL, maf_gs REAL, module_v REAL,
  PRIMARY KEY (vehicle_id, timestamp));
CREATE TABLE rejects (file TEXT, line INT, reason TEXT);
CREATE TABLE trips (file TEXT, vehicle_id TEXT, started TEXT, minutes REAL, idle_pct REAL,
  idle_gal REAL, trim_pct REAL, volts REAL, coolant_c REAL, PRIMARY KEY (file, vehicle_id));
CREATE TABLE flags (vehicle_id TEXT, metric TEXT, baseline REAL, recent REAL, limit_low REAL,
  limit_high REAL, since TEXT);
""" % ", ".join(f"{f} TEXT" for f in FIELDS)


def stage(db, folder):
    for path in sorted(Path(folder).glob("*.csv")):
        with open(path, newline="", encoding="utf-8-sig") as f:
            for line, row in enumerate(csv.DictReader(f), start=2):
                row = {ALIASES.get(k, k): v for k, v in row.items() if k}
                db.execute(f"INSERT INTO staging VALUES (?,?{',?' * len(FIELDS)})",
                           [path.name, line] + [row.get(c) for c in FIELDS])


def check(row):
    """Return (values, None) for a good row or (None, reason) for a bad one."""
    if not row["vehicle_id"]:
        return None, "No vehicle ID"
    if not row["timestamp"]:
        return None, "No timestamp"
    values = []
    for name, (low, high) in LIMITS.items():
        try:
            v = float(row[name])
        except (TypeError, ValueError):
            return None, "Missing reading"
        if not low <= v <= high:
            return None, "Impossible reading"
        values.append(v)
    return values, None


def clean(db):
    db.row_factory = sqlite3.Row
    for row in db.execute("SELECT * FROM staging ORDER BY file, line").fetchall():
        values, reason = check(row)
        if values:
            try:
                db.execute("INSERT INTO readings VALUES (?,?,?,?,?,?,?,?,?,?)",
                           [row["file"], row["vehicle_id"], row["timestamp"]] + values)
                continue
            except sqlite3.IntegrityError:
                reason = "Duplicate row"
        db.execute("INSERT INTO rejects VALUES (?,?,?)", [row["file"], row["line"], reason])


def summarize(db):
    db.execute("""
      WITH steps AS (
        SELECT *, (julianday(timestamp) - julianday(LAG(timestamp)
                   OVER (PARTITION BY file, vehicle_id ORDER BY timestamp))) * 86400 AS secs
        FROM readings),
      t AS (SELECT *, CASE WHEN secs <= ? THEN secs ELSE 0 END AS s,
                   (speed_kmh < 1 AND rpm > 300) AS idle FROM steps)
      INSERT INTO trips
      SELECT file, vehicle_id, MIN(timestamp), SUM(s) / 60,
             100.0 * SUM(s * idle) / NULLIF(SUM(s), 0),
             SUM(s * idle * maf_gs) / ? / ?,
             AVG(CASE WHEN coolant_c >= ? THEN stft_pct + ltft_pct END),
             AVG(module_v),
             AVG(CASE WHEN coolant_c >= ? THEN coolant_c END)
      FROM t GROUP BY file, vehicle_id""", [MAX_GAP_S, AFR, GASOLINE_G_PER_GAL, WARM_C, WARM_C])


def limits(history, smallest):
    centre = mean(history)
    spread = max(3 * stdev(history), smallest)
    return centre, centre - spread, centre + spread


def flag(db):
    """Compare each vehicle with itself: its first 10 trips against its last 5."""
    vans = [r[0] for r in db.execute("SELECT DISTINCT vehicle_id FROM trips ORDER BY 1")]
    for van in vans:
        for metric, smallest in METRICS.items():
            rows = db.execute(f"SELECT started, {metric} FROM trips WHERE vehicle_id = ? AND {metric} "
                              "IS NOT NULL ORDER BY started", [van]).fetchall()
            if len(rows) < MIN_TRIPS:
                continue
            centre, low, high = limits([r[1] for r in rows[:BASELINE_TRIPS]], smallest)
            recent = median(r[1] for r in rows[-RECENT_TRIPS:])
            if low <= recent <= high:
                continue
            outside = [not low <= r[1] <= high for r in rows]
            # the day three trips in a row were outside: when an owner would have been told
            since = next((rows[i][0] for i in range(BASELINE_TRIPS + 2, len(rows)) if all(outside[i-2:i+1])), None)
            db.execute("INSERT INTO flags VALUES (?,?,?,?,?,?,?)", [van, metric, centre, recent, low, high, since])


def export(db, path):
    q = lambda sql: [dict(r) for r in db.execute(sql)]
    rounded = lambda v: None if v is None else round(v, 3)
    vehicles = {}
    for t in q("SELECT * FROM trips ORDER BY vehicle_id, started"):
        v = vehicles.setdefault(t["vehicle_id"], {"id": t["vehicle_id"], "trips": [], "limits": {}})
        v["trips"].append({"d": t["started"][:10], **{k: rounded(t[k]) for k in
                          ("minutes", "idle_pct", "idle_gal", "trim_pct", "volts", "coolant_c")}})
    for v in vehicles.values():
        for m, smallest in METRICS.items():
            seen = [t[m] for t in v["trips"] if t[m] is not None]
            if len(seen) >= MIN_TRIPS:
                v["limits"][m] = [rounded(x) for x in limits(seen[:BASELINE_TRIPS], smallest)]
    data = {"vehicles": list(vehicles.values()), "flags": q("SELECT * FROM flags"),
            "rows": db.execute("SELECT COUNT(*) FROM staging").fetchone()[0],
            "kept": db.execute("SELECT COUNT(*) FROM readings").fetchone()[0],
            "rejects": q("SELECT reason, COUNT(*) AS n FROM rejects GROUP BY 1 ORDER BY 2 DESC")}
    Path(path).write_text("window.FLEET=" + json.dumps(data, separators=(",", ":")) + ";\n")
    return data


def run(folder, db_path, out):
    db = sqlite3.connect(db_path)
    db.executescript(SCHEMA)
    stage(db, folder); clean(db); summarize(db); flag(db)
    db.commit()
    data = export(db, out)
    db.close()
    return data


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("Usage: python pipeline.py raw/ fleet.db ../data.js")
    d = run(*sys.argv[1:4])
    print(f"{d['rows']} rows in, {d['kept']} kept, {d['rows'] - d['kept']} set aside: {d['rejects']}")
    for f in d["flags"]:
        print(f"FLAG {f['vehicle_id']} {f['metric']}: {f['baseline']:.2f} -> {f['recent']:.2f} since {f['since']}")
