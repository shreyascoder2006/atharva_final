# Autopilot scenarios

Ten briefs that each play the whole autopilot story offline, with no Claude key. Each one
reaches partners in the demo directory at every stage, so every approval gate has someone
to ask, and every replay shows the partner screens: the transporter's dispatch desk, the
truck checks and e-way bill, the broker's clearance desk, the sailings card, the shipping
line's booking portal and the booking email.

**How to run one:** open the workspace, choose the Exporter seat, open the gold Autopilot,
then pick it under **More scenarios** (the first three are also under **Try one**), or paste
the prompt. Answer the follow-up chips, then **Start autopilot**. Nothing is sent to anyone:
the partners are fictional and the replies are simulated.

The list lives in [`src/autopilot/scenarios.ts`](../src/autopilot/scenarios.ts).
`logic.test.ts` checks that each one parses offline, opens exactly the gates its plan has,
asks at least one partner at each, picks only partners the directory page shows, and
replays every partner screen. The same data is in
[`data/synthetic/scenarios.xlsx`](../data/synthetic/scenarios.xlsx), with the parsed brief and
every gate's partners and cost range.

| # | Scenario | Cargo | Route | What it shows |
| --- | --- | --- | --- | --- |
| 1 | Defence equipment to Paris, by barge, stored near the factory | Defence (controlled) | Rajkot → Nhava Sheva → Le Havre → Paris | All six gates; SCOMET and end-user licences block booking; barge on the Seine; secure bonded storage |
| 2 | Forged crankshafts to Hamburg | General | Pune → Nhava Sheva → Hamburg | A short, uncontrolled run: one truck, nothing blocking, German import brokers |
| 3 | Pharma APIs to Rotterdam, stored 30 days | Pharma | Ahmedabad → Nhava Sheva → Rotterdam | Quantity in kg; bonded, climate-controlled storage at Rotterdam |
| 4 | Ceramic tableware from Jaipur via Mundra | General | Jaipur → Mundra → Rotterdam | A Gujarat port instead of Nhava Sheva: north-India trucks, Mundra brokers, the INMUN → NLRTM lane |
| 5 | Frozen shrimp from Coimbatore via Chennai | Perishable | Coimbatore → Chennai → Rotterdam | The east coast: Tamil Nadu trucks, Chennai brokers, a Chennai forwarder and line |
| 6 | Specialty chemicals to Berlin, by road from Hamburg | Hazardous | Hyderabad → Nhava Sheva → Hamburg → Berlin | On-carriage by road in Germany |
| 7 | Basmati rice from Ludhiana to Marseille-Fos | General | Ludhiana → Mundra → Marseille-Fos | 25 trucks from Punjab; "our warehouse" is the origin, not a storage request |
| 8 | Cotton knitwear from Tirupur, stored 2 weeks in Hamburg | General | Tirupur → Chennai → Hamburg | Bonded storage measured in weeks |
| 9 | Military vehicle spares to Le Havre, bonded storage | Defence (controlled) | Pune → Nhava Sheva → Le Havre | Controlled cargo without on-carriage; secure bonded storage in Normandy |
| 10 | Mining explosives from Nagpur to Hamburg | Explosives (Class 1) | Nagpur → Nhava Sheva → Hamburg | IMDG Class 1: PESO-licensed trucks, Class 1 carriers only, a controlled-goods import broker |

## The prompts

1. I want to export 1000 tons of defence equipments to paris france by water I also want to store the materials at the factory at france and I also want to transport my goods from my rajkot warehouse to mumbai port so transports facilites are required here also. *(The demo brief, written as a shipper might type it.)*
2. Ship 18 tonnes of forged crankshafts from our Pune factory via Nhava Sheva to Hamburg by sea, CIF, ready by 20 Jan.
3. Export 40,000 kg of pharma APIs from our Ahmedabad warehouse via Nhava Sheva to Rotterdam by sea and store them near the port for 30 days.
4. Ship 60 tonnes of handmade ceramic tableware from our Jaipur factory via Mundra to Rotterdam by sea, FOB, ready by 10 Feb.
5. Export 64 tonnes of frozen shrimp from our Coimbatore plant via Chennai to Rotterdam by sea in reefer containers, CIF, ready by 5 Feb.
6. Export 120 tonnes of specialty chemicals from our Hyderabad plant via Nhava Sheva to Hamburg by sea and then by road to Berlin, FOB.
7. Export 500 tonnes of basmati rice from our Ludhiana warehouse via Mundra to Marseille by sea, CIF, ready by 1 Mar.
8. Ship 36 tonnes of cotton knitwear from our Tirupur factory via Chennai to Hamburg by sea and store it near the port for 2 weeks, FOB.
9. Export 240 tonnes of military vehicle spares from our Pune factory via Nhava Sheva to Le Havre by sea and store them in a bonded warehouse near the port for 45 days, DAP.
10. Export 16 tonnes of mining explosives from our Nagpur factory via Nhava Sheva to Hamburg by sea in containers, FCA, ready by 12 Feb.

## Writing your own

The offline reader knows the places in [`gazetteer.ts`](../src/autopilot/gazetteer.ts):
Rajkot, Ahmedabad, Pune, Jaipur, Ludhiana, Hyderabad, Nagpur, Coimbatore, Tirupur, New Delhi
and Mumbai inland; Nhava Sheva, Mundra, Pipavav and Chennai as ports of export; Le Havre,
Marseille-Fos, Hamburg and Rotterdam as ports of discharge; Paris and Berlin inland. A brief
plays every partner screen when it names an inland origin in India, an Indian port, a
foreign port or inland city, and "by sea". Add "store … for N days" for a warehouse stage.
Where no partner in the demo directory covers a leg, the replay says so and asks for no
approval.
