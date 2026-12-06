// Zero-dependency dev server: serves the app and streams AI output from any provider.
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dirs = [here, path.join(here, 'public')];
const PORT = process.env.PORT || 5173;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

// Plain http(s) request instead of fetch(): slow local models never hit fetch's 5-minute header timeout.
function open(url, headers, body, signal) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), lib = u.protocol === 'https:' ? https : http, data = JSON.stringify(body);
    const req = lib.request(u, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers } }, res => {
      if (res.statusCode < 400) { res.on('error', () => {}); return resolve(res); }
      let b = ''; res.on('data', c => b += c);
      res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} reject(new Error(j?.error?.message || (typeof j.error === 'string' ? j.error : '') || j.message || `HTTP ${res.statusCode}`)); });
    });
    req.on('error', reject); req.end(data);
  });
}
async function* lines(res) {
  const dec = new TextDecoder(); let buf = '', i;
  for await (const c of res) { buf += dec.decode(c, { stream: true }); while ((i = buf.indexOf('\n')) >= 0) { yield buf.slice(0, i).trim(); buf = buf.slice(i + 1); } }
  if (buf.trim()) yield buf.trim();
}
async function* sse(res) {
  for await (const l of lines(res)) if (l.startsWith('data:')) { const d = l.slice(5).trim(); if (d && d !== '[DONE]') { const j = JSON.parse(d); if (j.error) throw new Error(j.error.message || String(j.error)); yield j; } }
}
const msgs = (system, prompt) => [{ role: 'system', content: system }, { role: 'user', content: prompt }];

