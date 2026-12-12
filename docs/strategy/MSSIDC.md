# MSSIDC: Maharashtra Small Scale Industries Development Corporation

> Facts here are cited in [SOURCES.md](SOURCES.md). Figures on RAMP come from 2026 press reports quoting MSSIDC. Lines marked **Assumption** must be checked with MSSIDC.

## 1. Who they are

| | |
| --- | --- |
| **Organisation** | Maharashtra Small Scale Industries Development Corporation Ltd., a Government of Maharashtra undertaking, established 19 October 1962. |
| **Original mandate** | To aid, counsel, assist, finance, protect and promote small industries. The mandate now covers micro, small and medium enterprises. |
| **Traditional functions** | Procuring raw materials and supplying them to small units; marketing assistance, including export marketing; nodal agency for handicraft development schemes. |
| **RAMP** | State Nodal Agency in Maharashtra for **RAMP (Raising and Accelerating MSME Performance)**, a central-sector scheme supported by the World Bank. |
| **Reported RAMP reach (2026 press)** | More than 1.85 lakh beneficiaries; ₹189.49 crore received under RAMP to March 2027; an impact assessment planned for the final phase. |
| **Export activity (2026 press)** | Reverse Buyer-Seller Meets, export workshops, and a Business Accelerator Programme with IIM Mumbai. Reported: 171 international buyers, 3,461 business meetings, 1,527 export-ready MSMEs. A separate export accelerator under RAMP was run by IIM Nagpur (InFED) for Udyam-registered Maharashtra MSMEs. |
| **Partnerships in the record** | The Department of Posts, under RAMP, on logistics and market linkages; regional workshops with EEPC India and CMIA (Marathwada). |
| **Leadership (2026 press)** | Managing Director Vikas Pansare. |

## 2. The gap One Shipment closes

MSSIDC's programmes produce **export-ready MSMEs and buyer meetings**. The next steps are an order, then a first shipment, then payment. That is where a small exporter meets a dozen companies and a stack of documents for the first time.

```mermaid
flowchart LR
  A["Workshop and<br/>readiness training"] --> B["Reverse Buyer-<br/>Seller Meet"]
  B --> C["Buyer order<br/>or LC"]
  C --> D["First shipment:<br/>forwarder, broker, truck,<br/>shipping bill, VGM, B/L"]
  D --> E["Payment realised<br/>e-BRC"]
  classDef msssidc fill:#e6efe8,stroke:#2FA866,color:#1c2321
  classDef gap fill:#fbe9e7,stroke:#C0392B,color:#1c2321
  class A,B msssidc
  class C,D,E gap
```

| Where a first export fails | What goes wrong | What One Shipment does (exists today) |
| --- | --- | --- |
| Choosing partners | The MSME does not know which forwarder, broker or transporter to trust | Partner directory with verified-credential badges and match scores; RFQs and quote comparison |
| Documents | Weight, HS code or value differ between invoice, packing list and shipping bill; customs raises a query and the box misses the vessel | Document X-Ray reconciles documents before filing and explains the mismatch |
| Coordination | Status is spread over phone calls and WhatsApp | One record; each party's lamp shows whose move it is |
| Payment risk | The MSME pays partners up front and waits months for the buyer's money | Pay-on-proof escrow and an LC document checklist |
| Visibility for the programme | MSSIDC cannot see whether a buyer meeting became an export | Outcome reporting, anonymised and with consent (to be built, §4) |

## 3. The offer: a "first export desk" for the RAMP cohort

**One line:** *MSSIDC's export-ready MSMEs ship their first orders on One Shipment, with sponsored seats, vetted partners and documents checked before filing, and MSSIDC sees the outcome.*

| Component | What the MSME gets | What MSSIDC gets |
| --- | --- | --- |
| **Sponsored exporter seat** | Free use of the exporter workspace for the first shipments | A concrete follow-through on every Buyer-Seller Meet |
| **Vetted partner network** | Forwarders, brokers and transporters with checked GSTIN, IEC, CHA licence; Logi-Sys-connected forwarders through Softlink | A transparent list of who serves the cohort |
| **Export-readiness checklist** | IEC, AD code registration, RCMC from the relevant council, GST LUT, Udyam: a checklist on the exporter desk | A district-level view of which step blocks MSMEs most |
| **Document X-Ray** | Fewer customs queries and less rework | Fewer failed first shipments |
| **Marathi and English** | The workspace in the language the owner uses | Reach beyond English-first exporters |
| **Outcome dashboard** | — | Meetings → orders → shipments → realised value, by district, sector and programme, anonymised |

