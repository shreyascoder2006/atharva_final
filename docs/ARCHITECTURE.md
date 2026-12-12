# Architecture

One Shipment is a single-page React app with one small server endpoint. Everything a user sees is derived from two stores and one pure schedule engine, so every view tells the same story.

## System map

```mermaid
flowchart TB
  subgraph Entry
    L[Landing page<br/>components/landing] --> S[Seat sign-in<br/>panel/SignIn]
    S --> W[Workspace shell<br/>App.tsx · shell/Sidebar]
  end
  subgraph Views["Workspace views (lazy-loaded)"]
    D[Route panel desk]:::v
    C[Command center]:::v
    T[Outside view: globe and live views]:::v
    R[Requests and tasks]:::v
    Dc[Documents]:::v
    P[Partner directory]:::v
    M[Messages]:::v
    F[Money]:::v
    I[Connections]:::v
  end
  W --> Views
  subgraph State
    SS[("useShipment<br/>store/shipment.ts")]
    CS[("useCollab<br/>store/collab.ts<br/>persist: localStorage")]
  end
  subgraph Core["Pure logic"]
    E["lib/schedule.ts<br/>buildSchedule · cargoAt · milestoneStatuses<br/>batonAt · escrowStatus"]
    CMD["lib/command.ts<br/>BOARD dataset · DIMENSIONS"]
    AP["autopilot/*<br/>plan · compliance · matching · script"]
  end
  Views <--> SS
  Views <--> CS
  SS --> E --> Views
  CMD --> C
  AP --> Views
  AP -- "POST /api/parse-requirement" --> SRV["server/parseRequirement.ts<br/>Claude · zod structured output · offline fallback"]
  classDef v fill:#eff0ea,stroke:#1c2321,color:#1c2321
```

## Seat and role

A **seat** (`PersonaId` in `store/collab.ts`) is who is signed in: `exporter`, `forwarder`, `broker`, `transporter` or `driver`. Each seat maps to a shipment **role** (the driver maps to `transporter`). `useSeatSync` in `App.tsx` keeps the shipment store's role equal to the seat, so every existing view (globe HUD, Money, Documents) answers for the signed-in seat with no extra wiring.

```mermaid
flowchart LR
  P[persona in useCollab] -- subscribe --> SYNC[useSeatSync]
  SYNC -- setRole --> SR[role in useShipment]
  SR --> HUD[Globe HUD, Money, Documents, lever]
```

## Seat gating and workbenches

Each seat sees only its own pages and its own book of work.

| Piece | File | What it does |
| --- | --- | --- |
| `SEAT_VIEWS`, `canSee`, `viewsFor` | `src/lib/routes.ts` | Which views each seat can open, and the seat's name for its workbench (`work` → Bookings, Filings, Fleet & trips, Orders & LCs) |
| Guard | `useSeatSync` in `src/App.tsx` | A link to a view outside the seat lands on its route panel; runs on seat and view changes |
| Nav | `shell/Sidebar.tsx`, `shell/CommandPalette.tsx` | Sidebar, tabs, palette and Alt+digit shortcuts list `viewsFor(persona)` only |
| Role books | `src/data/books.ts` | Synthetic sailings, bookings, filings, trucks, trips and letters of credit |
| Work store | `src/store/work.ts` | Role actions that return a refusal reason or `null`; persisted under `one-shipment.work.v1` |
| Workbench | `components/pages/WorkPage.tsx` | One page per seat |
| Book strip | `components/panel/BookStrip.tsx` | The seat's own figures and waiting items on its route panel desk |

```mermaid
flowchart LR
  A["Seat action<br/>useWork.fileVgm"] --> G{"Gate<br/>allocation · truck docs ·<br/>e-Way bill · X-Ray · gate-in"}
  G -- "reason" --> N["Refusal shown<br/>on the row"]
  G -- "null, own book" --> B["Row stage moves<br/>notice to other seats"]
  G -- "null, shared line" --> E["useShipment milestone<br/>submitVgm · confirmGateIn ·<br/>clearCustoms · issueEbl · presentLc"]
  E --> ALL["Every seat's lamps,<br/>escrow and feed"]
```

