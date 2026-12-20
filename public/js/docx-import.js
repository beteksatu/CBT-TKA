// =====================================================================
// Pembaca soal dari file Word (.docx) / teks tempel
// - Mendeteksi jenis soal otomatis (PG, PG Kompleks, Benar-Salah, Menjodohkan, Isian, Esai)
// - Mendeteksi kunci jawaban bila ada (tabel kunci, "Kunci: B", tanda ☑, sorotan/garis bawah)
// - Mengambil gambar yang ada di soal
// Modul murni (tanpa DOM) agar mudah diuji.
// =====================================================================
export const LET = ['A', 'B', 'C', 'D', 'E', 'F'];

// ---------- XML mini parser ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e];
});
function parseAttrs(s) {
  const o = {};
  s.replace(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (m, k, a, b) => { o[k] = decode(a ?? b ?? ''); return m; });
  return o;
}
export function parseXml(xml) {
  const root = { name: '#root', attrs: {}, children: [] }, stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[5] !== undefined) { stack[stack.length - 1].children.push({ text: decode(m[5]) }); continue; }
    if (m[2] === undefined) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const node = { name: m[2], attrs: parseAttrs(m[3] || ''), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const kids = (n, name) => (n ? n.children.filter((c) => c.name === name) : []);
const kid = (n, name) => (n ? n.children.find((c) => c.name === name) : undefined);
const tagText = (n) => n.children.map((c) => (c.name ? tagText(c) : c.text || '')).join('');
function deepFind(n, pred, out = []) {
  for (const c of n.children) {
    if (!c.name) continue;
    if (c.name === 'mc:Fallback') continue; // hindari gambar ganda
    if (pred(c)) out.push(c);
    deepFind(c, pred, out);
  }
  return out;
}
const offVal = (n) => n && !['0', 'false', 'off', 'none'].includes(String(n.attrs['w:val']).toLowerCase());

// ---------- Penomoran otomatis Word ----------
function fmtNum(v, fmt) {
  const a = (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
  const roman = (n) => { const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; for (const [x, r] of t) while (n >= x) { s += r; n -= x; } return s; };
  switch (fmt) {
    case 'upperLetter': return a(v);
    case 'lowerLetter': return a(v).toLowerCase();
    case 'upperRoman': return roman(v);
    case 'lowerRoman': return roman(v).toLowerCase();
    default: return String(v);
  }
}
function parseNumbering(xml) {
  if (!xml) return null;
  const root = kid(parseXml(xml), 'w:numbering'); if (!root) return null;
  const abs = new Map(), nums = new Map();
  for (const an of kids(root, 'w:abstractNum')) {
    const lv = {};
    for (const l of kids(an, 'w:lvl')) {
      lv[Number(l.attrs['w:ilvl'])] = { fmt: kid(l, 'w:numFmt')?.attrs['w:val'], start: Number(kid(l, 'w:start')?.attrs['w:val'] ?? 1), text: kid(l, 'w:lvlText')?.attrs['w:val'] ?? '' };
    }
    abs.set(an.attrs['w:abstractNumId'], lv);
  }
  for (const n of kids(root, 'w:num')) nums.set(n.attrs['w:numId'], kid(n, 'w:abstractNumId')?.attrs['w:val']);
  return { abs, nums };
}
function parseStyles(xml) {
  const map = new Map(); if (!xml) return map;
  const root = kid(parseXml(xml), 'w:styles'); if (!root) return map;
  for (const s of kids(root, 'w:style')) {
    const np = kid(kid(s, 'w:pPr'), 'w:numPr');
    if (np) map.set(s.attrs['w:styleId'], { numId: kid(np, 'w:numId')?.attrs['w:val'], ilvl: Number(kid(np, 'w:ilvl')?.attrs['w:val'] ?? 0) });
  }
  return map;
}
function numLabel(ctx, numId, ilvl) {
  const nm = ctx.numbering; if (!nm || !numId || numId === '0') return '';
  const abs = nm.abs.get(nm.nums.get(numId)); const lv = abs?.[ilvl]; if (!lv) return '';
  if (['bullet', 'none'].includes(lv.fmt)) return '';
  const cs = (ctx.counters[numId] ||= []);
  for (let i = ilvl + 1; i < cs.length; i++) cs[i] = undefined;
  cs[ilvl] = cs[ilvl] === undefined ? lv.start : cs[ilvl] + 1;
  return lv.text.replace(/%(\d)/g, (m, d) => { const k = Number(d) - 1; return fmtNum(cs[k] ?? abs[k]?.start ?? 1, abs[k]?.fmt); });
}

// ---------- Paragraf ----------
const SYM = { F0A8: '☐', F0A3: '☐', F0FE: '☑', F0FD: '☒', F0FC: '✓', F071: '☐', F06F: '☐' };
function readRun(r) {
  const rpr = kid(r, 'w:rPr');
  const f = { bold: false, under: false, hi: false, color: false };
  if (rpr) {
    f.bold = offVal(kid(rpr, 'w:b')) || false;
    f.under = offVal(kid(rpr, 'w:u')) || false;
    const h = kid(rpr, 'w:highlight'); f.hi = !!(h && h.attrs['w:val'] !== 'none');
    const sh = kid(rpr, 'w:shd'); if (sh && sh.attrs['w:fill'] && !['auto', 'FFFFFF', 'ffffff'].includes(sh.attrs['w:fill'])) f.hi = true;
    const c = kid(rpr, 'w:color'); if (c && c.attrs['w:val'] && !['auto', '000000', '4472C4'].includes(c.attrs['w:val'])) f.color = true;
  }
  let text = '';
  for (const c of r.children) {
    if (!c.name) continue;
    if (c.name === 'w:t' || c.name === 'm:t') text += tagText(c);
    else if (c.name === 'w:tab') text += ' ';
    else if (c.name === 'w:br' || c.name === 'w:cr') { if (c.attrs['w:type'] !== 'page') text += '\n'; }
    else if (c.name === 'w:sym') text += SYM[String(c.attrs['w:char'] || '').toUpperCase()] ?? '';
  }
  const images = deepFind(r, (n) => n.name === 'a:blip' || n.name === 'v:imagedata')
    .map((n) => n.attrs['r:embed'] || n.attrs['r:id']).filter(Boolean);
  return { text, f, images };
}
function walkPara(node, out) {
  for (const c of node.children) {
    if (!c.name) continue;
    if (c.name === 'w:r') out.push(readRun(c));
    else if (['w:del', 'w:moveFrom', 'w:pPr'].includes(c.name)) continue;
    else if (['w:hyperlink', 'w:ins', 'w:moveTo', 'w:smartTag', 'w:sdt', 'w:sdtContent', 'w:fldSimple'].includes(c.name)) walkPara(c, out);
    else if (c.name === 'm:oMath' || c.name === 'm:oMathPara') out.push({ text: deepFind(c, (n) => n.name === 'm:t').map(tagText).join(''), f: {}, images: [] });
  }
}
function readPara(p, ctx) {
  const runs = []; walkPara(p, runs);
  const ppr = kid(p, 'w:pPr');
  let np = kid(ppr, 'w:numPr'), numId = kid(np, 'w:numId')?.attrs['w:val'], ilvl = Number(kid(np, 'w:ilvl')?.attrs['w:val'] ?? 0);
  if (!numId) { const st = ctx.styles.get(kid(ppr, 'w:pStyle')?.attrs['w:val']); if (st?.numId) { numId = st.numId; ilvl = st.ilvl; } }
  let text = runs.map((r) => r.text).join('').replace(/[\u00a0\u2007\u202f]/g, ' ');
  const label = numId ? numLabel(ctx, numId, ilvl) : '';
  const norm = text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const body = runs.filter((r) => r.text.trim());
  const fmt = {
    bold: body.length > 0 && body.every((r) => r.f.bold),
    under: body.some((r) => r.f.under), hi: body.some((r) => r.f.hi), color: body.some((r) => r.f.color),
  };
  return { text: label && norm ? `${label} ${norm}` : norm, images: runs.flatMap((r) => r.images || []), fmt };
}
function walkBody(node, ctx, out) {
  for (const c of node.children) {
    if (!c.name) continue;
    if (c.name === 'w:p') out.push(readPara(c, ctx));
    else if (c.name === 'w:tbl') {
      const rows = [];
      for (const tr of kids(c, 'w:tr')) {
        const cells = [];
        for (const tc of kids(tr, 'w:tc')) { const sub = []; walkBody(tc, ctx, sub); sub.forEach((p) => { p.inTable = true; }); cells.push(sub); out.push(...sub); }
        rows.push(cells);
      }
      ctx.tables.push(rows);
    } else if (['w:sdt', 'w:sdtContent', 'w:customXml', 'w:body'].includes(c.name)) walkBody(c, ctx, out);
  }
}
export function parseDocxXml({ doc, rels, numbering, styles }) {
  const ctx = { numbering: parseNumbering(numbering), styles: parseStyles(styles), counters: {}, tables: [] };
  const relMap = {};
  if (rels) for (const r of deepFind(parseXml(rels), (n) => n.name === 'Relationship')) relMap[r.attrs.Id] = r.attrs.Target;
  const body = deepFind(parseXml(doc), (n) => n.name === 'w:body')[0];
  if (!body) throw new Error('Isi dokumen tidak ditemukan');
  const paras = []; walkBody(body, ctx, paras);
  return { paras, tables: ctx.tables, rels: relMap };
}

// ---------- Pola deteksi ----------
const Q_RE = /^(\d{1,3})\s*[.)](?!\d)\s*(.*)$/s;
const DOTS_RE = /^[\s.…_\-–—·•*=~]+$/;
const OPT_RE = /^\(?([A-Fa-f])[.)]\s*(.*)$/s;
const CHK_RE = /^([☐□◻☑☒✓✔✅])\s*(.*)$/s;
const CHECKED = new Set(['☑', '☒', '✓', '✔', '✅']);
const BS_RE = /^\s*(?:benar|b)\s*\(\s*([^)]*)\)\s*[,;/]?\s*(?:salah|s)\s*\(\s*([^)]*)\)/i;
const BS2_RE = /^\s*(?:benar|b)\s*[/\-–]\s*(?:salah|s)\s*$/i;
const KEYLINE_RE = /^(?:kunci(?:\s+jawaban)?|jawaban|answer|key)\s*[:=]\s*(.+)$/is;

