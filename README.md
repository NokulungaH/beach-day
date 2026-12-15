# Beach Day

**Is it a beach day?** A 7-day swim and surf planner for Durban and the KZN coast.

Live: https://nokulungah.github.io/beach-day/

Pick a beach and whether you're swimming or surfing. Beach Day pulls live wave, wind,
rain, UV and temperature forecasts and turns each day into a score out of 100, with
the best 3-hour window, an hourly chart and a ranking of every beach for the week.

## Highlights

- **Two requests, six beaches:** multi-location calls to the Open-Meteo forecast and
  marine APIs.
- **Transparent scoring:** each reading is marked against an ideal range and weighted
  differently for swimmers and surfers (see `scoreParts()` in `js/app.js`).
- **Resilient:** 30-minute cache, last-good forecast shown when offline, request
  timeouts, retry button, and scores that still work when a reading is missing.
- **Hand-built SVG chart**, no charting library.
- **Shareable state:** beach, activity and day are kept in the URL.
- **Nearest beach** from the browser's location.
- **Accessible:** keyboard support (arrow keys on the day strip), screen-reader
  labels, reduced-motion support.

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step.

## Run locally

Open `index.html` in a browser, or serve the folder with any static server.

## Credits

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
Not a safety service: always swim at lifeguarded beaches.

Built by Nokulunga Hlongwa, Durban.
