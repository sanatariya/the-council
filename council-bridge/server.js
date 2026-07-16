require('dotenv').config();
const express = require('express');
const fs      = require('fs');
const path    = require('path');
const { execFile } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const { runCouncil } = require('./council');

const app = express();
app.use(express.json({ limit: '50kb' }));

const CONTEXT_FILE  = path.join(__dirname, 'context', 'standing.md');
const SESSIONS_FILE = path.join(__dirname, 'sessions.json');
const API_KEY       = process.env.COUNCIL_GEMINI_API_KEY;
const PORT          = parseInt(process.env.PORT || '4012', 10);
const OPENCLAW      = '/home/sanat/.nvm/versions/node/v22.22.3/bin/openclaw';
const COUNCIL_TIMEOUT_MS = 12 * 60 * 1000; // watchdog: no council runs longer than 12 min

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

// ── Session store — persisted to disk so restarts don't lose verdicts ────────
const sessions = new Map();

function saveSessions() {
  try {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(Object.fromEntries(sessions)), 'utf8');
  } catch (e) { log('[sessions] save failed:', e.message); }
}

function loadSessions() {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return;
    const data = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    for (const [id, s] of Object.entries(data)) sessions.set(id, s);
  } catch (e) { log('[sessions] load failed:', e.message); }
}

// ── Verdict delivery — push via openclaw, no polling required ─────────────────
function formatForChannel(channel, text) {
  if (channel !== 'whatsapp') return text;
  // WhatsApp renders no markdown headers — convert to bold
  return text
    .replace(/^#{1,4}\s*(.+)$/gm, '*$1*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*');
}

function deliver(notify, text, id) {
  const channel = String(notify.channel || '').trim().toLowerCase();
  const target  = String(notify.target  || '').trim();
  if (!channel || !target) {
    log(`[deliver] ${id} skipped — missing channel/target`);
    return;
  }
  const message = formatForChannel(channel, text);
  const args = ['message', 'send', '--channel', channel, '--target', target, '--message', message, '--json'];
  execFile(OPENCLAW, args, { timeout: 60000 }, (err, stdout, stderr) => {
    if (err) {
      log(`[deliver] ${id} FAILED channel=${channel} target=${target}: ${stderr || err.message}`);
      // one retry after 30s — transient gateway restarts shouldn't eat verdicts
      setTimeout(() => {
        execFile(OPENCLAW, args, { timeout: 60000 }, (err2, _o, stderr2) => {
          if (err2) log(`[deliver] ${id} retry FAILED: ${stderr2 || err2.message}`);
          else log(`[deliver] ${id} retry ok channel=${channel} target=${target}`);
        });
      }, 30000);
      return;
    }
    log(`[deliver] ${id} ok channel=${channel} target=${target}`);
  });
}

function readStanding() {
  return fs.existsSync(CONTEXT_FILE) ? fs.readFileSync(CONTEXT_FILE, 'utf8') : '';
}

// ── Health ──────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'council-bridge', port: PORT });
});

// ── Standing context ────────────────────────────────────────────────────────
app.get('/context', (_req, res) => {
  res.json({ content: readStanding() });
});

app.post('/context', (req, res) => {
  const { content } = req.body;
  if (typeof content !== 'string') return res.status(400).json({ error: 'content must be a string' });
  fs.writeFileSync(CONTEXT_FILE, content, 'utf8');
  res.json({ ok: true });
});

// ── Council — async; delivers verdict via notify target when done ────────────
app.post('/council', (req, res) => {
  const { topic, context, notify } = req.body;
  if (!topic) return res.status(400).json({ error: 'topic is required' });
  if (!API_KEY) return res.status(500).json({ error: 'COUNCIL_GEMINI_API_KEY not set' });

  const id = uuidv4();
  const session = { status: 'pending', startedAt: Date.now(), topic: String(topic).slice(0, 120) };
  if (notify && notify.channel && notify.target) session.notify = { channel: notify.channel, target: notify.target };
  sessions.set(id, session);
  saveSessions();
  log(`[council] ${id} started topic="${session.topic.slice(0, 60)}" notify=${session.notify ? session.notify.channel + ':' + session.notify.target : 'none'}`);

  const watchdog = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`council timed out after ${COUNCIL_TIMEOUT_MS / 60000} minutes`)), COUNCIL_TIMEOUT_MS)
  );

  Promise.race([runCouncil(API_KEY, topic, context || '', readStanding()), watchdog])
    .then(verdict => {
      const s = sessions.get(id) || session;
      Object.assign(s, { status: 'done', verdict, finishedAt: Date.now() });
      sessions.set(id, s);
      saveSessions();
      log(`[council] ${id} done in ${Math.round((Date.now() - s.startedAt) / 1000)}s`);
      if (s.notify) deliver(s.notify, `🏛️ *Council verdict*\n\n${verdict}`, id);
    })
    .catch(err => {
      const s = sessions.get(id) || session;
      Object.assign(s, { status: 'error', error: err.message, finishedAt: Date.now() });
      sessions.set(id, s);
      saveSessions();
      log(`[council] ${id} ERROR: ${err.message}`);
      if (s.notify) deliver(s.notify, `⚠️ The council could not complete its deliberation (${err.message}). Please try again.`, id);
    });

  res.json({ council_id: id, status: 'pending', poll: `/council/${id}`, delivery: session.notify ? 'push' : 'poll' });
});

app.get('/council/:id', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'council session not found' });
  res.json(session);
});

// Cleanup sessions older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  let changed = false;
  for (const [id, s] of sessions.entries()) {
    if (s.startedAt < cutoff) { sessions.delete(id); changed = true; }
  }
  if (changed) saveSessions();
}, 30 * 60 * 1000);

// ── Boot: recover state, notify owners of councils killed by the restart ─────
loadSessions();
for (const [id, s] of sessions.entries()) {
  if (s.status === 'pending') {
    Object.assign(s, { status: 'error', error: 'council-bridge restarted mid-deliberation', finishedAt: Date.now() });
    log(`[boot] ${id} orphaned pending session marked as error`);
    if (s.notify) deliver(s.notify, '⚠️ The council was interrupted by a service restart. Please ask again.', id);
  }
}
saveSessions();

app.listen(PORT, '127.0.0.1', () => {
  log(`council-bridge listening on 127.0.0.1:${PORT}`);
});
