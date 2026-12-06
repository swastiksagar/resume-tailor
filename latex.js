// Resume LaTeX engine. The preamble below is the design from your uploaded main.tex, unchanged.
const TEX_PREAMBLE = "%-------------------------\n% Resume in Latex\n% Author : Sidratul Muntaha Ahmed\n% License : MIT\n%------------------------\n\n\\documentclass[letterpaper,11pt]{article}\n\n\\usepackage{latexsym}\n\\usepackage[empty]{fullpage}\n\\usepackage{titlesec}\n\\usepackage{marvosym}\n\\usepackage[usenames,dvipsnames]{color}\n\\usepackage{verbatim}\n\\usepackage{enumitem}\n\\usepackage[hidelinks]{hyperref}\n\\usepackage{fancyhdr}\n\\usepackage[english]{babel}\n\\usepackage{tabularx}\n\\input{glyphtounicode}\n\n\n%----------FONT OPTIONS----------\n% sans-serif\n% \\usepackage[sfdefault]{FiraSans}\n% \\usepackage[sfdefault]{roboto}\n% \\usepackage[sfdefault]{noto-sans}\n% \\usepackage[default]{sourcesanspro}\n\n% serif\n% \\usepackage{CormorantGaramond}\n% \\usepackage{charter}\n\n\n\\pagestyle{fancy}\n\\fancyhf{} % clear all header and footer fields\n\\fancyfoot{}\n\\renewcommand{\\headrulewidth}{0pt}\n\\renewcommand{\\footrulewidth}{0pt}\n\n% Adjust margins\n\\addtolength{\\oddsidemargin}{-0.5in}\n\\addtolength{\\evensidemargin}{-0.5in}\n\\addtolength{\\textwidth}{1in}\n\\addtolength{\\topmargin}{-.5in}\n\\addtolength{\\textheight}{1.0in}\n\n\\urlstyle{same}\n\n\\raggedbottom\n\\raggedright\n\\setlength{\\tabcolsep}{0in}\n\n% Sections formatting\n\\titleformat{\\section}{\n  \\vspace{-4pt}\\scshape\\raggedright\\large\n}{}{0em}{}[\\color{black}\\titlerule \\vspace{-5pt}]\n\n% Ensure that generate pdf is machine readable/ATS parsable\n\\pdfgentounicode=1\n\n%-------------------------\n% Custom commands\n\\newcommand{\\resumeItem}[1]{\n  \\item\\small{\n    {#1 \\vspace{-2pt}}\n  }\n}\n\n\\newcommand{\\resumeSubheading}[4]{\n  \\vspace{-2pt}\\item\n    \\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}\n      \\textbf{#1} & #2 \\\\\n      {\\small#3} & {\\small #4} \\\\\n    \\end{tabular*}\\vspace{-7pt}\n}\n\n\\newcommand{\\resumeSubSubheading}[2]{\n    \\item\n    \\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}\n      {\\small#1} & {\\small #2} \\\\\n    \\end{tabular*}\\vspace{-7pt}\n}\n\n\\newcommand{\\resumeProjectHeading}[2]{\n    \\item\n    \\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}\n      \\small#1 & #2 \\\\\n    \\end{tabular*}\\vspace{-7pt}\n}\n\n\\newcommand{\\resumeSubItem}[1]{\\resumeItem{#1}\\vspace{-4pt}}\n\n\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}\n\n\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}\n\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}\n\\newcommand{\\resumeItemListStart}{\\begin{itemize}}\n\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}\n\n%-------------------------------------------\n%%%%%%  RESUME STARTS HERE  %%%%%%%%%%%%%%%%%%%%%%%%%%%%\n";

const SKILL = /skill|technolog|tools|competenc|language/i;
const splitBar = s => s.split('|').map(t => t.trim());

