# Softlink Global

> Facts here are cited in [SOURCES.md](SOURCES.md). Lines marked **Assumption** are our reading and must be checked with Softlink.

## 1. Who they are

| | |
| --- | --- |
| **Company** | Softlink Global, Mumbai. Logistics software vendor founded in 1992. |
| **Core platform** | **Logi-Sys**, a cloud ERP for logistics businesses: freight forwarding, inland transport, warehousing, sales and accounting. |
| **Reach** | Reported as 4,500+ logistics and freight companies in 45+ countries. |
| **Modules and partnerships in the public record** | **LogiTrack**, a branded customer portal for forwarders inside Logi-Sys. **LogiBRIDGE**, for interactions with ports, banks and customs, including automated e-invoicing. Integration with **Bharat Connect for Business**, for B2B invoicing and payment reconciliation. Partnership with **ODeX**, for one-click eVGM and Form 13 filing. Partnership with **CargoAi**, for airline connectivity. |
| **Other products listed in directories** | Logi-Sys Pro, Live Impex, Visual Impex. |
| **Talent and ecosystem** | Organiser of **LogiTHON**, with IIT Bombay (IEOR) and AllMasters. The 2025 edition was a 24-hour, AI-focused hackathon with 1,000+ registrations from 200+ colleges. The first edition ran with engineering colleges in Maharashtra. |

### What this tells us about how Softlink thinks

1. **It sells to the service provider, not to the shipper.** Its paying customer is the forwarder, customs broker, NVOCC, transporter or warehouse.
2. **It grows by connecting outward.** ODeX, Bharat Connect, CargoAi and LogiBRIDGE are all bridges from Logi-Sys to systems its customers must deal with. One Shipment is another bridge: to the customer's own customers and partners.
3. **It invests in the next generation of logistics builders.** LogiTHON is a hiring and ideas funnel. A team that can show a working integration plan is speaking its language.

## 2. Where One Shipment fits: between companies, not inside one

Logi-Sys is a **system of record inside one company**: the forwarder's jobs, rates, invoices and accounts. One Shipment is a **system of engagement between companies**: the exporter, forwarder, broker, transporter and driver acting on one record.

```mermaid
flowchart TB
  subgraph Inside["Inside the forwarder: Logi-Sys"]
    J[Jobs and bookings] --> A[Accounting and e-invoicing]
    J --> T[LogiTrack: the forwarder's customers see status]
    J --> B[LogiBRIDGE: ports, banks, customs]
  end
  subgraph Between["Between the companies: One Shipment"]
    R(("Shared record"))
    EX[Exporter MSME] --- R
    CHA[Customs broker<br/>may not use Logi-Sys] --- R
    TR[Transporter<br/>may not use Logi-Sys] --- R
    DR[Driver: a link] --- R
  end
  J <-->|job, milestones, documents| R
```

| Question | LogiTrack (today, per public material) | One Shipment |
| --- | --- | --- |
| Who acts? | The forwarder; its customer mostly watches | Every party acts, and each action is proof |
| Who is on it? | One forwarder and its customers | Every company on the shipment, whatever software they use |
| What is checked? | Statuses the forwarder records | Documents reconciled against each other before filing (X-Ray) |
| How is money tied in? | Invoicing and payments, through Bharat Connect | Each party's fee is released when its proof lands |

**Assumption:** LogiTrack's depth (whether customers can upload, approve or message) is inferred from public descriptions. Confirm in a demo with Softlink.

### Mapping One Shipment to Logi-Sys concepts

| One Shipment today | Code | Likely Logi-Sys counterpart (**to confirm**) |
| --- | --- | --- |
| Forwarder workbench: sailings, TEU allocation, bookings, SI, VGM, B/L | `src/data/books.ts`, `WorkPage.tsx` ForwarderWork | Sea export job, booking, carrier allocation, HBL/MBL |
| Broker workbench: shipping bills, queries, examination, LEO | BrokerWork | Customs module, or the broker's own software |
| Transporter workbench: trucks, documents, FASTag, e-Way bills, trips | TransporterWork | Inland transport module |
| VGM filing | `useWork.fileVgm` → `useShipment.submitVgm` | ODeX eVGM through Logi-Sys |
| e-Invoice and payment | Money page, escrow | LogiBRIDGE e-invoicing, Bharat Connect for Business |
| Customer visibility | Exporter route panel and Orders & LCs | LogiTrack |

The forwarder workbench is deliberately shaped like a Logi-Sys user's day, so a forwarder recognises it. The aim is not to replace their screen; it is to show **what the other parties see and do** when that forwarder's job is shared.

## 3. Three ways to work together

| Model | What it is | Softlink effort | Our effort | Speed | Fit |
| --- | --- | --- | --- | --- | --- |
| **A. Connector** | One Shipment syncs with Logi-Sys through an API or scheduled file exchange. A forwarder ticks "share this job", and the job and its milestones appear on One Shipment. | Low: credentials, a sandbox, a field list | Medium | Fastest: weeks | Best first step |
| **B. Embedded module** | One Shipment's collaboration screens (shared record, X-Ray, driver link, pay on proof) appear inside Logi-Sys or LogiTrack as a Softlink-branded add-on. | Medium: embedding, single sign-on, billing | High | Months | Strong if A proves demand |
| **C. Component licence** | Softlink licenses specific parts: Document X-Ray, the driver magic link, the proof-to-payment engine. | Their build | Low after the hand-over | Depends on Softlink | If Softlink prefers to own the experience |

