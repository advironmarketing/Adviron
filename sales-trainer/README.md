# 🧨 Ruthless Customer — a sales-training chatbot

A tiny local web app for practicing your sales pitch against an **extremely strict,
ruthless customer**. You type (great with your phone's dictation), and the customer
**reads its replies aloud** using your browser's built-in text-to-speech.

- Output voice only — there is **no microphone / speech-recognition** code.
- Your Anthropic API key stays on a small local server, in a `.env` file, and is
  **never exposed to the browser**.
- The AI is the Anthropic Messages API, model `claude-sonnet-4-6`.

---

## What you'll need

- **Node.js 18 or newer** installed. Check with: `node --version`
  (If it's missing, install the "LTS" version from <https://nodejs.org>.)
- An **Anthropic API key** from <https://console.anthropic.com> → **Settings → API keys**.

---

## Setup — step by step

You only do steps 1–3 once.

**1. Open a terminal in this folder.**

```bash
cd sales-trainer
```

**2. Install the one dependency.**

```bash
npm install
```

**3. Create your `.env` file and paste your key.**

Make a copy of the example file:

```bash
cp .env.example .env
```

Now open the new `.env` file in any text editor. 👉 **This is the moment to paste your
API key.** Replace the placeholder so the line looks like this (your real key starts
with `sk-ant-`):

```
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Save the file. (The `.env` file is git-ignored, so your key won't be committed.)

**4. Start the app.**

```bash
npm start
```

You'll see something like:

```
  Ruthless Customer — sales trainer is running
  API key loaded.

  On this computer:  http://localhost:3000
  On your phone:     http://192.168.1.23:3000   (same Wi-Fi)
```

**5. Open it.** Go to <http://localhost:3000> in your browser. The customer opens
cold with a blunt "convince me." Type your pitch and press **Send** — the reply
appears and is read aloud.

To stop the server, press **Ctrl + C** in the terminal.

---

## Using it from your phone (for dictation)

Phone dictation only types into apps running **on the phone**, so to dictate your
pitch you'll want the app open in your phone's browser:

1. Keep `npm start` running on your computer.
2. On your phone (same Wi-Fi), open the **"On your phone"** address the server
   printed, e.g. `http://192.168.1.23:3000`.
3. Tap the text box, tap the microphone on your phone keyboard, and dictate.

> Note: phones block auto-playing audio until you interact with the page, so the
> very first line may be silent — just tap **🔊 Replay** on it, or send your first
> message, and the voice will work from then on.

---

## Controls

- **What you're selling** (top panel) — describe your product, pricing, features, and
  competitors. This is added to the customer's instructions so it attacks *your*
  specifics. Edits apply to your next message; press **↻ Start / restart** to begin a
  fresh evaluation.
- **Voice** — pick a voice (a lower-pitched one is chosen by default for a stern tone).
- **🔊 Sound on / 🔇 Muted** — toggle the voice on or off.
- **⏹ Stop** — cut off the voice immediately.
- **🔊 Replay** — on each customer reply, replays just that line.
- **Retry** — appears if a request fails (e.g. network blip), and re-sends it.

---

## Troubleshooting

- **"No Anthropic API key found."** — You haven't created `.env` yet, or the key line
  is blank. Do step 3, then restart the server (`Ctrl+C`, then `npm start`).
- **"Your Anthropic API key was rejected (401)."** — The key is wrong, expired, or has
  a typo/extra spaces. Recopy it from the Anthropic Console into `.env`, then restart.
- **"Could not reach Anthropic…"** — Check your internet connection and press Retry.
- **No sound at all** — Make sure it isn't muted, your device volume is up, and try a
  different **Voice**. On iPhone/iPad, tap the page once (e.g. **🔊 Replay**) so the
  browser allows audio.
- **Port already in use** — set a different port: `PORT=3100 npm start`.

---

## How it works (for the curious)

- `server.js` — a tiny Node server (no framework). It serves the page and exposes one
  endpoint, `POST /api/chat`, which forwards your conversation to the Anthropic
  Messages API using the official `@anthropic-ai/sdk`. The full conversation history is
  sent every time, so the customer remembers what you said. The system prompt (the
  customer's personality) lives here, plus whatever you typed in "What you're selling".
- `index.html` — the whole single-page app: chat UI, the text-to-speech (browser
  `speechSynthesis`), and the mute / stop / replay / retry controls. It only ever talks
  to your local server, never directly to Anthropic.
- Your key is read from `.env` on the server. The browser never sees it.
