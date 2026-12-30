# پرسه

[Open the journal](https://hashem-sanaei.github.io/parseh/)

GitHub Pages serves the contents of docs from main. The public reader uses Leaflet and Vazirmatn. The Tehran sample ships with the site. New posts and published changes live in a separate Cloudflare Workers KV namespace. Browser drafts are local. Public mode needs no Telegram login.

The Worker in worker.mjs takes POST requests with Telegram Mini App signed launch data. It verifies the Telegram production signature, bot identity, account ID and one-hour validity before granting access. Configure POSTS (KV), BOT_ID and OWNER_ID (Worker secrets). No bot token is required. Deploy changes to the Worker separately. Configure the GitHub Pages origin in the CORS headers if migrating. Use the Pages URL in BotFather.

The sample uses illustrative times and an approximate home point. Lines 7 and 6 are mapped via Tarbiat Modares. Road geometry is a suggested OSRM route, not GPS history. The owner can draw exact paths by adding and dragging points. On-demand routing sends the selected endpoint coordinates to routing.openstreetmap.de after confirmation.

Map extracts, transit routes and stations are derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via Overpass and [OpenFreeMap](https://openfreemap.org/) / [OpenMapTiles](https://openmaptiles.org/), under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Routing uses [OSRM](https://routing.openstreetmap.de/). Transit is a snapshot, not a timetable. See docs/vendor for library licenses.

The Worker also serves the public GitHub docs files for mobile testing at [the alternate address](https://parseh-journal.fireball-postbot.workers.dev/). Both origins share published posts. Drafts stay specific to the origin and device. Run the local verification tests with Node 22 and the command `node --test worker.test.mjs`.

## Along the way

In the destination card choose افزودن مینی‌اسپات. Tap a location or use the crosshair and confirm the center. ذخیره در روایت adds it to the draft. For multiple edits choose ترسیم دستی and switch to مینی‌اسپات. Tap any location to attach a name, note and optional image. Drag the star to relocate it or tap to edit. هزینه is the optional amount in tomans for that leg. Use ثبت مسیر to keep changes in the draft, then انتشار to make them visible. Both fields are optional in older JSON. The spots array stores title, notes, lat, lng and photos (zero or one image). Cost is stored as a nonnegative integer in cost, or null when unspecified.
In reader mode, landmarks are interleaved before the stop they lead to. Their scroll windows freeze progress at the closest point on the route while the map focuses on the actual landmark. The text and image appear inline. Tapping the image opens the lightbox. No additional numbered stops are created.


## Insert a numbered stop

In edit mode use the green insert button above the destination. Tap the highlighted leg or move the map and confirm the purple marker. Name the stop and optionally enter a time. For a mapped leg the app snaps to the nearest segment, keeps both halves in order, assigns landmarks by along-route distance, copies the transport mode and leaves the existing fare on the original destination. For an unmapped leg it uses the selected location directly. Publish after reviewing the draft.

## Remove an intermediate stop

Deleting a stop between two others joins its incoming and outgoing tracks, preserving bends, landmarks and their photos. The original destination keeps its transport badge and receives the total of both known fares. The deleted stop's own journal entry and attachments are removed. Removing a first or last stop has no pair of legs to join.
