# Seats and flows

Every seat is on the same shipment, `SHP-2611-0482`: a 40-foot box of gearbox housings, Chakan → JNPT → Suez → Rotterdam → Duisburg, CIF Rotterdam. All names are fictional.

```mermaid
flowchart LR
  EXP["Exporter<br/>Ananya Kulkarni<br/>Deccan Precision"] -->|invites| FF["Forwarder<br/>Farhan Shaikh<br/>Arabian Gateway"]
  EXP -->|invites| CHA["Customs broker<br/>Priya Menon<br/>Nhava Sheva Clearing"]
  EXP -->|invites| TRN["Transporter<br/>Sunil Jadhav<br/>Sahyadri Roadlines"]
  TRN -->|sends link| DRV["Driver<br/>Ramesh Patil<br/>MH12 TX 4471"]
```

## Each seat has its own book of business

The shared shipment is one line in every company's book. Each seat also runs its other clients, trucks or filings, which only that seat sees (`src/data/books.ts`, `src/store/work.ts`). When a seat acts on the shared line, it calls the milestone engine, so every other seat sees the same change.

| Seat | Workbench | Its own data | What it can do | Refused when |
| --- | --- | --- | --- | --- |
| Exporter | **Orders & LCs** | 3 letters of credit with the documents each calls for; every Deccan shipment with each partner's stage | Upload the certificate of origin, present documents to the bank | e-BL not issued, documents missing |
| Forwarder | **Bookings** | 3 sailings with SI, cargo and ETD countdowns and TEU allocation; 7 bookings for 6 clients | Confirm space, mark SI received, file VGM, confirm on board, issue B/L, roll to the next sailing | Allocation full; gate-in not done (VGM); no LEO or documents unreconciled (e-BL) |
| Customs broker | **Filings** | 5 shipping bills with HS, FOB, RoDTEP and drawback, and an ICEGATE message log | Request documents, approve and file, answer a customs query, upload the examination report, secure LEO | Weights disagree; box not at the port |
| Transporter | **Fleet & trips** | 5 trucks with insurance, PUC, permit and FASTag balance; 5 trips with gate slots | Assign a truck, generate the e-Way bill (validity at 1 day per 200 km), dispatch, confirm gate-in, close the trip, top up FASTag | Truck in workshop or on a trip, lapsed documents, FASTag below ₹500; no e-Way bill |
| Driver | Trip screen | The one trip | Gate photo, hazard report | — |

The route panel desk opens with a **Your book** strip for each seat: four figures from that seat's own work and the items in it waiting on the seat.

## What each seat can open

| | Panel | Work | Command | Outside view | Shipments | Requests | Documents | Partners | Messages | Money | Connections |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Exporter | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Forwarder | ● | ● | ● | ● | | ● | ● | | ● | ● | |
| Customs broker | ● | ● | | ● | | ● | ● | | ● | ● | |
| Transporter | ● | ● | | ● | | ● | ● | | ● | ● | |
| Driver | ● | | | | | | | | ● | | |

A link to a page outside the seat lands on its route panel (`SEAT_VIEWS` and `canSee` in `src/lib/routes.ts`).

## Exporter: the customer

- **Home:** route panel. Lever: *Resolve the mismatch in Document X-Ray*, then *Present the e-BL to the bank*.
- **Can:**
  - see every compliance requirement and ask its owner for it;
  - create RFQs, compare scored quotes and award;
  - assign tasks to any seat;
  - import orders from ERP or CSV;
  - upload and share files;
  - see the command center.
- **Escrow:** $186,420 released when the LC documents are accepted.

## Freight forwarder

- **Home:** route panel. Lever: *Submit the VGM*, then *Issue the e-BL*.
- **Inbox:** ocean and air freight requests.
- **Escrow:** $2,140 released when the box is loaded on board.

## Customs broker (CHA)

- **Home:** route panel. Lever: *Run Document X-Ray*, then *File for LEO*.
- **Inbox:** export customs clearance requests. Quote, decline or ask a question.
- **Escrow:** ₹14,200 released on the Let Export Order.

## Transporter (fleet dispatcher)

- **Home:** route panel. Lever: *Open the driver's link*, *Push status*, *ULIP*.
- **Inbox:** road transport requests.
- **Escrow:** ₹18,500 released on the gate-in photo.

## Driver

- **Home:** the magic-link phone screen. *Upload gate photo & confirm arrival* (this releases the transporter's escrow), and *Report a road hazard* (this notifies the transporter and exporter).
- **No sign-in:** in production the link expires when the trip closes.

## The guided path (judges)

| Step | Seat | Done when |
| --- | --- | --- |
| 1. Fix the 450 kg mismatch | Exporter | `docsVerified` |
| 2. Prove gate-in from the phone | Driver | `actuals.gateIn` recorded |
| 3. Secure the Let Export Order | Broker | `actuals.leo` recorded |
| 4. Ask for a customs quote | Exporter | a customs request exists |
| 5. Quote it from the broker's seat | Broker | the broker has responded |
| 6. Award the work | Exporter | the request is awarded |
| 7. Import orders from a spreadsheet | Exporter | at least one order is imported |

Each step checks the record, not a click. A step done another way still ticks.
