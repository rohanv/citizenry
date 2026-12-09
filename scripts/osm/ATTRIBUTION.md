# OSM street pool

`london-streets.json.gz` holds about 40 named streets per London borough (geometry
clipped to the borough) and OSM place names, extracted from the Geofabrik
Greater London extract by `scripts/extract-osm-streets.py`.

Data © OpenStreetMap contributors, available under the Open Database Licence (ODbL 1.0):
https://www.openstreetmap.org/copyright

The issues placed on these streets (`src/data/streetSeed.ts`, via
`scripts/seed-streets.mjs`) are simulated.
