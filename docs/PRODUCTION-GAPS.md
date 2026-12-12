# From prototype to production: the gaps, and how to close them

> **Who this is for.** Anyone deciding whether One Shipment can run real exports: founders, a pilot partner (Softlink Global, MSSIDC), a judge asking "what would break on day one?". It names what the prototype fakes, what a real deployment must have, and a concrete way to build each piece.
>
> **Status, December 2026.** Everything below is a plan. Nothing in this document is built unless the "Today" column says so. Regulatory statements are a summary for planning, not legal advice; each rule must be confirmed with a licensed customs broker, a chartered accountant or counsel, and re-checked against the issuing authority before launch.
>
> Terms in this document are explained in the in-app glossary (book icon, top right of every page, or press `?`).

---

## 1. The honest picture in one table

| Area | What the prototype does today | Why that would fail in real use |
|---|---|---|
| **Storage** | Zustand stores persisted to the browser's `localStorage` (`src/store/collab.ts`, `shipment.ts`, `work.ts`). Two tabs "share" a record by sharing a browser. | No server, no second device, no backup, no audit. Clearing the browser deletes the shipment. |
| **Identity** | Pick a seat from a list; no password, no organisation. | Anyone can act as anyone. No tenant isolation between two exporters. |
| **Compliance rules** | 72 lines of rules in `src/autopilot/compliance/rules.ts`, five triggers (export from India, defence/military, explosives, EU import, out of gauge). | Real exports also hit dangerous goods, perishables, pharma, wildlife, restricted ITC-HS items, sanctioned destinations, preferential origin. Rules have no source, no effective date, no version. |
| **Customs filing** | Shipping bill is a *draft* shown in a simulated broker portal. | Real filing needs a registered ICEGATE user (the broker), a Class 3 DSC, and ICEGATE's own message formats. |
| **Partner matching** | Fixed weights: on-time 45 %, rating 20 %, response 20 %, preferences 15 % (`src/autopilot/matching.ts`), on synthetic history. | Weights are a guess. No price, capacity, contract, lane history or penalty data. Nobody can explain why 45 %. |
| **Risk and ETA** | Port and lane risk come from a seeded random generator plus a base value (`src/lib/conditions.ts`). | A number that looks precise but carries no information. A user would trust it. |
| **Money** | Fixed demo FX table (`src/lib/money.ts`). "Escrow" is a status, no funds move. | FX must be dated and sourced. Holding or releasing customer money needs an RBI-regulated partner. |
| **Document X-Ray** | Scripted result on one shipment; labelled so. | Needs real OCR and extraction, per document type, with confidence and review. |
| **Reports** | Two downloads: a compliance CSV (`Clearance.tsx`) and a carbon statement JSON with a SHA-256 hash (`Carbon.tsx`). | Exporters, brokers, banks and auditors need many fixed-format reports (section 3). |
| **Connectors** | Tally file import is real. Maersk schedules and the Claude email reader are real server routes that run only with keys (never tested with a live Maersk key). VAHAN, e-way bill, broker and carrier portals are simulated. | Each live integration needs a contract, credentials, sandbox testing, rate limits, retries and monitoring. |
| **Notifications** | In-app bell only. | Drivers and small partners live on WhatsApp and SMS. |

The rest of this document takes the three areas the question named (**compliance**, **report generation**, **automated decisions**) and then the platform pieces under all three.

---

## 2. Compliance: where we would get stuck, and what to build

### 2.1 What a real Indian export must clear