// ---------- plain-text resume format  ->  structure ----------
function parseResume(md) {
  const R = { name: '', contact: '', sections: [] };
  let sec = null, ent = null, m;
  const known = /^(education|experience|work experience|professional experience|projects?|technical skills|skills|certifications?|summary|professional summary|objective|profile|achievements|awards|publications|languages|interests|leadership|volunteer\w*)$/i;
  const newSec = t => { sec = { title: t.replace(/[*:]+/g, '').trim(), ents: [], bullets: [], paras: [] }; R.sections.push(sec); ent = null; };
  for (const raw of md.replace(/```\w*/g, '').split('\n')) {
    let line = raw.trim(); if (!line || /^[-=_]{3,}$/.test(line)) continue;
    const bold = line.match(/^\*\*([^*]+?)\*\*:?$/);
    if (bold && known.test(bold[1].trim())) line = '## ' + bold[1].trim();
    if ((m = line.match(/^##\s+(.+)/))) newSec(m[1]);
    else if ((m = line.match(/^#{3,}\s+(.+)/))) { if (!sec) newSec('Experience'); ent = { head: splitBar(m[1]), sub: null, bullets: [] }; sec.ents.push(ent); }
    else if ((m = line.match(/^#\s+(.+)/))) { if (!R.name) R.name = m[1].replace(/\*/g, '').trim(); }
    else if (!sec) { if (!R.name) { if (!/^(here|sure|certainly|below|okay)\b/i.test(line)) R.name = line.replace(/\*/g, ''); } else R.contact += (R.contact ? ' | ' : '') + line; }
    else if (/^[-*\u2022]\s+/.test(line)) (ent || sec).bullets.push(line.replace(/^[-*\u2022]\s+/, ''));
    else if (ent && !ent.sub && !ent.bullets.length) ent.sub = splitBar(line);
    else if (ent) ent.bullets.push(line);
    else sec.paras.push(line);
  }
  return R;
}

// ---------- LaTeX output ----------
const TEXMAP = { '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '|': '$|$', '<': '$<$', '>': '$>$', '\u2192': '$\\rightarrow$', '\u2265': '$\\geq$', '\u2264': '$\\leq$' };
function esc(s) {
  s = String(s == null ? '' : s).replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$|[.,;])/g, '$1$2')
    .replace(/[\u2010-\u2012\u2212]/g, '-').replace(/\u2013/g, '--').replace(/\u2014/g, '---').replace(/[\u2018\u2019]/g, "'")
    .replace(/\u201C/g, '``').replace(/\u201D/g, "''").replace(/\u2026/g, '...').replace(/[\u2022\u25CF\u25AA]/g, '-')
    .replace(/\u00A0/g, ' ').replace(/\uFB01/g, 'fi').replace(/\uFB02/g, 'fl').replace(/\u00D7/g, 'x')
    .replace(/[^\x00-\u024F\u2192\u2265\u2264]/g, '');
  return s.replace(/[\\&%$#_{}~^|<>\u2192\u2265\u2264]/g, c => TEXMAP[c]).replace(/\s+/g, ' ').trim();
}
function contactTex(line) {
  const u = x => x.replace(/[%#]/g, '\\$&');
  return line.split(/\s*[|\u00B7\u2022]\s*/).map(t => t.replace(/\*\*|`/g, '').trim()).filter(Boolean).map(t => {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `\\href{mailto:${u(t)}}{\\underline{${esc(t)}}}`;
    if (/^\+?\d[\d\s\-().]{6,}$/.test(t)) return `\\href{tel:${t.replace(/[^\d+]/g, '')}}{\\underline{${esc(t)}}}`;
    if (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(t)) return `\\href{${u(/^https?:/i.test(t) ? t : 'https://' + t)}}{\\underline{${esc(t.replace(/^https?:\/\//i, ''))}}}`;
    return esc(t);
  }).join(' $|$ ');
}
function toTex(md, pre) {
  const R = typeof md === 'string' ? parseResume(md) : md, o = [];
  o.push('\\begin{center}', `    \\textbf{\\Huge \\scshape ${esc(R.name)}} \\\\ \\vspace{1pt}`);
  if (R.contact) o.push('    ' + contactTex(R.contact));
  o.push('\\end{center}', '');
  const items = (bs, pad) => bs.length ? [pad + '\\resumeItemListStart', ...bs.map(b => `${pad}  \\resumeItem{${esc(b)}}`), pad + '\\resumeItemListEnd'] : [];
  for (const s of R.sections) {
    o.push(`%-----------${s.title.toUpperCase().replace(/[\r\n]/g, ' ')}-----------`, `\\section{${esc(s.title)}}`);
    if (!s.ents.length && SKILL.test(s.title) && s.bullets.length) {
      o.push(' \\begin{itemize}[leftmargin=0.15in, label={}]', '    \\small{\\item{');
      for (const b of s.bullets) { const i = b.indexOf(':'); o.push(i > 0 && i < 45 ? `     \\textbf{${esc(b.slice(0, i))}}{: ${esc(b.slice(i + 1))}} \\\\` : `     ${esc(b)} \\\\`); }
      o.push('    }}', ' \\end{itemize}', '');
    } else if (!s.ents.length && !s.bullets.length) {
      o.push(' \\begin{itemize}[leftmargin=0.15in, label={}]', `    \\small{\\item{${esc(s.paras.join(' '))}}}`, ' \\end{itemize}', '');
    } else {
      if (s.ents.length) {
        o.push('  \\resumeSubHeadingListStart');
        for (const e of s.ents) {
          if (e.sub) o.push('    \\resumeSubheading', `      {${esc(e.head[0])}}{${esc(e.head.slice(1).join(', '))}}`, `      {${esc(e.sub[0] || '')}}{${esc(e.sub.slice(1).join(', '))}}`);
          else { const p = [...e.head], date = p.length > 1 ? p.pop() : '', name = p.shift(); o.push('    \\resumeProjectHeading', `      {\\textbf{${esc(name)}}${p.length ? ` $|$ {${esc(p.join(', '))}}` : ''}}{${esc(date)}}`); }
          o.push(...items(e.bullets, '      '), '');
        }
        o.push('  \\resumeSubHeadingListEnd');
      }
      o.push(...items(s.bullets, '  '), '');
    }
  }
  return `${pre || TEX_PREAMBLE}\n\\begin{document}\n\n${o.join('\n')}\n\\end{document}\n`;
}