### Why it matters to RAMP

RAMP is results-based and has a reported impact assessment in its final phase. Programmes like it are judged on outcomes such as **market access and exports by participating MSMEs**, not on training attendance. One Shipment produces event-level evidence of those outcomes: a timestamped LEO, an on-board date, a realised payment, with the MSME's consent.

**Assumption:** the exact RAMP results indicators MSSIDC reports against. Ask for them, then map each indicator to an event in [INTEGRATION-BLUEPRINT.md §6](INTEGRATION-BLUEPRINT.md#6-programme-reporting-for-mssidc).

## 4. What has to be built for MSSIDC

| Feature | Why | Size |
| --- | --- | --- |
| **Programme seat** (sixth seat, read-only) | MSSIDC officers see cohort progress, never commercial details | Medium |
| **Cohort tagging** at onboarding | Tie each MSME to its programme (RBSM, BAP, workshop) and district | Small |
| **Udyam number check** | Eligibility for sponsored seats; matches RAMP's Udyam-registered criterion | Small (format check), Medium (verification against a registry, if access is granted) |
| **Consent screen** | The MSME agrees, per field, to what MSSIDC can see | Small |
| **Outcome dashboard** | Funnel, district map, time from order to LEO, document rework rate | Medium; reuse the command center's charts |
| **Export-readiness checklist** | Turn workshop content into tracked steps | Small |
| **Marathi localisation** | Owner-operators in Chakan, Chhatrapati Sambhajinagar, Nashik, Kolhapur | Medium |
| **Small-parcel route** | Very small exporters ship by post; Department of Posts is already a RAMP partner | Later; needs Department of Posts input |

The synthetic data in this repo already uses Maharashtra MSME clusters (Chakan, Kolhapur, Nashik, Aurangabad, Pune), so the demo maps directly onto MSSIDC's districts.

## 5. How to engage a government corporation

| Step | What | Notes |
| --- | --- | --- |
| 1 | **Introduction** through the LogiTHON jury, IIT Bombay, MCCIA or an industry association | A warm route matters more than a cold email |
| 2 | **A 20-minute demo** to the RAMP or export-promotion team | Use the MSSIDC path in [PITCH-PLAYBOOK.md](PITCH-PLAYBOOK.md) |
| 3 | **A letter of intent or MoU for a pilot** | No money changes hands; MSSIDC nominates a cohort and an officer |
| 4 | **Pilot** with 20–30 MSMEs ([PILOT-PLAN.md](PILOT-PLAN.md)) | Seats sponsored by us or by Softlink during the pilot |
| 5 | **Outcome report** to MSSIDC | Feeds RAMP reporting and the decision to scale |
| 6 | **Scale** under the applicable procurement route | **Assumption:** the route (tender, GeM, programme grant, MoU) must be confirmed with MSSIDC; we make no assumption that a pilot leads to a contract |

### Ground rules for working with MSSIDC

- **No exaggeration.** Report exactly what the pilot measured, including failures.
- **MSME data stays the MSME's.** MSSIDC sees aggregates by default; any named view needs the MSME's explicit consent.
- **No lock-in.** Any MSME can export its records and leave.
- **Plain language.** Every screen and report in Marathi and English.
- **Respect the calendar.** Government decisions follow review cycles; plan the pilot around them, not the other way round.

## 6. Questions to ask MSSIDC

1. Which RAMP results indicators does MSSIDC report on, and how are they measured today?
2. How many of the 1,527 export-ready MSMEs have shipped since their meetings? How is that tracked?
3. Which districts and sectors should a pilot cover first?
4. Can MSSIDC nominate a cohort and an officer for a 90-day pilot?
5. What consent and data rules apply to sharing MSME outcomes with MSSIDC?
6. What procurement or partnership route applies if the pilot works?
7. Is there an existing logistics or postal partner (Department of Posts, others) we should integrate with rather than duplicate?
