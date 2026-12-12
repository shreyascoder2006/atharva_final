# Changelog

Notable changes to One Shipment, newest first. Commit hashes refer to `main` on `vizsh/OneShipment`.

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
