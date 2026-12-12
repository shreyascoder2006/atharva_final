/**
 * Ten briefs that each play the whole autopilot story offline, with no key: paste one into
 * the autopilot chat, or pick it from "More scenarios". Every partner they reach is in the
 * demo directory (`src/data/providers.ts`), so every gate has someone to ask.
 *
 * All companies, people, prices and statistics in the story are fictional demo data.
 * `logic.test.ts` checks each brief parses offline and replays every partner screen.
 */
import { GOLDEN_TEXT } from './golden';

export interface Scenario {
  id: string;
  title: string;
  /** What to type into the autopilot. */
  prompt: string;
  cargo: 'Defence (controlled)' | 'Explosives (Class 1)' | 'Pharma' | 'Perishable' | 'Hazardous' | 'General';
  /** Origin → port of export → port of discharge → final place. */
  route: string;
  /** What this one shows that the others do not. */
  shows: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'defence-paris',
    title: 'Defence equipment to Paris, by barge, stored near the factory',
    prompt: GOLDEN_TEXT,
    cargo: 'Defence (controlled)',
    route: 'Rajkot → Nhava Sheva → Le Havre → Paris',
    shows: 'All six gates; SCOMET and end-user licences block booking; barge on the Seine; secure bonded storage.',
  },
  {
    id: 'crankshafts-hamburg',
    title: 'Forged crankshafts to Hamburg',
    prompt: 'Ship 18 tonnes of forged crankshafts from our Pune factory via Nhava Sheva to Hamburg by sea, CIF, ready by 20 Jan.',
    cargo: 'General',
    route: 'Pune → Nhava Sheva → Hamburg',
    shows: 'A short, uncontrolled run: one truck, nothing blocking, German import brokers.',
  },
  {
    id: 'pharma-rotterdam',
    title: 'Pharma APIs to Rotterdam, stored 30 days',
    prompt: 'Export 40,000 kg of pharma APIs from our Ahmedabad warehouse via Nhava Sheva to Rotterdam by sea and store them near the port for 30 days.',
    cargo: 'Pharma',
    route: 'Ahmedabad → Nhava Sheva → Rotterdam',
    shows: 'Quantity in kg; bonded, climate-controlled storage at Rotterdam.',
  },
  {
    id: 'tableware-rotterdam',
    title: 'Ceramic tableware from Jaipur via Mundra',
    prompt: 'Ship 60 tonnes of handmade ceramic tableware from our Jaipur factory via Mundra to Rotterdam by sea, FOB, ready by 10 Feb.',
    cargo: 'General',
    route: 'Jaipur → Mundra → Rotterdam',
    shows: 'A Gujarat port instead of Nhava Sheva: north-India trucks, Mundra brokers and the INMUN → NLRTM lane.',
  },
  {
    id: 'shrimp-rotterdam',
    title: 'Frozen shrimp from Coimbatore via Chennai',
    prompt: 'Export 64 tonnes of frozen shrimp from our Coimbatore plant via Chennai to Rotterdam by sea in reefer containers, CIF, ready by 5 Feb.',
    cargo: 'Perishable',
    route: 'Coimbatore → Chennai → Rotterdam',
    shows: 'The east coast: Tamil Nadu trucks, Chennai brokers, a Chennai forwarder and line.',
  },
  {
    id: 'chemicals-berlin',
    title: 'Specialty chemicals to Berlin, by road from Hamburg',
    prompt: 'Export 120 tonnes of specialty chemicals from our Hyderabad plant via Nhava Sheva to Hamburg by sea and then by road to Berlin, FOB.',
    cargo: 'Hazardous',
    route: 'Hyderabad → Nhava Sheva → Hamburg → Berlin',
    shows: 'On-carriage by road in Germany: Hamburg–Berlin hauliers.',
  },
  {
    id: 'rice-marseille',
    title: 'Basmati rice from Ludhiana to Marseille-Fos',
    prompt: 'Export 500 tonnes of basmati rice from our Ludhiana warehouse via Mundra to Marseille by sea, CIF, ready by 1 Mar.',
    cargo: 'General',
    route: 'Ludhiana → Mundra → Marseille-Fos',
    shows: 'A big first mile: 25 trucks from Punjab to Mundra; "our warehouse" is the origin, not a storage request.',
  },
  {
    id: 'knitwear-hamburg',
    title: 'Cotton knitwear from Tirupur, stored 2 weeks in Hamburg',
    prompt: 'Ship 36 tonnes of cotton knitwear from our Tirupur factory via Chennai to Hamburg by sea and store it near the port for 2 weeks, FOB.',
    cargo: 'General',
    route: 'Tirupur → Chennai → Hamburg',
    shows: 'Chennai to Hamburg, then bonded storage measured in weeks, not days.',
  },
  {
    id: 'defence-spares-lehavre',
    title: 'Military vehicle spares to Le Havre, bonded storage',
    prompt: 'Export 240 tonnes of military vehicle spares from our Pune factory via Nhava Sheva to Le Havre by sea and store them in a bonded warehouse near the port for 45 days, DAP.',
    cargo: 'Defence (controlled)',
    route: 'Pune → Nhava Sheva → Le Havre',
    shows: 'Controlled cargo without on-carriage: secure bonded storage in Normandy.',
  },
  {
    id: 'explosives-hamburg',
    title: 'Mining explosives from Nagpur to Hamburg',
    prompt: 'Export 16 tonnes of mining explosives from our Nagpur factory via Nhava Sheva to Hamburg by sea in containers, FCA, ready by 12 Feb.',
    cargo: 'Explosives (Class 1)',
    route: 'Nagpur → Nhava Sheva → Hamburg',
    shows: 'IMDG Class 1: PESO-licensed trucks, Class 1 carriers only, controlled-goods import broker.',
  },
];
