# Sources and assumptions

Every external fact in the strategy files, with where it came from. Checked **12 December 2026** unless a row says otherwise. Press figures are as reported; we have not seen the underlying official documents.

## Verified from public sources

### Softlink Global

| Fact | Source |
| --- | --- |
| Mumbai-based, founded 1992; products include Logi-Sys, Logi-Sys Pro, Live Impex, Visual Impex | [SourceForge comparison](https://www.sourceforge.net/software/compare/Cargo3000-vs-Logi-Sys) |
| Logi-Sys covers freight forwarding, inland transport, warehousing and sales; directories tag an API feature | [Software Advice](https://www.softwareadvice.co.uk/software/281287/logi-sys), [GetApp](https://www.getapp.ca/reviews/160323/logi-sys) |
| 4,500+ logistics and freight companies in 45+ countries | [Built In](https://builtin.com/company/softlink-global) |
| LogiTrack: branded customer portal within Logi-Sys for forwarders | [Cargo Breaking News](https://cargobreakingnews.com/?p=33913) |
| LogiBRIDGE: interactions with ports, banks and customs; automated e-invoicing | [The Loadstar press release](https://theloadstar.com/ls_press_release/logi-sys-expands-its-edge-as-the-go-to-intelligent-cloud-platform-for-logistics/) |
| Logi-Sys integration with Bharat Connect for Business (B2B invoicing and payments) | [AJOT](https://www.ajot.com/news/softlink-global-integrates-logi-sys-with-bharat-connect-for-business-for-unified-logistics-invoicing-and-payments) |
| ODeX partnership: eVGM and Form 13 from Logi-Sys | Reported in Softlink press coverage (search result summary); confirm the primary article |
| CargoAi partnership: airline connectivity | [Air Cargo Week](https://aircargoweek.com/?p=83810), [AJOT](https://ajot.com/news/softlink-empowers-freight-forwarders-with-advanced-airline-connectivity-in-logi-sys) |
| LogiTHON 2025 with IIT Bombay and AllMasters: 24 hours, AI-focused, 1,000+ registrations from 200+ colleges, ₹2 lakh prize | [India Shipping News](https://indiashippingnews.com/?p=60265), [Unstop](https://unstop.com/hackathons/logithon-2025-ieor-iitb-in-collaboration-with-softlink-global-softlink-global-pvt-ltd-1403308/amp) |
| LogiTHON first launched with engineering colleges in Maharashtra | [Cargo Breaking News](https://cargobreakingnews.com/?p=29570), [PortCalls](https://portcalls.com/softlink-global-launches-logistics-hackathon/) |

### MSSIDC

| Fact | Source |
| --- | --- |
| Established 19 October 1962; to aid, counsel, assist, finance, protect and promote small industries; mandate extended to MSMEs | [Free Press Journal](https://www.freepressjournal.in/business/maharashtra-ramp-crosses-185-lakh-beneficiaries-mssidc-eyes-bigger-push-for-msme-growth-and-exports), [india.gov.in listing](https://www.india.gov.in/category/business-self-employed/subcategory/trade-promotion/details/website-of-maharashtra-small-scale-industries-development-corporation-limited) |
| Raw material supply; marketing assistance including export marketing; nodal agency for handicraft schemes | [DC-MSME Industrial State Profile of Maharashtra](https://dcmsme.gov.in/old/dips/state_wise_dips/Industrial%20State%20Profile%20of%20Maharashtra.pdf) |
| State Nodal Agency for RAMP, a World Bank-supported central sector scheme | [MCCIA RAMP publication](https://www.mcciapune.com/media/Publication/Publication_File/MSME_RAMP_Proof_05-10-2024.pdf), [Free Press Journal](https://www.freepressjournal.in/business/maharashtra-ramp-crosses-185-lakh-beneficiaries-mssidc-eyes-bigger-push-for-msme-growth-and-exports) |
| 1.85 lakh+ RAMP beneficiaries; ₹189.49 crore under RAMP to March 2027; impact assessment in final phase | [Free Press Journal, July 2026](https://www.freepressjournal.in/business/maharashtra-ramp-crosses-185-lakh-beneficiaries-mssidc-eyes-bigger-push-for-msme-growth-and-exports) |
| Reverse Buyer-Seller Meets, export workshops, Business Accelerator Programme with IIM Mumbai; 171 buyers, 3,461 meetings, 1,527 export-ready MSMEs | Same article |
| IIM Nagpur (InFED) export Business Accelerator under RAMP for Udyam-registered Maharashtra MSMEs | [KNN India, October 2026](https://knnindia.co.in/news/newsdetails/state/maharashtra/iim-nagpur-launches-export-accelerator-programme-to-help-maharashtra-msmes-go-global) |
| MSSIDC–Department of Posts collaboration under RAMP | [The Tribune](https://www.tribuneindia.com/news/business/department-of-posts-collaborates-with-maharashtras-mssidc-to-enhance-msme-competitiveness) |
| Pre-RBSM workshop with EEPC India and CMIA, Marathwada | [Lokmat Times](https://www.lokmattimes.com/aurangabad/workshop-guides-marathwada-industries-on-global-trade-opportunities/) |
| Managing Director Vikas Pansare (2026) | [Free Press Journal interview](https://www.magzter.com/stories/newspaper/The-Free-Press-Journal-Mumbai/OUR-GOAL-IS-TO-HELP-MSMES-SCALE-INNOVATE-AND-EXPORT-VIKAS-PANSARE) |

### General

| Fact | Source |
| --- | --- |
| TradeLens (Maersk and IBM) discontinued for lack of industry-wide collaboration | Public announcements, 2022; summarised in [DOMAIN.md](../DOMAIN.md) |
| VGM required before loading (SOLAS, 2016); e-Way bill; ICEGATE; ULIP | [DOMAIN.md](../DOMAIN.md) |

## Assumptions still to verify

| # | Assumption | Used in | Check with |
| --- | --- | --- | --- |
| 1 | Logi-Sys has, or can provide, an API or scheduled export for jobs and milestones | SOFTLINK §3, BLUEPRINT §5 | Softlink product |
| 2 | LogiTrack users mostly view; they do not act on the job | SOFTLINK §2 | Softlink demo |
| 3 | Many brokers and transporters working with Logi-Sys forwarders are not Logi-Sys customers | SOFTLINK §4, JOINT-PLAY | Softlink sales data |
| 4 | Logi-Sys field names in the mapping table | BLUEPRINT §4 | Softlink sample job |
| 5 | MSSIDC does not currently track export-ready MSMEs through to shipment | MSSIDC §2 | MSSIDC RAMP team |
| 6 | RAMP indicators include exports or market access by participating MSMEs | MSSIDC §3 | MSSIDC, RAMP documents |
| 7 | MSSIDC can nominate a cohort and share it with consent | PILOT | MSSIDC |
| 8 | Procurement or partnership route after a pilot | MSSIDC §5 | MSSIDC |
| 9 | Hosting in India is required by the parties | BLUEPRINT §7 | Both |
| 10 | Pilot targets in PILOT §3 are reachable in 90 days | PILOT | Agree at kick-off |

When an assumption is confirmed or disproved, move it to the verified table with the source and date, and update every file listed in its "Used in" column.