| Obligation | Owner | Source of truth | Prototype today | Gap |
|---|---|---|---|---|
| IEC, GSTIN, AD code at port | Exporter | DGFT, GSTN, ICEGATE | Profile fields | No verification against the issuing system |
| LUT (or pay IGST and claim refund) | Exporter | GST portal | Profile field | No check that the LUT covers this financial year |
| **e-Invoice (IRN)** for the export invoice | Exporter | GST e-invoice system (IRP) | Not modelled | Mandatory above the turnover threshold; an export invoice without an IRN, where one is required, is not a valid tax invoice |
| **e-Way bill** per road movement | Exporter / transporter | NIC e-way bill system | Draft with Part B held | Real generation via a GST Suvidha Provider (GSP) API, validity per distance, extension, cancellation |
| Export policy for the HS code (free / restricted / prohibited) | Exporter, checked by broker | ITC-HS Schedule 2 (DGFT) | Not modelled | A restricted item needs an authorisation before anything else |
| **SCOMET** authorisation | Exporter | DGFT, Appendix 3 | Trigger on "defence/military" keywords | Should be driven by HS code and technical parameters, not keywords |
| Shipping bill, assessment, examination, LEO | Broker | ICEGATE | Simulated portal and draft | Actual filing, query replies, e-SANCHIT uploads |
| Denied-party and sanctions screening | Exporter, forwarder | UN, US (OFAC, BIS), EU, UK lists | Not modelled | Must screen every party, every time, with an audit trail |
| Dangerous goods (IMDG), lithium batteries | Shipper, forwarder, line | IMDG Code, carrier acceptance | Explosives keyword only | UN number, class, packing group, DG declaration, carrier approval |
| Sector certificates (APEDA, phytosanitary, EIC, CDSCO, CITES) | Exporter | Respective authority | Not modelled | Per-product requirements, often with lab tests and lead times |
| Certificate of origin, preferential origin under an FTA | Exporter | EPCs, chambers, DGFT CoO portal | Upload slot | Rules of origin decide whether the buyer pays less duty |
| VGM | Shipper | Carrier / terminal | Forwarder task | Weighbridge certificate and submission to the line |
| Export realisation within RBI's period | Exporter, AD bank | EDPMS | Not modelled | Overdue shipping bills block the exporter |
| EU CBAM (steel, aluminium, cement, fertiliser, hydrogen, electricity) | EU importer, with data from the Indian producer | EU CBAM Registry | Carbon statement JSON | Needs installation-level emissions data in the EU's format, not freight emissions |
| Personal data of drivers and contacts | Platform | DPDP Act 2023 and DPDP Rules 2025 | Not modelled | Consent, purpose limits, retention and breach notice for phone numbers, photos and locations |
| Record keeping | Everyone | CGST s.36 (72 months after the annual return due date), Customs Act, FEMA | `localStorage` | Tamper-evident storage for the statutory period |

### 2.2 Why "more rules in a file" is not the answer

The prototype's rules are written as code. That breaks in production for four reasons:

1. **Rules change by notification.** The DGFT, CBIC and GST Council publish changes mid-year. A developer release per notification is too slow and nobody can tell which rule was in force on the day a shipment was filed.
2. **The answer depends on data we do not have yet.** SCOMET, export policy and DG rules depend on the 8-digit HS code, technical parameters and the UN number, not on words in a brief.
3. **Responsibility has to stay with a licensed person.** The broker signs the shipping bill. The software must make their review faster, never replace it.
4. **Every "yes" has to be explainable later.** An auditor will ask "why did your system say this shipment needed no licence?"

### 2.3 The solution: a versioned compliance knowledge base plus a rules engine

```
 Regulatory sources ──► Content team ──► Rule store (versioned, effective-dated)
  (DGFT, CBIC, GSTN,       reviews,           │
   RBI, IMO, EU)           writes rule,       ▼
                           cites source   Rules engine ──► Decision + reasons + rule versions
                                              ▲                      │
 Shipment facts ── HS code, UN no., parties,  │                      ▼
                   destination, value ────────┘           Broker review queue (sign-off)
```

**Rule store.** Each rule is data, not code:

```jsonc
{
  "id": "scomet.cat6",
  "version": 4,
  "effectiveFrom": "2026-04-01",
  "effectiveTo": null,
  "source": { "authority": "DGFT", "ref": "Notification No. __/2023 (placeholder)", "url": "https://www.dgft.gov.in/…" },
  "when": { "hsPrefix": ["9306", "9301"], "or": { "productTag": "munitions" } },
  "then": { "require": "export_authorisation", "blocks": ["book", "dispatch"], "owner": "exporter" },
  "reviewedBy": "compliance@…", "reviewedOn": "2026-03-20"
}
```

**Engine.** Use a deterministic, open decision engine rather than writing one. Good options: **GoRules ZEN** (decision tables and graphs, embeddable in Node), **Open Policy Agent (Rego)** for policy-style checks, or **json-rules-engine** for simple cases. Requirements: same input always gives the same output; every decision returns the list of rules that fired and their versions; it runs in tests.

**Data the engine needs, and where to get it:**

| Data | Source | Notes |
|---|---|---|
| ITC-HS codes and export policy | DGFT ITC-HS Schedule 2, published as PDF/Excel | Parse each revision into the rule store; diff against the last revision |
| Customs tariff, drawback, RoDTEP rates | CBIC tariff and rate schedules | Rate tables keyed by HS code and effective date |
| SCOMET list | DGFT Appendix 3 | Needs technical parameters per item; collect them in the product master |
| Sanctions lists | UN consolidated list, OFAC SDN, BIS Entity List, EU and UK consolidated lists (all free), or a commercial screening API | Fuzzy name matching with a review queue for possible hits |
| DG rules | IMDG Code (licensed from IMO), carrier DG acceptance lists | Usually via the forwarder's DG desk; start with "flag and route to a human" |
| Sector requirements | APEDA, EIC, FSSAI, CDSCO, Wildlife Crime Control Bureau | Start with a curated table for the pilot's product categories only |

