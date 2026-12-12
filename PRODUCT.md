# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **First audience: LogiTHON 3.0 judges** (Softlink Global, Atharva University, Dec 2026) evaluating Problem Statement 1, "Digital Logistics Connectivity & Collaboration". They need to see every PS capability working within minutes, through a guided path.
- **Then real users: Indian MSME exporters and their logistics partners**: freight forwarders, customs brokers (CHA), transporters and drivers, shipping lines, warehouses. Each signs in as one persona and works the same export shipment from their own seat.

## Product Purpose

One Shipment, One Digital Platform: a shared, role-aware shipment record where an exporter and every logistics partner coordinate one export together, replacing email, WhatsApp, Excel and courier. Success: every handoff is an event on one record, documents are checked before filing, and partners are paid on proof.

## Positioning

One live record that every party writes to, every document is checked against, and every payout follows. A pure schedule engine derives position, milestones, baton holder and escrow, so no two views can disagree. Partner discovery, service requests and matching (Shipment Autopilot) feed the same record, with an approval gate before anything leaves the platform.

## Operating Context

- Demo lane: Chakan (Pune) → JNPT → Suez → Rotterdam → Duisburg, SHP-2611-0482; plus an air shipment (BLR → FRA) and a customs-held shipment (Surat → Mundra → Jebel Ali).
- Real identifiers: UN/LOCODEs, ISO 6346 container numbers, GLEC emission factors, ULIP connector names (FASTag, VAHAN, ICEGATE, e-Way Bill, Port Gate).
- Compliance: five gates (factory, customs, loading, arrival, proceeds), each requirement derived from the record and never ticked by hand.
- Documents: commercial invoice, packing list, shipping instructions, shipping bill, e-Way bill, VGM, e-BL, certificate of origin.
- Drivers confirm gate-in through a magic link, without installing an app.

## Capabilities and Constraints

- React 19, TypeScript, Vite 7, Tailwind v4, three.js / R3F, Zustand, motion. Static SPA (Vercel). Node 22.5+.
- Persistence is browser-side (local storage) with a clean seam for a real API later. No real backend.
- Claude parses free-text shipment requirements on the server route only; the offline parser is the fallback. No API key in the browser.
- All companies, people, prices and partner statistics are synthetic demo data and must be labelled as such.
- Must keep: the schedule engine, the workflow actions, the autopilot safety rules (approval gate per send, simulated-partner labels), and the existing test suite passing.

## Brand Commitments

- Name: One Shipment · One Digital Platform. Team Outliers.
- No claims of real customers, real partner statistics, real prices or certifications.

## Evidence on Hand

- Pitch deck and 3-minute video in `deliverables/`.
- Cited industry figures (DPIIT–NCAER 2025, World Bank LPI 2023, DCSA 2023, MoCI Mar 2025), used on slide 2 of the deck.
- No testimonials, customer logos or production metrics exist; do not fabricate them.

## Product Principles

1. One record, many seats: every persona sees the same facts and its own next action.
2. Proof before payment: money moves only on verifiable events.
3. Explainable AI: every verdict shows its evidence, formula and confidence.
4. Nothing leaves without consent: every outbound request passes an approval gate.
5. Honest demo: synthetic data is always labelled.
6. Real currency: an amount is shown in the currency it is paid in, and totals are in rupees.

## Accessibility & Inclusion

WCAG 2.1 AA contrast; full keyboard operation; respects prefers-reduced-motion.
