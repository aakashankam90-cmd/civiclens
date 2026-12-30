# CivicLens

A zero-key, browser-local civic issue reporting prototype. Citizens submit evidence and track tickets, coordinators assess and assign work, and field teams update progress.

## Run locally

Serve the repository root over HTTP. Python 3 is one option.

~~~sh
python -m http.server 8000
~~~

Open http://localhost:8000. ES modules require a web server. Geolocation requires localhost or HTTPS and browser permission. No build step or package installation is needed for the app.

For automated tests, install Node.js 22 or later and run

~~~sh
npm test
~~~

## Try the prototype

1. Sign in with a demo profile, then select **Load demo data** for 12 clearly labelled reports near the configured Mumbai centre.
2. Use **Issue register**, filters, **Live map** and **Dashboard** to explore the data.
3. Submit a description and choose a point on the map or enter coordinates. A photo is optional. Tap the preview to pixelate a face or plate. Keyboard users can focus the preview, move the point with arrow keys and press Space.
4. Review the suggested category and severity. A nearby unresolved report of the same category triggers a duplicate choice.
5. Sign out and sign in as **Ward Coordinator** to assess a ticket, mark it Triaged and then Assigned. Sign in as **Field Department** to start work and resolve it with a note. Sign in as **Citizen** to confirm or dispute the fix. Coordinator and field workspaces show their relevant queues.
6. Coordinators can merge open parent tickets and open linked reports to unmerge them. Reset deletes all CivicLens data in the current browser after confirmation.

## Classification and service rules

With a photo, CivicLens lazily loads the quantized CLIP model through Transformers.js from a CDN. Inference runs in the browser. Loading or inference failure, an offline browser, or a 15-second timeout uses deterministic description rules. Without a photo, rules are used immediately. The UI displays the source and confidence, and flags scores below 0.55 for human review. Scores are heuristic or model scores and are not calibrated probabilities. A user can edit a suggestion and a coordinator can revise the assessment.

Keyword category rules count matching phrases for each category. Ties use the category order and receive 0.5 confidence. Unknown descriptions use Other at 0.35. Severity is independent of the image model. Injury, live wire, collapse and similar risk terms produce Critical. Dangerous, flooding, sewage, accident, deep, major and blocked road produce High. Minor, small, slight and tiny produce Low. Otherwise the default is Medium. The highest matching risk rule wins. See `js/classifier.js` for the complete word lists.

Duplicate detection compares open parent tickets of the same category using the haversine distance. The radius is 50 metres by default. Linked reports remain in storage with a parent reference and increment the parent count. Merging transfers existing children to the selected parent. Unmerging restores the selected report as an independent ticket.

The normal path is Reported → Triaged → Assigned → In Progress → Resolved. Coordinators set category, severity and department. Field staff must provide a resolution note. A citizen dispute requires a reason and reopens the ticket in In Progress. SLA deadlines run from creation using Critical 24 hours, High 72 hours, Medium 7 days and Low 14 days. Changing severity recalculates the deadline from creation.

## Configuration and storage

Edit `js/config.js` to change the centre, duplicate radius, storage key or model timeout. `js/storage.js` is the sole localStorage adapter. Reports include history and resized JPEG photos. EXIF date and GPS are read from supported JPEGs before canvas re-encoding strips metadata. EXIF is optional and unverified. The photo limit is 800 pixels on the longest side.

Demo profile sign-in is for interface exploration only. The selected profile is remembered in the current tab using session storage. There is no authentication, server, synchronization or real dispatch. Private contact is absent from the map and public register and is displayed only in the coordinator ticket view. Anyone with access to the browser can choose any profile or inspect local storage. Avoid entering real sensitive data. Storage quotas vary by browser. Map tiles are provided by OpenStreetMap and attributed on the map. Tile requests reveal the viewed area to the tile provider. CDN and model downloads need network access. If Leaflet fails, coordinate entry remains available.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` runs tests and publishes the static files on pushes to main or manual dispatch. In the repository’s **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. Then run **Test and publish CivicLens** from Actions if it has not already run. The deployment job reports the site URL. All local asset paths are relative, so project Pages subdirectories work.

## Project layout

- `index.html`, `styles.css` — responsive interface
- `js/intake.js`, `js/photo.js` — location, photo metadata and blur
- `js/classifier.js`, `js/classification-ui.js` — suggestions and overrides
- `js/domain.js` — distance, duplicates, transitions and SLA
- `js/views.js`, `js/map.js` — register, tickets, dashboard and map
- `js/demo.js` — sample data
- `test/` — Node built-in test runner tests

## Three-minute demo

1. **0:00–0:30** Load demo data and show dashboard metrics and overdue counts.
2. **0:30–1:00** Open the map, select a marker and show the ticket timeline.
3. **1:00–1:40** Report a pothole, review the rules or photo suggestion, and submit. Submit another report at the same point and link it in the duplicate prompt.
4. **1:40–2:20** Switch to Ward Coordinator, assess and assign the ticket. Switch to Field Department, start work and resolve with a note.
5. **2:20–2:45** Switch to Citizen and confirm the fix or dispute it with a reason.
6. **2:45–3:00** Return to the dashboard and explain that all reports stay in this browser.

## Limitations

This prototype has no shared database, real identity, authoritative location verification or automatic dispatch. Photos can be misleading and manual pixelation may miss sensitive details. The EXIF reader supports JPEG metadata and ignores unsupported or malformed metadata. Browser storage can be cleared or exhausted. CDN, model and map services require network access and may be unavailable. The model can time out on a first download and continue loading in the background. Real deployment would require a backend, access controls, consent and retention policies, stronger redaction and operational monitoring.
