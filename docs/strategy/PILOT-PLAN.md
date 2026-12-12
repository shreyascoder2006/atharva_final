# 90-day pilot plan

A proposed three-party pilot: **MSSIDC** nominates exporters, **Softlink** brings Logi-Sys forwarders, **One Shipment** runs the shared table. Numbers here are targets to agree, not commitments.

## 1. Scope

| In | Out |
| --- | --- |
| Sea exports (FCL) from Maharashtra through JNPT | Imports, air freight, small parcels (later) |
| 20–30 MSMEs from one MSSIDC programme (for example, one Reverse Buyer-Seller Meet cohort) | Any MSME outside the nominated cohort |
| 3–5 Logi-Sys forwarders, their brokers and transporters (invited seats) | Changes to Logi-Sys itself |
| Logi-Sys connector over files; webhooks if available | Payment handling by One Shipment: escrow stays a record of proof, settled by the parties' banks |
| Programme seat and outcome dashboard for MSSIDC | Any named MSME data to MSSIDC without consent |

## 2. Timeline

```mermaid
gantt
  title 90-day pilot
  dateFormat  YYYY-MM-DD
  axisFormat  %d %b
  section Set-up
  Charter, owners, consent text      :a1, 2027-01-04, 10d
  Backend and accounts               :a2, 2027-01-04, 21d
  Logi-Sys sample files and mapping  :a3, 2027-01-11, 14d
  section Build
  Logi-Sys file connector            :b1, after a3, 14d
  Programme seat, consent, dashboard :b2, 2027-01-25, 21d
  Marathi strings                    :b3, 2027-01-25, 21d
  section Run
  Onboard cohort and partners        :c1, 2027-02-08, 14d
  Live shipments                     :c2, 2027-02-15, 45d
  section Close
  Outcome report                     :d1, 2027-03-25, 10d
  Decision: scale, Model B or C      :milestone, d2, 2027-04-04, 0d
```

Dates are placeholders from the first working week of 2027; shift them to the agreed start.

| Phase | Weeks | Exit check |
| --- | --- | --- |
| **Set-up** | 1–3 | Charter signed; owners named; sample Logi-Sys exports received; consent text approved by MSSIDC |
| **Build** | 3–6 | One Logi-Sys job appears on One Shipment with correct stages; the programme seat shows a test cohort |
| **Onboard** | 6–7 | 80% of the cohort signed in; each MSME has completed the readiness checklist or knows its blocker |
| **Run** | 7–13 | Live shipments; weekly review |
| **Close** | 12–13 | Outcome report delivered to all three parties |

## 3. KPIs

| KPI | Baseline | Target | Source event |
| --- | --- | --- | --- |
| Cohort MSMEs with at least one shipment created | MSSIDC's current tracking | ≥ 50% | `booking.confirmed` |
| First shipments reaching LEO | — | ≥ 10 | `customs.leo_granted` |
| Document mismatches caught before filing | — | Reported, with how many would have reached customs | `docs.mismatch` |
| Median days, order to LEO | Ask the pilot forwarders | 20% lower | Event times |
| Logi-Sys jobs synced without manual correction | — | ≥ 90% | Connector logs |
| Invited partners active (acted at least once) | — | ≥ 70% | Any event by the seat |
| MSME satisfaction (5-point, in Marathi) | — | ≥ 4.0 | Survey at day 75 |
| Forwarder: "would keep it" | — | ≥ 3 of 5 | Exit interview |

## 4. Governance

| Forum | Who | When | Decides |
| --- | --- | --- | --- |
| **Steering** | One senior person from each party | Day 0, day 45, day 90 | Scope changes, go or no-go, next phase |
| **Working group** | Owners from each party, the One Shipment lead | Weekly, 30 minutes | Blockers, priorities, onboarding |
| **Engineering sync** | Softlink engineer, One Shipment engineers | Twice a week, 20 minutes, until the connector is stable | Mapping, errors, releases |

**Pilot charter (one page)** covers: purpose; scope; each party's commitments ([JOINT-PLAY.md](JOINT-PLAY.md#what-each-party-commits-to-in-a-pilot)); neutrality rules; data and consent; what is confidential; how the outcome report is written and approved; what happens to data at the end.

## 5. Working rhythm for the One Shipment team

| Day | Do |
| --- | --- |
| Monday | Plan the week from the issue tracker (`mapping`, `blocker`, `pilot-feedback`) |
| Daily | 15-minute stand-up; check the connector dead-letter queue and support inbox |
| Wednesday | Engineering sync with Softlink |
| Thursday | Working-group review with all parties: live software only |
| Friday | Release; update [CHANGELOG.md](../../CHANGELOG.md), the [roadmap](../ROADMAP.md), and any strategy file the week changed |

Support for MSMEs: a WhatsApp-reachable help number staffed in Marathi and English during business hours, with every question logged as `pilot-feedback`.

## 6. Risks

| Risk | Likelihood | Response |
| --- | --- | --- |
| Few cohort MSMEs have an order in the 90 days | Medium | Nominate MSMEs with confirmed orders or LCs; extend the run phase rather than lower the bar |
| No Logi-Sys API | Medium | File connector is the plan of record |
| Partners do not act in their seats | Medium | Driver link and one-tap actions; the forwarder nudges its own partners; reminders |
| A mismatch slips through X-Ray | Low | X-Ray assists, it does not certify; the broker still files; every miss is reported |
| Data incident | Low | Least privilege, audit log, incident contact at each party, 72-hour notification |

## 7. Exit criteria

At day 90 the steering group chooses one:

1. **Scale with MSSIDC:** more cohorts and districts, with the sponsorship model agreed.
2. **Model B with Softlink:** One Shipment as a Logi-Sys add-on.
3. **Model C with Softlink:** Softlink licenses components and owns the experience.
4. **Stop:** with the outcome report and lessons published to all parties.

The choice is made on the KPIs in §3, recorded in the outcome report.
