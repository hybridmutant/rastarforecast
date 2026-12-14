<div align="center">

<img src="favicon.svg" alt="" width="96" height="96">

# Rastarforecast

**Is the sun worth imaging right now?**

A live solar space-weather dashboard for astrophotographers.

### [☀️ Open the live dashboard → rsft.interstellarcatflap.net](https://rsft.interstellarcatflap.net)

![Static site](https://img.shields.io/badge/static_site-no_build-f5a623?style=flat-square)
![No dependencies](https://img.shields.io/badge/dependencies-none-f5a623?style=flat-square)
![No API keys](https://img.shields.io/badge/API_keys-none-f5a623?style=flat-square)
![Data: NOAA & NASA](https://img.shields.io/badge/data-NOAA_%26_NASA-1f6feb?style=flat-square)

</div>

---

Rastarforecast pulls real-time X-ray flux, proton flux, active regions, Kp and aurora forecasts, and live EUV and white-light imagery straight from NOAA and NASA into your browser, so you know whether the sun is worth imaging and what to look for.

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

- Live GOES SUVI images (from NOAA's primary GOES satellite) in four EUV wavelengths: 304 Å (chromosphere), 171 Å (corona), 195 Å (hot corona), 131 Å (flare plasma) — click for a full-size 2048 px view from NASA SDO/AIA with active regions labelled (193 Å stands in for 195 Å)
- NASA SDO/HMI white light image — click to open a full-size labelled view with active region positions projected using heliographic coordinates

### Active regions

- Today's active regions with location, McIntosh sunspot classification (hover for plain-English decode), and 24h C/M/X flare probabilities

### Space weather scales

- Current G/S/R scale levels with 24-hour forecasts

### Planetary K index

- Current Kp value, colour-coded by storm level, with the geomagnetic condition (Quiet to Extreme Storm, G1–G5)
- Rough latitude where aurora may be visible
- 24-hour bar chart of 3-hour Kp intervals
- Link to full NOAA Kp history

### Aurora oval forecast

- Live NOAA Ovation model aurora oval image, switchable between northern and southern hemispheres — click for full size
- Forecast time for the current image, refreshes every 10 minutes

### NOAA Forecast Discussion

- Live narrative forecast text from NOAA SWPC, refreshes hourly

## Data sources

All data is open and freely available — no API keys or registration required.

| Source | Data |
| --- | --- |
| [NOAA SWPC](https://www.swpc.noaa.gov) | X-ray flux, proton flux, space weather scales, solar regions, planetary K index, aurora oval forecast (Ovation model), forecast discussion |
| [NOAA GOES SUVI](https://www.swpc.noaa.gov/products/goes-solar-ultraviolet-imager-suvi) | EUV solar imagery (304, 171, 195, 131 Å) |
| [NASA SDO/HMI](https://sdo.gsfc.nasa.gov) | White light continuum solar imagery |
| [NASA SDO/AIA](https://sdo.gsfc.nasa.gov) | Full-size EUV solar imagery (304, 171, 193, 131 Å) |

This project is not affiliated with or endorsed by NOAA or NASA.

## Running it

Open `index.html` directly in a browser, or serve it with any static file server:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

No build step, no dependencies, no server-side code.

## Planned features

- Atmospheric seeing forecast by location
- Alert notifications for M/X flares
- Multiple day forecast view

## License

[MIT](LICENSE). The NOAA and NASA data shown on the dashboard is public data from those agencies and isn't covered by this licence.
