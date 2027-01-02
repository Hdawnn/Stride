# Stride

A training dashboard built from your Strava data export. Static site: HTML and JavaScript (ES modules), no build step, no server, no account.

**[Live demo](https://stride5.vercel.app/)**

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

- Your data belongs to one browser on one device. To use Stride elsewhere, import the archive there too.
- Settings › Delete imported data removes the activities and keeps your notes.
- Clearing the browsing data of the site removes everything, notes and settings included.
- Settings › Export as CSV saves your activities with their notes in a file.

## Development

```bash
npm run dev   # http://localhost:3000
npm test
```

Code lives in `js/`, views in `js/views/`, tests in `tests/`. Security headers are set in `vercel.json`.

## Disclaimer

Training load, VDOT, plans and suggested sessions are indicative estimates, not medical advice. Barlow fonts are licensed under the SIL OFL 1.1.
