# CLAUDE.md: Beach Day

A personal showcase project by Nokulunga Hlongwa: a Durban and KZN beach and surf
planner. It scores the next 7 days for swimming or surfing from live Open-Meteo
forecasts. Hosted on GitHub Pages. Read this file fully before making changes.

## Project facts

- **Name:** Beach Day
- **Owner:** Nokulunga Hlongwa (GitHub: NokulungaH), Durban, South Africa
- **What it is:** a portfolio piece to show front-end development skills to employers
- **Beaches:** uMhlanga, North Beach, Ballito, Salt Rock, Amanzimtoti, Scottburgh
  (coordinates in `js/app.js` are approximate beach-front points)
- **Data:** Open-Meteo forecast API and marine API (free, no key, CC BY 4.0: keep the
  attribution in the footer)
- **Brand colors:** sand `#f7f1e6`, ocean `#10283a`, teal `#0b6e7f`, coral `#e4572e`
- **Fonts:** Bricolage Grotesque (headings), DM Sans (body)
- **Tone:** relaxed, local, a little playful; plain language
- **Links:** this repo and LinkedIn linkedin.com/in/nokulungahlongwa-5b3423b2 only.
  Do not link other projects (TaskFlow, the portfolio) from this site.
- **Don't** mention AI tooling in the site copy.

## Tech rules

- Plain **HTML, CSS and vanilla JavaScript only**. No frameworks, no npm, no build step.
- All paths must be **relative** (`css/styles.css`, not `/css/styles.css`).
- Theme through the CSS custom properties at the top of `css/styles.css`.
- Keep `.nojekyll` in the root.
- No external dependencies except Google Fonts and the Open-Meteo APIs.
- `js/app.js` holds the data fetching, scoring, chart and rendering; `js/main.js` holds
  the mobile menu and footer year.

## Scoring

The score logic lives in `scoreParts()` in `js/app.js`. If you change weights or ideal
ranges, update the "How the score works" table in `index.html` to match.

## Design and quality bar

- Mobile-first; check at 375px.
- Accessible: landmarks, one `h1`, logical headings, visible focus, WCAG AA contrast,
  keyboard-usable controls, `prefers-reduced-motion` respected.
- Handle missing data, failed requests and offline use gracefully (cache + retry).
- Keep the safety note: this is not a safety service.

## Visibility

The site is kept out of search engines for now (`noindex` meta + `robots.txt`).
Only remove those when the owner asks to make it public; then add a `sitemap.xml`.

## Git workflow

- Commit in small, descriptive steps. Push to `main`; Pages deploys from `main` / root.
