# Integration blueprint

The technical design for connecting One Shipment to **Logi-Sys** (Softlink) and to **MSSIDC programme reporting**. This is a design to agree, not a description of something built. Field names on the Logi-Sys side are **placeholders** until Softlink shares its data model.

## 1. Principles

1. **Events, not screens.** Systems exchange facts that happened ("LEO granted at 14:05"), not copies of each other's pages.
2. **The owner of a fact writes it.** The forwarder's system writes booking facts; the broker writes customs facts; the driver's photo writes gate-in. One Shipment records who wrote each one.
3. **Proof travels with the fact.** Each milestone event can carry evidence: a document hash, a photo hash, an ICEGATE reference.
4. **Consent is per shipment.** Nothing leaves a party's system unless that party shared the job.
5. **Degrade to files.** If an API is not available, the same contract runs over scheduled CSV, XML or JSON files.
6. **Standards where they exist.** DCSA for carrier track-and-trace and e-BL vocabulary; UN/LOCODE for places; ISO 6346 for containers; HS codes for goods.

## 2. Target architecture

Today the app runs in the browser, with state in localStorage behind the `CollabTransport` seam (`src/store/collab.ts`). A pilot needs a server.

```mermaid
flowchart TB
  subgraph Clients
    W[Web app: seats and workbenches]
    D[Driver link: mobile web]
    P[Programme seat: MSSIDC]
  end
  subgraph Core["One Shipment backend"]
    API[API gateway<br/>auth · rate limits · audit]
    ES[(Event store<br/>append-only, per shipment)]
    PJ[Projections<br/>route panel · workbenches · dashboards]
    DOC[(Document store<br/>hashed, versioned)]
    XR[X-Ray service]
    CON[Consent service]
    NOT[Notifications]
  end
  subgraph Connectors
    LSC[Logi-Sys connector<br/>API or file]
    ERP[Tally · SAP B1 · Zoho · Odoo]
    DCSA[Carrier T&T · DCSA]
    GOV[ULIP · e-Way bill · ICEGATE status<br/>through authorised providers]
  end
  subgraph Out
    RPT[MSSIDC outcome export<br/>aggregated, consented]
  end
  W & D & P --> API
  API --> ES --> PJ --> API
  API --> DOC --> XR --> ES
  API --> CON
  ES --> NOT
  LSC <--> API
  ERP --> API
  DCSA --> API
  GOV --> API
  PJ --> RPT
```

| Component | Today in this repo | Pilot build |
| --- | --- | --- |
| Event log | `feed` in `store/shipment.ts`, notices in `store/collab.ts` | Postgres append-only `events` table, one stream per shipment |
| Projections | Pure functions in `lib/schedule.ts`, `store/work.ts` hooks | The same functions, run on the server over the event stream |
| Documents | SHA-256 in the browser (`SharedDocs`, `xray/`) | Object storage plus hash; X-Ray on the server |
| Identity | Seat picker | Organisations, users, invites; OIDC; SSO for Logi-Sys users in Model B |
| Connectors | Simulated (`Connector` list in `store/collab.ts`) | Workers per connector with retries and a dead-letter queue |

Because the schedule engine is already pure, it moves to the server unchanged. That is the main reason it was built that way.

## 3. The event envelope

Every fact, from any source, uses one envelope.

```json
{
  "id": "evt_01JF7Q3M2Z",
  "shipmentId": "SHP-2611-0482",
  "type": "customs.leo_granted",
  "occurredAt": "2026-11-26T14:05:00+05:30",
  "recordedAt": "2026-11-26T14:05:09+05:30",
  "actor": { "org": "org_nhava_clearing", "seat": "broker", "user": "usr_priya" },
  "source": { "system": "logisys", "ref": "JOB/SE/26/04821", "connector": "logisys-v1" },
  "payload": { "shippingBillNo": "4471823", "port": "INNSA1" },
  "evidence": [{ "kind": "icegate_ack", "sha256": "9f2c…", "docId": "doc_88" }],
  "consent": { "sharedBy": "org_arabian_gateway", "scope": "shipment" }
}
```

