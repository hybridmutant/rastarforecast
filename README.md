# Rastarforecast

A solar imaging forecast dashboard for astrophotographers. Shows real-time data from GOES-18 and NOAA space weather services so you know whether the sun is worth imaging right now.

## What it shows

- Live SUVI (Solar Ultraviolet Imager) imagery from GOES-18 in three EUV wavelengths
- Current X-ray flux level and flare class
- Active solar regions with flare probabilities
- Simple imaging conditions rating

## Data sources

All data is sourced from NOAA's open data dissemination programme — no API keys, no registration required.

- **GOES-18 SUVI imagery** — [NOAA SUVI](https://www.swpc.noaa.gov/products/goes-solar-ultraviolet-imager-suvi)
- **X-ray flux** — GOES primary X-ray sensor via services.swpc.noaa.gov
- **Space weather scales** — NOAA Space Weather Prediction Center (SWPC)
- **Solar region data** — NOAA SWPC solar region reports

Data is provided by NOAA. This project is not affiliated with or endorsed by NOAA.

## Running it

Open `index.html` in a browser. No build step, no server required.

## Planned features

- Atmospheric seeing forecast by location
- Activity history chart
- Alert notifications for M/X flares
- Multiple day forecast view
