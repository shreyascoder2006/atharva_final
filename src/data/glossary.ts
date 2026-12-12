/**
 * The glossary: every term the prototype uses that a newcomer might not know, in plain
 * language. Real-world terms are described as they work in practice (India-first, as of
 * late 2026); product terms explain what the word means inside One Shipment. This is a
 * reading aid, not legal or tax advice. Rules change; check the issuing authority.
 */

export type GlossaryCategory =
  | 'One Shipment'
  | 'Parties'
  | 'Documents'
  | 'Customs & compliance'
  | 'Government systems & IDs'
  | 'Ocean & ports'
  | 'Road & inland'
  | 'Money & trade finance'
  | 'Carbon'
  | 'Data & integrations';

export const GLOSSARY_CATEGORIES: GlossaryCategory[] = [
  'One Shipment',
  'Parties',
  'Documents',
  'Customs & compliance',
  'Government systems & IDs',
  'Ocean & ports',
  'Road & inland',
  'Money & trade finance',
  'Carbon',
  'Data & integrations',
];

export interface GlossaryTerm {
  id: string;
  term: string;
  /** What the abbreviation stands for, or other names for the same thing. */
  full?: string;
  cat: GlossaryCategory;
  /** One or two plain sentences. */
  meaning: string;
  /** Where it shows up in this prototype. */
  inApp?: string;
  example?: string;
  see?: string[];
}

const T = (t: GlossaryTerm) => t;