export function sectionOf(p) {
  const t = p.text; if (!t || t.length > 120 || t.includes('\n')) return null;
  if (Q_RE.test(t) || CHK_RE.test(t) || OPT_RE.test(t) || BS_RE.test(t)) return null;
  const s = t.toLowerCase().replace(/[^a-z\s/\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const gate = /^(bagian|bab|soal|tipe|jenis|part|kelompok|paket|kunci)\b/.test(s)
    || t === t.toUpperCase() || p.fmt?.bold
    || /^(pilihan ganda|isian|uraian|esai|essai|essay|benar|menjodohkan|memasangkan)/.test(s);
  if (!gate) return null;
  if (/kunci\s*jawaban/.test(s)) return 'KEY';
  if (/pilihan ganda|\bpg\b/.test(s) && /kompleks|majemuk/.test(s)) return 'PGK';
  if (/pilihan ganda|\bpg\b/.test(s)) return 'PG';
  if (/benar.{0,15}salah|\bb\s*\/\s*s\b/.test(s)) return 'BS';
  if (/jodoh|pasang/.test(s)) return 'MJ';
  if (/isian|melengkapi/.test(s)) return 'IS';
  if (/uraian|\besai\b|essai|essay/.test(s)) return 'ES';
  return null;
}
export function normalizeKey(type, raw, nOpts = 4) {
  const s = String(raw ?? '').trim(); if (!s) return '';
  if (type === 'PG') { const m = s.toUpperCase().match(/[A-F]/); return m && LET.indexOf(m[0]) < nOpts ? m[0] : ''; }
  if (type === 'PGK') {
    const letters = [...new Set((s.toUpperCase().replace(/\bDAN\b/g, ',').match(/[A-F]/g) || []))].filter((l) => LET.indexOf(l) < nOpts).sort();
    return letters.join(',');
  }
  if (type === 'BS') return /^\s*(b|t)/i.test(s) ? 'Benar' : /^\s*(s|f)/i.test(s) ? 'Salah' : '';
  return s;
}
// Daftar kunci yang ditempel guru: "1. B", "21 A,C", "26 Salah", "31. hardware|perangkat keras", atau "1B 2C 3D"
export function parseKeyText(text) {
  const map = {};
  for (const seg of String(text || '').split(/\r?\n|;/)) {
    const line = seg.trim(); if (!line) continue;
    if (/^(\s*\d{1,3}\s*[.\-:)]?\s*[A-Fa-f]\s*)+$/.test(line) && (line.match(/\d+/g) || []).length > 1) {
      for (const m of line.matchAll(/(\d{1,3})\s*[.\-:)]?\s*([A-Fa-f])/g)) map[Number(m[1])] = m[2].toUpperCase();
      continue;
    }
    const m = /^(\d{1,3})\s*[.):\-–=\s]\s*(.+)$/.exec(line);
    if (m) map[Number(m[1])] = m[2].trim();
  }
  return map;
}