Rows marked "Shared record" (`linked: true`) never keep their own stage. `useBookingStage`, `useFilingStage` and `useTripStage` derive it from the milestone engine's actuals, so the workbench and the route panel cannot disagree. Tests are in `src/lib/seats.test.ts`.

How these map to external systems (Logi-Sys jobs, MSSIDC outcome reporting) is in [strategy/INTEGRATION-BLUEPRINT.md](strategy/INTEGRATION-BLUEPRINT.md).

## The schedule engine

`buildSchedule` turns legs, milestone definitions and recorded actuals into a `Schedule` of planned and actual hours. Everything else is a pure function of `(schedule, hour)`:

| Function | Returns | Used by |
| --- | --- | --- |
| `cargoAt` | leg, fraction, phase | route panel train, globe marker |
| `milestoneStatuses` | done / active / risk / blocked / forecast / pending for each milestone | lamps, tasks, guided path |
| `batonAt` | which role holds the shipment and its task | header line, sign-in, landing strip |
| `escrowStatus` | locked / blocked / scheduled / released | escrow stamps, money Sankey |

Because the functions are pure, the timeline scrubber, the command center and the 3D views all render consistent states for any hour.

## Collaboration layer

`store/collab.ts` holds:

- requests and their responses;
- tasks with notes;
- shared documents with a SHA-256 hash and an access log;
- notices;
- imported orders;
- connectors.

Actions raise notices automatically. For example, `respond` notifies the exporter, and `award` creates a task for the winning seat.

```mermaid
stateDiagram-v2
  [*] --> open: createRequest
  open --> open: respond (quote / decline / query)
  open --> awarded: award
  open --> cancelled: cancelRequest
  awarded --> [*]
```

```mermaid
stateDiagram-v2
  [*] --> assigned
  assigned --> acknowledged
  acknowledged --> in_progress
  in_progress --> done
  assigned --> query
  acknowledged --> query
  in_progress --> query
  query --> in_progress
  done --> [*]
```

Persistence is `zustand/persist` on localStorage under `one-shipment.collab.v1`. The `CollabTransport` interface (`pull` and `push`) is the seam where a real backend replaces local storage without touching views.

## Command center

`lib/command.ts` builds `BOARD`: every fleet and watchlist shipment as one row with six comparable dimensions:

- value;
- weight;
- transit;
- CO2e;
- demurrage exposure;
- delay risk.

It also holds a 14-day risk outlook. Figures missing from the source records are derived deterministically from the id (mulberry32), so the board is stable across reloads.

- **LaneTerrain** (R3F): 196 bars that damp to their height. Hover, click and orbit work on it, and selected bars glow under bloom.
- **ParallelCoords** (SVG): pointer-captured brushing on each axis. Brushes combine with AND.
- **MoneySankey** (SVG): band width is value, colour is escrow state, and released bands pulse.
- **Radar** (SVG): a series for each forwarder, with hover to isolate.

Selection and brushes are lifted into `CommandPage`, so every chart responds to every other.

## WebGL

| Scene | File | Notes |
| --- | --- | --- |
| Landing run | `components/landing/RunScene.tsx` | One sticky canvas for a 640vh section. Scroll progress (a motion value read inside `useFrame`) picks the chapter. The box moves along a Catmull-Rom track, the camera blends between per-chapter shots, and the lamps change state. Bloom and vignette. Rendering stops when the section is off screen. |
| Risk terrain | `components/command/LaneTerrain.tsx` | Damped bar heights, emissive lamp colours, Bloom, OrbitControls without wheel zoom so the page still scrolls. |
| Globe | `components/globe/*` | Photoreal NASA imagery, never unmounted; its frameloop pauses when not visible. |
| Live views | `components/live/*` | Street-level port and highway scenes, instanced vehicles and containers. |

## Server

`server/parseRequirement.ts` runs as Vite middleware in development. It sends free text to Claude (`claude-opus-5-5`) and asks for zod-validated structured output. On missing credentials or any failure it returns a typed error, and the client falls back to `autopilot/localParser.ts`. The browser never sees a key.

## Security and safety rules

- No `@anthropic-ai/*` import under `src/`; this is lint-enforced.
- The autopilot never sends to an outside party without an explicit approval, one gate for each send.
- Uploaded files are hashed in the browser. Small files are kept as data URLs only in local storage, and nothing is uploaded anywhere.