export const GLOSSARY: GlossaryTerm[] = [
  /* --- One Shipment ------------------------------------------------------------------ */
  T({ id: 'shared-record', term: 'Shared record', cat: 'One Shipment', meaning: 'The single copy of a shipment that every company on it reads and writes. Instead of each company keeping its own version in email and spreadsheets, they all act on this one.', inApp: 'Rows marked "Shared record" in every workbench; SHP-2611-0482 is the demo shipment.', see: ['seat', 'proof'] }),
  T({ id: 'seat', term: 'Seat', full: 'Persona', cat: 'One Shipment', meaning: 'Who you are signed in as: exporter, freight forwarder, customs broker, transporter or driver. Each seat sees its own pages, its own work and its own next action.', inApp: 'Seat menu at the top right of every page; sign-in screen.', see: ['workbench', 'lever'] }),
  T({ id: 'workbench', term: 'Workbench', full: 'Your book', cat: 'One Shipment', meaning: "A seat's own work across all its clients, not just the shared shipment: the forwarder's bookings, the broker's filings, the transporter's fleet and trips, the exporter's orders and letters of credit.", inApp: 'Sidebar item named Bookings, Filings, Fleet & trips or Orders & LCs, depending on the seat.', see: ['seat'] }),
  T({ id: 'route-panel', term: 'Route panel', cat: 'One Shipment', meaning: 'The home screen: the whole route drawn like a railway signal box, with a lamp for each step.', inApp: 'First item in the sidebar.', see: ['lamp', 'baton'] }),
  T({ id: 'lamp', term: 'Lamp', cat: 'One Shipment', meaning: 'A coloured dot that says the state of a step. Green done, blue yours to move, white next for someone else, amber at risk, red blocked, grey not yet.', inApp: 'Route panel, workbenches, notifications.' }),
  T({ id: 'lever', term: 'Lever', full: 'Your next action', cat: 'One Shipment', meaning: 'The one thing this seat should do next. It is the only thing on screen in blue.', inApp: '"Your lever" on the route panel desk.' }),
  T({ id: 'baton', term: 'Baton', cat: 'One Shipment', meaning: 'Whose turn it is on the shipment right now, like a relay race. The shipment waits on whoever holds it.', inApp: 'Line under the page title on the route panel: "The baton is yours" or "Baton with the…".' }),
  T({ id: 'proof', term: 'Proof', cat: 'One Shipment', meaning: 'Evidence that a step happened: a gate-in photo, a Let Export Order, an on-board date, a bank acceptance. In One Shipment a proof is what moves a lamp to green and releases a payment.', see: ['escrow', 'leo', 'gate-in'] }),
  T({ id: 'escrow', term: 'Escrow on proof', full: 'Pay on proof', cat: 'One Shipment', meaning: "Each party's fee is held when the job is booked and released when that party's proof lands. In the prototype it is a record of what should be paid; real escrow needs a regulated bank or payment partner.", inApp: 'Escrow stamp on each desk; Money page; money Sankey in the command center.', see: ['proof'] }),
  T({ id: 'xray', term: 'Document X-Ray', cat: 'One Shipment', meaning: 'A check that compares the same facts (weight, HS code, consignee) across the invoice, packing list and bill of lading, and explains any mismatch before customs sees it. In the demo the result is scripted.', inApp: 'Documents page; the 12,400 vs 12,850 kg weight mismatch.', see: ['commercial-invoice', 'packing-list'] }),
  T({ id: 'autopilot', term: 'Shipment Autopilot', cat: 'One Shipment', meaning: 'Describe a shipment in plain English and it plans the legs, checks compliance, picks partners and drafts requests, then plays them out with a ghost cursor. Nothing is sent without your approval.', inApp: 'Autopilot button, bottom right.', see: ['approval-gate', 'ghost-cursor'] }),
  T({ id: 'approval-gate', term: 'Approval gate', cat: 'One Shipment', meaning: 'A stop before anything leaves the platform. You see exactly who gets what and approve, edit or skip it. Skipped means nothing is sent.', inApp: 'Autopilot replay, one per stage.' }),
  T({ id: 'ghost-cursor', term: 'Ghost cursor', cat: 'One Shipment', meaning: 'The animated pointer the Autopilot uses to click through the real screens, so you can follow what it does.', inApp: 'Autopilot replay.' }),
  T({ id: 'partner-portal', term: 'Partner portal', cat: 'One Shipment', meaning: "A simulated view of a partner's own software, showing how your request lands there and how they reply. The companies are fictional and labelled.", inApp: 'Kathiawar Haul dispatch desk, Arvind Clearing House desk, Orion Line booking portal in the Autopilot replay.' }),
  T({ id: 'connector', term: 'Connector', cat: 'One Shipment', meaning: 'A link to an outside system such as Tally, a carrier schedule API or a government database. Each one is labelled with how real it is: live, file import, official format draft, simulated, sample data.', inApp: 'Connections page; Connectors section of the Autopilot mission summary.', see: ['api', 'simulated'] }),
  T({ id: 'mission-summary', term: 'Mission summary', cat: 'One Shipment', meaning: 'The end-of-run report from the Autopilot: who was asked, who replied, which connectors ran and what still blocks booking.', inApp: 'Opens at the end of an Autopilot run; reopen from the mission log.' }),
  T({ id: 'command-center', term: 'Command center', cat: 'One Shipment', meaning: 'The analytics view across all shipments: a 3D risk terrain, parallel coordinates, money flows and a partner radar, all filtering each other.', inApp: 'Sidebar, exporter and forwarder seats.' }),
  T({ id: 'outside-view', term: 'Outside view', cat: 'One Shipment', meaning: 'The globe with every corridor, plus street-level 3D views of ports and highways.', inApp: 'Sidebar.' }),
  T({ id: 'guided-path', term: 'Guided path', cat: 'One Shipment', meaning: 'A seven-step walk-through for judges that switches seats for you. Each step ticks off only when the record shows it happened.', inApp: 'Landing page and sign-in.' }),
  T({ id: 'rfq', term: 'RFQ', full: 'Request for quotation', cat: 'One Shipment', meaning: 'A request sent to several providers asking for a price and terms. You compare the quotes and award one.', inApp: 'Requests & tasks.', see: ['award'] }),
  T({ id: 'award', term: 'Award', cat: 'One Shipment', meaning: 'Choosing the winning quote. In One Shipment it opens a task for the chosen provider.', inApp: 'Requests & tasks.' }),
  T({ id: 'simulated', term: 'Simulated', cat: 'One Shipment', meaning: 'Produced by the demo, not by a real company or live system. Every simulated reply, portal and connector is labelled so.', see: ['synthetic'] }),
  T({ id: 'synthetic', term: 'Synthetic data', cat: 'One Shipment', meaning: 'Made-up companies, people, prices and figures used for the demo. Real places, document types and regulations are used as they exist.' }),

  /* --- Parties ----------------------------------------------------------------------- */
  T({ id: 'exporter', term: 'Exporter', full: 'Shipper', cat: 'Parties', meaning: 'The seller sending goods abroad. In One Shipment, the MSME that adopts the platform and invites the others.' }),
  T({ id: 'consignee', term: 'Consignee', full: 'Buyer, importer', cat: 'Parties', meaning: 'Who the goods are delivered to, usually the buyer.' }),
  T({ id: 'forwarder', term: 'Freight forwarder', cat: 'Parties', meaning: 'Organises transport on the exporter\'s behalf: books ships, arranges trucks and paperwork. Like a travel agent for cargo.', see: ['nvocc'] }),
  T({ id: 'cha', term: 'Customs broker', full: 'CHA, customs house agent', cat: 'Parties', meaning: 'A licensed agent who prepares and files customs declarations. In India licensed under the Customs Brokers Licensing Regulations, 2018.', see: ['shipping-bill', 'leo'] }),
  T({ id: 'transporter', term: 'Transporter', cat: 'Parties', meaning: 'The trucking company that moves the container by road between factory, depot and port.' }),
  T({ id: 'owner-driver', term: 'Owner-driver', cat: 'Parties', meaning: 'A driver who owns and runs a single truck, rather than working for a fleet.' }),
  T({ id: 'shipping-line', term: 'Shipping line', full: 'Carrier, ocean carrier', cat: 'Parties', meaning: 'The company that owns or operates the ships.' }),
  T({ id: 'nvocc', term: 'NVOCC', full: 'Non-vessel operating common carrier', cat: 'Parties', meaning: 'A company that sells ocean transport and issues its own bill of lading but owns no ships; it buys space from shipping lines.' }),
  T({ id: 'msme', term: 'MSME', full: 'Micro, small and medium enterprise', cat: 'Parties', meaning: 'Small and mid-sized businesses, registered in India on the Udyam portal.', see: ['udyam'] }),

  /* --- Documents --------------------------------------------------------------------- */
  T({ id: 'commercial-invoice', term: 'Commercial invoice', full: 'CI', cat: 'Documents', meaning: "The seller's bill to the buyer: goods, quantities, prices, currency and terms of sale. Customs and banks both rely on it." }),
  T({ id: 'packing-list', term: 'Packing list', full: 'PL', cat: 'Documents', meaning: 'What is in each package, with counts, dimensions and weights.' }),
  T({ id: 'bl', term: 'Bill of lading', full: 'B/L, BL', cat: 'Documents', meaning: "The carrier's receipt for the goods, the contract of carriage and, usually, the document of title: whoever holds the original can claim the cargo.", see: ['ebl', 'hbl-mbl'] }),
  T({ id: 'ebl', term: 'e-BL', full: 'Electronic bill of lading', cat: 'Documents', meaning: 'A bill of lading issued and transferred digitally through an approved platform instead of on paper.' }),
  T({ id: 'hbl-mbl', term: 'HBL / MBL', full: 'House and master bill of lading', cat: 'Documents', meaning: 'The forwarder issues a house B/L to its customer; the shipping line issues a master B/L to the forwarder.' }),
  T({ id: 'si', term: 'SI', full: 'Shipping instructions', cat: 'Documents', meaning: 'The details the shipper sends the carrier for the bill of lading: parties, cargo description, marks, weights. Has a cut-off.', see: ['cut-off'] }),
  T({ id: 'coo', term: 'Certificate of origin', full: 'CoO', cat: 'Documents', meaning: 'Certifies the country where the goods were made. Often required by the buyer, their customs or a letter of credit.' }),
  T({ id: 'lr', term: 'Lorry receipt', full: 'LR, consignment note', cat: 'Documents', meaning: "The road transporter's receipt for goods handed over for carriage, one per truck." }),
  T({ id: 'pod-delivery', term: 'POD (delivery)', full: 'Proof of delivery', cat: 'Documents', meaning: 'Signed or photographed confirmation that goods were delivered. Not to be confused with POD, port of discharge.', see: ['pol-pod'] }),
  T({ id: 'form13', term: 'Form 13', cat: 'Documents', meaning: "An Indian port terminal's permission for an export container to enter the terminal. Filed electronically, often through a platform such as ODeX." }),

  /* --- Customs & compliance ---------------------------------------------------------- */
  T({ id: 'shipping-bill', term: 'Shipping bill', full: 'SB', cat: 'Customs & compliance', meaning: "India's export declaration to customs, filed electronically on ICEGATE by the exporter or their customs broker. Each gets an SB number.", inApp: 'Broker Filings; Arvind Clearing House desk in the Autopilot.', see: ['icegate', 'leo'] }),
  T({ id: 'leo', term: 'LEO', full: 'Let Export Order', cat: 'Customs & compliance', meaning: "Customs' permission for the goods to be loaded for export, given after the shipping bill is assessed and, if chosen, the goods are examined.", inApp: "The broker's proof that releases their escrow." }),
  T({ id: 'assessment', term: 'Assessment', cat: 'Customs & compliance', meaning: 'Customs checking the declared classification, value and duties on a shipping bill.' }),
  T({ id: 'examination', term: 'Examination', cat: 'Customs & compliance', meaning: 'A physical check of the goods by customs, chosen by risk-based selection.' }),
  T({ id: 'query', term: 'Customs query', cat: 'Customs & compliance', meaning: 'A question raised by the customs officer on a shipping bill that must be answered before it moves on.', inApp: 'Broker Filings: the Kolhapur filing.' }),
  T({ id: 'hs', term: 'HS code', full: 'Harmonized System code; HSN, ITC-HS in India', cat: 'Customs & compliance', meaning: 'The international number for a type of product. The first 6 digits are global; India uses 8 digits (ITC-HS) on shipping bills. It drives duties, incentives and controls.' }),
  T({ id: 'incoterms', term: 'Incoterms', cat: 'Customs & compliance', meaning: 'Standard trade terms (ICC, 2020 edition) that say who pays for and carries the risk of each part of the journey.', example: 'CIF Rotterdam: the seller pays freight and insurance to Rotterdam.', see: ['fob', 'cif'] }),
  T({ id: 'fob', term: 'FOB', full: 'Free on board', cat: 'Customs & compliance', meaning: 'The seller delivers once the goods are on board the ship at the export port. FOB value is the basis for many Indian export incentives.' }),
  T({ id: 'cif', term: 'CIF', full: 'Cost, insurance and freight', cat: 'Customs & compliance', meaning: 'The seller pays the cost, insurance and ocean freight to the named destination port; risk passes when goods are loaded.' }),
  T({ id: 'scomet', term: 'SCOMET', full: 'Special Chemicals, Organisms, Materials, Equipment and Technologies', cat: 'Customs & compliance', meaning: "India's list of dual-use and military items that need an export authorisation before shipping. Category 6 is the munitions list.", inApp: 'Controlled-cargo rules in the Autopilot; "export licence" holds.' }),
  T({ id: 'export-licence', term: 'Export licence', full: 'Export authorisation', cat: 'Customs & compliance', meaning: 'Government permission needed for controlled goods. Until it is filed, you can quote and plan but not book or dispatch.' }),
  T({ id: 'end-user', term: 'End-user certificate', cat: 'Customs & compliance', meaning: "A statement from the final buyer of controlled goods about who will use them and for what, often required for an export licence." }),
  T({ id: 'dps', term: 'Denied-party screening', cat: 'Customs & compliance', meaning: 'Checking every party against sanctions and restricted-party lists before trading with them.' }),
  T({ id: 'aeo', term: 'AEO', full: 'Authorised Economic Operator', cat: 'Customs & compliance', meaning: 'Trusted-trader status from customs that earns faster clearance and fewer checks.' }),
  T({ id: 'lut', term: 'LUT', full: 'Letter of Undertaking', cat: 'Customs & compliance', meaning: 'Filed under GST once a year so an exporter can ship without paying IGST upfront (zero-rated supply).', see: ['igst'] }),
  T({ id: 'igst', term: 'IGST', full: 'Integrated GST', cat: 'Customs & compliance', meaning: 'The GST charged on inter-state supplies and imports. Exports are zero-rated: either shipped under LUT without IGST, or IGST is paid and refunded.' }),
  T({ id: 'rodtep', term: 'RoDTEP', full: 'Remission of Duties and Taxes on Exported Products', cat: 'Customs & compliance', meaning: 'An Indian scheme that refunds embedded taxes on exports as transferable credits, at notified rates per product.', inApp: 'Incentives on broker Filings.' }),
  T({ id: 'drawback', term: 'Duty drawback', cat: 'Customs & compliance', meaning: 'A refund of customs duty paid on imported inputs used in exported goods, at notified rates.' }),
  T({ id: 'rcmc', term: 'RCMC', full: 'Registration-cum-Membership Certificate', cat: 'Customs & compliance', meaning: 'Membership of the relevant export promotion council, needed to claim many export benefits.' }),
  T({ id: 'cbam', term: 'CBAM', full: 'EU Carbon Border Adjustment Mechanism', cat: 'Customs & compliance', meaning: 'An EU charge on the embedded emissions of certain imports (steel, aluminium, cement, fertilisers, hydrogen, electricity). Reporting began in October 2023; the definitive period, where importers buy certificates for embedded emissions, began on 1 January 2026.', inApp: 'Carbon statement on the Money and Connections pages.', see: ['co2e'] }),

  /* --- Government systems & IDs ------------------------------------------------------ */
  T({ id: 'icegate', term: 'ICEGATE', full: 'Indian Customs Electronic Gateway', cat: 'Government systems & IDs', meaning: "Indian customs' online system for filing shipping bills and other declarations. Only registered filers can use it." }),
  T({ id: 'esanchit', term: 'e-SANCHIT', cat: 'Government systems & IDs', meaning: 'The ICEGATE service for uploading supporting documents (licences, certificates) against a declaration.' }),
  T({ id: 'dsc', term: 'Class 3 DSC', full: 'Digital signature certificate', cat: 'Government systems & IDs', meaning: 'A digital signature tied to a verified person, needed to sign filings on ICEGATE and other portals.' }),
  T({ id: 'ulip', term: 'ULIP', full: 'Unified Logistics Interface Platform', cat: 'Government systems & IDs', meaning: "India's platform (under the National Logistics Policy, 2022) that gives approved companies API access to many government logistics systems." }),
  T({ id: 'vahan', term: 'VAHAN', cat: 'Government systems & IDs', meaning: "India's national vehicle registration database: registration, fitness, permit, insurance and PUC status of a vehicle.", inApp: 'Vehicle checks connector in the Autopilot (simulated).' }),
  T({ id: 'iec', term: 'IEC', full: 'Importer-Exporter Code', cat: 'Government systems & IDs', meaning: 'The 10-character code from DGFT that every Indian importer and exporter needs.' }),
  T({ id: 'gstin', term: 'GSTIN', cat: 'Government systems & IDs', meaning: "A business's 15-character GST registration number." }),
  T({ id: 'udyam', term: 'Udyam number', cat: 'Government systems & IDs', meaning: "An MSME's registration number on the Government of India's Udyam portal; used to check eligibility for MSME schemes." }),
  T({ id: 'ad-code', term: 'AD code', full: 'Authorised Dealer code', cat: 'Government systems & IDs', meaning: "The exporter's bank's code, registered with customs at each port, so export proceeds can be tracked to the bank." }),
  T({ id: 'dgft', term: 'DGFT', full: 'Directorate General of Foreign Trade', cat: 'Government systems & IDs', meaning: 'The Government of India body that runs foreign trade policy: IEC, export authorisations, e-BRC and incentive schemes.' }),
  T({ id: 'unlocode', term: 'UN/LOCODE', cat: 'Government systems & IDs', meaning: 'A five-letter code for a port or place: two for the country, three for the place.', example: 'INNSA is Nhava Sheva (JNPT); NLRTM is Rotterdam.' }),

  /* --- Ocean & ports ----------------------------------------------------------------- */
  T({ id: 'jnpt', term: 'JNPT', full: 'Jawaharlal Nehru Port, Nhava Sheva (INNSA)', cat: 'Ocean & ports', meaning: "India's largest container port, near Mumbai." }),
  T({ id: 'pol-pod', term: 'POL / POD', full: 'Port of loading / port of discharge', cat: 'Ocean & ports', meaning: 'Where the container goes on the ship, and where it comes off.' }),
  T({ id: 'teu', term: 'TEU / FEU', full: 'Twenty- and forty-foot equivalent unit', cat: 'Ocean & ports', meaning: 'Container capacity counted in 20-foot boxes. A 40-foot box is 2 TEU (1 FEU).', inApp: 'Sailing allocation on forwarder Bookings.' }),
  T({ id: 'hc', term: "40' HC", full: 'High cube', cat: 'Ocean & ports', meaning: 'A 40-foot container one foot taller than standard (9′6″).' }),
  T({ id: 'iso6346', term: 'ISO 6346', cat: 'Ocean & ports', meaning: 'The standard for container numbers (owner code, serial, check digit) and size-type codes.', example: '22G1 is a 20-foot general-purpose box; 45G1 a 40-foot high cube.' }),
  T({ id: 'vgm', term: 'VGM', full: 'Verified gross mass', cat: 'Ocean & ports', meaning: 'The certified weight of a packed container, required before it can be loaded on a ship (SOLAS, since July 2016).', inApp: 'Forwarder Bookings: "File VGM" waits for gate-in.' }),
  T({ id: 'cut-off', term: 'Cut-off', cat: 'Ocean & ports', meaning: 'A deadline before the ship sails: for shipping instructions, VGM and for the container to reach the terminal (CY cut-off). Miss one and the box can be rolled.', see: ['rolled'] }),
  T({ id: 'rolled', term: 'Rolled', cat: 'Ocean & ports', meaning: 'Moved to a later sailing because space ran out or a cut-off was missed.', inApp: '"Roll to next sailing" on forwarder Bookings.' }),
  T({ id: 'allocation', term: 'Allocation', cat: 'Ocean & ports', meaning: 'The space a forwarder has agreed with a shipping line on a sailing, in TEU.' }),
  T({ id: 'etd-eta', term: 'ETD / ETA', full: 'Estimated time of departure / arrival', cat: 'Ocean & ports', meaning: 'When the ship is expected to leave and arrive.' }),
  T({ id: 'gate-in', term: 'Gate-in', cat: 'Ocean & ports', meaning: 'The moment the container enters the port terminal. In One Shipment the driver proves it with a photo.', inApp: "The transporter's proof that releases their escrow." }),
  T({ id: 'cy-cfs-icd', term: 'CY / CFS / ICD', full: 'Container yard / container freight station / inland container depot', cat: 'Ocean & ports', meaning: 'Places where containers are stored, packed or cleared: the terminal yard, a station where loose cargo is packed, and a dry port inland.' }),
  T({ id: 'demurrage', term: 'Demurrage', cat: 'Ocean & ports', meaning: 'Charges for leaving a container at the terminal beyond the free days. Detention is the charge for keeping the line\'s container outside the terminal too long.', inApp: 'Demurrage meter on the Money page.' }),
  T({ id: 'dcsa', term: 'DCSA', full: 'Digital Container Shipping Association', cat: 'Ocean & ports', meaning: 'A body of carriers that publishes open standards, including Track & Trace event codes such as RECE, CONF, GTIN, LOAD, DEPA, ARRI, DISC.', inApp: 'Ocean portal events; carrier track & trace connector.' }),
  T({ id: 'space-hold', term: 'Space hold', cat: 'Ocean & ports', meaning: 'A carrier reserving space on a sailing before the booking is confirmed.', inApp: "Orion Line's email in the Autopilot." }),

  /* --- Road & inland ----------------------------------------------------------------- */
  T({ id: 'eway', term: 'e-Way bill', cat: 'Road & inland', meaning: 'A GST permit to move goods worth more than ₹50,000 by road. Part A is the goods and parties, Part B the vehicle. Validity is one day per 200 km for regular cargo.', inApp: 'Transporter Fleet & trips; e-way bill draft in the Autopilot.' }),
  T({ id: 'fastag', term: 'FASTag', cat: 'Road & inland', meaning: 'An RFID tag on the windscreen that pays tolls automatically. Its toll reads also show where a truck has passed.', inApp: 'FASTag balance on transporter trucks.' }),
  T({ id: 'puc', term: 'PUC', full: 'Pollution under control certificate', cat: 'Road & inland', meaning: 'A vehicle emissions certificate that must be valid to drive.' }),
  T({ id: 'fitness', term: 'Fitness certificate', cat: 'Road & inland', meaning: 'Proof that a commercial vehicle has passed its roadworthiness test.' }),
  T({ id: 'national-permit', term: 'National permit', cat: 'Road & inland', meaning: 'Lets a goods vehicle operate across Indian states.' }),
  T({ id: 'odc', term: 'ODC', full: 'Over-dimensional cargo', cat: 'Road & inland', meaning: 'Cargo too large or heavy for a standard trailer, needing special trailers, permits and route surveys.' }),
  T({ id: 'gate-slot', term: 'Gate slot', cat: 'Road & inland', meaning: 'A booked time window for a truck to enter the port.' }),
  T({ id: 'magic-link', term: 'Magic link', cat: 'Road & inland', meaning: 'A one-time link the driver opens on their phone, with no app or password, to confirm arrival with a photo.', inApp: 'Driver seat.' }),

  /* --- Money & trade finance --------------------------------------------------------- */
  T({ id: 'lc', term: 'Letter of credit', full: 'LC', cat: 'Money & trade finance', meaning: "The buyer's bank promises to pay the seller when the seller presents exactly the documents the LC lists, on time. Most follow the ICC rules UCP 600.", inApp: 'Exporter Orders & LCs.', see: ['presentation', 'discrepancy'] }),
  T({ id: 'presentation', term: 'Presentation', cat: 'Money & trade finance', meaning: 'Handing the documents an LC requires to the bank to get paid.' }),
  T({ id: 'discrepancy', term: 'Discrepancy', cat: 'Money & trade finance', meaning: "A difference between the documents and what the LC requires. The bank can refuse to pay until it is fixed or waived; it is one of the most common reasons exporters are paid late." }),
  T({ id: 'ebrc', term: 'e-BRC', full: 'Electronic bank realisation certificate', cat: 'Money & trade finance', meaning: 'Proof, issued through DGFT from bank data, that export proceeds were received. Needed for several incentives and GST refunds.' }),
  T({ id: 'realisation', term: 'Export realisation', cat: 'Money & trade finance', meaning: "Receiving the buyer's payment into India. Under FEMA, export proceeds must be realised within a period set by RBI (nine months as standard); banks track it against each shipping bill in EDPMS." }),
  T({ id: 'edpms', term: 'EDPMS', full: 'Export Data Processing and Monitoring System', cat: 'Money & trade finance', meaning: "RBI's system that matches shipping bills with the payments banks receive, and flags exports not yet paid." }),
  T({ id: 'fx', term: 'FX', full: 'Foreign exchange', cat: 'Money & trade finance', meaning: 'Converting between currencies. The prototype uses a fixed demo rate table; a real system stamps the rate and its date on every conversion.' }),
  T({ id: 'lakh-crore', term: 'Lakh / crore', cat: 'Money & trade finance', meaning: 'Indian number units: 1 lakh = 100,000; 1 crore = 10 million (100 lakh).', example: '₹6.8 L is ₹6,80,000.' }),
  T({ id: 'bharat-connect', term: 'Bharat Connect for Business', cat: 'Money & trade finance', meaning: "NPCI's B2B invoicing and payments network in India." }),

  /* --- Carbon ------------------------------------------------------------------------ */
  T({ id: 'co2e', term: 'CO2e', full: 'Carbon dioxide equivalent', cat: 'Carbon', meaning: 'All greenhouse gases expressed as the amount of CO2 with the same warming effect.' }),
  T({ id: 'scope3', term: 'Scope 3', cat: 'Carbon', meaning: "Emissions in a company's value chain that it does not directly produce, such as the freight it pays others to move." }),
  T({ id: 'glec', term: 'GLEC Framework', cat: 'Carbon', meaning: 'The Smart Freight Centre method for calculating logistics emissions consistently across modes; aligned with ISO 14083.' }),
  T({ id: 'tkm', term: 'g CO2e per tonne-km', cat: 'Carbon', meaning: 'Emissions for moving one tonne one kilometre; how transport modes are compared.' }),

  /* --- Data & integrations ----------------------------------------------------------- */
  T({ id: 'api', term: 'API', full: 'Application programming interface', cat: 'Data & integrations', meaning: 'A way for one system to ask another for data or ask it to do something, without a person in between.' }),
  T({ id: 'webhook', term: 'Webhook', cat: 'Data & integrations', meaning: 'A message one system sends another the moment something happens, instead of the other system asking repeatedly.' }),
  T({ id: 'erp', term: 'ERP', full: 'Enterprise resource planning', cat: 'Data & integrations', meaning: "A company's core business software for orders, stock, invoices and accounts (Tally, SAP Business One, Zoho Books, Odoo)." }),
  T({ id: 'tms', term: 'TMS', full: 'Transport management system', cat: 'Data & integrations', meaning: "Software that runs a logistics company's jobs, bookings and billing; Softlink's Logi-Sys is one." }),
  T({ id: 'tally-xml', term: 'Tally voucher XML', cat: 'Data & integrations', meaning: 'The file TallyPrime exports for an invoice (a sales voucher). One Shipment reads it in the browser to fill the export invoice.', inApp: 'Import invoice from Tally, in the Autopilot compliance tab.' }),
  T({ id: 'csv', term: 'CSV', full: 'Comma-separated values', cat: 'Data & integrations', meaning: 'A plain spreadsheet file any system can export.', inApp: 'Spreadsheet import with column mapping on the Connections page.' }),
  T({ id: 'sha256', term: 'SHA-256 fingerprint', full: 'Hash', cat: 'Data & integrations', meaning: 'A short code computed from a file. Any change to the file changes the code, so it proves a document has not been altered.', inApp: 'Documents: chain of custody.' }),
  T({ id: 'sandbox', term: 'Sandbox', cat: 'Data & integrations', meaning: "A test copy of a partner's system with fake data, used to build and test a connection safely." }),
  T({ id: 'structured-output', term: 'Structured output', cat: 'Data & integrations', meaning: 'Asking an AI model to answer in a fixed, checked format (fields and types) rather than free text, so software can rely on it.', inApp: 'Brief parser and booking-email reader on the server.' }),
  T({ id: 'offline-reader', term: 'Offline reader', cat: 'Data & integrations', meaning: 'The rules-based fallback that reads a brief or an email when no AI credentials are set, so the demo always works. Labelled as such.' }),
];

export const GLOSSARY_BY_ID: Record<string, GlossaryTerm> = Object.fromEntries(GLOSSARY.map((t) => [t.id, t]));

/** Case-insensitive search over the term, its expansion, meaning and app note. Exact term hits first. */
export function searchGlossary(query: string, cat: GlossaryCategory | 'All' = 'All'): GlossaryTerm[] {
  const q = query.trim().toLowerCase();
  const pool = cat === 'All' ? GLOSSARY : GLOSSARY.filter((t) => t.cat === cat);
  if (!q) return [...pool].sort((a, b) => a.term.localeCompare(b.term));
  const score = (t: GlossaryTerm) => {
    const term = t.term.toLowerCase();
    if (term === q) return 0;
    if (term.startsWith(q)) return 1;
    if (term.includes(q) || t.full?.toLowerCase().includes(q)) return 2;
    if (t.meaning.toLowerCase().includes(q) || t.inApp?.toLowerCase().includes(q) || t.example?.toLowerCase().includes(q)) return 3;
    return 9;
  };
  return pool
    .map((t) => [score(t), t] as const)
    .filter(([s]) => s < 9)
    .sort((a, b) => a[0] - b[0] || a[1].term.localeCompare(b[1].term))
    .map(([, t]) => t);
}
