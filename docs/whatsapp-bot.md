# WhatsApp bot

An exporter sends one WhatsApp message about a shipment. Within two seconds the bot acknowledges it. It asks only for what is missing, one question at a time, then sends a stage-by-stage plan as WhatsApp messages and a PDF report: who to contact at each stage, in order, what to share with each, the documents to have ready, and the compliance items that gate dispatch.

```text
exporter: 1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory
bot:      Got it. Planning your shipment; your report will arrive in about a minute.
bot:      Question 1 of 4 · What kind of equipment is it?  [ Choose ▾ ]
          ... three more taps or typed answers ...
bot:      *Your shipment plan* · OS-3403   (5 stages, split into WhatsApp-sized messages)
bot:      📄 OneShipment-OS-3403.pdf  Full report: partners, contacts, documents and compliance for OS-3403
```

A full run is saved in `bot/out/` after `npm run bot:dev < bot/tests/e2e-conversation.txt`.

## Status: what is real and what is simulated

| Part | Status |
| --- | --- |
| Parsing, planning, partner choice, compliance, the message and the PDF | Real code, the Autopilot's own modules, tested (136 bot tests) |
| Partners | The **demo network**: 72 fictional companies on `.example` hosts. Every partner is labelled "Demo network · fictional company" |
| Mock transport (`npm run bot:dev`) | Works: CLI chat, `POST /dev/simulate`, transcript and PDFs in `bot/out/` |
| WhatsApp Cloud API transport (`npm run bot:start`) | Written and unit-tested against recorded payloads and a mocked Graph API. **Not yet run against Meta.** The first live test goes to your own number only, after you say go |
| Claude | Optional. Picks a label from a fixed list when no rule fits, and fills missing fields of a brief. Never writes reply text. Without credentials the bot runs on rules alone. Not exercised live in testing |
| Hosting | **Runs only as a dev process today** (`tsx` in a terminal; it stops when the terminal closes). The pm2, systemd and Docker setups below are written for you to use; none is deployed |

## How a message flows

```text
Meta webhook ──► server.ts ──► transport/cloudApi.ts   verify signature, 200 at once, parse, ignore statuses
                                     │
                                     ▼
                               dispatch.ts             drop duplicate ids, queue per sender, apologise on failure
                                     │
                                     ▼
                               pipeline.ts             rate limits, 2,000-character cap, then:
                                 classify.ts           rules first (typos, Hinglish); Claude only picks a label
                                 ack                   "Got it. Planning your shipment..." before any slow work
                                 brief.ts              ask only what is missing, one question at a time
                                 report/build.ts       buildScript(intent, answers): the Autopilot's recommendation
                                 report/message.ts     stage-by-stage text, split at 4,096 characters between stages
                                 report/pdf.ts         pdfkit + DejaVu Sans, deterministic, about 60 KB
```

Every answer comes from the Autopilot's modules (`localParse`, `applyAnswers`, `plan`, `questions`, `buildScript`, `match`, `whyRecommended`, `evaluate`), so the bot and the web app recommend the same partners for the same brief. A test checks that the partners in the message and the PDF equal `buildScript(intent, answers).requests`.

**Follow-ups:**
- *more options for ocean* (or customs, transport, warehouse, on-carriage) lists the next partners for that stage.
- *resend pdf* sends the PDF again.
- *new* starts over.
- *help* shows what the bot does.

Greetings, thanks and off-topic messages get a short reply with an example. Voice notes and files get "I can read typed messages for now".

## Run it locally (mock transport, nothing leaves your machine)

```bash
npm run bot:dev                                   # type messages; the bot answers in the terminal
npm run bot:dev < bot/tests/e2e-conversation.txt  # play a scripted conversation, then exit
npm run bot:test                                  # the bot's tests
```

The mock server also listens on `http://127.0.0.1:8787`:

