<div align="center">

<img src="public/favicon.svg" width="64" height="64" alt="One Shipment mark: a set route with one lit lamp" />

# One Shipment

**Every party on an export, on one record.**

The shared workspace where an Indian exporter, their freight forwarder, customs broker, transporter and truck driver run one shipment together. Documents are checked by AI before they are filed, each milestone is proven, and each payment releases when its proof lands.

![React](https://img.shields.io/badge/React-19-1c2321?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-1c2321?logo=typescript&logoColor=3178C6)
![Three.js](https://img.shields.io/badge/WebGL-three.js%20%2B%20R3F-1c2321?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-1c2321?logo=vite&logoColor=FFD62E)
![Tests](https://img.shields.io/badge/tests-115%20passing-2FA866)
![PS1](https://img.shields.io/badge/LogiTHON%202026-Problem%20statement%201-2747B8)

[**Explainer: who it is for and why**](docs/one-shipment-explainer.html) · [**Partner strategy: Softlink Global and MSSIDC**](docs/strategy/README.md) · [All docs](docs/README.md) · [Architecture](docs/ARCHITECTURE.md) · [PS1 coverage](docs/PS1-COVERAGE.md) · [Seats and flows](docs/PERSONAS.md) · [Glossary](docs/DOMAIN.md) · [Demo script](docs/DEMO-SCRIPT.md) · [Design system](DESIGN.md)

</div>

<br />

![Landing page: the Chakan to Duisburg route as a signal-box model at night, five stations linked to one floating shipment record](docs/images/landing-hero.jpg)

---

## Contents

- [The problem in one picture](#the-problem-in-one-picture)
- [Who it is for](#who-it-is-for)
- [What is in the build](#what-is-in-the-build)
- [Tour](#tour)
- [How it works](#how-it-works)
- [Partners and go-to-market](#partners-and-go-to-market)
- [Run it](#run-it)
- [Repository layout](#repository-layout)
- [Quality bar](#quality-bar)
- [Honesty and data](#honesty-and-data)
- [Credits](#credits)

---

## The problem in one picture

An export from India passes through a dozen companies: the exporter, a forwarder, a customs broker, a transporter and their driver, a shipping line, two banks and the buyer. Each keeps its own copy of the facts in email, WhatsApp, PDFs, portals and spreadsheets.

```mermaid
flowchart LR
  subgraph Today["Today: everyone talks to everyone"]
    direction LR
    E1[Exporter] <-->|email| F1[Forwarder]
    E1 <-->|WhatsApp| C1[Customs broker]
    E1 <-->|phone| T1[Transporter]
    T1 <-->|phone| D1[Driver]
    F1 <-->|portal| L1[Shipping line]
    C1 <-->|email| F1
    E1 <-->|courier| B1[Bank]
  end
  subgraph OS["On One Shipment: everyone talks to the record"]
    direction LR
    R(("SHP-2611-0482<br/>one record"))
    E2[Exporter] --- R
    F2[Forwarder] --- R
    C2[Customs broker] --- R
    T2[Transporter] --- R
    D2[Driver] --- R
    L2[Line and ULIP feeds] -.events.-> R
    R -.proof releases.-> B2[Escrow and LC]
  end
```

When a weight is wrong on one document, nobody notices until customs does. The box misses its vessel, demurrage runs, and payment waits on paper. One Shipment puts the parties on one record, checks the documents first, and pays each party when it proves its step.

> Read the full explainer for terms, a click-through export journey and five real-world cases (the Ever Given, the Red Sea reroutes, NotPetya at Maersk, TradeLens, the pandemic container squeeze): [`docs/one-shipment-explainer.html`](docs/one-shipment-explainer.html).

## Who it is for

| | Seat | What they get | Proof that pays them |
| --- | --- | --- | --- |
| **Customer** | **Exporter** (Indian MSME manufacturer) | One view of every party, documents checked before filing, a faster LC drawdown | Bank accepts the LC documents |
| Invited | **Freight forwarder** | Clean instructions, a VGM and e-BL flow, structured RFQs | Container loaded on board |
| Invited | **Customs broker (CHA)** | Reconciled documents before filing | Let Export Order (LEO) |
| Invited | **Transporter** | Trip tasks, e-Way bill, status without phone calls | Gate-in photo |
| Invited | **Driver** | A link, not an app: one photo confirms arrival | The same gate-in photo |

One Shipment is a **bridge, not a broker**. It moves no cargo and takes no cut of freight. It is the neutral table the parties already working on an export sit at.

## What is in the build

| Area | What it does |
| --- | --- |
| **Landing page** | A scroll-driven WebGL run (React Three Fiber, bloom, vignette): the page opens on the route at night, and scrolling moves the container through five chapters (book, road, customs, sea, paid). The camera follows the party who acts, lamps turn from blue to green, and an escrow ledger counts up. After the run come an interactive before-and-after network, the five seats, a sticky feature tour with live mini-demos and a brushable chart. |
| **Seat sign-in and guided path** | Five personas. The judges' guided path walks seven real steps across every seat, and each step ticks off only when the record shows it happened. |
| **Route panel (home for each seat)** | A signal-box schematic of the shipment, drawn from the schedule engine. Lamps per milestone: green done, blue yours, white next, amber risk, red blocked. "Your lever" holds the seat's next action, escrow stamp and KPIs. |
| **Seat workbenches** | Each partner runs its own book, not just the shared shipment. The forwarder has **Bookings**: sailings, TEU allocation, cut-offs, VGM and B/L. The broker has **Filings**: shipping bills, ICEGATE log, queries, examination, LEO and incentives. The transporter has **Fleet & trips**: trucks, document expiry, FASTag, e-Way bills and dispatch. The exporter has **Orders & LCs**: letters of credit and every partner's stage. The navigation is gated by seat, and actions on the shared line drive the real milestones. See [seats](docs/PERSONAS.md). |
| **Command center** | A 3D **risk terrain** (14 shipments × 14 days, orbitable, bloom-lit), **parallel coordinates** across six dimensions with axis brushing, a **money Sankey** from the buyer's LC through escrow to each party, a partner **radar**, live counters and the event log. All views share one selection. |
| **Requests and tasks** | Exporter RFQs to verified providers. Partner seats answer from their own inbox (quote, decline, question). Award opens a task; a five-column task board covers assign, acknowledge, progress, query and done. |
| **Notifications** | A bell for each seat: exceptions, reminders, requests and updates, with read state. |
| **Documents** | Document X-Ray (cross-document reconciliation with reasons), SHA-256 chain of custody, plus shared uploads fingerprinted in the browser, sharing for each seat and an access log. |
| **Connections** | ERP connectors (Tally Prime, SAP B1, Zoho Books, Odoo, carrier DCSA T&T; Logi-Sys from Softlink Global listed as proposed) and CSV/TSV import with automatic column mapping; any imported order becomes a freight request in one click. ULIP topology and the GLEC/CBAM carbon view. |
| **Partner directory** | 45 fictional providers with verified-credential badges (GSTIN, IEC, CHA licence, AEO, EORI) and match scores. |
| **Outside view** | The photoreal NASA-imagery globe with every corridor, plus street-level 3D live views of six ports and two highways. |
| **Shipment Autopilot** | Free text → parse (Claude, server-side) → plan → 14 compliance rules → provider matching → drafted requests. A ghost cursor drives the real UI, and nothing is sent without an approval. |
| **Driver magic link** | A phone-sized trip screen: confirm arrival with a photo, report a road hazard. |

## Tour

<table>
<tr>
<td width="50%"><img src="docs/images/landing-run.jpg" alt="The run at the customs chapter: JNPT lamp lit, Document X-Ray reconciling weights, LEO granted" /><br /><sub><b>Landing.</b> Scroll runs the shipment; customs chapter.</sub></td>
<td width="50%"><img src="docs/images/landing-feature.png" alt="Sticky feature tour: proof-gated escrow releasing step by step" /><br /><sub><b>Landing.</b> Sticky feature tour with live mini-demos.</sub></td>
</tr>
<tr>
<td><img src="docs/images/command-terrain.png" alt="Command center: 3D risk terrain beside a ranked board" /><br /><sub><b>Command center.</b> Orbitable 3D risk terrain; click a bar to select.</sub></td>
<td><img src="docs/images/command-parallel.png" alt="Parallel coordinates across six shipment dimensions" /><br /><sub><b>Command center.</b> Six dimensions; drag any axis to brush.</sub></td>
</tr>
<tr>
<td><img src="docs/images/command-charts.png" alt="Money Sankey and forwarder radar" /><br /><sub><b>Command center.</b> Money flow through escrow; partner radar.</sub></td>
<td><img src="docs/images/desk-exporter.jpg" alt="Exporter desk with route panel and lever" /><br /><sub><b>Route panel.</b> The exporter's desk.</sub></td>
</tr>
<tr>
<td><img src="docs/images/requests.jpg" alt="Requests with quotes compared side by side" /><br /><sub><b>Requests.</b> Quotes side by side; award in one click.</sub></td>
<td><img src="docs/images/desk-driver.jpg" alt="Driver magic-link screen" /><br /><sub><b>Driver.</b> The link that pays the transporter.</sub></td>
</tr>
<tr>
<td><img src="docs/images/erp-import.jpg" alt="Spreadsheet import with automatic column mapping" /><br /><sub><b>Connections.</b> ERP connectors and CSV import.</sub></td>
<td><img src="docs/images/signin.jpg" alt="Seat sign-in with the live route line" /><br /><sub><b>Sign-in.</b> Five seats and the guided path.</sub></td>
</tr>
</table>

<p align="center"><img src="docs/images/mobile-landing.png" width="240" alt="Landing on a phone" />&nbsp;&nbsp;<img src="docs/images/mobile-desk.jpg" width="240" alt="Exporter desk on a phone" /></p>

## How it works

```mermaid
flowchart TB
  subgraph Browser
    UI["Views<br/>Landing · Route panel · Command center · Requests<br/>Documents · Partners · Money · Connections · Outside view"]
    SS[("Shipment store<br/>Zustand")]
    CS[("Collaboration store<br/>Zustand + localStorage")]
    ENG["Schedule engine<br/>buildSchedule · milestoneStatuses · batonAt · escrowStatus"]
    AP["Autopilot<br/>plan · compliance · match · script"]
    GL["WebGL<br/>globe · live views · hero · terrain"]
    UI <--> SS
    UI <--> CS
    SS --> ENG
    ENG --> UI
    ENG --> GL
    AP --> UI
  end
  subgraph Server["Vite middleware (dev) / serverless (prod)"]
    PR["/api/parse-requirement<br/>Claude + zod structured output<br/>offline parser fallback"]
  end
  AP -- free text --> PR
  CS -. CollabTransport seam .-> API[(Future backend)]
```

- **One engine, every view.** `src/lib/schedule.ts` is pure. The globe, route panel, lamps, escrow stamps and command center all derive from the same `Schedule`, so they cannot disagree.
- **Two stores.**
  - `store/shipment.ts` holds the live shipment: clock, actuals, disruptions, feed.
  - `store/collab.ts` holds the multi-party layer: seats, requests, tasks, shared files, notices, orders and connectors. It persists to localStorage behind a `CollabTransport` interface, ready for a real API.
- **Keys stay server-side.** Nothing in `src/` may import `@anthropic-ai/*`; a lint rule enforces it.

```mermaid
sequenceDiagram
  autonumber
  participant EX as Exporter seat
  participant R as Shared record
  participant CHA as Broker seat
  participant ESC as Escrow
  EX->>R: Create RFQ (customs clearance)
  R-->>CHA: Lamp lights in the inbox
  CHA->>R: Quote USD 520, 1 day
  R-->>EX: Notice: quote received
  EX->>R: Award to the broker
  R-->>CHA: Task "Confirm booking"
  CHA->>R: File shipping bill
  R->>R: LEO granted (proof)
  R->>ESC: Release ₹14,200
  ESC-->>CHA: Paid on proof
```

```mermaid
stateDiagram-v2
  [*] --> Locked: fee held at booking
  Locked --> Blocked: document mismatch
  Blocked --> Locked: X-Ray reconciles
  Locked --> Released: proof lands (photo, LEO, on-board, LC)
  Released --> [*]
```

More detail is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Partners and go-to-market

One Shipment is designed to land with two Maharashtra organisations at opposite ends of the export:

| | Who | Where One Shipment fits | Plan |
| --- | --- | --- | --- |
| **Softlink Global** | Mumbai logistics software company behind **Logi-Sys** (forwarding, transport, warehousing; LogiTrack, LogiBRIDGE) and organiser of LogiTHON | Logi-Sys runs *inside* the forwarder; One Shipment is the layer *between* the forwarder and everyone else on the job. A shared Logi-Sys job brings the exporter, broker, transporter and driver to one record, and every invited seat is a warm lead for Softlink. | [Connector → embedded module or component licence](docs/strategy/SOFTLINK-GLOBAL.md) |
| **MSSIDC** | Maharashtra Small Scale Industries Development Corporation; State Nodal Agency for the World Bank-supported **RAMP** MSME programme; runs export workshops and Reverse Buyer-Seller Meets | Its programmes make MSMEs export-ready; One Shipment is the "first export desk" that turns a buyer meeting into a shipped, paid export, and reports the outcome with consent. | [Cohort seats, programme seat, outcome dashboard](docs/strategy/MSSIDC.md) |

```mermaid
flowchart LR
  M["MSSIDC<br/>export-ready MSMEs"] --> R(("One Shipment<br/>neutral table"))
  R <--> S["Softlink Logi-Sys<br/>forwarders · brokers · transporters"]
  R -- "consented outcomes" --> M
  R -- "invited partners" --> S
```

The full set: [joint play](docs/strategy/JOINT-PLAY.md), [integration blueprint](docs/strategy/INTEGRATION-BLUEPRINT.md) (event envelope, connector modes, field mapping, outcome reporting, security), [pitch playbook](docs/strategy/PITCH-PLAYBOOK.md), [90-day pilot](docs/strategy/PILOT-PLAN.md), and [sources and assumptions](docs/strategy/SOURCES.md). It is the team's plan; nothing in it is agreed with either organisation. What comes next is in the [roadmap](docs/ROADMAP.md).

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm test` | 115 Vitest tests: schedule engine, autopilot, routes, finance |
| `npm run lint` | ESLint, including the rule that keeps the Anthropic SDK out of the browser |
| `npm run smoke:autopilot` | Headless smoke run of the autopilot script |

The autopilot's free-text parser calls Claude on the server when `ANTHROPIC_API_KEY` is set (or an `ant auth login` profile exists). Without it, an offline parser takes over, so the demo always works.

**First visit:** the landing page → *Enter workspace* → pick a seat, or press *Guided path*. Switch seats from the rail or the header at any time.

## Repository layout

```text
src/
  App.tsx                 shell, routing, landing → sign-in → workspace
  components/
    landing/              Landing page and the scroll-driven WebGL RunScene
    command/              LaneTerrain (3D), ParallelCoords, Radar, MoneySankey
    panel/                RoutePanel, SignIn, GuidedPath, kit, SharedDocs, ErpImport
    pages/                Desk, Command, Requests, Shipments, Documents, Partners, Comms, Money, Connections
    globe/ live/ twin/    the outside view, port and highway live views
    autopilot/ xray/ phone/ hud/ shell/ dash/
  autopilot/              parse, plan, compliance rules, matching, script, transport
  store/                  shipment.ts (live shipment), collab.ts (multi-party), work.ts (each seat's book)
  lib/                    schedule engine, routes, command dataset, formatting
  data/                   shipment, fleet, providers, partners, portfolio (all synthetic)
server/                   parseRequirement: Claude with zod structured output
docs/                     index, explainer, architecture, PS1 coverage, personas, glossary, demo script, roadmap
  strategy/               Softlink Global and MSSIDC: profiles, joint play, integration blueprint, pitch, pilot, sources
deliverables/             pitch deck, videos, narration
PRODUCT.md  DESIGN.md     product context and the Signal-Box design system
CHANGELOG.md              what changed, by date
```

## Quality bar

- **Types:** TypeScript strict, `tsc -b` clean.
- **Tests:** 115 passing (`vitest`).
- **Lint:** 0 errors.
- **Design:** the Signal-Box Route Panel system in [`DESIGN.md`](DESIGN.md).
  - Enamel ground, graphite type and lamp colours.
  - One reserved cobalt for "your next action".
  - Archivo and JetBrains Mono.
- **Accessibility:**
  - keyboard paths throughout;
  - `prefers-reduced-motion` honoured, including the WebGL hero;
  - focus states themed;
  - every SVG chart labelled.
- **Performance:**
  - pages are lazy-loaded;
  - the globe is never unmounted and pauses when hidden;
  - the 3D terrain and hero load on demand.

## Honesty and data

- **Synthetic data:** every company, person, price and statistic in the app is synthetic.
- **Simulated replies:** partner replies from the demo network, ERP syncs, government feeds and the bank side of escrow are simulated, and labelled where they appear.
- **Real names:** real places, UN/LOCODEs, document types and regulations (VGM under SOLAS, e-Way bill, ICEGATE, ULIP, CBAM) are used as they exist.
- **Real events:** the real-world cases in the explainer cite public events and are kept separate from the demo's fictional companies.

## Credits

- **Earth imagery:** NASA Earth Observatory / Visible Earth (public domain): *Blue Marble: Next Generation* and *Black Marble 2016*.
- **HDRIs:** Poly Haven (CC0) via `@pmndrs/assets`.
- **Design skill:** Impeccable (Apache-2.0).
- **Fonts:** Archivo and JetBrains Mono (OFL).
- **Earlier README:** the previous README, with full globe and live-view notes, is kept at [`docs/LEGACY-README.md`](docs/LEGACY-README.md).

<sub>Team Outliers · LogiTHON 2026 · Problem statement 1: Digital Logistics Connectivity and Collaboration</sub>
