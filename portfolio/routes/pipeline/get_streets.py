"""Pull drivable streets for one area out of an OpenStreetMap extract and save them as GeoJSON.

Usage: python get_streets.py area.osm.pbf streets.geojson      (needs: pip install osmium)
Street data (c) OpenStreetMap contributors, Open Database License: https://www.openstreetmap.org/copyright
"""
import json, sys
import osmium

WEST, SOUTH, EAST, NORTH = -76.900, 40.215, -76.735, 40.312      # Harrisburg, Pennsylvania, east side
DRIVABLE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential"}


def main(source, target):
    features = []
    for way in osmium.FileProcessor(source).with_locations():
        if not way.is_way() or "highway" not in way.tags:
            continue
        kind, tags = way.tags["highway"], way.tags
        base = kind.removesuffix("_link")
        if base not in DRIVABLE or tags.get("access") in ("private", "no"):
            continue
        run = []
        runs = [run]
        for n in way.nodes:                       # split where the street leaves the area
            if n.location.valid() and WEST <= n.lon <= EAST and SOUTH <= n.lat <= NORTH:
                run.append([round(n.lon, 6), round(n.lat, 6)])
            elif run:
                run = []; runs.append(run)
        one = tags.get("oneway") or ("yes" if kind.startswith("motorway") or tags.get("junction") == "roundabout" else "no")
        for coords in runs:
            if len(coords) > 1:
                features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords[::-1] if one == "-1" else coords},
                                 "properties": {"kind": base, "link": kind != base, "name": tags.get("name", ""), "oneway": one in ("yes", "true", "1", "-1")}})
    with open(target, "w") as f:
        json.dump({"type": "FeatureCollection", "attribution": "(c) OpenStreetMap contributors, ODbL", "features": features}, f, separators=(",", ":"))
    print(len(features), "street pieces")


if __name__ == "__main__":
    main(*sys.argv[1:3])