```bash
curl -s localhost:8787/healthz
curl -s "localhost:8787/dev/simulate?wait=1" -d '{"from":"919800000001","text":"500 t basmati rice from Mundra to Rotterdam by sea"}'
```

`/dev/simulate` exists only on the mock transport and never in production (`NODE_ENV=production`). The mock writes `bot/out/transcript.md` and each PDF to `bot/out/` (gitignored). PDFs there are deleted after 24 hours.

## Set up WhatsApp (Meta)

Menu names are as of late 2026; Meta renames them now and then.

1. **Create the app.** At [developers.facebook.com](https://developers.facebook.com) → *My Apps* → *Create app*, choose the WhatsApp (Business) use case and link or create a Meta Business portfolio.
2. **Get the test number's values.** In the app, open *WhatsApp → API Setup*:
   - **Phone number ID**: this is `WHATSAPP_PHONE_NUMBER_ID`.
   - **Temporary access token**: this is `WHATSAPP_TOKEN`. It expires after about 24 hours. For anything longer, create a system user in *Business Settings → Users → System users*, give it the app and the WhatsApp account, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`.
3. **Add your own number as a recipient.** Meta's test number can only message numbers you verify. On the same *API Setup* page, in the **To** field, choose **Manage phone number list**, add your number, and enter the code WhatsApp sends you. Up to five numbers.
4. **App secret.** *App settings → Basic → App secret → Show*: this is `WHATSAPP_APP_SECRET`. It signs every webhook call (`X-Hub-Signature-256`); the bot rejects anything unsigned or signed with another secret.
5. **Choose a verify token.** Any long random string. Put it in `WHATSAPP_VERIFY_TOKEN` and type the same string into Meta in the next step.
6. **Point the webhook at the bot.** *WhatsApp → Configuration → Webhook → Edit*:
   - Callback URL: `https://<your-host>/webhook`
   - Verify token: the one you chose
   - Press *Verify and save*: Meta calls `GET /webhook` and the bot echoes the challenge.
   - Under *Webhook fields*, subscribe to **messages**.

The webhook needs a **public HTTPS URL** with a valid certificate. On a server, put the bot behind a reverse proxy (Caddy, nginx) or a platform that terminates TLS. For a test from a laptop, a tunnel (cloudflared, ngrok) works, but it exposes your machine to the internet while it runs, so open one only for the test and close it after.

## Environment values

Put them in `.env` at the repo root (gitignored; copy [`.env.example`](../.env.example)). `bot/main.ts` loads it. Never paste them into chat, code, commits or logs. The bot logs only the *names* of missing values.

| Name | What it is | Needed for |
| --- | --- | --- |
| `WHATSAPP_TOKEN` | Graph API access token | Cloud API |
| `WHATSAPP_PHONE_NUMBER_ID` | The sending number's ID | Cloud API |
| `WHATSAPP_VERIFY_TOKEN` | Your chosen webhook verify string | Cloud API |
| `WHATSAPP_APP_SECRET` | App secret, checks webhook signatures | Cloud API |
| `APP_URL` | The deployed web app; every partner says "Contact through One Shipment: APP_URL" | Both (defaults to `http://localhost:5173`) |
| `BOT_PORT` | HTTP port | Both (default 8787) |
| `WHATSAPP_API_VERSION` | Graph API version | Optional (default `v23.0`, in `bot/config.ts`) |
| `ANTHROPIC_API_KEY` | Claude, for labels and missing fields. `ant auth login` works instead | Optional |
| `BOT_CLAUDE=off` | Never call Claude | Optional |
| `NODE_ENV=production` | No message bodies in logs, no `/dev/simulate` | Production |

Without all four `WHATSAPP_*` values, `npm run bot:start` says which are missing and runs the mock instead. Without Claude credentials, the rules-only parser handles everything.

## Run it as a service

`GET /healthz` returns `{"ok":true,"transport":"cloud","uptimeS":…}` for a liveness check. The bot keeps conversation state in memory, so run **one instance**; a restart forgets half-finished conversations (people just send their brief again).

**pm2**

```bash
npm ci
NODE_ENV=production pm2 start npm --name oneshipment-bot -- run bot:start
pm2 save && pm2 startup     # restart on reboot
```

**systemd** (`/etc/systemd/system/oneshipment-bot.service`)

```ini
[Unit]
Description=One Shipment WhatsApp bot
After=network-online.target

[Service]
WorkingDirectory=/srv/oneshipment
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run bot:start
Restart=always
RestartSec=5
User=oneshipment

[Install]
WantedBy=multi-user.target
```

The bot reads `/srv/oneshipment/.env` itself. Then run `sudo systemctl enable --now oneshipment-bot`.

**Docker**

```dockerfile
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production BOT_PORT=8787
EXPOSE 8787
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:8787/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "run", "bot:start"]
```

Pass the values with `--env-file .env`; don't bake them into the image. `tsx` and `pdfkit` are runtime dependencies, so `--omit=dev` keeps what the bot needs.

## Safety and privacy, as built

- **Replies only to the sender, and only after they write.** No proactive messages, so the bot stays inside WhatsApp's 24-hour customer-service window and needs no message templates.
- **Logs** mask phone numbers to the last four digits. Message bodies are logged only outside production. Tokens are never logged.
- **PDFs:** on the Cloud API they are uploaded from memory and never written to disk. The mock writes them to `bot/out/` and deletes them after 24 hours.
- **Limits per sender:**
  - 10 messages a minute, with one notice and then silence;
  - 5 reports an hour (resends count);
  - messages over 2,000 characters are cut, with a note.
- **Duplicates:** Meta retries webhooks; message ids seen in the last 24 hours are dropped.
- **Contacts:** a company, its city and a contact *role* (e.g. "Dispatch desk"). No names, phone numbers or emails are invented. Every contact goes through One Shipment.
- **Compliance** is labelled "Guidance only, confirm with your licensed customs broker" everywhere it appears.

## Limits

- **Coverage.** The demo network covers 21 places (15 in India, 6 in Europe). A brief to anywhere else, Dubai for instance, gets "I could not find that among the places the demo network covers yet".
- **State.** Conversation state and dedupe are in memory, for one instance. `StateStore` (`bot/state.ts`) is an interface, so SQLite or Redis can replace it without touching the pipeline.
- **Input.** Typed text only. Voice notes and documents are answered politely but not read.
- **Compliance basis.** The overall status in a report assumes the sender has no registrations on file (IEC, GSTIN and AD code show as missing). The per-stage status follows the Autopilot's demo exporter profile. The PDF explains the difference.
- **Units.** 40ft containers are read at 20 t each and planned as 20ft units, with a note asking for the real weight.
- **Meta's test number** sends only to up to five verified numbers. Production needs a registered business number and a permanent token.

## Files

```text
bot/
  main.ts            entry: loads .env, picks the transport, starts the server (and the CLI with --cli)
  config.ts          env values, GRAPH_API_VERSION
  server.ts          /healthz, /webhook (cloud), /dev/simulate (mock, dev only)
  dispatch.ts        ack-then-defer, per-sender queue, dedupe, apology
  pipeline.ts        handleIncoming({from, text, source}) → replies
  classify.ts        rules-first labels
  normalize.ts       typos, Hinglish, emoji, container counts
  brief.ts           slot-filling: what is missing, answers, Claude merge
  claude.ts          optional Claude calls (label, missing fields), off for 10 min after a credentials error
  state.ts           StateStore interface, in-memory store with 30-minute expiry
  limits.ts          rate limits, dedupe
  log.ts             masked, body-free production logging
  report/            model.ts, message.ts, pdf.ts, build.ts; fonts/ (DejaVu Sans, with its licence)
  transport/         cloudApi.ts (WhatsApp Cloud API), mock.ts
  tests/             fixtures (40+ synthetic messages), classify, pipeline, transport, report; e2e-conversation.txt
```