**Human in charge.** Every compliance result shows as *Suggested*, with reasons, until the broker or exporter signs it off. Sign-off is recorded against the rule versions used.

**Test suite.** A set of "golden shipments" (the repo already has `src/autopilot/golden.ts` for the parser) with expected compliance results. Every rule change runs the suite and shows which shipments' outcomes would change before it is published.

### 2.4 Government system access, as it really works

| System | Realistic access path | What to avoid |
|---|---|---|
| **ICEGATE** (shipping bills) | File through the broker's ICEGATE registration and DSC, generating the message format ICEGATE publishes, or partner with broker software that already files (Softlink's CHA module is one). | Scraping or automating the ICEGATE website. Filing under the platform's own name. |
| **GST e-way bill and e-invoice** | Through a licensed GSP's API (several offer this), using the exporter's own GSTIN credentials. | Storing the exporter's GST portal password. |
| **ULIP** (VAHAN, FASTag, etc.) | Register on ULIP, sign its data-use terms, get approved per API. | Calling VAHAN or FASTag sources directly without approval. |
| **DGFT** (IEC, e-BRC, CoO) | DGFT's published APIs where they exist; otherwise the exporter uploads the document. | Scraping. |
| **Port community (PCS1x), ODeX** | Partnership and API agreements. | Same. |

---

## 3. Report generation: what people will ask for on day one

### 3.1 The reports, by who needs them

| Report | Who asks | Format they expect | Data it needs | Prototype today |
|---|---|---|---|---|
| Commercial invoice, packing list | Buyer, customs, bank | PDF, exporter's letterhead, signed | Order lines, HS, weights, Incoterm, bank details | Drafts on screen |
| Shipping bill copy, LEO copy | Exporter, bank, auditor | ICEGATE printout | Filing response from ICEGATE | Simulated |
| LC presentation pack and checklist | Exporter, bank | Bank's covering schedule plus documents | LC terms, every document, dates | LC list on Orders & LCs |
| Export register / GSTR-1 table 6A export data | Exporter's accountant | Excel or GST JSON | Invoice, IRN, SB number and date, port code | Not modelled |
| e-BRC and realisation tracker | Exporter, AD bank | Table by shipping bill | SB, invoice value, receipts, dates | Not modelled |
| RoDTEP and drawback claim working | Broker, exporter | Table by SB and HS | SB, HS, FOB, rates on the SB date | Amount on Filings, synthetic |
| Demurrage and detention reconciliation | Forwarder, exporter | Table per container | Free days, gate events, line tariff | Meter on Money page |
| Freight cost per shipment and lane | Exporter finance | Excel | Quotes, invoices, FX on the invoice date | Partly, synthetic |
| Partner scorecard (on-time, response, claims) | Exporter, forwarder | Dashboard, quarterly PDF | Event timestamps per partner | Synthetic history |
| Carbon (GLEC / ISO 14083) shipment statement | Buyer, EU importer | PDF plus data file | Legs, distances, modes, loads, fuel or default factors | JSON with SHA-256 |
| CBAM data for the EU importer | EU importer | EU template | Installation emissions, precursors | Not modelled; different from freight carbon |
| Audit trail export | Auditor, insurer, court | Signed PDF or JSON with hashes | Every event, who, when, which version | Event log in the browser only |

### 3.2 Why we would struggle without a plan

- **No event history on a server.** Every report above is a view of "what happened, when, by whom". Today that lives only in one browser.
- **Formats are owned by others.** Banks, the GST system and the EU each fix the layout. Each needs its own template, tested against their validator where one exists (the GST offline tool, the EU CBAM XSD).
- **Numbers must be reproducible.** A report run in March for a January shipment must show January's FX rate and January's RoDTEP rate, not today's.
- **Nobody on the team knows every format.** That is normal; it is why the first reports should be chosen with the pilot partner and built with one of their accountants or brokers.

### 3.3 The solution: event store, projections and a report service