// ---------- HTML preview (mimics the template) ----------
const he = s => String(s == null ? '' : s).replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function toHtml(md) {
  const R = typeof md === 'string' ? parseResume(md) : md; let h = `<div class="rv"><h1>${he(R.name)}</h1>`;
  if (R.contact) h += `<p class="ct">${R.contact.split(/\s*[|\u00B7\u2022]\s*/).filter(Boolean).map(t => `<u>${he(t)}</u>`).join(' | ')}</p>`;
  const ul = bs => bs.length ? `<ul>${bs.map(b => `<li>${he(b)}</li>`).join('')}</ul>` : '';
  for (const s of R.sections) {
    h += `<h2>${he(s.title)}</h2>`;
    for (const e of s.ents) {
      if (e.sub) h += `<div class="row"><b>${he(e.head[0])}</b><span>${he(e.head.slice(1).join(', '))}</span></div><div class="row sm"><span>${he(e.sub[0] || '')}</span><span>${he(e.sub.slice(1).join(', '))}</span></div>`;
      else { const p = [...e.head], date = p.length > 1 ? p.pop() : '', n = p.shift(); h += `<div class="row"><span><b>${he(n)}</b>${p.length ? ' | ' + he(p.join(', ')) : ''}</span><span>${he(date)}</span></div>`; }
      h += ul(e.bullets);
    }
    if (!s.ents.length && SKILL.test(s.title) && s.bullets.length) h += s.bullets.map(b => { const i = b.indexOf(':'); return i > 0 && i < 45 ? `<p class="sk"><b>${he(b.slice(0, i))}</b>: ${he(b.slice(i + 1).trim())}</p>` : `<p class="sk">${he(b)}</p>`; }).join('');
    else h += ul(s.bullets);
    if (!s.ents.length && !s.bullets.length && s.paras.length) h += `<p class="sk">${he(s.paras.join(' '))}</p>`;
  }
  return h + '</div>';
}

