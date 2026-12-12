# Go-to-market and partner strategy

How One Shipment becomes useful to, sold to, and built with two specific organisations:

- **[Softlink Global](SOFTLINK-GLOBAL.md):** the Mumbai logistics software company behind the Logi-Sys platform and the organiser of LogiTHON.
- **[MSSIDC](MSSIDC.md):** the Maharashtra Small Scale Industries Development Corporation, the state's nodal agency for the World Bank-supported RAMP MSME programme.

They sit at opposite ends of the same problem. MSSIDC makes MSMEs export-ready, while Softlink's software runs the forwarders and brokers who move those exports. What is missing between them is the **shared table where an MSME's first export actually gets executed**. That table is One Shipment.

> **Status of this folder.** This is a plan written by the team. Nothing here is agreed with either organisation. Facts about them are cited in [SOURCES.md](SOURCES.md). Anything we inferred is labelled as an assumption to test, and the questions to ask are listed in each file.

## The documents

| File | Read it for | Primary reader |
| --- | --- | --- |
| [SOFTLINK-GLOBAL.md](SOFTLINK-GLOBAL.md) | Who Softlink is, where One Shipment fits next to Logi-Sys, three partnership models, the commercial case, risks | Softlink product and leadership |
| [MSSIDC.md](MSSIDC.md) | What MSSIDC does, the gap between "export-ready" and "exported", a cohort programme, outcome reporting for RAMP | MSSIDC officers, RAMP programme team |
| [JOINT-PLAY.md](JOINT-PLAY.md) | How the three fit together: demand from MSSIDC, supply on Logi-Sys, One Shipment as the neutral table | Both, in a joint meeting |
| [INTEGRATION-BLUEPRINT.md](INTEGRATION-BLUEPRINT.md) | Event model, connector contracts, field mapping, identity, consent, security, sequence diagrams | Engineers on all sides |
| [PITCH-PLAYBOOK.md](PITCH-PLAYBOOK.md) | One-line pitches, 5- and 20-minute demo paths per audience, objections and answers, the first-meeting agenda | Whoever is in the room |
| [PILOT-PLAN.md](PILOT-PLAN.md) | A 90-day three-party pilot: scope, cohort, milestones, KPIs, governance, working rhythm, exit criteria | Pilot owners |
| [SOURCES.md](SOURCES.md) | Every external fact with its source, and the list of assumptions still to verify | Anyone checking a claim |

## The idea on one page

```mermaid
flowchart LR
  subgraph Demand["Demand: MSSIDC"]
    RAMP["RAMP programme<br/>export workshops<br/>Reverse Buyer-Seller Meets<br/>Business Accelerator (IIMs)"]
    MSME["Export-ready MSMEs<br/>Udyam-registered, Maharashtra"]
    RAMP --> MSME
  end
  subgraph Table["One Shipment: the neutral table"]
    REC(("One shared<br/>shipment record"))
    XR["Document X-Ray"]
    ESC["Pay-on-proof escrow"]
    DRV["Driver link"]
    REC --- XR
    REC --- ESC
    REC --- DRV
  end
  subgraph Supply["Supply: Softlink network"]
    LS["Logi-Sys<br/>forwarders · brokers · transporters"]
    LB["LogiBRIDGE · LogiTrack<br/>ports, banks, customs"]
    LS --- LB
  end
  MSME -- "first order → first shipment" --> REC
  REC <-- "jobs, milestones, documents" --> LS
  REC -- "anonymised outcomes" --> RAMP
```

| | MSSIDC gets | Softlink gets | The MSME gets |
| --- | --- | --- | --- |
| **Value** | Proof that RAMP support turns into shipped exports, not just meetings | Every counterparty its customers invite becomes a warm Logi-Sys lead, and a collaboration layer it does not have to build | A first export that does not die in paperwork, with partners it can see and payments tied to proof |
| **Cost to them** | Sponsor or endorse cohort seats; share programme lists with consent | Sandbox access, an API or file contract, a product owner's time | Nothing for invited seats; the exporter seat is sponsored in the pilot |
| **Measure** | Meetings → orders → shipments → realised export value, per district | Invited seats converted, Logi-Sys jobs touched, retention of pilot forwarders | Days from order to LEO, document rework, days to payment |

## How to keep this folder current

1. **New facts go into [SOURCES.md](SOURCES.md) first**, with a link and the date checked. The strategy files cite it.
2. **When an assumption is confirmed or disproved**, move it from the assumptions table in SOURCES.md to the verified table, and update the file that relied on it.
3. **When product scope changes**, update the "what exists today" tables in SOFTLINK-GLOBAL.md and MSSIDC.md, and the [roadmap](../ROADMAP.md).
4. **Log every change** in [CHANGELOG.md](../../CHANGELOG.md) under the date.
