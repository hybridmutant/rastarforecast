# Rastarforecast

A solar imaging forecast dashboard for astrophotographers. Shows real-time space weather data so you know whether the sun is worth imaging right now and what to look for.

## What it shows

### Imaging conditions

- Overall imaging conditions rating (1–5 stars) based on active region count and flare probability

### X-ray activity

- Current flare class (A/B/C/M/X) with sub-class detail
- 6-hour log-scale X-ray flux sparkline with flare class band shading
- Link to full NOAA X-ray history

### Proton flux

- Current S-scale radiation storm level
- 6-hour log-scale proton flux sparkline (≥10 MeV) with S1–S4 threshold bands
- Link to full NOAA proton history

### Solar imagery

- Live GOES SUVI images (from NOAA's primary GOES satellite) in four EUV wavelengths: 304 Å (chromosphere), 171 Å (corona), 195 Å (hot corona), 131 Å (flare plasma)
- NASA SDO/HMI white light image — click to open a full-size labelled view with active region positions projected using heliographic coordinates

### Active regions

- Today's active regions with location, McIntosh sunspot classification (hover for plain-English decode), and 24h C/M/X flare probabilities

### Space weather scales

- Current G/S/R scale levels with 24-hour forecasts

### NOAA Forecast Discussion

- Live narrative forecast text from NOAA SWPC, refreshes hourly

## Data sources

All data is open and freely available — no API keys or registration required.

| Source | Data |
| --- | --- |
| [NOAA SWPC](https://www.swpc.noaa.gov) | X-ray flux, proton flux, space weather scales, solar regions, forecast discussion |
| [NOAA GOES SUVI](https://www.swpc.noaa.gov/products/goes-solar-ultraviolet-imager-suvi) | EUV solar imagery (304, 171, 195, 131 Å) |
| [NASA SDO/HMI](https://sdo.gsfc.nasa.gov) | White light continuum solar imagery |

This project is not affiliated with or endorsed by NOAA or NASA.

## Running it

Open `index.html` directly in a browser, or serve it with any static file server:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

No build step, no dependencies, no server-side code.

### With Docker

The image is nginx serving the static files on port 80. Compose maps it to port 8000:

```bash
docker compose up -d --build     # then open http://localhost:8000
docker compose down
```

To run it on a remote Docker host, point compose at it with a context, e.g.
`docker --context <name> compose up -d --build`. The image is built and run on that host.

## Planned features

- Atmospheric seeing forecast by location
- Alert notifications for M/X flares
- Multiple day forecast view