### Event types for the pilot

| Type | Written by | Drives today (code) |
| --- | --- | --- |
| `booking.requested`, `booking.confirmed`, `booking.rolled` | Forwarder / Logi-Sys | `useWork.confirmBooking`, `rollBooking` |
| `si.received` | Forwarder | `useWork.receiveSi` |
| `vgm.filed` | Forwarder / ODeX through Logi-Sys | `useWork.fileVgm` → `useShipment.submitVgm` |
| `trip.assigned`, `ewb.generated`, `trip.dispatched` | Transporter | `assignTruck`, `generateEwb`, `dispatchTrip` |
| `gate.in` | Driver photo or terminal | `confirmTripGateIn` → `confirmGateIn` |
| `docs.reconciled`, `docs.mismatch` | X-Ray | `resolveDocs`, `docsVerified` |
| `customs.filed`, `customs.query`, `customs.leo_granted` | Broker | `fileShippingBill`, `replyQuery`, `grantLeo` → `clearCustoms` |
| `vessel.loaded`, `vessel.departed` | Carrier T&T (DCSA) | `actuals.loaded` |
| `bl.issued` | Forwarder / carrier | `issueBl` → `issueEbl` |
| `lc.presented`, `payment.realised` | Exporter / bank | `presentLc` |
| `escrow.released` | One Shipment, on a proof event | `escrowStatus` in `lib/schedule.ts` |

## 4. Field mapping: shared job

The left column is One Shipment's model (`src/data/books.ts`, `src/data/shipment.ts`). The right column is a **placeholder** for Logi-Sys, to be replaced after discovery.

| One Shipment | Type | Logi-Sys (placeholder) | Notes |
| --- | --- | --- | --- |
| `booking.id` | string | Job number | Keep both; never rewrite the source ID |
| `booking.client` | string | Shipper / customer | Matched to an organisation by GSTIN or IEC |
| `booking.equipment` | `1 × 40' HC` | Container type and count | ISO size-type codes |
| `booking.teu` | number | Derived | |
| `sailing.vessel`, `voyage` | string | Vessel and voyage | |
| `sailing.pol`, `pod` | UN/LOCODE | Port of loading, discharge | INNSA, NLRTM, … |
| `sailing.siCutoffH`, `cargoCutoffH`, `etdH` | time | Cut-offs and ETD | Absolute ISO times on the wire |
| `booking.stage` | enum | Job status | Mapped through a table, never by string matching |
| `filing.sbNo` | string | Shipping bill number | From the broker's system or ICEGATE ack |
| `filing.hs`, `fobInr` | string, number | HS code, FOB value | Checked by X-Ray against the invoice |
| `trip.ewb` | string | e-Way bill number | |
| `trip.vehicle` | string | Vehicle number | |
| `lc.id`, `amountUsd`, `docs[]` | | Not in a forwarder's ERP | Exporter-side data |

### Stage mapping

| One Shipment `BOOKING_STAGES` | Event that moves it | Logi-Sys status (placeholder) |
| --- | --- | --- |
| `requested` | `booking.requested` | Enquiry / booking request |
| `confirmed` | `booking.confirmed` | Booking confirmed |
| `si_received` | `si.received` | SI received |
| `vgm_filed` | `vgm.filed` | VGM submitted |
| `on_board` | `vessel.loaded` | Shipped on board |
| `bl_issued` | `bl.issued` | B/L released |

## 5. Connector modes for Logi-Sys

| Mode | How | When |
| --- | --- | --- |
| **Webhook + REST** | Logi-Sys pushes job events to `POST /connectors/logisys/events`; One Shipment pushes proof back to a Logi-Sys endpoint | If Logi-Sys exposes an API |
| **Polling** | One Shipment polls changed jobs every few minutes with a cursor | If there is a read API but no webhooks |
| **File exchange** | Scheduled export to SFTP or object storage; mapped with the existing import mapper (`ErpImport.tsx`) | If there is no API: the fallback that always works |
| **Embedded (Model B)** | One Shipment screens inside Logi-Sys through an iframe or web components, with SSO and a signed context token | After the pilot |

