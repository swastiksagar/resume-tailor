const $ = id => document.getElementById(id);
const PROVIDERS = {
  ollama:    { name: 'Ollama',    model: 'llama3.1',          base: 'http://localhost:11434',        key: false, note: 'Local · runs on your machine' },
  openai:    { name: 'OpenAI',    model: 'gpt-4o-mini',       base: '',                              key: true,  note: 'Cloud · needs an API key' },
  anthropic: { name: 'Anthropic', model: 'claude-sonnet-4-5', base: '',                              key: true,  note: 'Cloud · needs an API key' },
  gemini:    { name: 'Gemini',    model: 'gemini-2.0-flash',  base: '',                              key: true,  note: 'Cloud · needs an API key' },
  custom:    { name: 'Custom',    model: 'openai/gpt-4o-mini', base: 'https://openrouter.ai/api/v1', key: true,  note: 'OpenRouter, Groq, LM Studio, vLLM…' },
};
const store = JSON.parse(localStorage.getItem('tailora') || '{}');
let active = PROVIDERS[store.active] ? store.active : 'ollama';
const cfg = p => ({ model: PROVIDERS[p].model, baseUrl: PROVIDERS[p].base, apiKey: '', ...(store[p] || {}) });
const save = () => { store.active = active; store[active] = { model: $('model').value, baseUrl: $('baseUrl').value, apiKey: $('apiKey').value }; localStorage.setItem('tailora', JSON.stringify(store)); chips(); };
const chips = () => { $('chipProv').textContent = PROVIDERS[active].name; $('chipModel').textContent = $('model').value || '–'; };
const status = (t, c = 'ok') => { const s = $('chipStatus'); s.textContent = t; s.className = c; };

let toastT;
function toast(msg, kind = '') { const t = $('toast'); t.textContent = msg; t.className = 'toast show ' + kind; clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', kind === 'err' ? 9000 : 4000); }
function log(text, cls = '') {
  const d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = text;
  const t = document.createElement('time'); t.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); d.append(t);
  $('log').append(d); $('log').scrollTop = 1e9; if (cls === 'err') toast(text, 'err');
}

// ---- providers ----
function initProviders() {
  $('provider').innerHTML = Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}">${p.name}${k === 'custom' ? ' (OpenAI-compatible)' : ''}</option>`).join('');
  $('provider').onchange = () => { save(); active = $('provider').value; load(); save(); };
}
function load() {
  $('provider').value = active;
  const p = PROVIDERS[active], c = cfg(active);
  $('model').value = c.model; $('apiKey').value = c.apiKey; $('baseUrl').value = c.baseUrl;
  $('keyRow').hidden = !p.key; $('baseRow').hidden = !(active === 'ollama' || active === 'custom');
  $('refresh').hidden = active !== 'ollama'; $('provNote').textContent = p.note; chips();
  if (active === 'ollama') loadModels(true);
}
async function loadModels(quiet) {
  try {
    const r = await fetch('/api/ollama/models?baseUrl=' + encodeURIComponent($('baseUrl').value));
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    $('models').innerHTML = j.models.map(m => `<option value="${m}">`).join('');
    if (j.models.length && !j.models.includes($('model').value)) { $('model').value = j.models[0]; save(); }
    log(`Ollama is running with ${j.models.length} model(s): ${j.models.join(', ')}`); status('Ready');
  } catch { if (!quiet) log('Could not reach Ollama. Start it with "ollama serve" and check the base URL.', 'err'); status('Ollama offline', 'err'); }
}

// ---- keyword match ----
const STOP = new Set('the and for with that this you your are our will from have has not but all can who they their about into more other than such also using use used work working years year experience role team join looking ability strong skills including etc able must should would need needs plus well new best high good great across within while through over per via what when where which any may one two its was were been being his her them these those out off too very both each only own same just most many much make made help helps build building'.split(' '));
const toks = t => (t.toLowerCase().match(/[a-z][a-z0-9+#.\-]{1,}/g) || []).map(w => w.replace(/[.\-]+$/, ''));
function keywords(jd) {
  const f = {}; toks(jd).forEach(w => { if (w.length > 2 && !STOP.has(w)) f[w] = (f[w] || 0) + 1; });
  return Object.entries(f).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 25).map(e => e[0]);
}
function score(kws, text) { const s = new Set(toks(text)); const hit = kws.filter(k => s.has(k)); return { pct: kws.length ? Math.round(hit.length / kws.length * 100) : 0, hit: new Set(hit) }; }
function setStat(id, bid, val, pct, suffix = '') { $(id).textContent = val + suffix; $(bid).innerHTML = `<i style="width:${pct}%"></i>`; }

// ---- output rendering (preview + LaTeX) ----
let curR = null, raf, userPre = '';
let genTex = '', texDirty = false;
function show(R) { curR = R; $('pv').innerHTML = toHtml(R); $('out').value = genTex = toTex(R, userPre); texDirty = true; }
const showSoon = fn => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => show(fn())); };
const slug = () => ((curR && curR.name) || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume';
function needOutput() { if (!curR || !curR.sections.length) { toast('Tailor a resume first.', 'err'); return false; } return true; }
function setTab(v) { document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.v === v)); $('pv').hidden = v !== 'pv'; $('pdfView').hidden = v !== 'pdf'; $('edView').hidden = v !== 'out'; document.querySelector('.outgrid').classList.toggle('wide', v === 'out'); }

