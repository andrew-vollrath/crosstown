# Crosstown

A day planner for New York. It orders your tasks by time, place and priority, fits them around your calendar, and counts travel.

- `index.html`, `style.css`: the page and its look
- `app.js`: tasks, settings, calendar, drawing the plan
- `planner.js`: the scheduling engine and the typed-task reader
- `places.js`: neighborhoods, ZIP codes and the Manhattan address finder
- `map.js`: draws the map, route and stops
- `mapdata.js`: map shapes made by `tools/build_map.py` from NYC Open Data, data.ny.gov and US Census files
- `google.js`, `config.js`: Google Calendar for the public website. It stays hidden until `config.js` has a Google client ID.
- `tests/planner.test.js`: run with `node --test tests/planner.test.js`

To see it on this computer, run `python -m http.server 4173` in this folder and open http://localhost:4173.

On the public website, tasks are saved only in the visitor's own browser.