```
 Actions in the app ──► Event store (append-only, Postgres)
                            │  ShipmentBooked, DocUploaded, SbFiled, LeoReceived,
                            │  GateIn, PaymentReleased … each with actor, time, hash of previous
                            ▼
                     Projections (read tables, rebuilt from events)
                            │  shipments, documents, money, partner_performance, carbon
                            ▼
 Report service ── template (versioned) + projection + reference data as of a date
                            │
                            ▼
                  PDF / XLSX / JSON, with a provenance footer:
                  "Generated 2026-12-13 10:41 IST from events up to #48213,
                   template invoice-v3, FX table 2026-12-12 (RBI reference rate)"
```

- **Templates** in a typed format: Typst or HTML-to-PDF (headless Chromium) for documents, ExcelJS for spreadsheets, JSON Schema for data exports. Each template has a version and sample output under test.
- **Reference data as of a date.** FX, duty and incentive rates live in tables with `effective_from`. Reports ask "the rate on the shipping bill date", never "the latest".
- **Signatures.** Documents that must be signed go through an Indian e-sign provider (Aadhaar e-Sign or DSC-based) so the signature is legally valid.
- **Delivery.** Scheduled reports by email, or a "reports" tab per seat. Large ones are built in a background job and announced in the bell.
- **Start small.** Phase 1 builds four: commercial invoice/packing list PDF, export register for the accountant, demurrage reconciliation, audit trail. The rest follow pilot demand.

---

## 4. Automated decisions: where a stronger engine is needed

### 4.1 Decisions the product claims to make, and how it makes them today

| Decision | Today | Problem |
|---|---|---|
| Which partners to ask for quotes | Hard filters, then a weighted score with fixed weights | Weights are unvalidated; price and capacity are ignored |
| Which quote to award | The user chooses; Autopilot recommends by score | No total landed cost, no risk of missing a cut-off |
| How many trucks, from whom | Fleets by score, then owner-drivers | No real availability, no driver hours, no cost |
| Which sailing | Sample schedule or Maersk API | No comparison across carriers, no transhipment risk |
| Will we miss the cut-off? ETA? | Seeded random risk plus base values | Looks precise, carries no information |
| Is this document consistent? | Scripted X-Ray | Not a real check |
| Does this shipment need a licence? | Keyword triggers | See section 2 |
| Send without asking? | Never; every gate needs approval | Right for now, but busy users will want safe automation |

### 4.2 Five layers, each with the right tool

Not every decision needs AI. Use the simplest tool that can be explained.

| Layer | Use it for | Tool | Explainability |
|---|---|---|---|
| **1. Rules** | Compliance, eligibility, hard constraints ("no ODC trailer, no ODC load") | Rules engine of section 2.3 | Rules that fired, with versions |
| **2. Optimisation** | Choosing partners, trucks, sailings and splits at lowest cost under constraints | Google **OR-Tools** (CP-SAT, routing) | Objective value, binding constraints, the runner-up and its cost |
| **3. Prediction** | ETA, cut-off miss risk, port dwell, quote acceptance | Gradient-boosted models (LightGBM / XGBoost) trained on our own events plus AIS and port data | Top factors per prediction; calibrated probabilities with error bands |
| **4. Language** | Reading emails, briefs, PDFs; drafting messages | Claude with structured outputs, validated against a schema | Source snippet for every extracted field, confidence, "read by" badge |
| **5. Policy** | What may happen without a human | Per-organisation autonomy settings | Logged with the policy version |

**Prediction needs data first.** Until the platform has months of real events, show ranges and say "too little history" rather than a falsely precise number. Data to collect from day one: every event timestamp, quoted vs actual times and costs, cut-off outcomes. External feeds worth paying for later: AIS vessel positions (Spire, Kpler/MarineTraffic), carrier DCSA Track & Trace, FASTag toll reads via ULIP, port congestion indices.

**Matching should learn its weights.** Record every award and outcome. After a few hundred shipments, fit the weights (or a ranking model) to what actually delivered on time and on budget, and show each partner's score with its parts.

### 4.3 Autonomy levels, so automation is earned

| Level | What the system may do | Example | Who can turn it on |
|---|---|---|---|
| **L0 Suggest** | Recommend only | "Ask these three forwarders" | Default |
| **L1 Draft** | Prepare messages and documents | Draft the RFQ and the shipping bill | Any seat |
| **L2 Send within policy** | Send to approved partners, under limits | Auto-send RFQs to the panel for lanes under ₹2 L | Organisation admin |
| **L3 Commit within limits** | Book or award inside a contract | Award the lowest compliant quote on a contracted lane | Organisation admin plus finance |
| **Never automated** | Customs filing signature, licence decisions, releasing money, anything flagged by screening | | — |

Every automated action goes to a **decision ledger**: input facts, model or rule versions, alternatives considered, outcome, and a one-click undo where the action allows it. Weekly review shows overrides; a rising override rate means the automation is wrong.