// ---- tailoring: the AI only rewrites bullet wording. Headings, entries, dates and design always come from your resume. ----
const fmt = s => s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
let busy = false, ctrl = null, hinted = false;

function progress(pct, label) {
  pct = Math.round(pct);
  $('prog').hidden = false; $('progFill').style.width = pct + '%'; $('progPct').textContent = pct + '%'; $('progLbl').textContent = label;
  if (busy) { status(`Tailoring ${pct}%`, 'busy'); $('go').textContent = `Stop · ${pct}%`; }
}
function resetOutput() {
  ['sBefore', 'sAfter', 'sAdded'].forEach((id, i) => setStat(id, ['bBefore', 'bAfter', 'bAdded'][i], '–', 0));
  $('missing').innerHTML = ''; $('changes').hidden = true; $('changesBody').textContent = ''; $('insightHint').hidden = false; $('prog').hidden = true;
  $('outMeta').textContent = 'Tailoring from the start…'; setPdf(null, 'Tailoring… the LaTeX PDF is compiled when the rewrite finishes.');
}

// ---- compiled LaTeX PDF ----
let pdf = { url: '', blob: null, how: '' };
function setPdf(blob, note, how = '') {
  if (pdf.url) URL.revokeObjectURL(pdf.url);
  pdf = { url: blob ? URL.createObjectURL(blob) : '', blob, how };
  for (const v of [$('pdfView'), $('edPdf')]) {
    v.innerHTML = '';
    if (blob) {
      if (v.id === 'pdfView') { const bar = document.createElement('div'); bar.className = 'pdfbar'; bar.textContent = `Compiled from your LaTeX template${how ? ' · ' + how : ''}`; v.append(bar); }
      const fr = document.createElement('iframe'); fr.title = 'Compiled LaTeX PDF'; fr.src = pdf.url; v.append(fr);
    } else { const p = document.createElement('p'); p.className = 'empty'; p.textContent = note; v.append(p); }
  }
}
async function compileOnce(tex) {
  const r = await fetch('/api/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tex }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
  return { blob: await r.blob(), how: r.headers.get('X-Compiled-With') || '', pages: +r.headers.get('X-Pages') || 1 };
}
// Compile; if the resume spills onto a second page, tighten the line spacing a little and recompile (design stays the same).
async function compilePdf() {
  const base = $('out').value, FIT = ['', '\\linespread{0.96}\n', '\\linespread{0.92}\n', '\\linespread{0.92}\n\\addtolength{\\textheight}{0.3in}\n'];
  const first = await compileOnce(base); first.fit = 0;
  if (first.pages <= 1) return first;
  for (let k = 1; k < FIT.length; k++) {
    const tex = base.replace('\\begin{document}', FIT[k] + '\\begin{document}'), r = await compileOnce(tex);
    if (r.pages <= 1) { $('out').value = tex; r.fit = k; return r; }
  }
  return first;   // could not fit on one page: keep the design untouched
}
const howName = h => h === 'texlive.net' ? 'TeX Live online' : h;
const pdfNote = r => `${howName(r.how)}${r.fit ? ' · fitted to one page with slightly tighter spacing' : ''}${r.pages > 1 ? ` · ${r.pages} pages (your content is longer than one page)` : ''}`;
async function autoCompile() {
  setPdf(null, 'Compiling your LaTeX…'); status('Compiling PDF…', 'busy');
  try { const r = await compilePdf(); setPdf(r.blob, '', pdfNote(r)); texDirty = false; edState(`Compiled · ${r.pages} page${r.pages > 1 ? 's' : ''} · ${howName(r.how)}`, 'ok'); setTab('pdf'); toast(r.pages > 1 ? 'LaTeX PDF compiled (2 pages).' : 'LaTeX PDF compiled on one page.'); }
  catch (e) { setPdf(null, `Could not compile the LaTeX PDF: ${e.message}. You can also use Open in Overleaf. The Preview tab shows the same layout.`); log(`PDF compile: ${e.message}`, 'err'); }
  status('Ready');
}

// ---- tailoring: one bullet at a time, so any model works. Structure and design always come from your resume. ----
const BULLET_SYSTEM = `You rewrite ONE resume bullet so it fits a job description.
Rules:
- Keep every fact, tool, number and result from the bullet. Use the job description's wording where it is truthful.
- Never add tools, skills, numbers, employers or claims that are not in the bullet or in the CANDIDATE FACTS.
- Start with a strong action verb. One sentence, no longer than the original bullet.
- Output ONLY the rewritten bullet. No quotes, no label, no explanation.`;
function cleanBullet(t) {
  t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const ls = t.split('\n').map(x => x.trim()).filter(x => x && !/^(here('|’)?s|here is|sure|certainly|okay|rewritten|revised|tailored|new bullet|output)\b[^.]*:?\s*$/i.test(x) && !/:$/.test(x));
  return (ls[0] || '').replace(/^(?:rewritten|revised|new)?\s*bullet\s*:\s*/i, '').replace(/^[-*\u2022\d.)\s]+/, '').replace(/\*\*|__|`/g, '').replace(/^["'\u201C]+|["'\u201D]+$/g, '').trim();
}
function checkRewrite(orig, cand, allowed, jdD) {
  if (!cand) return 'empty reply';
  if (cand.toLowerCase() === orig.toLowerCase()) return 'unchanged';
  if (cand.length < orig.length * 0.5 || cand.length > orig.length * 1.25 + 12) return 'longer than the original';
  for (const t of toks(cand)) if (!allowed.has(t) && (/\d/.test(t) || jdD.has(t))) return `it added "${t}", which is not in your resume or profile`;
  for (const w of cand.split(/\s+/).slice(1)) { const x = w.replace(/^[("\u201C]+|[.,;:)"\u201D]+$/g, ''); if (/^[A-Z][A-Za-z0-9+#.\-]+$/.test(x) && !allowed.has(x.toLowerCase())) return `it added "${x}", which is not in your resume or profile`; }
  return '';
}
async function ask(system, prompt, signal) {   // one model call, returns the full text
  const c = cfg(active);
  const r = await fetch('/api/generate', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    provider: active, model: $('model').value, apiKey: $('apiKey').value, baseUrl: $('baseUrl').value || c.baseUrl, system, prompt }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '', i;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; const m = JSON.parse(line); if (m.error) throw new Error(m.error); if (m.d) out += m.d; }
  }
  return out;
}
async function tailor() {
  if (busy) { ctrl.abort(); return; }
  let resumeText = $('resume').value.trim(); const jd = $('jd').value.trim();
  if (!resumeText || !jd) { log('Add both a resume and a job description first.', 'err'); return; }
  if (/\\begin\{document\}|\\documentclass/.test(resumeText)) { userPre = preambleOf(resumeText); resumeText = texToMd(resumeText); $('resume').value = resumeText; }
  const R0 = structureResume(resumeText);   // always tailors the ORIGINAL resume, never a previous result
  if (!R0.sections.length) { log("Couldn't find sections like Education, Experience or Projects in your resume. Upload your LaTeX .zip or .tex, or add those headings.", 'err'); return; }
  const C = JSON.parse(JSON.stringify(R0)), targets = editGroups(C).filter(g => !g.skills).flatMap(g => g.arr.map((b, i) => ({ g, i, orig: b })));
  if (!targets.length) { log('No bullet points found in your resume to tailor.', 'err'); return; }
  if (PROVIDERS[active].key && !$('apiKey').value) { openSettings('ai'); log(`Add your ${PROVIDERS[active].name} API key in Settings.`, 'err'); return; }
  save();
  const P = profileToP(), kws = keywords(jd), before = score(kws, plainText(R0)), hits = t => score(kws, t).hit.size;
  const prep = R => tailorStatic(R, P, jd, toks, STOP, hits);
  const allowed = new Set(toks([plainText(R0), P.skills.join(' '), P.facts.join(' '), P.certs.flat().join(' '), (P.projs || []).map(p => [p.name, p.tech, ...p.bullets].join(' ')).join(' '), (P.exps || []).map(e => [e.title, e.company, ...e.bullets].join(' ')).join(' ')].join(' ')));
  const jdD = new Set(toks(jd).filter(t => t.length > 2 && !STOP.has(t) && !GENERIC.has(t)));
  const facts = [...P.skills.length ? ['Tools and skills: ' + P.skills.join(', ')] : [], ...P.facts.map(f => '- ' + f)].join('\n');
  resetOutput(); setStat('sBefore', 'bBefore', before.pct, before.pct, '%');
  busy = true; ctrl = new AbortController(); setTab('pv'); show(prep(C).R);   // skills / projects / certifications are tailored instantly
  $('cardOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const t0 = Date.now(); let done = 0, changed = 0, hardFails = 0; const skipped = [];
  const update = () => { const s = Math.round((Date.now() - t0) / 1000); progress(5 + 90 * done / targets.length, done ? `Rewriting bullet ${Math.min(done + 1, targets.length)} of ${targets.length} · ${fmt(s)}` : `Loading the model · ${fmt(s)}`); };
  const tick = setInterval(update, 1000); update();
  log(`Tailor this resume from the start for the job description. Using ${PROVIDERS[active].name} · ${$('model').value}`, 'me');
  const finish = () => {
    const { R, notes } = prep(C); show(R);
    const after = score(kws, plainText(R)), added = [...after.hit].filter(k => !before.hit.has(k)).length;
    setStat('sAfter', 'bAfter', after.pct, after.pct, '%'); setStat('sAdded', 'bAdded', added, kws.length ? added / kws.length * 100 : 0);
    $('insightHint').hidden = true; $('outMeta').textContent = `Tailored for this role · ${changed} of ${targets.length} bullets rewritten`;
    $('missing').innerHTML = kws.map(k => `<span class="kw ${after.hit.has(k) ? (before.hit.has(k) ? '' : 'add') : 'miss'}">${k}</span>`).join('');
    const bits = [`Rewrote ${changed} of ${targets.length} bullets for this job.`];
    if (skipped.length) bits.push(`Kept ${skipped.length} bullets as written (${[...new Set(skipped.map(x => x.why.split(',')[0]))].slice(0, 3).join('; ')}).`);
    if (notes.skills.length) bits.push(`Added to Technical Skills (from your projects or profile): ${notes.skills.join(', ')}.`);
    if (notes.certs.length) bits.push(`Added certification from your profile: ${notes.certs.join(', ')}.`);
    if (notes.projects.length) bits.push(`Added project from your profile: ${notes.projects.join(', ')}.`);
    if (notes.exps.length) bits.push(`Added experience from your profile: ${notes.exps.join(', ')}.`);
    if (notes.links.length) bits.push(`Added to your header from your profile: ${notes.links.join(', ')}.`);
    bits.push('Rewrote the skills section for this job and ranked skills, projects and certifications by relevance.');
    const miss = kws.filter(k => !after.hit.has(k));
    if (miss.length) bits.push(`Still missing from your resume: ${miss.join(', ')}. If you really have these, add them in Settings > Personal configuration and tailor again.`);
    $('changes').hidden = false; $('changesBody').textContent = bits.join('\n');
    return after;
  };
  try {
    for (const t of targets) {
      let cand = '';
      try {
        cand = cleanBullet(await ask(BULLET_SYSTEM, `JOB DESCRIPTION:\n${jd.slice(0, 2500)}\n\nCANDIDATE FACTS (true):\n${facts || '(none)'}\n\nBULLET:\n${t.orig}\n\nREWRITTEN BULLET:`, ctrl.signal));
        hardFails = 0;
      } catch (e) { if (e.name === 'AbortError') throw e; if (++hardFails >= 2) throw e; }
      const why = checkRewrite(t.orig, cand, allowed, jdD);
      if (!why) { t.g.arr[t.i] = cand; changed++; showSoon(() => prep(C).R); } else skipped.push({ why, cand });
      done++; update();
    }
    clearInterval(tick); const after = finish();
    busy = false; progress(100, `Done in ${fmt(Math.round((Date.now() - t0) / 1000))}`);
    log(`Done. Rewrote ${changed} of ${targets.length} bullets. Keyword match ${before.pct}% → ${after.pct}%.`); toast(`Tailored. Keyword match ${before.pct}% → ${after.pct}%`);
    if (skipped.length) log(`Kept ${skipped.length} bullets as written. Example: ${skipped[0].why}${skipped[0].cand ? ` — "${skipped[0].cand.slice(0, 90)}"` : ''}`);
    if (!changed) log('The model did not produce any usable rewrite. Try a larger model in Settings. Skills, projects and certifications were still tailored.', 'err');
    status('Ready'); await autoCompile();
  } catch (e) {
    const aborted = e.name === 'AbortError'; finish();   // keep what was tailored so far
    if (aborted) log('Stopped. Kept the tailoring done so far.'); else log(`The model step failed: ${e.message}. Skills, projects and certifications were still tailored.`, 'err');
    status(aborted ? 'Ready' : 'Error', aborted ? 'ok' : 'err'); $('prog').hidden = true;
  } finally { clearInterval(tick); busy = false; $('go').textContent = 'Tailor my resume'; }
}

// ---- resume import (PDF, DOCX, TEX, ZIP, TXT, MD) ----
async function extractPdf(buf) {
  if (!window.pdfjsLib) throw new Error('PDF reader failed to load. Check your internet connection and reload.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise; let out = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent(); let y = null, x = 0;
    for (const it of tc.items) {
      if (!it.str && !it.hasEOL) continue;
      const iy = it.transform[5], ix = it.transform[4];
      if (y !== null) { const gap = y - iy; if (Math.abs(gap) > 2) out += gap > 22 ? '\n\n' : '\n'; else if (ix - x > 1 && !out.endsWith(' ') && !it.str.startsWith(' ')) out += ' '; }
      out += it.str; y = iy; x = ix + it.width;
    }
    out += '\n\n';
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
async function loadResume(f) {
  const ext = f.name.split('.').pop().toLowerCase();
  try {
    let text;
    if (ext === 'pdf') { userPre = ''; text = await extractPdf(await f.arrayBuffer()); setOrig('pdf', f); }
    else if (ext === 'docx') { if (!window.mammoth) throw new Error('DOCX reader failed to load. Check your internet connection and reload.'); text = (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value; setOrig('text', text); }
    else if (ext === 'zip') {
      if (!window.JSZip) throw new Error('ZIP reader failed to load. Check your internet connection and reload.');
      const z = await JSZip.loadAsync(await f.arrayBuffer()), names = Object.keys(z.files).filter(n => /\.tex$/i.test(n) && !z.files[n].dir);
      if (!names.length) throw new Error('No .tex file found inside the zip.');
      { const src = await z.files[names.find(n => /(^|\/)main\.tex$/i.test(n)) || names[0]].async('string'); setOrig('text', src); userPre = preambleOf(src); text = texToMd(src); }
    }
    else if (ext === 'tex') { const src = await f.text(); setOrig('text', src); userPre = preambleOf(src); text = texToMd(src); }
    else if (['txt', 'md', 'text'].includes(ext)) { text = await f.text(); setOrig('text', text); }
    else throw new Error('Unsupported file type. Use PDF, DOCX, TEX, ZIP, TXT or MD.');
    if (!text.trim()) throw new Error('No text found. A scanned PDF is just an image, so export a text-based PDF or paste the text.');
    $('resume').value = text; $('resume').dispatchEvent(new Event('input')); log(`Loaded ${f.name}. Select Preview to see it.`); toast(`Loaded ${f.name}. Select Preview to see it.`);
  } catch (e) { log(`Could not read ${f.name}: ${e.message}`, 'err'); }
}

// ---- exports ----
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
$('copy').onclick = async () => { if (!needOutput()) return; try { await navigator.clipboard.writeText($('out').value); toast('LaTeX copied to clipboard.'); } catch { setTab('out'); $('out').select(); toast('Press Ctrl+C to copy the selected LaTeX.'); } };
$('dlTex').onclick = () => { if (!needOutput()) return; download(`${slug()}-resume.tex`, $('out').value, 'application/x-tex'); toast('Downloaded the .tex file.'); };
$('overleaf').onclick = () => {
  if (!needOutput()) return;
  const f = document.createElement('form'); f.method = 'post'; f.action = 'https://www.overleaf.com/docs'; f.target = '_blank';
  for (const [k, v] of [['encoded_snip', encodeURIComponent($('out').value)], ['snip_name', `${slug()}-resume.tex`], ['engine', 'pdflatex']]) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.append(i); }
  document.body.append(f); f.submit(); f.remove();
};
$('dlPdf').onclick = async () => {
  if (!needOutput()) return;
  try {
    if (!pdf.blob || texDirty) { toast('Compiling your LaTeX to PDF…'); const r = pdf.blob ? Object.assign(await compileOnce($('out').value), { fit: 0 }) : await compilePdf(); setPdf(r.blob, '', pdfNote(r)); texDirty = false; }
    download(`${slug()}-resume.pdf`, pdf.blob, 'application/pdf'); setTab('pdf'); toast('Downloaded the PDF, compiled from your LaTeX template.'); return;
  } catch (e) { log(`PDF compile failed: ${e.message}.`, 'err'); }
  // no LaTeX available: fall back to the browser's print dialog using the template-style preview
  setTab('pv'); $('printRoot').innerHTML = toHtml(curR);
  const old = document.title; document.title = `${slug()}-resume`;
  window.onafterprint = () => { document.title = old; $('printRoot').innerHTML = ''; window.onafterprint = null; };
  toast('LaTeX could not be compiled, so choose "Save as PDF" in the print dialog. For the exact template PDF use Open in Overleaf.');
  setTimeout(() => window.print(), 400);
};


// ---- live LaTeX editor ----
let liveT, compiling = false, queued = false;
const edState = (t, kind = '') => { $('edState').textContent = t; $('edState').className = kind; };
async function liveCompile() {
  if (compiling) { queued = true; return; }
  compiling = true; const tex = $('out').value; edState('Compiling…', 'busy');
  try { const r = await compileOnce(tex); texDirty = $('out').value !== tex; setPdf(r.blob, '', pdfNote({ ...r, fit: 0 })); edState(`Compiled · ${r.pages} page${r.pages > 1 ? 's' : ''} · ${howName(r.how)}`, 'ok'); }
  catch (e) { edState(e.message, 'err'); }   // the last good PDF stays visible
  compiling = false; if (queued) { queued = false; liveCompile(); }
}
$('out').addEventListener('input', () => {
  texDirty = true; clearTimeout(liveT);
  if (!$('liveOn').checked) return edState('Edited. Select Compile to update the PDF.');
  edState('Editing…'); liveT = setTimeout(liveCompile, pdf.how === 'texlive.net' ? 3000 : 1200);
});
$('out').addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input')); } });
$('edCompile').onclick = () => { clearTimeout(liveT); liveCompile(); };
$('edReset').onclick = () => { if (!genTex) return; $('out').value = genTex; texDirty = true; clearTimeout(liveT); liveCompile(); toast('Reset to the generated LaTeX.'); };

// ---- test connection ----
$('testConn').onclick = async () => {
  const r = $('testRes'), set = (t, k) => { r.textContent = t; r.className = 'testres ' + k; };
  if (PROVIDERS[active].key && !$('apiKey').value) return set('Add your API key first.', 'err');
  save(); set('Testing…', 'busy'); $('testConn').disabled = true;
  try {
    const res = await fetch('/api/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: active, model: $('model').value, apiKey: $('apiKey').value, baseUrl: $('baseUrl').value || cfg(active).baseUrl }) });
    const j = await res.json();
    if (j.ok) { set(`Connected to ${PROVIDERS[active].name} (${$('model').value}) in ${(j.ms / 1000).toFixed(1)}s${j.reply ? `. The model replied: "${j.reply}"` : '.'}`, 'ok'); status('Ready'); }
    else { set(`Connection failed: ${j.error}`, 'err'); }
  } catch (e) { set(`Connection failed: ${e.message}`, 'err'); }
  $('testConn').disabled = false;
};

// ---- wiring ----
const NAV = { tailor: 'stats', resume: 'cardResume', job: 'cardJd', output: 'cardOut' };
let lastNav = 'tailor';
const setNav = t => document.querySelectorAll('#nav button').forEach(x => x.classList.toggle('on', x.dataset.t === t));
function setSet(v) { document.querySelectorAll('#stabs .tab').forEach(b => b.classList.toggle('on', b.dataset.s === v)); $('setAi').hidden = v !== 'ai'; $('setMe').hidden = v !== 'me'; }
function openSettings(tab) { setSet(typeof tab === 'string' ? tab : 'ai'); $('settings').hidden = false; setNav('settings'); }
function closeSettings() { $('settings').hidden = true; save(); setNav(lastNav); }
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => {
  if (b.dataset.t === 'settings') return openSettings('ai');
  lastNav = b.dataset.t; setNav(lastNav); const el = $(NAV[lastNav]);
  if (lastNav === 'tailor') $('panel').scrollTo({ top: 0, behavior: 'smooth' }); else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  if (lastNav === 'resume' || lastNav === 'job') el.querySelector('textarea').focus({ preventScroll: true });
});
document.querySelectorAll('.chipbtn').forEach(b => b.onclick = () => openSettings('ai'));
$('closeSet').onclick = closeSettings;
$('settings').addEventListener('click', e => { if (e.target === $('settings')) closeSettings(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('settings').hidden) closeSettings(); if (!$('pvModal').hidden) $('pvModal').hidden = true; } });
document.querySelectorAll('#stabs .tab').forEach(b => b.onclick = () => setSet(b.dataset.s));

// ---- personal configuration: LinkedIn-style fill-in-the-blanks ----
const EMPTY = () => ({ basics: { headline: '', location: '', linkedin: '', github: '', website: '' }, about: '', skills: [], certs: [], exps: [], projs: [], other: '' });
let profile = (() => {
  try { const p = JSON.parse(localStorage.getItem('tailoraProfile2')); if (p) return { ...EMPTY(), ...p, basics: { ...EMPTY().basics, ...p.basics } }; } catch {}
  const p = EMPTY(), old = localStorage.getItem('tailoraProfile');   // migrate the older free-text profile
  if (old) { const o = parseProfile(old); p.skills = o.skills; p.certs = o.certs.map(([name, issuer, date]) => ({ name, issuer: issuer || '', date: date || '' })); p.other = o.facts.join('\n'); }
  return p;
})();
const saveProfile = () => localStorage.setItem('tailoraProfile2', JSON.stringify(profile));
const ea = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const getP = path => path.split('.').reduce((o, k) => o[k], profile);
const setP = (path, v) => { const ks = path.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], profile)[last] = v; };
const NEW = { certs: () => ({ name: '', issuer: '', date: '' }), exps: () => ({ title: '', company: '', location: '', dates: '', bullets: '' }), projs: () => ({ name: '', tech: '', dates: '', bullets: '' }) };
function renderProfile() {
  const f = (path, label, ph) => `<label>${label}<input data-k="${path}" value="${ea(getP(path))}" placeholder="${ea(ph)}"></label>`;
  const cell = (l, i, fld, ph) => `<input data-f="${fld}" placeholder="${ea(ph)}" value="${ea(profile[l][i][fld])}">`;
  const sec = (t, hint, body) => `<div class="pf-sec"><h4>${t}</h4>${hint ? `<p class="fine">${hint}</p>` : ''}${body}</div>`;
  $('profForm').innerHTML =
    sec('Profile', '', `<div class="pf-grid">${[['basics.headline', 'Headline', 'e.g. Aspiring SOC Analyst | Blue Team'], ['basics.location', 'Location', 'City, Country'], ['basics.linkedin', 'LinkedIn', 'linkedin.com/in/your-handle'], ['basics.github', 'GitHub', 'github.com/your-handle']].map(x => f(...x)).join('')}</div>${f('basics.website', 'Website or portfolio', 'yourname.dev')}`) +
    sec('About', 'A few sentences about you. The AI may draw on true facts from here.', `<textarea data-k="about" rows="3" placeholder="e.g. Blue-team learner with hands-on SIEM and vulnerability management labs…">${ea(profile.about)}</textarea>`) +
    sec('Skills', 'Tools, technologies and skills you really have. Type one and press Enter.', `<div class="chiplist">${profile.skills.map((x, i) => `<span class="sk-chip">${ea(x)}<button data-rmskill="${i}" aria-label="Remove ${ea(x)}">×</button></span>`).join('')}<input id="skillIn" class="sk-in" placeholder="Add a skill, then press Enter"></div>`) +
    sec('Licenses & certifications', '', profile.certs.map((c, i) => `<div class="pf-row" data-l="certs" data-i="${i}">${cell('certs', i, 'name', 'Name')}${cell('certs', i, 'issuer', 'Issuing organization')}${cell('certs', i, 'date', 'Issued (e.g. July 2025)')}<button class="x" data-del="certs:${i}" aria-label="Remove">×</button></div>`).join('') + '<button class="addbtn" data-add="certs">+ Add certification</button>') +
    sec('Experience', 'Added to your resume only when it matches the job.', profile.exps.map((e, i) => `<div class="pf-card" data-l="exps" data-i="${i}"><div class="pf-grid">${cell('exps', i, 'title', 'Title')}${cell('exps', i, 'company', 'Company')}${cell('exps', i, 'location', 'Location')}${cell('exps', i, 'dates', 'Dates (e.g. Jan 2025 – Present)')}</div><textarea data-f="bullets" placeholder="What you did, one achievement per line">${ea(e.bullets)}</textarea><button class="soft inline del" data-del="exps:${i}">Remove</button></div>`).join('') + '<button class="addbtn" data-add="exps">+ Add experience</button>') +
    sec('Projects', 'Added to your resume only when they match the job.', profile.projs.map((p, i) => `<div class="pf-card" data-l="projs" data-i="${i}"><div class="pf-grid">${cell('projs', i, 'name', 'Project name')}${cell('projs', i, 'tech', 'Technologies')}${cell('projs', i, 'dates', 'Dates')}</div><textarea data-f="bullets" placeholder="What you built or did, one point per line">${ea(p.bullets)}</textarea><button class="soft inline del" data-del="projs:${i}">Remove</button></div>`).join('') + '<button class="addbtn" data-add="projs">+ Add project</button>') +
    sec('Other', 'Awards, courses, languages or any true fact, one per line.', `<textarea data-k="other" rows="3" placeholder="e.g. Comfortable with AWS CloudTrail and IAM basics">${ea(profile.other)}</textarea>`);
}
function addSkills(text) { const items = text.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); let n = 0; for (const it of items) if (!profile.skills.some(x => x.toLowerCase() === it.toLowerCase())) { profile.skills.push(it); n++; } if (n) { saveProfile(); renderProfile(); } return n; }
$('profForm').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.k) setP(t.dataset.k, t.value);
  else if (t.dataset.f) { const row = t.closest('[data-l]'); profile[row.dataset.l][+row.dataset.i][t.dataset.f] = t.value; }
  else return;
  saveProfile();
});
$('profForm').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.add) { profile[t.dataset.add].push(NEW[t.dataset.add]()); saveProfile(); renderProfile(); const rows = $('profForm').querySelectorAll(`[data-l="${t.dataset.add}"]`); rows[rows.length - 1].querySelector('input').focus(); }
  else if (t.dataset.del) { const [l, i] = t.dataset.del.split(':'); profile[l].splice(+i, 1); saveProfile(); renderProfile(); }
  else if (t.dataset.rmskill) { profile.skills.splice(+t.dataset.rmskill, 1); saveProfile(); renderProfile(); $('skillIn').focus(); }
});
$('profForm').addEventListener('keydown', e => { if (e.target.id === 'skillIn' && (e.key === 'Enter' || e.key === ',')) { e.preventDefault(); const v = e.target.value; if (addSkills(v)) $('skillIn').focus(); else e.target.value = ''; } });
$('profForm').addEventListener('focusout', e => { if (e.target.id === 'skillIn' && e.target.value.trim()) addSkills(e.target.value); });
const PROFILE_EXAMPLE = { basics: { headline: 'Aspiring SOC Analyst | Blue Team', location: 'Kolkata, India', linkedin: 'linkedin.com/in/your-handle', github: 'github.com/your-handle', website: '' }, about: 'Blue-team learner with hands-on SIEM and vulnerability management labs.', skills: ['Python', 'Bash', 'Microsoft Sentinel', 'AWS IAM', 'Nmap'], certs: [{ name: 'CompTIA Security+', issuer: 'CompTIA', date: '2025' }], exps: [], projs: [{ name: 'Windows Log Parser', tech: 'Python', dates: '2025', bullets: 'Built a Python tool that parses Windows event logs and flags brute-force logins' }], other: 'Comfortable with AWS CloudTrail and IAM basics' };
$('profExample').onclick = () => {
  const ex = JSON.parse(JSON.stringify(PROFILE_EXAMPLE));
  for (const k of Object.keys(ex.basics)) if (!profile.basics[k]) profile.basics[k] = ex.basics[k];
  if (!profile.about) profile.about = ex.about; if (!profile.other) profile.other = ex.other;
  ex.skills.forEach(x => { if (!profile.skills.includes(x)) profile.skills.push(x); });
  profile.certs.push(...ex.certs); profile.projs.push(...ex.projs); saveProfile(); renderProfile(); toast('Example added. Replace it with what you really have.');
};
$('profFromResume').onclick = () => {
  const text = $('resume').value.trim(); if (!text) return toast('Load your resume first.', 'err');
  const sk = structureResume(text).sections.find(x => !x.ents.length && SKILL.test(x.title) && x.bullets.length);
  if (!sk) return toast('No skills section found in your resume.', 'err');
  const n = addSkills(sk.bullets.flatMap(b => splitTop(b.includes(':') ? b.slice(b.indexOf(':') + 1) : b)).join(',')); toast(n ? `Added ${n} skills from your resume.` : 'Those skills are already in your profile.');
};
$('profClear').onclick = () => { profile = EMPTY(); saveProfile(); renderProfile(); toast('Personal configuration cleared.'); };
function profileToP() {
  const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean), b = profile.basics, t = o => String(o || '').trim();
  return {
    skills: [...profile.skills], certs: profile.certs.filter(c => t(c.name)).map(c => [t(c.name), t(c.issuer), t(c.date)]),
    facts: [...(t(b.headline) ? [t(b.headline)] : []), ...lines(profile.about), ...lines(profile.other)],
    exps: profile.exps.filter(e => t(e.title)).map(e => ({ title: t(e.title), company: t(e.company), location: t(e.location), dates: t(e.dates), bullets: lines(e.bullets) })),
    projs: profile.projs.filter(p => t(p.name)).map(p => ({ name: t(p.name), tech: t(p.tech), dates: t(p.dates), bullets: lines(p.bullets) })),
    links: { linkedin: t(b.linkedin), github: t(b.github), website: t(b.website) },
  };
}
renderProfile();

// ---- preview of the uploaded resume (template view + original file) ----
let origFile = { kind: 'text', text: '', url: '' };
function setOrig(kind, v) { if (origFile.url) URL.revokeObjectURL(origFile.url); origFile = kind === 'pdf' ? { kind, url: URL.createObjectURL(v), text: '' } : { kind: 'text', text: v, url: '' }; }
function pvTab(t) {
  document.querySelectorAll('#pvTabs .tab').forEach(b => b.classList.toggle('on', b.dataset.p === t));
  $('pvBody').hidden = t !== 'tpl'; $('pvOrig').hidden = t !== 'orig';
  $('pvNote').textContent = t === 'tpl' ? "This is how your resume is read, in your template's design. Tailoring always starts from this." : origFile.kind === 'pdf' ? 'The PDF you uploaded.' : 'The text of your uploaded or pasted resume.';
}
function openPreview() {
  const text = $('resume').value.trim();
  if (!text) { toast('Upload or paste your resume first. Preview then shows how it was read.', 'err'); return; }
  const R = structureResume(text);
  if (R.sections.length) $('pvBody').innerHTML = toHtml(R);
  else $('pvBody').innerHTML = '<p class="empty">No sections (Education, Experience, Projects…) were detected. Upload your LaTeX .zip or add those headings. The Original file tab shows the raw text.</p>';
  $('pvOrig').innerHTML = '';
  if (origFile.kind === 'pdf' && origFile.url) { const fr = document.createElement('iframe'); fr.className = 'pvframe'; fr.title = 'Uploaded PDF'; fr.src = origFile.url; $('pvOrig').append(fr); }
  else { const pre = document.createElement('pre'); pre.className = 'pvtext'; pre.textContent = origFile.text || text; $('pvOrig').append(pre); }
  pvTab('tpl'); $('pvModal').hidden = false;
}
$('previewBtn').onclick = openPreview;
document.querySelectorAll('#pvTabs .tab').forEach(b => b.onclick = () => pvTab(b.dataset.p));
$('closePv').onclick = () => { $('pvModal').hidden = true; };
$('pvModal').addEventListener('click', e => { if (e.target === $('pvModal')) $('pvModal').hidden = true; });
[['resume', 'resume'], ['jd', 'job']].forEach(([id, t]) => $(id).addEventListener('focus', () => { lastNav = t; setNav(t); }));
document.querySelectorAll('#tabs .tab').forEach(b => b.onclick = () => setTab(b.dataset.v));
$('date').textContent = 'Resume workspace · ' + new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
$('go').onclick = tailor;
['model', 'apiKey', 'baseUrl'].forEach(i => $(i).addEventListener('change', save));
$('model').addEventListener('input', chips);
$('refresh').onclick = () => { save(); loadModels(false); };
$('clearJd').onclick = () => { $('jd').value = ''; $('jdMeta').textContent = 'Paste the full job posting'; };
const count = (id, m) => $(id).addEventListener('input', () => $(m).textContent = `${$(id).value.trim().split(/\s+/).filter(Boolean).length} words`);
count('resume', 'resumeMeta'); count('jd', 'jdMeta');
$('resume').addEventListener('input', e => { if (e.isTrusted) origFile = { kind: 'text', text: '', url: origFile.url && URL.revokeObjectURL(origFile.url) || '' }; });
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadResume(f); };
['dragover', 'dragleave', 'drop'].forEach(ev => $('resume').addEventListener(ev, e => { e.preventDefault(); $('resume').classList.toggle('drag', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files[0]) loadResume(e.dataTransfer.files[0]); }));
window.addEventListener('error', e => log(`Unexpected error: ${e.message}`, 'err'));
window.addEventListener('unhandledrejection', e => log(`Unexpected error: ${e.reason?.message || e.reason}`, 'err'));
initProviders(); load();
log('Load your resume (your LaTeX .zip works best) and a job description, then select Tailor my resume. AI provider options are under Settings.');
