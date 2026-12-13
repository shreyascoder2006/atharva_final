/**
 * Realistic synthetic WhatsApp messages from exporters: typos, Hinglish, several facts in
 * one line, missing places, container counts, off-topic, greetings, emoji, a very long
 * message. All invented for tests: no real person or company.
 */
import type { AskKey } from '../brief';
import type { Label } from '../classify';

export interface Fixture {
  id: string;
  /** What makes the message hard. */
  kind: string;
  text: string;
  label: Label;
  /** A follow-up question is open for this sender. */
  waiting?: boolean;
  /** What the rules must read from it, for shipment queries. */
  expect?: {
    commodity?: string;
    tonnes?: number;
    origin?: string;
    destination?: string;
    mode?: 'sea' | 'air';
    /** The first question the bot asks, or null when it goes straight to the report. */
    firstAsk?: AskKey | null;
    incoterm?: string;
    readyDate?: string;
  };
}

const LONG_PREAMBLE =
  'Hello team, hope you are doing well. We are a mid-size manufacturer and have been exporting for about eleven years, mostly to Europe, ' +
  'and our previous forwarder has become unreliable on response times, so we are looking at new partners for the coming season. ' +
  'Our factory runs two shifts and the goods are packed on pallets, shrink wrapped, with moisture absorbers in every container. ';

