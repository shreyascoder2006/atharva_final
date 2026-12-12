# The joint play: MSSIDC × Softlink × One Shipment

Each party has half of something. Together they make a working export loop for Maharashtra MSMEs.

| | Has | Lacks |
| --- | --- | --- |
| **MSSIDC** | MSMEs made export-ready, buyer meetings, a state mandate, programme funding | A way to see and support what happens after the meeting |
| **Softlink** | Software running forwarders, brokers and transporters; bridges to ports, banks and customs | Reach to the exporters its customers serve, and a collaboration layer between companies |
| **One Shipment** | The shared record, Document X-Ray, pay-on-proof, the driver link, seat workbenches | Real users, real partners, a production backend |

## The flywheel

```mermaid
flowchart LR
  M["MSSIDC brings<br/>export-ready MSMEs"] --> S["MSMEs ship on<br/>One Shipment"]
  S --> P["They need forwarders,<br/>brokers, transporters"]
  P --> L["Logi-Sys partners are<br/>connected and appear first"]
  L --> V["Shipments go through<br/>with fewer failures"]
  V --> O["Outcome data for RAMP<br/>and leads for Softlink"]
  O --> M
  O --> L
```

1. **MSSIDC** nominates a cohort after a Reverse Buyer-Seller Meet or accelerator.
2. **One Shipment** gives each MSME a sponsored exporter seat and an export-readiness checklist.
3. When the MSME needs partners, **Logi-Sys-connected forwarders and brokers** appear first in the directory, because their jobs sync and their milestones are proven automatically.
4. Partners who are **not** on Logi-Sys join through free invited seats. That keeps the table neutral, and with consent, Softlink can see the counterparties its customers work with.
5. Every shipment produces **proof events** (LEO, on board, payment), which become MSSIDC's outcome data and the pilot's KPIs.

## Who does what

```mermaid
sequenceDiagram
  autonumber
  participant MS as MSSIDC
  participant EX as MSME exporter
  participant OS as One Shipment
  participant FW as Forwarder on Logi-Sys
  participant SL as Softlink
  MS->>OS: Nominate cohort (consented list)
  OS->>EX: Sponsored seat, readiness checklist
  EX->>OS: Buyer order → service request
  OS->>FW: RFQ to connected forwarders
  FW->>OS: Quote; awarded
  FW-->>OS: Logi-Sys job shared (connector)
  OS->>EX: X-Ray checks documents before filing
  FW-->>OS: Milestones: booking, VGM, on board, B/L
  OS->>EX: Each partner paid on proof
  OS->>MS: Anonymised outcome: order → LEO → on board → paid
  OS->>SL: Consented invited-seat signals (pilot rule)
```

## Who gets what, and the guardrails

| Party | Gets | Guardrail |
| --- | --- | --- |
| MSME | Help on the first export; free seat; documents checked | Owns its data; can export it and leave |
| MSSIDC | Outcome evidence for RAMP; a lever on the step after buyer meetings | Sees aggregates by default; named views only with consent |
| Softlink | Distribution to exporters and non-customer partners; a collaboration layer for Logi-Sys | No preferential treatment beyond "connected and proven"; non-Logi-Sys partners are welcome |
| One Shipment | Real users, real integration, a path to revenue | Takes no cut of freight; stays neutral |

## What each party commits to in a pilot

| MSSIDC | Softlink | One Shipment team |
| --- | --- | --- |
| A named officer; a cohort of 20–30 MSMEs with consent; one review per month | A named owner; sandbox access; 3–5 Logi-Sys forwarders willing to pilot; one engineer for mapping | The backend, the connector, MSSIDC features (programme seat, consent, dashboard, Marathi); weekly demos; an honest outcome report |

Details are in [PILOT-PLAN.md](PILOT-PLAN.md).

## The meeting that starts it

A 45-minute joint session, ideally at the LogiTHON finale or soon after:

| Minutes | Item | Led by |
| --- | --- | --- |
| 0–5 | The gap: export-ready is not exported | One Shipment |
| 5–20 | Live demo: an MSME first export across five seats | One Shipment |
| 20–30 | What each party gets and gives (this page) | One Shipment |
| 30–40 | Open questions to each party ([Softlink](SOFTLINK-GLOBAL.md#7-questions-to-ask-softlink-in-the-first-meeting), [MSSIDC](MSSIDC.md#6-questions-to-ask-mssidc)) | All |
| 40–45 | Agree owners and the next date | All |