```mermaid
flowchart LR
  A["A. Connector<br/>weeks 1–12<br/>prove invited-seat demand"] -->|"conversion and retention data"| B["B. Embedded module<br/>Logi-Sys add-on"]
  A -->|"if Softlink wants to own the UI"| C["C. Component licence<br/>X-Ray · driver link · proof engine"]
```

**Recommendation:** start with **A** inside the [pilot](PILOT-PLAN.md), with the decision between B and C written in as a pilot exit criterion.

## 4. Why Softlink would say yes

### 4.1 The commercial case, in Softlink's terms

1. **Every invited seat is a lead.** When a Logi-Sys forwarder shares a job, the exporter, broker and transporter it invites get a seat for free. Many of them run on spreadsheets or another vendor. Softlink sees them working, with their consent, and can offer Logi-Sys to the ones who outgrow a free seat. This is a distribution channel Softlink does not have today.
2. **Retention through the network.** A forwarder whose customers and partners work with it on a shared record is less likely to move to another ERP. Switching software would mean moving its partners too.
3. **A reason for exporters to ask for Logi-Sys forwarders.** Through MSSIDC, MSMEs arrive on One Shipment wanting partners who are already connected. Connected forwarders appear first in the partner directory (`src/data/providers.ts` shows the shape), which gives Softlink customers more business.
4. **An AI story that is already working.** Document X-Ray (`src/components/xray/`) and the Autopilot (`src/autopilot/`) are working AI features grounded in real documents. Softlink can use them without a research programme.
5. **Ecosystem consistency.** The same bridge pattern as ODeX, Bharat Connect and CargoAi, applied to the shipper side.

### 4.2 Pricing options to put on the table

| Option | Who pays | How | When it suits |
| --- | --- | --- | --- |
| Per shared job | The forwarder, through Logi-Sys billing | A small fee for each job shared to One Shipment; invited seats are free | Model A or B, usage-led |
| Add-on subscription | The forwarder | A Logi-Sys add-on tier with a cap on shared jobs | Model B |
| Revenue share | Softlink pays us a share of the add-on | Softlink owns pricing and the customer | Model B |
| Licence fee | Softlink | Annual fee per component | Model C |
| Sponsored seats | MSSIDC or the state programme | Exporter seats for the cohort | See [MSSIDC.md](MSSIDC.md) |

**We do not take a cut of freight.** One Shipment stays a bridge, not a broker. That is what lets competing forwarders and brokers sit at the same table, and it should not move in any deal.

## 5. Risks and how to handle them

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| **Neutrality** | A platform owned by one vendor can scare off parties on rival software. TradeLens (Maersk and IBM, 2018–2023) closed for lack of industry-wide participation. | Open event schema (DCSA-aligned where it applies). Any forwarder can join, Logi-Sys or not. Data export for every party. Written neutrality rules in the pilot charter. |
| **Channel conflict** | Softlink may worry that we approach its customers directly. | In the pilot, Logi-Sys forwarders are onboarded only through Softlink. Leads from invited seats are shared under an agreed rule. |
| **Data ownership** | Forwarders guard their customer lists and rates. | The forwarder decides what is shared, job by job. Rates are never shared by default. Consent is recorded on the shipment. |
| **API availability** | Public material does not document an open Logi-Sys API. | Model A has a file fallback: scheduled CSV or XML exports, using the import mapper we already have (`src/components/panel/ErpImport.tsx`). |
| **Our scale** | We are a student team with a prototype. | A clear pilot scope, a production backend plan ([roadmap](../ROADMAP.md)), and the option of Model C if Softlink wants to own the build. |

## 6. How to work with Softlink efficiently

- **One named owner on each side**, plus one engineer each for the connector.
- **A sandbox first.** Test Logi-Sys tenant credentials and three anonymised sample jobs (one sea export FCL, one LCL, one with a customs query) before any build.
- **Contract before code.** Agree the field list in [INTEGRATION-BLUEPRINT.md §4](INTEGRATION-BLUEPRINT.md#4-field-mapping-shared-job) on paper, then build.
- **A weekly 30-minute demo** of working software only, no slides after week 2.
- **A shared issue tracker** with three labels: `mapping`, `blocker`, `pilot-feedback`.
- **Joint use of LogiTHON.** Present this plan to the jury and Softlink's product team together, and offer to continue it as an internship or pilot project.

## 7. Questions to ask Softlink in the first meeting

1. Does Logi-Sys expose an API (REST, webhooks) to customers or partners? If not, what export formats and schedules exist?
2. How does a Logi-Sys job represent milestones, documents and parties? Can we see a sample record?
3. What can a LogiTrack user do today: view, download, upload, approve, message?
4. How do ODeX and Bharat Connect integrate technically? Same pattern for us?
5. How many Logi-Sys customers in Maharashtra handle MSME exports from Pune, Chhatrapati Sambhajinagar, Nashik and Kolhapur?
6. Who would own a pilot inside Softlink: product, partnerships or the LogiTHON team?
7. What would make this a "no" for Softlink?

## 8. What exists today and what a Softlink pilot needs

| Capability | Today (in this repo) | Needed for a pilot |
| --- | --- | --- |
| Forwarder workbench | Built with synthetic data (`books.ts`, `work.ts`) | Fed from Logi-Sys jobs |
| Connectors page | Tally, SAP B1, Zoho, Odoo, DCSA T&T, CSV; Logi-Sys listed as *proposed* | A working Logi-Sys connector, or a file feed |
| Event log | In-browser feed | A server-side, append-only event store |
| Identity | Seat picker | Real accounts, organisations, invites, SSO for Logi-Sys users |
| Sync between devices | Not built (state lives in the browser) | Backend behind the `CollabTransport` seam |
| Audit and consent | Access log for shared files | Consent per shared job, audit export |
