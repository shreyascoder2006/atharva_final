# Changelog

Notable changes to One Shipment, newest first. Commit hashes refer to `main` on `vizsh/OneShipment`.

## 2026-12-13

### WhatsApp bot over Baileys (live test)
- **`npm run bot:baileys`:** the bot runs as a linked device on an ordinary WhatsApp account through [Baileys](https://github.com/WhiskeySockets/Baileys) 7.2.1. It needs no Meta app, webhook or public URL. Link it by scanning the QR on `http://127.0.0.1:8787/link`, which is served to localhost only. Unofficial and against WhatsApp's terms, so it is for testing; the Cloud API stays the production path.
- **Live:** linked to a personal number, it answered the owner's "Message yourself" chat and then another phone.
- **Who it answers:**
  - `BOT_ALLOWED_SENDERS` lists numbers, or `*` for anyone; with neither it refuses to start.
  - Never groups, status, broadcasts or channels, and never your own messages outside "Message yourself".
  - It stays out of a chat for 30 minutes after you write in it yourself.
  - It sends only to chats that have just written, and registers each reply's id so it never answers itself.
- **Questions as numbered options:** WhatsApp does not show buttons from a linked device. Replies "1", "2"… pick the option.
- **History:** keeps only the first history sync Baileys needs for its phone-number-to-LID mappings, plus contact names. Nothing in it is read or stored.
- **Privacy:** no read receipts and never shown online. The session folder `bot/.baileys-auth/` is gitignored. `BOT_DEBUG_INBOUND=1` logs the shape of each message, with no numbers or text.
- 28 new tests (348 total).

### WhatsApp bot
- **[`bot/`](docs/whatsapp-bot.md):** an exporter sends one WhatsApp message.
  - The bot acknowledges within two seconds.
  - It asks only for what is missing, one question at a time: three chips or fewer as reply buttons, four as a list, typed answers always accepted.
  - It then sends the plan stage by stage, split at 4,096 characters only between stages, and the PDF `OneShipment-<ref>.pdf`.
  - Follow-ups: *more options for <stage>*, *resend pdf*, *new*, *help*.
- **Same answers as the web app:** the recommendation is `buildScript(intent, answers).requests`; alternates and reasons come from `match` and `whyRecommended`; compliance comes from `evaluate`. A test checks that the message and the PDF name exactly those partners.
- **Rules first:**
  - Typos, Hinglish ("Pune se Hamburg tak 500 ton … bhejna hai"), emoji, "50 containers" and "1k tons" are handled by rules.
  - Claude, when available, only picks a label from a fixed list or fills an empty origin, destination, commodity or quantity. It never writes a reply.
  - Without credentials the bot runs on rules alone.
- **PDF:** pdfkit with DejaVu Sans embedded (₹, €, →, ×), about 60 KB.
  - Contents: the brief, the route, the compliance status, partner cards with alternates, what is shared and withheld, documents, every rule with owner and next action, the contact sequence, and costs in each provider's currency.
  - A footer on every page. Deterministic apart from the timestamp.
- **Transports:**
  - WhatsApp Cloud API: verify handshake, `X-Hub-Signature-256` checked in constant time, 200 at once then work in the background, statuses ignored, dedupe by message id, documents uploaded from memory.
  - Mock: a CLI, `POST /dev/simulate`, and `bot/out/` transcripts.
  - `/healthz` on both.
- **Safety:**
  - Replies only to the sender; phone numbers masked in logs; no message bodies in production logs.
  - 10 messages a minute and 5 reports an hour per sender; a 2,000-character cap.
  - Contacts are roles at fictional demo companies, never invented names, numbers or emails.
- **Shared parser fixes:**
  - Cargo without a verb ("1000 t defence equipment from Pune"), cargo first ("spare parts 40 t"), a place right after the cargo ("chemicals hyderabad to berlin"), and "ready in Kochi" are read correctly.
  - "Send me money" is no longer cargo.
  - A port named first is the origin ("rice Mundra to Rotterdam"), and cargo that starts at a port is loaded there ("from Mundra").
  - Pune, Rajkot and Ahmedabad reach their gateway ports.
  - `buildScript` now returns the matching query it used for each gate (`queries`).
- 136 new tests (320 total). The Cloud API transport is not yet run against Meta.

### Synthetic data and ten autopilot scenarios
- **Partner network:** 27 more fictional partners (72 in all), so briefs beyond the Paris demo find someone at every stage: truck fleets in Punjab, Rajasthan, Telangana, Vidarbha and Tamil Nadu and an owner-driver in Tirupur; hauliers in Hamburg, Berlin and Rotterdam; export brokers at Mundra and Chennai; import brokers at Hamburg, Rotterdam and Marseille-Fos; a Chennai forwarder and line; warehouses near Rotterdam, Hamburg, Rouen and Fos. The Paris demo's partners and truck split are unchanged.
- **Places:** Jaipur, Ludhiana, Hyderabad, Nagpur, Coimbatore and Tirupur, with road distances, RTO series and GST state codes for the e-way bill, and Chennai's ICEGATE port code.
- **Every stage searches like the page:** first-mile and on-carriage now take their coverage from the text they type, as the directory page does, instead of always Gujarat–Maharashtra and Normandy–Paris.
- **Invoice:** the demo Tally invoice's lines, rates and buyer follow the cargo type and destination country (the defence demo is unchanged).
- **Parser:** "from our Ludhiana warehouse" is the origin, not a storage request.
- **[Ten scenarios](docs/SCENARIOS.md)** (`src/autopilot/scenarios.ts`), under **More scenarios** in the autopilot chat. Each plays the whole story offline; a test checks every one opens exactly its planned gates, asks someone at each, picks only partners the page shows, and replays every partner screen.
- **Excel:** `npm run export:data` writes every synthetic dataset to [`data/synthetic/`](data/synthetic/README.md) (14 workbooks).
- 1 new test (184 total).

### Autopilot replay: every partner screen can be seen
- **Pace:** 1× now plays every step at 1.8 times its raw timing (`PACE` in `store.ts`, from reference commit 626f685, without its voice assistant), so each partner portal stays on screen for about ten seconds. 0.25× joins the speed switch and `?speed=`.
- **Tally:** after the import the replay scrolls to the invoice and holds it, instead of moving on within a second.
- **Phones:** while a run is active the autopilot panel is a bottom sheet, not a full-screen cover, so the Tally invoice and the sailings card are visible; the cursor centres its targets in the space above the sheet.
- **"Try one" examples:** both now name an Indian port, so they include the first-mile, customs and ocean legs (and their portals and connectors) offline. A brief that ships to a foreign port ("to Hamburg") now takes that port as its destination instead of refusing to start. Crankshafts are CIF, not FOB: under FOB the buyer books the sea leg.
- **Partners the directory lacks:** the warehouse stage searches the directory with the region it types, as the page does, instead of always picking Paris warehouses (a Rotterdam brief stopped with "Couldn't find"). Where no partner in the demo directory covers a leg (a warehouse near Rotterdam, import brokers at Hamburg or Rotterdam), the replay says so and asks for no approval, since nothing would be sent.
- 3 new tests (183 total).

### Glossary and production gaps
- **Glossary:** 119 terms in ten categories (`src/data/glossary.ts`), each in plain words with where it appears in the prototype. Opened from a book icon in every page header, the outside view's bar, the landing nav and sign-in, the `?` key, or the command palette, where every term is searchable. Tested in `glossary.test.ts`.
- **[docs/PRODUCTION-GAPS.md](docs/PRODUCTION-GAPS.md):** what the prototype fakes today, and a plan for compliance, report generation and automated decisions in real use, with a phased order of work.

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

## 2026-12-13

### Partner portals and connectors in the Autopilot replay (branch `claude/story-connectors`)
Ported from the team's reference repo (`shreyascoder2006/atharva_clg`, commits `0634e63`, `9b615b3`, `ce70894`, `8ebac22`).
- **Partner portals:** after each approved send, the replay shows the partner's own fictional system: Kathiawar Haul's dispatch desk (road), Arvind Clearing House's clearance desk (customs) and Orion Line's booking portal (ocean). Each goes inbox → detail → reply, shows only shared fields, and is labelled "Simulated · fictional company". "Their portal" in the mission summary reopens one.
- **Connectors:** Tally sales-voucher XML import (real, in the browser); ULIP VAHAN truck checks and a GST e-way bill draft (simulated, labelled); a shipping bill draft for the broker; Maersk sailings via `GET /api/maersk/sailings` (server-held key, labelled sample vessels without one; not yet tested with a real key); the carrier's booking email read by Claude via `POST /api/extract-booking`, else an offline reader. A Connectors section in the summary, with a badge for how real each one is.
- **Keys:** `vite.config.ts` copies `ANTHROPIC_API_KEY`, `MAERSK_CONSUMER_KEY` and `MAERSK_SCHEDULES_URL` from `.env` into the server's environment when the shell has not set them; `.env.example` added. Nothing reaches the browser.
- **Fictional names:** the marketplace's real brands replaced with fictional companies; scripted comms answers labelled "Simulated reply"; the X-Ray fix labelled as a scripted demo result.
- **Reduced motion:** the ghost cursor shows under reduced motion.
- **Our own fix:** closing a portal or connector opened from the summary returns to the summary.
- Tests: 175 (was 131).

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
