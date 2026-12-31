# پرسه

[Open the journal](https://parseh-journal.pages.dev/)

GitHub Pages serves the contents of docs from main. The public reader uses Leaflet and Vazirmatn. The Tehran sample ships with the site. New posts and published changes live in a separate Cloudflare Workers KV namespace. Owner drafts sync privately on Cloudflare. Public mode needs no Telegram login.

The Worker in worker.mjs takes POST requests with Telegram Mini App signed launch data. It verifies the Telegram production signature, bot identity, account ID and one-hour validity before granting access. Configure POSTS (KV), BOT_ID and OWNER_ID (Worker secrets). No bot token is required. Deploy changes to the Worker separately. Configure the GitHub Pages origin in the CORS headers if migrating. Use the Pages URL in BotFather.

The sample uses illustrative times and an approximate home point. Lines 7 and 6 are mapped via Tarbiat Modares. Road geometry is a suggested OSRM route, not GPS history. The owner can draw exact paths by adding and dragging points. On-demand routing sends the selected endpoint coordinates to routing.openstreetmap.de after confirmation.

Map extracts, transit routes and stations are derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via Overpass and [OpenFreeMap](https://openfreemap.org/) / [OpenMapTiles](https://openmaptiles.org/), under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Routing uses [OSRM](https://routing.openstreetmap.de/). Transit is a snapshot, not a timetable. See docs/vendor for library licenses.

The public Pages endpoint uses the APP service binding to the Worker. The Worker serves the bundled docs and keeps public posts in KV. Private drafts use the owner-authenticated /api/drafts endpoint and transactional SQLite storage in the AUDIENCE Durable Object. Changes wait locally until the server acknowledges them. Concurrent edits fork a separate draft. Run the tests with Node 22.20+ using node --test worker.test.mjs.

## Along the way

In the destination card choose افزودن مینی‌اسپات. Tap a location or use the crosshair and confirm the center. ذخیره در روایت adds it to the draft. For multiple edits choose ترسیم دستی and switch to مینی‌اسپات. Tap any location to attach a name, note and optional image. Drag the star to relocate it or tap to edit. هزینه is the optional amount in tomans for that leg. Use ثبت مسیر to keep changes in the draft, then انتشار to make them visible. Both fields are optional in older JSON. The spots array stores title, notes, lat, lng and photos (zero or one image). Cost is stored as a nonnegative integer in cost, or null when unspecified.
In reader mode, landmarks are interleaved before the stop they lead to. Their scroll windows freeze progress at the closest point on the route while the map focuses on the actual landmark. The text and image appear inline. Tapping the image opens the lightbox. No additional numbered stops are created.


## Insert a numbered stop

In edit mode use the green insert button above the destination. Tap the highlighted leg or move the map and confirm the purple marker. Name the stop and optionally enter a time. For a mapped leg the app snaps to the nearest segment, keeps both halves in order, assigns landmarks by along-route distance, copies the transport mode and leaves the existing fare on the original destination. For an unmapped leg it uses the selected location directly. Publish after reviewing the draft.

## Remove an intermediate stop

Deleting a stop between two others joins its incoming and outgoing tracks, preserving bends, landmarks and their photos. The original destination keeps its transport badge and receives the total of both known fares. The deleted stop's own journal entry and attachments are removed. Removing a first or last stop has no pair of legs to join.

## Recorder interface (1.3)

The Android APK packages the same RTL recorder markup, icons and stylesheet as Telegram and the standalone web recorder. Rebuild the APK after changing `docs/studio.js` or `docs/studio.css`. The native host handles GPS, media session metadata, photos, pairing and sync. Pause suspends GPS and music and starts a fresh segment on resume.

An authenticated owner enters the recorder from Telegram. Public post links open the reader. Use سفرها for manual creation and visibility controls, and تنظیمات for phone pairing and audience tools. The standalone entry point `/?record=1` stores recordings in that browser only. Keep the screen on during web recording and export important routes as JSON before clearing site data.

## Android editor (1.4)

Open سفرها and choose ساخت دستی مسیر. Select a starting point, then add stops, adjust the route, attach photos and open پوستر. Existing trips have separate editing and poster actions. When a public trip has a draft, editing opens that draft and the public poster still shows the published trip. Editing a raw phone recording without an editable cloud trip creates a separate copy.

The bundled editor loads only packaged scripts. It communicates with the Activity through a WebMessagePort, keeping the device credential in native storage. The existing owner-enabled management grant now covers saving drafts and publishing a specific saved revision. Revoking management disables both. A device with upload-only pairing can create local manual trips and share JPEG images. Opening a local draft for editing with management enabled retries private cloud storage.

Rebuild the signed APK after changing editor assets. Run `node --test worker.test.mjs`, `python editor_test.py` and `python recorder_test.py` from the repository root. The Python tests use Playwright with Chrome and mocked data. The editor test loads the actual packaged assets and checks the native messages for image export and sharing without launching an external app.