// ---------- Ekstraksi soal ----------
export function extractQuestions(paras) {
  const hasHeadings = paras.some((p) => sectionOf(p) && sectionOf(p) !== 'KEY');
  let started = !hasHeadings, type = null, keyMode = false, cur = null, lastNo = null, pending = null;
  const items = [], keyMap = {}, warnings = [];
  const flush = () => { if (cur) { items.push(cur); cur = null; } };

  for (const p of paras) {
    const t = p.text;
    if (!t && !p.images.length) continue;
    const sec = t ? sectionOf(p) : null;
    if (sec) { flush(); lastNo = null; keyMode = sec === 'KEY'; type = keyMode ? null : sec; started = true; continue; }
    if (!started) continue;

    if (keyMode) { // blok "KUNCI JAWABAN"
      for (const m of t.matchAll(/(\d{1,3})\s*[.):\-–=]\s*([^\d\n][^\n]*?)(?=\s{2,}\d{1,3}\s*[.):\-–=]|$)/g)) keyMap[Number(m[1])] = m[2].trim();
      if (/^\d{1,3}$/.test(t)) pending = Number(t);
      else if (pending !== null && t) { keyMap[pending] = t; pending = null; }
      continue;
    }
    if (!t) { if (cur && !cur.image && p.images[0]) cur.image = p.images[0]; continue; }
    if (DOTS_RE.test(t)) continue;

    const q = Q_RE.exec(t);
    if (q && (lastNo === null || Number(q[1]) > lastNo)) {
      flush(); lastNo = Number(q[1]);
      cur = { no: lastNo, sectionType: type, text: q[2].trim(), options: [], optFmt: [], optChecked: [], checkbox: false, bs: false, bsKey: '', pairs: [], keyHint: '', image: p.images[0] || null };
      continue;
    }
    if (!cur) continue; // petunjuk / teks di luar soal
    if (!cur.image && p.images[0]) cur.image = p.images[0];

    const bs = BS_RE.exec(t);
    if (bs) { cur.bs = true; if (bs[1].trim() && !bs[2].trim()) cur.bsKey = 'Benar'; else if (bs[2].trim() && !bs[1].trim()) cur.bsKey = 'Salah'; continue; }
    if (BS2_RE.test(t)) { cur.bs = true; continue; }

    const kl = KEYLINE_RE.exec(t);
    if (kl) { cur.keyHint = kl[1].trim(); continue; }

    const chk = CHK_RE.exec(t);
    if (chk) { cur.checkbox = true; cur.options.push(chk[2].trim()); cur.optFmt.push(p.fmt); cur.optChecked.push(CHECKED.has(chk[1])); continue; }

    const inline = splitInline(t, cur.options.length);
    if (inline) { inline.forEach((o) => { cur.options.push(o); cur.optFmt.push(p.fmt); cur.optChecked.push(false); }); continue; }

    const op = OPT_RE.exec(t);
    if (op && op[1].toUpperCase() === LET[cur.options.length]) { cur.options.push(op[2].trim()); cur.optFmt.push(p.fmt); cur.optChecked.push(false); continue; }

    if (cur.sectionType === 'MJ' || cur.type === 'MJ') {
      const pr = /^(.+?)\s*(?:=>|->|→|⇒|=|–|—|:)\s*(.+)$/.exec(t);
      if (pr) { cur.pairs.push([pr[1].trim(), pr[2].trim()]); continue; }
    }
    // lanjutan teks
    if (cur.options.length) cur.options[cur.options.length - 1] += ` ${t}`; else cur.text += `\n${t}`;
  }
  flush();

  const out = items.map((it) => finalize(it, keyMap, warnings));
  return { items: out, warnings, keyCount: Object.keys(keyMap).length, hasHeadings };
}
function splitInline(t, have) {
  if (have !== 0 || !/^\(?A[.)]\s/.test(t) || !/\s\(?B[.)]\s/.test(t)) return null;
  const parts = []; const re = /(?:^|\s)\(?([A-F])[.)]\s+/g; let m, last = null;
  while ((m = re.exec(t))) { if (last) parts[parts.length - 1] = t.slice(last.end, m.index).trim(); if (m[1] !== LET[parts.length]) return null; parts.push(''); last = { end: re.lastIndex }; }
  if (last) parts[parts.length - 1] = t.slice(last.end).trim();
  return parts.length >= 2 ? parts : null;
}
function finalize(it, keyMap, warnings) {
  const w = [];
  let type = it.sectionType;
  const low = it.options.map((o) => o.trim().toLowerCase());
  let options = it.options.slice(), key = '', keySource = '';

  if (it.bs || (it.options.length === 2 && low.join('|') === 'benar|salah')) type = 'BS';
  else if (it.options.length >= 2 && type !== 'MJ') type = it.checkbox || type === 'PGK' ? 'PGK' : 'PG';
  else if (it.pairs.length >= 2) type = 'MJ';
  else if (!type) type = /(\.{3,}|…|_{3,})/.test(it.text) && it.text.length < 220 ? 'IS' : 'ES';
  else if (['PG', 'PGK'].includes(type)) w.push('Pilihan jawaban tidak ditemukan');

  const nO = options.length;
  if (type === 'BS') {
    options = ['Benar', 'Salah'];
    if (it.bsKey) { key = it.bsKey; keySource = 'tanda'; }
    else if (it.options.length === 2) { const i = it.optChecked.findIndex(Boolean); if (i >= 0) { key = options[low[i] === 'salah' ? 1 : 0]; keySource = 'tanda'; } }
  } else if (type === 'PG' || type === 'PGK') {
    const checked = it.optChecked.map((c, i) => (c ? LET[i] : '')).filter(Boolean);
    if (checked.length) { key = (type === 'PG' ? checked[0] : checked.join(',')); keySource = 'tanda'; }
    else {
      for (const flag of ['hi', 'under', 'color', 'bold']) {
        const idx = it.optFmt.map((f, i) => (f?.[flag] ? i : -1)).filter((i) => i >= 0);
        if (idx.length > 0 && idx.length < nO) { key = (type === 'PG' ? LET[idx[0]] : idx.map((i) => LET[i]).join(',')); keySource = 'format'; break; }
      }
    }
    if (nO < 2) w.push('Kurang dari 2 pilihan jawaban');
  } else if (type === 'MJ') {
    if (it.pairs.length < 2) w.push('Pasangan menjodohkan tidak terbaca (format: Premis → Jawaban)');
    else {
      const left = it.pairs.map((p) => p[0].replace(/[:|]/g, ' ')), right = it.pairs.map((p) => p[1].replace(/[:|]/g, ' '));
      options = { left, right: [...new Set(right)].sort() };
      key = left.map((l, i) => `${l}:${right[i]}`).join('|'); keySource = 'dokumen';
    }
  } else options = [];

  // Kunci eksplisit (tabel kunci / "Kunci: B") menggantikan tanda
  const explicit = keyMap[it.no] ?? it.keyHint;
  if (explicit && type !== 'ES' && type !== 'MJ') {
    const k = normalizeKey(type, explicit, nO || 4);
    if (k) { key = k; keySource = 'dokumen'; } else w.push(`Kunci "${explicit}" tidak dikenali`);
  }
  if (type !== 'ES' && !key) w.push('Kunci jawaban belum ada');
  const text = it.text.replace(/\s+\n/g, '\n').trim();
  if (!text) w.push('Teks soal kosong');
  return { no: it.no, type, text, options, key, keySource, image: it.image, warnings: w, include: true };
}