```mermaid
sequenceDiagram
  autonumber
  participant LS as Logi-Sys
  participant C as Logi-Sys connector
  participant ES as Event store
  participant UI as Seats
  LS->>C: Job JOB/SE/26/04821 shared (webhook or file)
  C->>C: Validate, map fields, dedupe by source ref
  C->>ES: booking.confirmed (source: logisys)
  ES-->>UI: Forwarder and exporter lamps update
  UI->>ES: gate.in (driver photo, sha256)
  ES->>C: Proof event for a Logi-Sys job
  C->>LS: Update job status + attach evidence link
```

**Rules:** idempotent writes keyed on `source.ref + type`; at-least-once delivery; a dead-letter queue with replay; one connector version per tenant; every mapping change versioned.

## 6. Programme reporting for MSSIDC

MSSIDC never reads raw shipments. It reads an **outcome projection**, built only from MSMEs who consented.

| Metric | Built from | Granularity |
| --- | --- | --- |
| MSMEs onboarded | Cohort tag at sign-up | Programme, district, sector |
| Orders converted to shipments | `booking.confirmed` after a cohort tag | Count, value band |
| Shipments with LEO | `customs.leo_granted` | Count |
| First shipments completed | First `vessel.loaded` per MSME | Count |
| Days from order to LEO | Difference between events | Median, p75 |
| Document rework | `docs.mismatch` before `customs.filed` | Rate |
| Payment realised | `payment.realised` | Count, value band |

```json
{
  "programme": "RAMP-RBSM-2026-PUNE",
  "period": "2026-12",
  "district": "Pune",
  "msmesOnboarded": 24,
  "firstShipmentsCompleted": 9,
  "medianDaysOrderToLeo": 11,
  "docReworkRate": 0.17,
  "exportValueBandUsd": { "lt25k": 4, "25k_100k": 4, "gt100k": 1 }
}
```

- Cells with fewer than 5 MSMEs are suppressed, so no single firm can be identified.
- Values are reported in bands, not exact amounts, unless an MSME opts in.
- The export is a signed file or a read-only API for MSSIDC; there is no write access.

## 7. Identity, consent and security

| Topic | Design |
| --- | --- |
| Organisations | Verified by GSTIN and IEC; brokers by CHA licence; MSMEs by Udyam number for sponsored seats |
| Users and seats | A user belongs to an organisation and takes a seat on a shipment. `SEAT_VIEWS` in `src/lib/routes.ts` already defines what each seat can open; the server enforces the same rules |
| Consent | Per shipment and per field group (documents, money, partners); revocable; logged as events |
| Secrets | Connector credentials in a secrets manager; never in the browser. The existing rule that keeps the Anthropic SDK out of `src/` extends to all connector SDKs |
| Audit | Every read of a document and every outbound sync is logged and exportable by the owning organisation |
| Data residency | Hosted in India for Indian parties (**to confirm** each party's requirement) |
| Data protection | Designed against India's Digital Personal Data Protection Act, 2023: purpose limitation, consent, the right to erasure for personal data |

## 8. Build order

| Step | Deliverable | Depends on |
| --- | --- | --- |
| 1 | Backend: event store, projections, auth, `CollabTransport` implementation | — |
| 2 | Logi-Sys **file** connector with the mapping table | Sample exports from Softlink |
| 3 | Proof back to Logi-Sys (status and evidence link) | Softlink write path |
| 4 | Programme seat, consent, outcome projection, Marathi strings | MSSIDC indicators |
| 5 | Webhook or API connector replacing files | Softlink API |
| 6 | Embedded module and SSO (Model B) | Pilot decision |
