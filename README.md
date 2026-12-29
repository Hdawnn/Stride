# Stride

A training dashboard built from your Strava data export. Static site: HTML and JavaScript (ES modules), no build step, no server, no account.

**[Live demo](https://projet-yukon.vercel.app/)**

![Dashboard with sample data](docs/dashboard.png)

## Usage

1. On strava.com: Settings › My Account › “Download or Delete Your Account” › “Request Your Archive”.
2. When the email arrives, download the ZIP.
3. Open the site and import the ZIP (or the `activities.csv` file inside it).

To add new activities, import a more recent archive from Settings.

## Features

Dashboard with a suggested session, activity list (search, filters, CSV export, notes), periodic reviews, training load and form (CTL, ATL, TSB), running level and VDOT, insights, health and recovery, comparisons, goals with a race plan, pace calculators. Installable (PWA) and works offline.

The archive only holds the totals of each activity, so there are no maps or detailed charts.

## Privacy

Everything stays in your browser (IndexedDB and local storage). Nothing is sent to a server.

## Development

```bash
npm run dev   # http://localhost:3000
npm test
```

Code lives in `js/`, views in `js/views/`, tests in `tests/`. Security headers are set in `vercel.json`.

## Disclaimer

Training load, VDOT, plans and suggested sessions are indicative estimates, not medical advice. Inter and Instrument Serif fonts are licensed under the SIL OFL 1.1.