// ---------- LaTeX (this template) -> plain-text resume format ----------
function texToMd(tex) {
  const a = tex.indexOf('\\begin{document}'), b = tex.lastIndexOf('\\end{document}');
  const src = (a >= 0 ? tex.slice(a + 16, b > a ? b : undefined) : tex).split('\n').map(l => l.replace(/(?<!\\)%.*$/, '')).join('\n');
  const arg = (s, i) => {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] !== '{') return ['', i];
    let d = 0, j = i;
    for (; j < s.length; j++) { const c = s[j]; if (c === '\\') { j++; continue; } if (c === '{') d++; else if (c === '}' && --d === 0) break; }
    return [s.slice(i + 1, j), j + 1];
  };
  const clean = t => {
    t = t.replace(/\\vspace\*?\{[^}]*\}/g, '');
    let p;
    do { p = t; t = t.replace(/\\(?:textbf|textit|emph|underline|small|textsc)\{([^{}]*)\}/g, '$1'); } while (t !== p);
    do { p = t; t = t.replace(/\\href\{[^{}]*\}\{([^{}]*)\}/g, '$1'); } while (t !== p);
    do { p = t; t = t.replace(/\{([^{}\\]*)\}/g, '$1'); } while (t !== p);
    return t.replace(/\$\|\$/g, '|').replace(/\\(?:Huge|large|scshape|small|bfseries|vspace\{[^}]*\})\s*/g, '').replace(/\\([&%#$_{}])/g, '$1').replace(/\\textasciitilde\{\}/g, '~')
      .replace(/---/g, '\u2014').replace(/--/g, '\u2013').replace(/\\\\/g, ' ').replace(/\\[a-zA-Z]+\s*/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  };
  let name = '', contact = '', body = src;
  const c = src.match(/\\begin\{center\}([\s\S]*?)\\end\{center\}/);
  if (c) { const t = c[1], k = t.indexOf('\\textbf'); name = clean(arg(t, k + 7)[0]); contact = clean(t.slice(t.indexOf('\\\\') + 2)); body = src.replace(c[0], ''); }
  const md = [`# ${name}`, contact];
  const re = /\\(section|resumeSubheading|resumeProjectHeading|resumeSubSubheading|resumeItem|resumeSubItem)(?![a-zA-Z])/g;
  let m;
  while ((m = re.exec(body))) {
    const cmd = m[1]; let i = re.lastIndex;
    if (cmd === 'section') {
      const [t, j] = arg(body, i); md.push('', `## ${clean(t)}`); re.lastIndex = j;
      if (SKILL.test(t)) {
        const end = body.indexOf('\\section', j), chunk = body.slice(j, end < 0 ? undefined : end), r2 = /\\textbf\{([^{}]*)\}\s*\{([^{}]*)\}/g; let k;
        while ((k = r2.exec(chunk))) md.push(`- ${clean(k[1])}${clean(k[2])}`);
        re.lastIndex = end < 0 ? body.length : end;
      }
    } else if (cmd === 'resumeSubheading') {
      const r = []; for (let n = 0; n < 4; n++) { const [t, j] = arg(body, i); r.push(clean(t)); i = j; } re.lastIndex = i;
      md.push(`### ${r[0]} | ${r[1]}`, `${r[2]}${r[3] ? ' | ' + r[3] : ' |'}`);
    } else if (cmd === 'resumeProjectHeading' || cmd === 'resumeSubSubheading') {
      const [x, j] = arg(body, i), [y, k] = arg(body, j); re.lastIndex = k; md.push(`### ${clean(x)}${clean(y) ? ' | ' + clean(y) : ''}`);
    } else { const [t, j] = arg(body, i); re.lastIndex = j; md.push(`- ${clean(t)}`); }
  }
  return md.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- plain text (PDF / DOCX / pasted) -> plain-text resume format ----------
function plainToMd(text) {
  const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+\\d{4}';
  const DATE = new RegExp(`(?:${MON}|\\d{4})(?:\\s*[-\u2013\u2014]+\\s*(?:${MON}|\\d{4}|present|current))?\\s*$`, 'i');
  const HEAD = /^(education|(?:professional |work )?experience|projects?|(?:technical )?skills|certifications?|(?:professional )?summary|objective|profile|achievements|awards|publications|languages|interests|leadership|volunteer\w*)$/i;
  const BUL = /^[\u2022\u25E6\u25AA\u25CF\u00B7*-]\s*/;
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length && /^(resume|curriculum vitae)$/i.test(lines[0])) lines.shift();
  let i = 0, name = ''; const contact = [], out = [];
  if (lines[0] && !HEAD.test(lines[0])) { const m = lines[0].split(/\s+\|\s+/); name = m.shift(); if (m.length) contact.push(m.join(' | ')); i = 1; }
  while (i < lines.length && !HEAD.test(lines[i])) contact.push(lines[i++]);
  out.push(`# ${name}`, contact.join(' | '));
  let sec = '', pend = null, expectSub = false;
  const flush = () => { if (pend) { out.push(`### ${pend}`); pend = null; } };
  for (; i < lines.length; i++) {
    const L = lines[i];
    if (HEAD.test(L)) { flush(); expectSub = false; sec = L; out.push('', `## ${L}`); continue; }
    const skill = SKILL.test(sec), proj = /project|certif|award|publication/i.test(sec), last = out[out.length - 1] || '';
    if (BUL.test(L)) { flush(); expectSub = false; out.push('- ' + L.replace(BUL, '')); continue; }
    if (skill) { if (/^- /.test(last) && !/:/.test(L)) out[out.length - 1] += ' ' + L; else out.push('- ' + L); continue; }
    const dm = L.match(DATE);
    if (/^- /.test(last) && !pend && !(dm && /^[A-Z]/.test(L)) && (/^[a-z(0-9]/.test(L) || !/[.!?)]$/.test(last))) { out[out.length - 1] += ' ' + L; continue; }
    if (dm) {
      const left = L.slice(0, dm.index).trim().replace(/\s*\|\s*$/, ''), date = dm[0].trim();
      if (proj) { flush(); out.push(`### ${left ? left + ' | ' : ''}${date}`); }
      else if (pend) { out.push(`### ${pend}`, `${left} | ${date}`); pend = null; }
      else { out.push(`### ${left} | ${date}`); expectSub = true; }
    } else if (expectSub) { out.push(`${L} |`); expectSub = false; }
    else { flush(); pend = L; }
  }
  flush();
  return out.join('\n');
}
function structureResume(text) {
  if (/\\begin\{document\}|\\documentclass/.test(text)) text = texToMd(text);
  let R = parseResume(text);
  if (R.sections.length < 2) R = parseResume(plainToMd(text));
  return R;
}

// ---------- tailoring: the AI only rewrites bullet wording; structure and design never change ----------
function editGroups(R) {
  const G = [];
  R.sections.forEach(s => {
    s.ents.forEach(e => { if (e.bullets.length) G.push({ id: 'G' + (G.length + 1), label: e.head.filter(Boolean).join(' | '), arr: e.bullets }); });
    if (s.bullets.length) G.push({ id: 'G' + (G.length + 1), label: s.title, arr: s.bullets, skills: !s.ents.length && SKILL.test(s.title) });
  });
  return G;
}
const editRequest = R => editGroups(R).map(g => `[${g.id}] ${g.label}\n${g.arr.map((b, i) => `${i + 1}. ${b}`).join('\n')}`).join('\n\n');
function applyEdits(R, resp) {
  const C = JSON.parse(JSON.stringify(R)), G = editGroups(C), found = {}; let cur = null, m, changed = 0;
  for (const raw of resp.split('\n')) {
    const l = raw.trim(); if (!l) continue;
    if ((m = l.match(/^\[\s*(G\d+)\s*\]/i))) { cur = found[m[1].toUpperCase()] = []; continue; }
    if (!cur) continue;
    if ((m = l.match(/^(?:\d+[.)]|[-*\u2022])\s+(.+)/))) cur.push(m[1].trim()); else if (cur.length) cur[cur.length - 1] += ' ' + l;
  }
  const key = x => x.split(':')[0].trim().toLowerCase();
  for (const g of G) {
    const r = found[g.id]; if (!r || r.length !== g.arr.length) continue;
    g.arr.forEach((orig, i) => {
      const c = (r[i] || '').trim();
      if (c && c !== orig && c.length >= orig.length * 0.4 && c.length <= orig.length * 2.5 + 20 && (!g.skills || key(c) === key(orig))) { g.arr[i] = c; changed++; }
    });
  }
  return { R: C, changed, total: G.reduce((n, g) => n + g.arr.length, 0) };
}
function rankResume(R, hits) {   // most job-relevant projects and skill lines first (stable)
  const by = (arr, f) => arr.map((x, i) => [x, hits(f(x)), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  for (const s of R.sections) {
    if (/project|certif/i.test(s.title) && s.ents.length > 1 && s.ents.every(e => !e.sub)) s.ents = by(s.ents, e => [...e.head, ...e.bullets].join(' '));
    if (!s.ents.length && SKILL.test(s.title) && s.bullets.length > 1) s.bullets = by(s.bullets, b => b);
  }
  return R;
}
const plainText = R => [R.name, R.contact, ...R.sections.flatMap(s => [s.title, ...s.ents.flatMap(e => [...e.head, ...(e.sub || []), ...e.bullets]), ...s.bullets, ...s.paras])].join('\n');

// ---------- personal configuration (what the candidate really has) ----------
function parseProfile(text) {
  const P = { skills: [], certs: [], facts: [] };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim().replace(/^[-*\u2022]\s*/, ''); if (!l) continue;
    let m;
    if ((m = l.match(/^(?:technical\s+)?(?:skills?|tools?|technologies|tech stack)\s*:\s*(.+)$/i))) P.skills.push(...splitTop(m[1].replace(/;/g, ',')).map(x => x.trim()).filter(Boolean));
    else if ((m = l.match(/^(?:certifications?|certs?|certificates?)\s*:\s*(.+)$/i))) m[1].split(';').forEach(c => { const p = c.split('|').map(x => x.trim()); if (p[0]) P.certs.push(p); });
    else P.facts.push(l.replace(/^(?:notes?|experience|projects?|achievements?)\s*:\s*/i, ''));
  }
  return P;
}
function splitTop(s) {
  const out = []; let d = 0, cur = '';
  for (const c of s) { if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d = Math.max(0, d - 1); if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c; }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const GENERIC = new Set('security cyber cybersecurity analysis analyst management system systems data information technical technology tools tool software basic knowledge understanding experience platform platforms solutions services service engineer engineering support skills'.split(' '));
const CAT_HINTS = [
  [/script|automat|program|develop|cod/i, /python|bash|powershell|perl|ruby|golang|javascript|typescript|\bjava\b|c\+\+|\bsql\b|\bapi\b|automation|\bgit\b/i],
  [/siem|log/i, /splunk|\belk\b|sentinel|qradar|siem|wireshark|graylog|arcsight|chronicle|\blogs?\b/i],
  [/network/i, /snort|suricata|firewall|\bids\b|\bips\b|\bvpn\b|\bdns\b|tcp|packet|nmap|zeek|proxy|\bwaf\b|network/i],
  [/endpoint|edr/i, /\bedr\b|\bxdr\b|crowdstrike|defender|sentinelone|carbon black|wazuh|antivirus|endpoint|sysmon|osquery/i],
  [/operating|\bos\b|system/i, /windows|linux|ubuntu|kali|macos|unix|active directory/i],
  [/cloud|devops/i, /\baws\b|azure|\bgcp\b|cloud|kubernetes|docker|terraform|ansible|ci\/cd|jenkins/i],
  [/incident|response|forensic/i, /incident|dfir|forensic|triage|playbook|soar|containment|threat hunting|mitre/i],
  [/platform|lab|tool/i, /nessus|qualys|openvas|burp|metasploit|virustotal|nmap|tryhackme|hackthebox|shodan|cyberchef/i],
  [/vulnerab|risk|compliance|grc/i, /nessus|qualys|openvas|cvss|vulnerabilit|\bgrc\b|iso ?27001|\bnist\b|compliance|\bowasp\b|burp/i],
];
// Deterministic tailoring (works with any model, or none): adds what the job asks for AND the candidate has,
// rewrites the skills section for the job, and ranks projects / certifications. Returns a new object.
function tailorStatic(R0, P, jd, tokFn, stop, hits) {
  const R = JSON.parse(JSON.stringify(R0)), notes = { skills: [], certs: [], projects: [], exps: [], links: [] };
  const jdLower = jd.toLowerCase(), jdSet = new Set(tokFn(jd).filter(t => t.length > 2 && !stop.has(t) && !GENERIC.has(t)));
  const relevant = item => { const it = item.toLowerCase().trim(); if (it.length > 1 && jdLower.includes(it)) return true; return tokFn(item).some(t => t.length > 2 && jdSet.has(t)); };
  const sk = R.sections.find(x => !x.ents.length && SKILL.test(x.title) && x.bullets.length);
  if (sk) {
    const lines = sk.bullets.map(b => { const i = b.indexOf(':'); return i > 0 && i < 45 ? [b.slice(0, i).trim(), splitTop(b.slice(i + 1))] : ['', [b]]; });
    const haveS = new Set(tokFn(sk.bullets.join(' ')));
    const present = it => { const t = tokFn(it); return t.length > 0 && t.every(x => haveS.has(x)); };
    const techs = [];
    R.sections.forEach(x => { if (/project/i.test(x.title)) x.ents.forEach(e => { if (!e.sub && e.head.length > 2) techs.push(...e.head.slice(1, -1).flatMap(t => t.split(/[,/]/)).map(t => t.trim())); }); });
    for (const it of [...P.skills, ...techs]) {
      if (!it || !relevant(it) || present(it)) continue;
      let idx = -1;
      for (const [cn, ci] of CAT_HINTS) if (ci.test(it)) { idx = lines.findIndex(l => cn.test(l[0])); if (idx >= 0) break; }
      if (idx < 0) { idx = lines.findIndex(l => /^(additional|other)/i.test(l[0])); if (idx < 0) { lines.push(['Additional Skills', []]); idx = lines.length - 1; } }
      lines[idx][1].push(it); tokFn(it).forEach(t => haveS.add(t)); notes.skills.push(it);
    }
    lines.forEach(l => { l[1] = l[1].map((x, i) => [x, relevant(x) ? 1 : 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]); });
    sk.bullets = lines.map(l => l[0] ? `${l[0]}: ${l[1].join(', ')}` : l[1].join(', '));
  }
  const norm = x => x.toLowerCase().replace(/[^a-z0-9]+/g, '');
  let cs = R.sections.find(x => /certif/i.test(x.title));
  for (const [name, issuer, date] of P.certs) {
    if (!name || R.sections.some(x => /certif/i.test(x.title) && x.ents.some(e => norm(e.head[0] || '') === norm(name)))) continue;
    if (!(relevant(name) || (issuer && jdLower.includes(issuer.toLowerCase())))) continue;
    if (!cs) { cs = { title: 'Certifications', ents: [], bullets: [], paras: [] }; R.sections.push(cs); }
    cs.ents.unshift({ head: issuer ? [name, issuer, date || ''] : date ? [name, date] : [name], sub: null, bullets: [] }); notes.certs.push(name);
  }
  const rel = text => new Set(tokFn(text).filter(t => jdSet.has(t))).size;   // distinct job keywords in a text
  const has = (re, name) => R.sections.some(x => re.test(x.title) && x.ents.some(e => norm(e.head[0] || '') === norm(name)));
  const secOf = (re, title, before) => {
    let x = R.sections.find(q => re.test(q.title));
    if (!x) { x = { title, ents: [], bullets: [], paras: [] }; const at = R.sections.findIndex(q => before.test(q.title)); if (at >= 0) R.sections.splice(at, 0, x); else R.sections.push(x); }
    return x;
  };
  for (const p of P.projs || []) {   // projects you really did, added only when they match the job
    if (has(/project/i, p.name) || rel([p.name, p.tech, ...p.bullets].join(' ')) < 2) continue;
    secOf(/project/i, 'Projects', /skill|certif/i).ents.push({ head: p.tech ? [p.name, p.tech, p.dates || ''] : p.dates ? [p.name, p.dates] : [p.name], sub: null, bullets: p.bullets }); notes.projects.push(p.name);
  }
  for (const e of P.exps || []) {
    if (has(/experience|employment|work/i, e.title) || rel([e.title, e.company, ...e.bullets].join(' ')) < 2) continue;
    secOf(/experience|employment|work/i, 'Experience', /project|skill|certif/i).ents.push({ head: [e.title, e.dates || ''], sub: [e.company + (e.location ? ` (${e.location})` : ''), ''], bullets: e.bullets }); notes.exps.push(e.title);
  }
  const strip = u => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  for (const [k, v] of Object.entries(P.links || {})) {   // fill missing links in the header
    if (!v) continue; const u = strip(v), probe = k === 'website' ? u.toLowerCase() : k;
    if (!R.contact.toLowerCase().includes(probe)) { R.contact += (R.contact ? ' | ' : '') + u; notes.links.push(u); }
  }
  rankResume(R, hits);
  return { R, notes };
}

// Use the design (preamble) of the resume the user uploaded, if it defines the macros this generator needs.
function preambleOf(tex) {
  const i = tex.indexOf('\\begin{document}'); if (i < 0) return '';
  const pre = tex.slice(0, i).trimEnd() + '\n';
  return ['resumeSubheading', 'resumeProjectHeading', 'resumeItem', 'resumeItemListStart', 'resumeItemListEnd', 'resumeSubHeadingListStart', 'resumeSubHeadingListEnd'].every(m => pre.includes('\\' + m)) ? pre : '';
}