async function* openaiLike(base, { apiKey, model, system, prompt }, signal) {
  const res = await open(`${base.replace(/\/$/, '')}/chat/completions`, apiKey ? { Authorization: `Bearer ${apiKey}` } : {}, { model, stream: true, messages: msgs(system, prompt) }, signal);
  for await (const j of sse(res)) { const t = j.choices?.[0]?.delta?.content; if (t) yield t; }
}
const gens = {
  async *ollama({ baseUrl, model, system, prompt }, signal) {
    const ctx = Math.min(16384, Math.max(4096, Math.ceil((system.length + prompt.length) / 3) + 3000));
    const body = { model, stream: true, think: false, keep_alive: '30m', options: { num_ctx: ctx, temperature: 0.2 }, messages: msgs(system, prompt) };
    // "localhost" can resolve to IPv6 (::1) while Ollama listens on 127.0.0.1, so try 127.0.0.1 first.
    const u = new URL(baseUrl || 'http://localhost:11434'); let res, last;
    for (const h of u.hostname === 'localhost' ? ['127.0.0.1', 'localhost'] : [u.hostname]) {
      u.hostname = h;
      try { res = await open(`${u.origin}/api/chat`, {}, body, signal); break; }
      catch (e) {
        if (/think/i.test(e.message) && body.think === false) { delete body.think; try { res = await open(`${u.origin}/api/chat`, {}, body, signal); break; } catch (e2) { e = e2; } }
        last = e; if (e.code !== 'ECONNREFUSED') throw e;
      }
    }
    if (!res) throw last;
    for await (const l of lines(res)) { if (!l) continue; const j = JSON.parse(l); if (j.error) throw new Error(j.error); if (j.message?.content) yield j.message.content; }
  },
  openai: (a, s) => openaiLike('https://api.openai.com/v1', a, s),
  custom: (a, s) => openaiLike(a.baseUrl, a, s),
  async *anthropic({ apiKey, model, system, prompt }, signal) {
    const res = await open('https://api.anthropic.com/v1/messages', { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: 8000, stream: true, system, messages: [{ role: 'user', content: prompt }] }, signal);
    for await (const j of sse(res)) if (j.type === 'content_block_delta' && j.delta?.text) yield j.delta.text;
  },
  async *gemini({ apiKey, model, system, prompt }, signal) {
    const res = await open(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`, {},
      { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }, signal);
    for await (const j of sse(res)) for (const p of j.candidates?.[0]?.content?.parts || []) if (p.text) yield p.text;
  },
};

const explain = e => e.code === 'ECONNREFUSED' ? `Cannot connect to ${e.address}:${e.port}. If this is Ollama, run "ollama serve".`
  : e.code === 'ENOTFOUND' ? `Cannot reach ${e.hostname}. Check your internet connection and base URL.` : (e.message || String(e));
const readBody = req => new Promise(r => { let b = ''; req.on('data', c => b += c); req.on('end', () => r(b)); });
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'POST' && url.pathname === '/api/generate') {
      let a; try { a = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'Bad request' }); }
      if (!gens[a.provider]) return json(res, 400, { error: 'Unknown provider' });
      const ac = new AbortController(); let timer;
      const bump = ms => { clearTimeout(timer); timer = setTimeout(() => ac.abort(new Error(`The model sent nothing for ${Math.round(ms / 60000)} minutes. Try a smaller model or shorter input.`)), ms); };
      res.on('close', () => { clearTimeout(timer); ac.abort(); });
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' }); res.flushHeaders?.();
      bump(900000); // first token may take a while on CPU (model load + reading the prompt)
      try { for await (const d of gens[a.provider](a, ac.signal)) { bump(180000); res.write(JSON.stringify({ d }) + '\n'); } }
      catch (e) { const why = ac.signal.aborted && ac.signal.reason instanceof Error ? ac.signal.reason.message : explain(e); if (!res.destroyed) res.write(JSON.stringify({ error: why }) + '\n'); }
      clearTimeout(timer); return res.end();
    }
    if (req.method === 'POST' && url.pathname === '/api/test') {   // quick connection test for the chosen provider
      let a; try { a = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'Bad request' }); }
      if (!gens[a.provider]) return json(res, 400, { error: 'Unknown provider' });
      const ac = new AbortController(), t0 = Date.now(); let reply = '';
      const timer = setTimeout(() => ac.abort(new Error('No reply within 90 seconds. The model may still be loading, try again.')), 90000);
      try {
        for await (const d of gens[a.provider]({ ...a, system: 'You are a connection test. Reply with the single word OK.', prompt: 'Reply with OK' }, ac.signal)) { reply += d; if (reply.length >= 8) break; }
        clearTimeout(timer); ac.abort();
        return json(res, 200, { ok: true, ms: Date.now() - t0, reply: reply.trim().slice(0, 60) });
      } catch (e) { clearTimeout(timer); return json(res, 200, { ok: false, error: ac.signal.aborted && ac.signal.reason instanceof Error ? ac.signal.reason.message : explain(e) }); }
    }
    if (req.method === 'POST' && url.pathname === '/api/pdf') {   // compile the LaTeX: local TeX first, then an online TeX Live
      let tex; try { tex = JSON.parse(await readBody(req)).tex; } catch {}
      if (!tex) return json(res, 400, { error: 'No LaTeX received' });
      const send = (buf, how) => { const pages = (buf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length; res.writeHead(200, { 'Content-Type': 'application/pdf', 'X-Compiled-With': how, 'X-Pages': String(pages), 'Access-Control-Expose-Headers': 'X-Compiled-With, X-Pages' }); return res.end(buf); };
      const why = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tailora-')); fs.writeFileSync(path.join(dir, 'main.tex'), tex);
      try {
        const run = (cmd, args) => new Promise(r => execFile(cmd, args, { cwd: dir, timeout: 180000 }, (e, so, se) => r({ e, log: String(so || '') + String(se || '') })));
        const f = path.join(dir, 'main.pdf'); let installed = false;
        for (const [cmd, args] of [['pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'main.tex']], ['tectonic', ['main.tex']]]) {
          let r = await run(cmd, args); if (r.e && r.e.code === 'ENOENT') continue; installed = true;
          if (!fs.existsSync(f) && /miktex/i.test(r.log)) r = await run(cmd, ['--enable-installer', ...args]);   // MiKTeX: auto-install missing packages
          if (fs.existsSync(f)) return send(fs.readFileSync(f), cmd);
          const errs = r.log.split('\n').filter(l => /^!|^l\.\d+/.test(l)).slice(0, 6).map(l => l.trim()).join('  ');
          return json(res, 422, { error: `LaTeX error: ${errs || cmd + ' could not compile the document'}` });
        }
        if (!installed) why.push('LaTeX is not installed on this computer (Windows: winget install MiKTeX.MiKTeX, then restart npm run dev)');
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
      try {
        const fd = new FormData(); fd.append('filecontents[]', tex); fd.append('filename[]', 'document.tex'); fd.append('engine', 'pdflatex'); fd.append('return', 'pdf');
        const r = await fetch('https://texlive.net/cgi-bin/latexcgi', { method: 'POST', body: fd, signal: AbortSignal.timeout(90000) });
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.subarray(0, 4).toString() === '%PDF') return send(buf, 'texlive.net');
        const errs = buf.toString('utf8').split('\n').filter(l => /^!|^l\.\d+/.test(l)).slice(0, 6).map(l => l.trim()).join('  ');
        why.push(errs ? `LaTeX error: ${errs}` : 'the online LaTeX service rejected the document');
      } catch (e) { why.push(`the online LaTeX service is unreachable (${e.cause?.code || e.message})`); }
      return json(res, 501, { error: why.join('; ') });
    }
    if (url.pathname === '/api/ollama/models') {
      const base = (url.searchParams.get('baseUrl') || 'http://localhost:11434').replace(/\/$/, '');
      const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(4000) });
      return json(res, 200, { models: (await r.json()).models.map(m => m.name) });
    }
  } catch (e) { return json(res, 500, { error: String(e.message || e) }); }

  let name = decodeURIComponent(url.pathname);
  if (name === '/' || !path.extname(name)) name = '/index.html';
  name = path.basename(name); if (name === 'favicon.ico') name = 'favicon.svg';
  const file = dirs.map(d => path.join(d, name)).find(f => fs.existsSync(f));
  if (!file || !types[path.extname(file)]) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end(`Not found: ${name}. Keep index.html, style.css and app.js in the same folder as server.js.`);
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `\n  Port ${PORT} is busy. Run: PORT=3000 npm run dev (Windows: set PORT=3000 && npm run dev)\n` : e); process.exit(1); })
  .listen(PORT, () => console.log(`\n  Resume Tailor running -> http://localhost:${PORT}\n`));
