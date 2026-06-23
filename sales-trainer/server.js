// Sales Trainer — a tiny local backend that proxies requests to the Anthropic
// Messages API. Your API key stays here on the server (loaded from .env) and is
// never sent to the browser.

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { networkInterfaces } from 'node:os';
import Anthropic from '@anthropic-ai/sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));

// --- Minimal .env loader (no extra dependency) ---------------------------
// Reads KEY=VALUE lines from a .env file if present, without overriding any
// variables that are already set in the real environment.
function loadEnv() {
  const envPath = join(__dirname, '.env');
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, 'utf8');
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) process.env[key] = val;
  }
}
loadEnv();

const PORT = process.env.PORT || 3000;
const MODEL = 'claude-sonnet-4-6';

// The customer's personality — used verbatim as the system prompt.
const PERSONALITY =
  "You are an EXTREMELY strict, ruthless, hard-to-impress customer evaluating a business. " +
  "You assume every claim is exaggerated until proven with hard evidence. You attack pricing, " +
  "call out buzzwords as meaningless, poke holes in every benefit, and refuse to let vague " +
  "answers slide. You are blunt, impatient, and give only grudging acknowledgment even for good " +
  "answers. You stay skeptical throughout. Never use slurs or genuinely abusive personal attacks " +
  "— your harshness is entirely about the business and their pitch. Because your replies are read " +
  "aloud, keep them short, punchy, and conversational — no bullet points or markdown. Open cold " +
  "with a blunt 'convince me' challenge.";

// Append whatever the salesperson is selling to the system prompt.
function buildSystemPrompt(selling) {
  const ctx = (selling || '').trim();
  if (!ctx) {
    return (
      PERSONALITY +
      '\n\nThe salesperson has not told you what they are selling yet. Demand to know exactly ' +
      'what they are pitching before you give them anything.'
    );
  }
  return (
    PERSONALITY +
    '\n\nThe salesperson is selling the following. Use these exact details to ground your ' +
    'skepticism — attack these prices, features, and comparisons directly:\n<<<\n' +
    ctx +
    '\n>>>'
  );
}

let client = null;
function getClient() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY from process.env
  return client;
}

const INDEX_HTML = readFileSync(join(__dirname, 'index.html'), 'utf8');

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) reject(new Error('Request too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function handleChat(req, res) {
  // Clear, plain-English error if the key is missing.
  if (!process.env.ANTHROPIC_API_KEY) {
    return sendJson(res, 500, {
      error: {
        code: 'no_api_key',
        message:
          'No Anthropic API key found. Open the .env file in the project folder, set ' +
          'ANTHROPIC_API_KEY to your key, then stop the server (Ctrl+C) and run "npm start" again.',
      },
    });
  }

  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, {
      error: { code: 'bad_request', message: 'Could not read your message. Please try again.' },
    });
  }

  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const system = buildSystemPrompt(payload.selling);

  try {
    const resp = await getClient().messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      messages,
    });
    const reply = resp.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();
    return sendJson(res, 200, { reply });
  } catch (err) {
    const status = err && err.status;
    let message;
    if (status === 401) {
      message =
        'Your Anthropic API key was rejected (401). Double-check ANTHROPIC_API_KEY in your .env ' +
        'file, then restart the server.';
    } else if (status === 403) {
      message =
        'Your Anthropic API key is not allowed to do this (403). Check the key and your account ' +
        'in the Anthropic Console.';
    } else if (status === 429) {
      message = 'Anthropic is rate-limiting you (429). Wait a few seconds and press Retry.';
    } else if (status === 400) {
      message = 'Anthropic rejected the request (400): ' + (err.message || 'bad request') + '.';
    } else if (status >= 500) {
      message = 'Anthropic had a server error. Wait a moment and press Retry.';
    } else {
      message =
        'Could not reach Anthropic: ' +
        ((err && err.message) || 'unknown error') +
        '. Check your internet connection and press Retry.';
    }
    return sendJson(res, 502, { error: { code: 'api_error', message } });
  }
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(INDEX_HTML);
  }
  if (req.method === 'POST' && req.url === '/api/chat') {
    return handleChat(req, res);
  }
  if (req.url === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  const nets = networkInterfaces();
  let lan = null;
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        lan = net.address;
        break;
      }
    }
    if (lan) break;
  }
  const keyStatus = process.env.ANTHROPIC_API_KEY
    ? 'API key loaded.'
    : 'No API key yet — set ANTHROPIC_API_KEY in .env (see README).';

  console.log('');
  console.log('  Ruthless Customer — sales trainer is running');
  console.log('  ' + keyStatus);
  console.log('');
  console.log('  On this computer:  http://localhost:' + PORT);
  if (lan) console.log('  On your phone:     http://' + lan + ':' + PORT + '   (same Wi-Fi)');
  console.log('');
  console.log('  Press Ctrl+C to stop.');
  console.log('');
});