// ---------- Metadata (mapel, kelas, waktu) dari tabel kop ----------
export function detectMeta(tables) {
  const meta = {};
  const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
  for (const rows of tables) for (const row of rows) {
    const cells = row.map((c) => c.map((p) => p.text).join(' ').trim());
    cells.forEach((c, i) => {
      const next = () => (cells.slice(i + 1).find((x) => x && !DOTS_RE.test(x.replace(/^:/, ''))) || '').replace(/^[:\s]+/, '').trim();
      if (/^mata\s*pelajaran/i.test(c)) { const v = next(); if (v && !/^[.…\s]+$/.test(v)) meta.mapel = v; }
      else if (/^kelas/i.test(c)) {
        const v = next(); const r = /\b(VI|IV|V|III|II|I)\b/.exec(v) || null; const d = /\b([1-6])\b/.exec(v);
        if (r) meta.kelas = roman[r[1]]; else if (d) meta.kelas = Number(d[1]);
      } else if (/^alokasi\s*waktu/i.test(c)) { const d = /(\d{1,3})/.exec(next()); if (d) meta.duration = Number(d[1]); }
    });
  }
  return meta;
}

export function extractFromText(text) {
  const paras = String(text || '').split(/\r?\n/).map((l) => ({ text: l.replace(/[ \t\u00a0]+/g, ' ').trim(), images: [], fmt: {} })).filter((p) => p.text);
  const res = extractQuestions(paras);
  return { ...res, meta: {} };
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
export async function parseDocx(buf) {
  const { default: JSZip } = await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error('File tidak dapat dibuka. Pastikan formatnya .docx (bukan .doc lama). Simpan ulang dari Word sebagai .docx.'); }
  const read = async (n) => (zip.file(n) ? zip.file(n).async('string') : null);
  const [doc, rels, numbering, styles] = await Promise.all([read('word/document.xml'), read('word/_rels/document.xml.rels'), read('word/numbering.xml'), read('word/styles.xml')]);
  if (!doc) throw new Error('File bukan dokumen Word (.docx) yang valid.');
  const parsed = parseDocxXml({ doc, rels, numbering, styles });
  const res = extractQuestions(parsed.paras);
  res.meta = detectMeta(parsed.tables);
  for (const it of res.items) {
    if (!it.image) continue;
    const target = (parsed.rels[it.image] || '').replace(/^\/?(word\/)?/, '');
    const ext = (target.split('.').pop() || '').toLowerCase();
    const f = target && zip.file(`word/${target}`);
    if (f && MIME[ext]) { const ab = await f.async('arraybuffer'); it.imageBlob = new Blob([ab], { type: MIME[ext] }); }
    else { it.warnings.push('Gambar tidak dapat dibaca (format tidak didukung), unggah manual dengan tombol Foto'); }
    delete it.image;
  }
  return res;
}
