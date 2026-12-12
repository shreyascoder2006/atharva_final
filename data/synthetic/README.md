# Synthetic data, as Excel

Every dataset in the prototype, one workbook per area. **All of it is fictional demo
data**: companies, people, vehicle numbers (a `DEMO` series), prices, statistics and
documents were made up for the prototype. None of it describes a real company.

Regenerate after changing anything in `src/data/` or `src/autopilot/`:

```bash
npm run export:data            # writes data/synthetic/*.xlsx
```

The tables come from [`src/data/syntheticExport.ts`](../../src/data/syntheticExport.ts); the
script [`scripts/export-synthetic-data.mjs`](../../scripts/export-synthetic-data.mjs) writes
the files (bold frozen header, filters, fitted columns).

| Workbook | What is in it |
| --- | --- |
| `partner-network.xlsx` | The 72 partners the autopilot matches: transporters (fleets and owner-drivers), customs brokers, freight forwarders, shipping lines, barge operators and warehouses. Coverage, capabilities, badges, on-time record, rating, capacity and indicative price bands. One sheet per category, plus all and a summary |
| `scenarios.xlsx` | The ten [autopilot scenarios](../../docs/SCENARIOS.md): prompts, what the offline reader takes from each, and every gate each opens, with its partners, what is shared, what is withheld and the cost range |
| `places.xlsx` | The gazetteer: cities and ports the offline reader resolves, with region codes and UN/LOCODEs |
| `compliance-and-invoices.xlsx` | Compliance rules (who provides what, at which stage, whether it blocks), the demo exporter profile, and the demo invoice lines and buyers by cargo type and country |
| `shipments.xlsx` | The flagship shipment: places, routes, milestones, documents, escrow, disruptions, port congestion, ULIP connectors, CO₂ factors, the seed feed |
| `fleet.xlsx` | Fleet Command shipments and the ambient routes on the globe |
| `portfolio.xlsx` | The watchlist and its trends |
| `partners-and-quotes.xlsx` | Collaboration partners, quotes and the priority presets used to score them |
| `finance.xlsx` | Costs by category, demurrage, budgets and invoices |
| `bookings-filings-trips.xlsx` | Sailings, bookings, LCs, filing stages and trucks |
| `messages.xlsx` | Message channels and seed messages |
| `lanes.xlsx` | Trade lanes |
| `document-xray.xlsx` | Document x-ray sets |
| `glossary.xlsx` | The 119 glossary terms and their categories |
