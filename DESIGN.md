# DESIGN.md · Signal-Box Route Panel

The visual system for One Shipment. It replaces the earlier dark navy and gold look completely. Product context lives in [PRODUCT.md](PRODUCT.md).

## Thesis

The shipment is a route set across an enamel signal panel.
- Legs are track sections.
- Milestones are lamps.
- A handoff is a route that the seat holding the baton sets by pulling its lever.

Every seat sees the same panel. Only the lamps that belong to a seat turn cobalt for it.

## Materials and colour

| Token | Value | Use |
|---|---|---|
| `--enamel` | `#E4E6DF` | Page ground: pale signal-grey enamel with a faint 96 px ruling |
| `--enamel-deep` | rail and wells | Side rail, tab bar, sunken fields |
| `--plate` / `--plate-hi` | lighter enamel | Plates (`.glass`) and raised keys |
| `--graphite` | `#1C2321` | Engraved type, track, logo plate |
| `--lamp-green` | `#2FA866` | Done, cleared, connected |
| `--lamp-amber` | `#E7A51C` | At risk, syncing |
| `--lamp-red` | `#D63A2F` | Blocked, exception, overdue |
| `--lamp-white` | `#F4F1E6` | Next, someone else's move |
| `--lever` (cobalt) | `#2747B8` | **Reserved for "your next action".** Primary buttons, your lamp, and nothing decorative |

`--color-gold` points at cobalt, so legacy primary buttons pick up the lever colour.

## Type

- **Archivo Variable** for everything. Condensed (`font-stretch` 72–80%) caps carry engraved labels (`.engraved`) and plate titles (`.plate-title`).
- **JetBrains Mono Variable** only for figures and identifiers: container numbers, references, money and times. It uses `.num`, with tabular, slashed-zero numerals. It is never used as costume.

## Components

Shared components live in `src/index.css` and `src/components/panel/*`.

- **Plate** (`Plate`, `.glass`): an enamel plate with a hairline header and an engraved title. Screws appear only on the signature route panel.
- **Lamp** (`.lamp[data-lamp]`, `LampDot`): green, amber, red, lever or off, with a stepped blink (not a soft pulse) for "needs you".
- **Lever button** (`.lever-btn`): a cobalt push-button that depresses. Use one per view, for the seat's next action.
- **Key button** (`.key-btn`): a light secondary key.
- **Stamp** (`.stamp[data-tone]`): a rotated rubber stamp, used for final states such as VERIFIED, RELEASED, AWARDED, LOCKED and VOID.
- **Well / Field** (`.well`, `.field`): sunken areas and inputs.
- **RoutePanel**: the signature 3D scale model (`components/stage/*`), with `RouteStrip` as the flat fallback.
  - Five stations and four track sections on one baseboard.
  - The track behind the box is lit green, and a disruption is shown red.
  - Station lamps are set into the edge of the baseboard.
  - The box carries the container number.
  - It is derived from the same `Schedule` that drives the globe.
- **Sheet** (`documents/Sheet`): a paper document on a dark light table (`.light-table`). Anything that is a paper in real life is drawn as one.
- **Money**: show a payment in its own currency and totals in rupees, always through `lib/money.ts`.
- **SeatBadge**: initials struck into a coloured plate, one per seat.

## Layout

- **Sign-in:** a big statement headline, the live route line, then five seat cards and the guided path for judges.
- **Desk (home for each seat):**
  - a plate header;
  - the full-width route panel;
  - three columns: *Your lever* (alerts, the lever, other actions, KPIs, an escrow stamp), *Assigned to you*, then *Requests* plus the *Live log*.
- **The driver's desk** is the magic-link phone screen. On phones it is the page itself, not a phone inside a phone.
- **The globe** ("Outside view") stays as the night view through the panel's window.

## Charts

- Light ground: `#2747B8`, `#B8690B`, `#1E8A63`, `#8E4FB0`, in that order. Dark ground: `#6A8BF5`, `#C77A1F`, `#21A07A`, `#A56BD6`. Both sets were checked for colour-blind separation and contrast.
- One vertical axis per chart. Text uses ink colours, never the series colour. Every chart reads out its figures on hover.
- Lamp colours mean state (on plan, watch, at risk) and are never used as a series colour.

## 3D

- Models are built from real parts at consistent scale. Paint, steel, rubber and glass are separate finishes.
- One light direction per scene. The shipment's own container is always the one in bright cobalt.
- A 3D view must answer a question (where is it, what is late, what is ahead). If a flat view answers it better, use the flat view.

## Motion

- Motion is short and functional: springs for the box moving along the track, clip reveals for menus, and highlight fades for new quotes.
- Lamps blink in steps, like real signal lamps.
- `prefers-reduced-motion` is honoured globally.

## Bans

Do not use:
- eyebrows or kickers above headings;
- gradient text;
- decorative glass blur;
- a coloured left border above 1 px;
- hero-metric templates;
- sparklines standing in for content;
- cobalt used for decoration.

## Honesty

- Every company, person and figure is synthetic.
- Simulated partner replies are labelled where they appear.
- Connectors say they run against sandbox data.

## Landing and command center

- **Landing:** this surface persuades. It opens on a night run: the route as a scale model on black. Scroll is the throttle. Each chapter moves the box to the next station, swings the camera to the party who acts, and lights its lamps; a counter shows what has been paid out. After the run, the page turns to enamel daylight.
  - It is the route panel's own scale model, lit for night. The shipment container is the only cobalt object.
  - Chapter copy sits directly on the scene over a dark falloff, never on a floating card. The scrubber along the bottom shows and sets the position.
  - Sections follow one argument: the problem (a mesh you can collapse into a hub), the five seats, the product as a sticky tour with live mini-demos, the command center teaser, then the principles as a plain list.
- **Command center:** this surface is for operating. It is the one dark well in the enamel world (`#161c1a`), as a signal box's diagram board would be.
  - Lamp colours keep their meanings on the dark ground and bloom only when selected or at risk.
  - Charts share one selection.
  - Brushing uses the cobalt lever colour, because a brush is the user's own action.