### 4.4 Guarding against bad automation

- **Backtest before switching on.** Replay last quarter's shipments through a new rule or model and compare with what actually happened.
- **Shadow mode.** Run the new engine beside the old for two weeks; show its suggestion without acting.
- **Drift alerts.** If the ETA model's error grows, drop back to L0 automatically.
- **LLM boundaries.** Claude reads and drafts. It never decides compliance, never sees credentials, and every field it extracts is validated against a schema and shown to a person before it changes a filing.

---

## 5. Platform pieces under all three

| Piece | Realistic choice | Notes |
|---|---|---|
| Backend and database | Node (TypeScript) API, PostgreSQL with append-only event tables, Redis for queues | Keeps one language across the stack; Postgres row-level security for tenants |
| Real-time sync | WebSockets or server-sent events from the event stream | Replaces the localStorage "shared record" |
| Identity and access | OIDC provider (Keycloak, Auth0 or Cognito); organisations, roles per seat, invite links | Drivers keep magic links, scoped to one trip and expiring |
| Documents | Object storage (S3-compatible, India region), virus scan, SHA-256 on upload, signed URLs | The current SHA-256 chain of custody carries over |
| Integration layer | One adapter per partner type, with retries, idempotency keys, a dead-letter queue and per-partner health on the Connections page | The current connector labels (live, file import, simulated) become real health states |
| Notifications | WhatsApp Business Platform (approved templates), SMS via a DLT-registered sender (TRAI rules), email | Drivers and small partners first |
| Money | An RBI-authorised payment aggregator or a bank escrow product; the platform never holds funds | "Escrow on proof" becomes instructions to the regulated partner |
| Security | Secrets in a vault, encryption at rest and in transit, audit logs, regular pen tests; work towards ISO 27001 | Enterprise partners will ask for it |
| Data protection | DPDP Act 2023: notices, consent records, purpose limits, retention schedule, breach process, data processing agreements with partners | Driver location and photos are personal data |
| Hosting | An Indian cloud region | Many partners will ask for data in India |
| Observability | OpenTelemetry traces, error tracking, uptime checks per connector | A silent integration failure is the worst failure |
| Languages | Hindi and Marathi for driver and transporter screens first | Already on the roadmap |
| Offline | Driver screen works offline and syncs later | Highways and port gates have poor signal |

---

## 6. Order of work

Sized roughly as S (days), M (a few weeks), L (a month or more for a small team). Each phase is useful on its own.

| Phase | Build | Size | Unlocks |
|---|---|---|---|
| **1. Real record** | Backend, Postgres event store, auth with organisations and roles, document storage, real-time sync | L | A pilot with real users on more than one device |
| **2. Compliance base** | Rule store with versions and sources; engine; broker sign-off; sanctions screening; HS-driven export policy check | L | Trustworthy compliance status |
| **3. First real connectors** | GSP for e-way bill and e-invoice; Tally two-way; one carrier's DCSA API; WhatsApp notices | M each | Less re-typing; drivers reached where they are |
| **4. Reports v1** | Invoice and packing list PDF, export register, demurrage reconciliation, audit trail | M | Accountants and auditors can use the platform |
| **5. Decisions v1** | OR-Tools partner and sailing selection with price and capacity; decision ledger; L1 and L2 autonomy | M | Measurable savings |
| **6. Money** | Payment partner integration for pay-on-proof | L, plus partner onboarding | The escrow story becomes real |
| **7. Prediction** | ETA and cut-off risk models once there is enough history | M, after 3–6 months of data | Honest early warnings |

---

## 7. Questions to settle with the pilot partners

1. **Softlink Global:** can One Shipment's shared record sit beside Logi-Sys, reading jobs and writing milestones, so forwarders and brokers keep their filing software? (See [strategy/SOFTLINK-GLOBAL.md](strategy/SOFTLINK-GLOBAL.md).)
2. **MSSIDC:** which MSME clusters and product categories come first? That decides which sector rules and certificates to build first. (See [strategy/MSSIDC.md](strategy/MSSIDC.md).)
3. Which bank or payment partner will hold pay-on-proof funds?
4. Which GSP and which sanctions data source?
5. Who on the pilot side reviews compliance rules before they go live?

---

*Related: [ROADMAP.md](ROADMAP.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [autopilot.md](autopilot.md) · [strategy/INTEGRATION-BLUEPRINT.md](strategy/INTEGRATION-BLUEPRINT.md) · [strategy/PILOT-PLAN.md](strategy/PILOT-PLAN.md)*
