# Data and automation projects

Live: https://bseri0.github.io/personal-development/portfolio/

| Folder | What it is |
|---|---|
| `paper/` | Paper job log to database. The rules are in `rules.js`; test them with `node test_rules.js`. |
| `fleet/` | Fleet analytics dashboard. It reads `data.js`, which the pipeline writes. |
| `voice/` | Voice request demo. Speech or text becomes a form, a call list and a summary. |
| `files/` | File organizer. `organize.js` runs the same rules on a real folder. It previews by default and only ever copies. |
| `report/` | Job form that writes a weekly summary. |
| `inspect/` | Inspection map. `make_sample.js` creates the made-up assets. |
| `check/` | Spreadsheet health check for CSV files. |
| `routes/` | GPS route map. It reads `data.js`, which `routes/pipeline/analyze.py` writes using GeoPandas. Leaflet is included under its BSD licence. |
| `fleet/pipeline/` | Raw CSV files to SQLite to dashboard. Python 3.9 or later, nothing to install. |
| `paper/sheet-maker/` | Google Apps Script that turns the demo's table into a view-only Google Sheet. Test it with `node paper/test_sheet_maker.js`. |

To switch it on, deploy `Code.gs` with its `appsscript.json` as a web app, run `setup` once, then put the web app address in `paper/config.js`.

## About the demos

The public pages keep this short, so the details are here.

**All of them.** The businesses, people and records are made up. The results show how each tool works. They are not results from a client.

| Demo | Good to know |
|---|---|
| Voice | Proof of concept. Requests stay in the page and disappear when it closes. If a visitor uses the microphone, their browser may send the sound to its maker (such as Google, Apple or Microsoft) to turn it into text. If that service returns nothing, the page downloads a small speech model (Whisper, about 40 MB) and turns the recording into text on the visitor's device. Please don't use real personal details. Details are picked out by written rules, not an AI model. A live version would need a phone line or web form, a transcription service, a database and alerts. Recording or transcribing calls usually needs the caller's consent, and the rules vary by state. |
| Paper | The checks run in the browser. Entries stay there unless the visitor chooses Open in Google Sheets, which sends the table to a Google Apps Script. It makes a view-only sheet that anyone with the link can see, and deletes it after about a day. The entries are already typed in. Reading a scan or photo is a separate step. |
| Files | The page shows sample file names. `organize.js` works on real folders. |
| Report | Entries stay in the page and disappear when it closes. Nothing is emailed. |
| Check | The visitor's file is read in the browser and never uploaded. It finds inconsistencies. It can't know whether a price is right or a customer still exists. |
| Routes | Simulated vans and customers on real Harrisburg, Pennsylvania streets, with some stops deliberately out of order. The street data is old, so don't navigate with it. The shorter order ignores appointments, traffic and job priority, so real savings are usually smaller. |
| Inspect | The hydrants, signs and poles don't exist. Don't use the map to find a real one. The ranking points are examples. |
| Fleet | A simulated 24-vehicle fleet with five planted faults. Idle fuel rates are set to match published US Department of Energy figures. The tool doesn't predict breakdowns or replace a mechanic, and some failures give no warning in this data. Cold weather lowers battery voltage, so a live setup should adjust for temperature. The 250-hour service interval is an example. |

## Run the fleet pipeline

```
cd fleet/pipeline
python make_sample.py ~/fleet-data/raw ~/fleet-data/units.csv
python pipeline.py ~/fleet-data/raw ~/fleet-data/units.csv ~/fleet-data/fleet.db ../data.js
python -m unittest
```

To use real logs, point `pipeline.py` at a folder of CSV files with these columns: `vehicle_id, timestamp, rpm,
speed_kmh, coolant_c, stft_pct, ltft_pct, maf_gs, module_v, codes`. `units.csv` holds each `vehicle_id` and its `last_service` date. If a logger uses other names, add them to `ALIASES`.

**Keep real data out of this repo.** It is public. Write real output somewhere else, not to `../data.js`.

The sample fleet is simulated. The pipeline measures idling and engine hours, and lists vehicles that drift from their own baseline or keep reporting the same trouble code. It does not predict failures.

## Run the GPS route analysis

```
cd routes/pipeline
pip install geopandas networkx scipy
python make_sample.py streets.geojson ~/gps-data
python analyze.py streets.geojson ~/gps-data/pings.csv ~/gps-data/customers.csv ../data.js
python -m unittest
```

`streets.geojson` is from an older OpenStreetMap extract of Harrisburg, Pennsylvania, (c) OpenStreetMap contributors, under the
[Open Database License](https://www.openstreetmap.org/copyright). To use another area, download an extract and run `get_streets.py`.
Real GPS tracks show where people live and work. Keep them out of this public repo.

## Test the browser demos

Each folder keeps its logic in `rules.js`, apart from the page. With Node 22 or later:

```
for d in voice files report inspect check paper; do node $d/test_rules.js; done
```
