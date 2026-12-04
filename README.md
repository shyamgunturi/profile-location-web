# Teammap · Where is everyone, and when can we meet?

[![CI](https://github.com/shyamgunturi/profile-location-web/actions/workflows/ci.yml/badge.svg)](https://github.com/shyamgunturi/profile-location-web/actions/workflows/ci.yml)

**Live:** https://shyamgunturi.github.io/profile-location-web/

A directory for a distributed team, built around location and time. Profiles sit on a hand-drawn SVG world map with a **live day/night shadow**. Each card shows the person's local time and whether they're working, and the **meeting planner** finds when the people you choose overlap, with daylight saving handled exactly.

This repo used to hold an empty Vite template. It is now a complete, tested, no-build app.

![Teammap](docs/screenshot.png)

## Features
- **Live world map**: country outlines rendered as SVG (no map tiles or third-party scripts), zoom presets for World, Europe and UK & Ireland, pins coloured by team, hover cards with local time and ☀︎/☾.
- **Day/night shadow and sun marker**: calculated from the sun's position (NOAA approximation, accurate to about 0.1°) and updated every minute.
- **Team list**: search by name, skill or city, filter by team, see local time, UTC offset, hours ahead or behind you, and a working-now indicator.
- **Distance from you**: enter a UK postcode (looked up with postcodes.io) or use your location. Everyone is sorted by great-circle distance in km and miles, and a line connects you to the selected person.
- **Meeting planner**: tick people and pick a date.
  - A 48-slot heatmap in your time zone shows how many people are working in each half hour.
  - It picks the best slots, with each person's local time listed.
  - It is honest when no time works for everyone ("the best you can do is 3 of 4").

## Accuracy
| Calculation | Method | Tested against |
|---|---|---|
| Distance | Haversine, mean Earth radius 6,371.0088 km | London–Edinburgh 534 km, London–New York 5,570 km, London–Sydney 16,994 km |
| Time-zone offsets | Browser IANA database through `Intl` (includes DST) | London 0/+60 (winter/summer), India +5:30, New York −5, Sydney +11 |
| Local time to UTC | Two-pass offset correction (safe across DST changes) | 9:00 New York in December = 14:00 UTC |
| Overlaps | Interval intersection; weekends excluded per person's local day | London + New York: 14:00–17:30 UTC; with Bengaluru added there is no full overlap |
| Sun position | Solar declination and equation of time | Solstices ±23.44°, London daylight at noon and darkness at 22:00 in December |

```bash
npm test                 # 8 test suites (Node 22+)
python3 -m http.server   # then open http://localhost:8000
```

| File | Purpose |
|---|---|
| `src/geo.js` | Pure maths: haversine, time zones, overlaps, availability, sun position |
| `src/people.js` | Fictional team (real cities, coordinates and IANA zones) |
| `src/world.js` | Projected country outlines (public-domain Natural Earth data via johan/world.geo.json) |
| `src/app.js` | Map renderer, list, planner |

Team members are fictional. Built by [Shyam Gunturi](https://github.com/shyamgunturi).
