# Changelog

Notable changes to One Shipment, newest first. Commit hashes refer to `main` on `vizsh/OneShipment`.

## 2026-12-13

### Interface rebuild
- **Route panel:** a lit 3D scale model of the whole corridor (`components/stage/`) with a factory, two ports, a ship, a train and trucks, driven by the same schedule as everything else. Pick a station, follow the box or play the journey. `RouteStrip` is the fallback without WebGL.
- **Command center:** delay risk for every shipment over the next 14 days as a 3D board, switchable to likely cost or a view from above, linked to the curves below it.
- **Outside view:** sharper Earth textures and clouds, overhead and follow cameras, and conditions on the route.
- **Shipments:** one time board for all shipments, problems first.
- **Requests and tasks:** `BidRoom` scores answers by what matters on the job; `TaskBoard` is a five-stage board with a 48-hour deadline line.
- **Documents:** papers are drawn as papers and compared field by field, with access by seat. A new **Compliance** tab lists each export rule, its status and what it blocks (`lib/clearance.ts`).
- **Messages:** documents and milestones are attached to messages, with the shipment model beside the thread.
- **Money:** every payment stays in its own currency; totals are in rupees (`lib/money.ts`). New cash, cost and delay charts.
- **Connections:** a switchboard of which source supplies which fact, and a planner that prices greener legs.
- **Landing:** the run uses the same scale model at night; the sections below it were rewritten.
- **Fixed:** a quote with no transit time was scored as the fastest.
- **Docs:** every guide brought up to date with the rebuild, with new screenshots.
- 12 new tests (127 total).

### Start page
- **Fixed:** after the first sign-in the browser skipped the landing page for good. Opening the site now always starts there; refreshing an inner page keeps the seat.
- The seat belongs to the tab, so two tabs can hold two seats.
- 4 new tests (131 total).

## 2026-12-12

### Partner strategy and documentation
- **New `docs/strategy/`**, covering how One Shipment works with **Softlink Global** (Logi-Sys) and **MSSIDC** (RAMP state nodal agency): partner profiles, the joint play, an integration blueprint (event envelope, connector modes, field mapping, outcome reporting), a pitch playbook, a 90-day pilot plan, and cited sources with open assumptions.
- **New** [`docs/README.md`](docs/README.md) (docs index), [`docs/ROADMAP.md`](docs/ROADMAP.md) and this changelog.
- **Architecture:** a section on seat gating and workbenches.
- **Connections page:** Logi-Sys (Softlink Global) appears as a *proposed* connector, with a "Proposed: designed, not built" state that links to the integration plan instead of simulating a connection. Connectors added after a browser first saved its state now appear for returning users.
- **Links:** fixed three broken relative links in `docs/LEGACY-README.md`.

### Seats (`0a09f79`)
- Each persona has its own book of work and a workbench: **Bookings** (forwarder), **Filings** (broker), **Fleet & trips** (transporter), **Orders & LCs** (exporter).
- Navigation, palette, shortcuts and direct links are gated by seat (`SEAT_VIEWS`).
- Role actions refuse with real reasons: allocation full, truck in workshop, lapsed documents, no e-Way bill, weights disagree, box not at the port. Actions on the shared line drive the milestone engine.
- A "Your book" strip on every route panel desk.
- 8 new tests (115 total).

## Earlier

- **`aa8920b`:** scroll-driven WebGL landing run through the shipment.
- **`6e65ff1`:** Signal-Box redesign, WebGL landing and command center, requests and tasks, documents, connections, explainer and docs.