export const FIXTURES: Fixture[] = [
  {
    id: 'full-brief',
    kind: 'every essential in one line',
    text: '1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory',
    label: 'shipment_query',
    expect: { commodity: 'defence equipment', tonnes: 1000, origin: 'Pune', destination: 'Le Havre', mode: 'sea', firstAsk: 'equipmentType' },
  },
  {
    id: 'typos-1',
    kind: 'typos in the verb, the unit and the port',
    text: 'need to shp 500 tonns basmati rice from mundra to rotterdm by sea',
    label: 'shipment_query',
    expect: { commodity: 'basmati rice', tonnes: 500, origin: 'Mundra', destination: 'Rotterdam', mode: 'sea', firstAsk: 'cargoForm' },
  },
  {
    id: 'typos-2',
    kind: 'typos everywhere, "by see"',
    text: 'shipmnt of 300 tonnes ceramic tiles frm Mundra to Roterdam by see',
    label: 'shipment_query',
    expect: { commodity: 'ceramic tiles', tonnes: 300, origin: 'Mundra', destination: 'Rotterdam', mode: 'sea' },
  },
  {
    id: 'typos-3',
    kind: 'misspelt verb, containers and city',
    text: 'exprot 25 contianers of cotton garments from tirupur to hamberg',
    label: 'shipment_query',
    expect: { tonnes: 500, origin: 'Tirupur', destination: 'Hamburg', firstAsk: 'mainMode' },
  },
  {
    id: 'typos-4',
    kind: 'US spelling, no "from", misspelt port',
    text: 'plz send 1000 ton defense equipments pune to le harve',
    label: 'shipment_query',
    expect: { commodity: 'defence equipment', tonnes: 1000, origin: 'Pune', destination: 'Le Havre', firstAsk: 'mainMode' },
  },
  {
    id: 'hinglish-1',
    kind: 'Hinglish: se / tak, bhejna hai, ship se',
    text: 'Pune se Hamburg tak 500 ton steel pipes bhejna hai, ship se',
    label: 'shipment_query',
    expect: { commodity: 'steel pipes', tonnes: 500, origin: 'Pune', destination: 'Hamburg', mode: 'sea' },
  },
  {
    id: 'hinglish-2',
    kind: 'Hinglish with a Hindi cargo word',
    text: 'mujhe 200 ton chawal Mundra se Rotterdam bhejna hai',
    label: 'shipment_query',
    expect: { commodity: 'rice', tonnes: 200, origin: 'Mundra', destination: 'Rotterdam', firstAsk: 'mainMode' },
  },
  {
    id: 'hinglish-3',
    kind: 'Hinglish, lakh kg, storage in days',
    text: 'Chennai se Hamburg tak 2 lakh kg cotton yarn, 30 din ke liye storage chahiye',
    label: 'shipment_query',
    expect: { commodity: 'cotton yarn', tonnes: 200, origin: 'Chennai', destination: 'Hamburg' },
  },
  {
    id: 'hinglish-4',
    kind: 'Hinglish, by ship',
    text: 'Ludhiana se Rotterdam 150 ton bicycle parts bhejne hai by ship',
    label: 'shipment_query',
    expect: { tonnes: 150, origin: 'Ludhiana', destination: 'Rotterdam', mode: 'sea' },
  },
  {
    id: 'no-origin',
    kind: 'missing origin',
    text: 'export 300 t chemicals to Hamburg',
    label: 'shipment_query',
    expect: { commodity: 'chemicals', tonnes: 300, destination: 'Hamburg', firstAsk: 'origin' },
  },
  {
    id: 'no-destination',
    kind: 'missing destination',
    text: '500 t basmati rice from Mundra by sea',
    label: 'shipment_query',
    expect: { commodity: 'basmati rice', tonnes: 500, origin: 'Mundra', mode: 'sea', firstAsk: 'destination' },
  },
  {
    id: 'uncovered-destination',
    kind: 'a destination the demo network does not cover',
    text: 'mujhe 200 ton chawal Mundra se Dubai bhejna hai',
    label: 'shipment_query',
    expect: { commodity: 'rice', tonnes: 200, origin: 'Mundra', firstAsk: 'destination' },
  },
  {
    id: 'no-places',
    kind: 'containers, a place outside the network, no destination',
    text: 'we have 40 containers of spices ready in Kochi',
    label: 'shipment_query',
    expect: { commodity: 'spices', tonnes: 800, firstAsk: 'origin' },
  },
  {
    id: 'containers',
    kind: '"50 containers", no weight, no "from"',
    text: '50 containers basmati rice Mundra to Rotterdam',
    label: 'shipment_query',
    expect: { commodity: 'basmati rice', tonnes: 1000, origin: 'Mundra', destination: 'Rotterdam', firstAsk: 'mainMode' },
  },
  {
    id: '1000-ton',
    kind: '"1000 ton"',
    text: '1000 ton machinery from Chennai to Marseille by sea',
    label: 'shipment_query',
    expect: { commodity: 'machinery', tonnes: 1000, origin: 'Chennai', destination: 'Marseille-Fos', mode: 'sea' },
  },
  {
    id: '1k-tons',
    kind: '"1k tons"',
    text: '1k tons machinery from Chennai to Marseille by sea',
    label: 'shipment_query',
    expect: { tonnes: 1000, origin: 'Chennai', destination: 'Marseille-Fos', mode: 'sea' },
  },
  {
    id: 'multi-fact',
    kind: 'many facts: equipment, places, date, Incoterm, storage',
    text: 'Need to move 25 x 20ft of pharma from Ahmedabad to Rotterdam, ready 10 March, FOB, plus 30 days storage near the port',
    label: 'shipment_query',
    expect: { commodity: 'pharma', tonnes: 500, origin: 'Ahmedabad', destination: 'Rotterdam', firstAsk: 'mainMode', incoterm: 'FOB', readyDate: '10 March' },
  },
  {
    id: 'multi-fact-40ft',
    kind: '40ft containers, ready date and Incoterm',
    text: '20 x 40ft containers of auto parts from Chennai to Hamburg, ready by 5 Feb, CIF',
    label: 'shipment_query',
    expect: { tonnes: 400, origin: 'Chennai', destination: 'Hamburg', firstAsk: 'mainMode', incoterm: 'CIF', readyDate: '5 Feb' },
  },
  {
    id: 'emoji',
    kind: 'emoji mixed into the brief',
    text: '🚢 500 t rice 🍚 from Mundra ➡️ Hamburg by sea 🙏',
    label: 'shipment_query',
    expect: { commodity: 'rice', tonnes: 500, origin: 'Mundra', destination: 'Hamburg', mode: 'sea' },
  },
  {
    id: 'commodity-only',
    kind: 'only the cargo',
    text: 'I want to export mangoes',
    label: 'shipment_query',
    expect: { commodity: 'mangoes', firstAsk: 'quantity' },
  },
  {
    id: 'new-delhi',
    kind: '"New Delhi" must not read as "new"',
    text: 'New Delhi to Hamburg 20 t textiles by air',
    label: 'shipment_query',
    expect: { commodity: 'textiles', tonnes: 20, origin: 'New Delhi', destination: 'Hamburg', mode: 'air' },
  },
  {
    id: 'cargo-first',
    kind: 'cargo before the weight',
    text: 'spare parts 40 t from Pune to Hamburg',
    label: 'shipment_query',
    expect: { tonnes: 40, origin: 'Pune', destination: 'Hamburg', firstAsk: 'mainMode' },
  },
  {
    id: 'price-question',
    kind: 'a price question that is really a brief with gaps',
    text: 'how much does it cost to ship a container to Rotterdam?',
    label: 'shipment_query',
    expect: { destination: 'Rotterdam', firstAsk: 'commodity' },
  },
  {
    id: 'very-long',
    kind: 'very long (over the 2,000-character cap), the brief at the start',
    text: `200 t ceramic tiles from Mundra to Rotterdam by sea. ${LONG_PREAMBLE.repeat(7)}`,
    label: 'shipment_query',
    expect: { commodity: 'ceramic tiles', tonnes: 200, origin: 'Mundra', destination: 'Rotterdam', mode: 'sea' },
  },
  { id: 'greeting', kind: 'greeting', text: 'Hi', label: 'greeting' },
  { id: 'greeting-hindi', kind: 'greeting in Hindi with an emoji', text: 'namaste 🙏', label: 'greeting' },
  { id: 'greeting-morning', kind: 'greeting', text: 'Good morning!', label: 'greeting' },
  { id: 'thanks', kind: 'thanks', text: 'thank you so much', label: 'greeting' },
  { id: 'help', kind: 'help', text: 'help', label: 'help' },
  { id: 'help-question', kind: 'help as a question', text: 'what can you do?', label: 'help' },
  { id: 'off-topic-weather', kind: 'off-topic, names a covered city', text: "what's the weather in Mumbai today?", label: 'out_of_scope' },
  { id: 'off-topic-food', kind: 'off-topic', text: 'can you recommend a good restaurant', label: 'out_of_scope' },
  { id: 'off-topic-money', kind: 'off-topic with a shipping verb', text: 'send me money', label: 'out_of_scope' },
  { id: 'new', kind: 'start over', text: 'new', label: 'new' },
  { id: 'start-over', kind: 'start over in words', text: 'start over', label: 'new' },
  { id: 'resend', kind: 'resend', text: 'resend pdf', label: 'resend' },
  { id: 'resend-words', kind: 'resend in words', text: 'pls send the report again', label: 'resend' },
  { id: 'more-ocean', kind: 'more options for a stage', text: 'more options for ocean', label: 'more_options' },
  { id: 'more-customs', kind: 'other partners for a stage', text: 'other partners for customs', label: 'more_options' },
  { id: 'answer-place', kind: 'a bare place, answering a question', text: 'Mundra', label: 'answer', waiting: true },
  { id: 'answer-date', kind: 'a date and an Incoterm, answering a question', text: 'FOB, ready 15 Jan', label: 'answer', waiting: true },
  {
    id: 'new-brief-while-waiting',
    kind: 'a whole new brief while a question is open',
    text: '300 t chemicals from Hyderabad to Berlin by sea',
    label: 'shipment_query',
    waiting: true,
    expect: { commodity: 'chemicals', tonnes: 300, origin: 'Hyderabad', destination: 'Berlin', mode: 'sea' },
  },
];
