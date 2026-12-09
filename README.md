# Citizenry

**Citizenry turns "someone should do something about that" into a report that reaches the right council team.** This repo is the map prototype: a living picture of neighbourhood care across Greater London, where every pin is a street problem (fly-tipping, potholes, street lights, graffiti, pavements and more) and every borough has an expert who can talk you through it.

**Live demo: https://citizenry-demo.onrender.com**
(Free hosting. If it has been idle for a while, the first load takes up to a minute to wake up.)

Everything you see is **simulated**: the 200 reports are seeded, the council knowledge is illustrative, and actions such as "Email your councillor" only draft something for you to read. Nothing is ever sent.

## What to try

- Pan and zoom the dark map of London. Zoom out for clusters, zoom in for individual reports.
- Filter by problem type with the chips along the bottom, or search a postcode, street or place.
- Select a report for its place card: how long ago, how many neighbours confirm it, which authority owns it.
- Open a borough in the left panel and tap the expert's portrait to **talk to the live avatar** (Anam). Tap a suggested question to hear the answer.

## Run it locally

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env     # then fill in the two values below
npm run dev              # http://localhost:4721
```

To run it the way the live demo does (built app plus the small server):

```bash
npm run build
npm start                # http://localhost:4721 (set PORT to change)
```

## Keys: what is public and what is not

| Variable | Where it lives | Notes |
| --- | --- | --- |
| `VITE_MAPBOX_ACCESS_TOKEN` | Build time, ships in the browser bundle | A **public** `pk.` token. Restrict it to your site URLs in your Mapbox account. |
| `ANAM_API_KEY` | **Server only** | Never in the client bundle. The browser asks the server for a short-lived session token instead. |

If `ANAM_API_KEY` is not set, the map and everything else still work and the expert shows a still portrait. If the Mapbox token is missing, the app shows a setup screen.

## The tiny server (`server/`)

A small Express server serves the built app from `dist/` and exposes one API, used only by the expert avatars:

- `GET /api/anam/session` says whether the avatar is configured (`{"configured": true|false}`).
- `POST /api/anam/session` mints a short-lived [Anam](https://anam.ai) session token with `ANAM_API_KEY`, sets a maximum session length, and returns only the token.
- `GET /healthz` is the health check.

Because the demo is public and avatar minutes cost money, the session endpoint is capped. All limits are environment variables:

| Variable | Default | What it does |
| --- | --- | --- |
| `ANAM_SESSION_SECONDS` | `180` | Anam ends each session after this long (60 to 600). |
| `ANAM_MAX_CONCURRENT` | `3` | Avatar sessions open at once, across all visitors. |
| `ANAM_MAX_PER_DAY` | `60` | Avatar sessions per UTC day, across all visitors. |
| `ANAM_MAX_PER_IP_PER_HOUR` | `8` | Sessions one IP may start per hour. |
| `ANAM_BURST_PER_MINUTE` | `4` | Session requests one IP may make per minute. |
| `API_RATE_PER_MINUTE` | `120` | Any `/api` request, per IP per minute. |
| `ALLOWED_ORIGINS` | none | Extra browser origins allowed to call the API (same-origin always is). |

Requests are limited per client IP (read from Cloudflare's `CF-Connecting-IP` on Render, otherwise the proxy chain). Cross-origin browser calls to the session endpoint are refused. When a limit is hit, the visitor sees a plain message and the rest of the app keeps working.

```bash
npm test                 # server tests (rate limits, caps, key never returned)
npm run typecheck:server
```

## Deploy

`render.yaml` describes a free Render web service in Frankfurt. Set `ANAM_API_KEY` and `VITE_MAPBOX_ACCESS_TOKEN` in the dashboard, since they are not stored in the repo.

## Stack

React, TypeScript, Vite, Tailwind CSS v4, Mapbox GL JS, react-map-gl, deck.gl, supercluster, Express, and the Anam JS SDK.

Street geometry is derived from OpenStreetMap contributors (ODbL); see `scripts/osm/ATTRIBUTION.md`.
