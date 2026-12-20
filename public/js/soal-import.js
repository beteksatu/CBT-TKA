// =====================================================================
// Impor soal dari Word (.docx) / teks tempel  +  Edit soal & kunci jawaban
// =====================================================================
import { sb, S, App, $, esc, toast, openModal, closeModal, confirmBox, guard, must, reload, renderContent, kelasOptions, INP, BTN, BTN2, BTN3, QTYPES } from './core.js';
import { isAdmin, myKelas } from './staff.js';
import { insertQuestions, uploadQImage, buildMJ } from './staff2.js';
import { LET, parseDocx, extractFromText, parseKeyText, normalizeKey } from './docx-import.js';

const DEFAULT_W = { PG: 2, PGK: 4, BS: 2, IS: 2, ES: 5, MJ: 4 };
let IMP = null;

// ---------- Dialog impor ----------
App.openImport = () => {
  IMP = { items: null, meta: {}, warnings: [], fileName: '', loading: false, kelas: isAdmin() ? 1 : myKelas(), mapelId: '', newMapel: '', weights: { ...DEFAULT_W }, urls: [] };
  openModal('<i class="fa-solid fa-file-word"></i> Impor Soal dari Word', importHtml(), true);
};
const setBody = () => { $('modal-body').innerHTML = importHtml(); updMissing(); };

function uploadBlock() {
  const done = !!IMP.items;
  return `<details ${done ? '' : 'open'} class="rounded-xl border border-slate-200 bg-slate-50/70">
    <summary class="px-4 py-3 text-sm font-semibold cursor-pointer select-none">${done ? `<i class="fa-solid fa-file-circle-check text-emerald-600 mr-1.5"></i>${esc(IMP.fileName || 'Teks tempel')} — klik untuk mengganti file` : '1. Pilih file Word atau tempel teks soal'}</summary>
    <div class="px-4 pb-4 space-y-3">
      <div class="text-xs text-slate-600 leading-relaxed">Format yang dikenali otomatis: judul bagian (<i>Pilihan Ganda, Pilihan Ganda Kompleks, Benar Salah, Isian Singkat, Uraian/Esai, Menjodohkan</i>), soal bernomor <code>1.</code>, pilihan <code>A. B. C. D.</code> atau kotak <code>☐</code>, baris <code>Benar ( ) Salah ( )</code>. Kunci jawaban dibaca bila ada (tabel “Kunci Jawaban”, “Kunci: B”, tanda ☑, atau pilihan yang disorot/digarisbawahi/ditebalkan). Gambar pada soal ikut diambil.</div>
      <label class="block"><span class="${BTN3} inline-block"><i class="fa-solid fa-upload mr-1.5"></i>Pilih file .docx</span>
        <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="hidden" onchange="App.impFile(this)"></label>
      <details class="text-xs"><summary class="cursor-pointer font-semibold text-[#3B5BDB]">Atau tempel teks soal (salin dari Word / PDF)</summary>
        <textarea id="imp-text" rows="6" class="${INP} font-mono text-xs" placeholder="BAGIAN 1: PILIHAN GANDA&#10;1. Ibukota Indonesia?&#10;A. Bandung&#10;B. Jakarta ..."></textarea>
        <button type="button" onclick="App.impText()" class="${BTN} mt-2">Baca teks</button></details>
    </div></details>`;
}
function importHtml() {
  return `<div class="space-y-4">${uploadBlock()}${IMP.loading ? '<div class="p-8 text-center text-slate-500 text-sm"><i class="fa-solid fa-circle-notch fa-spin mr-2"></i>Membaca dokumen…</div>' : IMP.items ? previewHtml() : ''}</div>`;
}

App.impFile = async (input) => {
  const f = input.files[0]; if (!f) return;
  if (!/\.docx$/i.test(f.name)) return toast('Gunakan file .docx. Untuk .doc lama, buka di Word lalu Simpan Sebagai .docx.', 'error');
  IMP.loading = true; IMP.fileName = f.name; IMP.items = null; setBody();
  try { applyResult(await parseDocx(await f.arrayBuffer())); }
  catch (e) { IMP.loading = false; IMP.items = null; setBody(); toast(e.message || String(e), 'error'); console.error(e); }
};
App.impText = () => {
  const txt = $('imp-text').value; if (!txt.trim()) return toast('Tempel teks soal terlebih dahulu', 'warning');
  IMP.fileName = ''; applyResult(extractFromText(txt));
};
function applyResult(res) {
  IMP.loading = false;
  if (!res.items.length) { IMP.items = null; setBody(); return toast('Tidak ada soal yang terbaca. Pastikan soal bernomor (1. 2. 3.) dan ada judul bagian.', 'error'); }
  IMP.items = res.items; IMP.meta = res.meta || {}; IMP.warnings = [];
  IMP.items.forEach((it) => { if (it.imageBlob) it.thumb = URL.createObjectURL(it.imageBlob); });
  const m = IMP.meta;
  if (m.kelas >= 1 && m.kelas <= 6) {
    if (isAdmin()) IMP.kelas = m.kelas;
    else if (m.kelas !== myKelas()) IMP.warnings.push(`Dokumen menyebut Kelas ${m.kelas}, soal akan diimpor ke Kelas ${myKelas()} (kelas Anda).`);
  }
  pickMapel();
  setBody();
  toast(`${IMP.items.length} soal terbaca`, 'success');
}
function pickMapel() {
  const name = (IMP.meta.mapel || '').trim();
  const found = name && S.subjects.find((s) => s.kelas === IMP.kelas && s.name.trim().toLowerCase() === name.toLowerCase());
  IMP.newMapel = !found && name ? name : '';
  IMP.mapelId = found ? found.id : (IMP.newMapel ? '__new__' : '');
}
App.impKelas = () => { IMP.kelas = Number($('imp-kelas').value); pickMapel(); $('imp-mapel').innerHTML = mapelOptions(); };
App.impMapel = () => { IMP.mapelId = $('imp-mapel').value; };
const mapelOptions = () => `<option value="">— Tanpa mapel —</option>${IMP.newMapel ? `<option value="__new__" ${IMP.mapelId === '__new__' ? 'selected' : ''}>+ Buat mapel baru: ${esc(IMP.newMapel)}</option>` : ''}${S.subjects.filter((m) => m.kelas === IMP.kelas).map((m) => `<option value="${m.id}" ${IMP.mapelId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}`;

// ---------- Pratinjau ----------
const typeCounts = () => { const c = {}; IMP.items.filter((i) => i.include).forEach((i) => { c[i.type] = (c[i.type] || 0) + 1; }); return c; };
const missing = () => IMP.items.filter((i) => i.include && i.type !== 'ES' && !String(i.key || '').trim()).length;
function previewHtml() {
  const c = typeCounts(), tot = Object.entries(c).reduce((t, [k, n]) => t + n * (IMP.weights[k] || 0), 0);
  return `
    <div class="flex flex-wrap gap-2">${Object.entries(QTYPES).filter(([k]) => c[k]).map(([k, v]) => `<span class="px-3 py-1.5 rounded-lg border text-xs font-semibold ${v.badge}">${v.label}: ${c[k]}</span>`).join('')}
      <span class="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold">Total ${IMP.items.filter((i) => i.include).length} soal</span></div>
    ${IMP.warnings.map((w) => `<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">${esc(w)}</div>`).join('')}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div><label class="text-xs font-semibold">Kelas tujuan</label><select id="imp-kelas" ${isAdmin() ? '' : 'disabled'} onchange="App.impKelas()" class="${INP}">${kelasOptions(IMP.kelas)}</select></div>
      <div><label class="text-xs font-semibold">Mata pelajaran</label><select id="imp-mapel" onchange="App.impMapel()" class="${INP}">${mapelOptions()}</select></div></div>
    <div class="p-3 rounded-xl border border-slate-200"><div class="text-xs font-semibold mb-2">Bobot per soal (nilai akhir otomatis diskalakan ke 0–100)</div>
      <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">${Object.entries(QTYPES).map(([k, v]) => `<label class="text-[11px] text-slate-600">${v.label}<input type="number" min="1" value="${IMP.weights[k]}" onchange="App.impWeight('${k}',this.value)" class="${INP} !mt-0.5 !py-1.5"></label>`).join('')}</div>
      <div class="text-[11px] text-slate-500 mt-2">Total bobot paket ini: <b id="imp-total">${tot}</b></div></div>
    <div class="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-2">
      <div class="text-xs font-semibold text-[#1E2547]"><i class="fa-solid fa-key mr-1.5"></i>Tempel kunci jawaban (opsional, bisa mengisi banyak sekaligus)</div>
      <textarea id="imp-keys" rows="4" class="${INP} font-mono text-xs" placeholder="1. B&#10;2. C&#10;21. A,C&#10;26. Salah&#10;31. perangkat keras|hardware"></textarea>
      <div class="flex flex-wrap items-center gap-2"><button type="button" onclick="App.impApplyKeys()" class="${BTN}">Terapkan kunci</button><span id="imp-keys-msg" class="text-xs text-slate-600"></span></div>
      <div class="text-[11px] text-slate-500">Nomor mengikuti nomor soal di dokumen. Isian singkat boleh punya beberapa jawaban benar, pisahkan dengan <b>|</b>.</div></div>
    <div class="flex flex-wrap items-center justify-between gap-2"><div class="text-sm font-bold">Daftar soal terbaca</div><div id="imp-missing" class="text-xs"></div></div>
    <div id="imp-list" class="space-y-2.5 max-h-[46vh] overflow-y-auto pr-1">${listHtml()}</div>
    <div class="flex flex-wrap items-center justify-between gap-3 pt-1"><span id="imp-status" class="text-xs text-slate-500"></span>
      <button id="imp-save" onclick="App.impSave()" class="${BTN3} !px-5 !py-2.5 !text-sm"><i class="fa-solid fa-circle-check mr-1.5"></i>Impor soal terpilih</button></div>
    `;
}
const listHtml = () => IMP.items.map(rowHtml).join('');
function chip(it) {
  if (it.type === 'ES') return '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">Dinilai manual</span>';
  if (!String(it.key || '').trim()) return '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-semibold">Kunci belum ada</span>';
  return `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold">Kunci: ${esc(String(it.key).replace(/\|/g, ' • ').slice(0, 40))}</span>`;
}
function keyCtl(it, i) {
  const n = Array.isArray(it.options) ? it.options.length : 0;
  if (it.type === 'PG') return `<select onchange="App.impKey(${i},this.value)" class="${INP} !mt-0 !w-auto !py-1.5"><option value="">— pilih kunci —</option>${LET.slice(0, n).map((l) => `<option ${it.key === l ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (it.type === 'PGK') { const set = new Set(String(it.key || '').split(',')); return `<div class="flex flex-wrap gap-3">${LET.slice(0, n).map((l) => `<label class="flex items-center gap-1 text-xs"><input type="checkbox" ${set.has(l) ? 'checked' : ''} onchange="App.impKeyToggle(${i},'${l}',this.checked)" class="accent-[#3B5BDB]">${l}</label>`).join('')}</div>`; }
  if (it.type === 'BS') return `<select onchange="App.impKey(${i},this.value)" class="${INP} !mt-0 !w-auto !py-1.5"><option value="">— pilih kunci —</option>${['Benar', 'Salah'].map((l) => `<option ${it.key === l ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (it.type === 'IS') return `<input value="${esc(it.key || '')}" oninput="App.impKey(${i},this.value)" placeholder="Kunci jawaban (alternatif dipisah |)" class="${INP} !mt-0 !py-1.5 !text-xs">`;
  return '';
}
function rowHtml(it, i) {
  const opts = Array.isArray(it.options) ? it.options.map((o, j) => `<li><b>${LET[j]}.</b> ${esc(o)}</li>`).join('') : '';
  const pairs = it.type === 'MJ' && it.key ? it.key.split('|').map((p) => `<li>${esc(p.replace(':', ' → '))}</li>`).join('') : '';
  return `<div class="rounded-xl border ${it.include ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50 opacity-60'} p-3" id="imp-row-${i}">
    <div class="flex flex-wrap items-center gap-2">
      <input type="checkbox" ${it.include ? 'checked' : ''} onchange="App.impInclude(${i},this.checked)" class="accent-[#3B5BDB]" title="Sertakan soal ini">
      <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-xs font-bold">No. ${it.no}</span>
      <select onchange="App.impType(${i},this.value)" class="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white">${Object.entries(QTYPES).map(([k, v]) => `<option value="${k}" ${it.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <span id="imp-chip-${i}">${chip(it)}</span></div>
    <p class="text-sm text-slate-800 mt-2 whitespace-pre-line break-words">${esc(it.text.length > 280 ? `${it.text.slice(0, 280)}…` : it.text)}</p>
    ${it.thumb ? `<img src="${it.thumb}" class="mt-2 max-h-28 rounded-lg border">` : ''}
    ${opts ? `<ul class="mt-1.5 text-xs text-slate-600 grid sm:grid-cols-2 gap-x-4">${opts}</ul>` : ''}${pairs ? `<ul class="mt-1.5 text-xs text-slate-600">${pairs}</ul>` : ''}
    ${it.warnings.filter((w) => !w.startsWith('Kunci jawaban belum')).map((w) => `<div class="text-[11px] text-amber-700 mt-1"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${esc(w)}</div>`).join('')}
    ${it.type !== 'ES' && it.type !== 'MJ' ? `<div class="mt-2 flex items-center gap-2"><span class="text-[11px] font-semibold text-slate-500">Kunci:</span>${keyCtl(it, i)}${it.keySource ? `<span class="text-[10px] text-slate-400">dari ${esc(it.keySource)}</span>` : ''}</div>` : ''}
  </div>`;
}
function updMissing() {
  const el = $('imp-missing'); if (!el || !IMP?.items) return;
  const n = missing();
  el.innerHTML = n ? `<span class="text-rose-600 font-semibold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${n} soal belum punya kunci</span>` : '<span class="text-emerald-700 font-semibold"><i class="fa-solid fa-circle-check mr-1"></i>Semua kunci terisi</span>';
  const t = $('imp-total'); if (t) t.textContent = Object.entries(typeCounts()).reduce((s, [k, c]) => s + c * (IMP.weights[k] || 0), 0);
}
const refreshChip = (i) => { const el = $(`imp-chip-${i}`); if (el) el.innerHTML = chip(IMP.items[i]); updMissing(); };
App.impWeight = (k, v) => { IMP.weights[k] = Math.max(1, Number(v) || 1); updMissing(); };
App.impInclude = (i, on) => { IMP.items[i].include = on; $('imp-list').innerHTML = listHtml(); updMissing(); };
App.impType = (i, type) => {
  const it = IMP.items[i]; it.type = type;
  if (type === 'BS') it.options = ['Benar', 'Salah'];
  else if (type === 'IS' || type === 'ES') it.options = [];
  else if (!Array.isArray(it.options)) it.options = [];
  it.key = ['IS', 'MJ'].includes(type) ? (type === 'IS' ? '' : it.key) : normalizeKey(type, it.key, it.options.length || 4);
  if (type === 'ES') it.key = '';
  const y = $('imp-list').scrollTop; $('imp-list').innerHTML = listHtml(); $('imp-list').scrollTop = y; updMissing();
};
App.impKey = (i, v) => { const it = IMP.items[i]; it.key = it.type === 'IS' ? String(v).trim() : normalizeKey(it.type, v, it.options.length); it.keySource = ''; refreshChip(i); };
App.impKeyToggle = (i, l, on) => {
  const it = IMP.items[i], set = new Set(String(it.key || '').split(',').filter(Boolean));
  on ? set.add(l) : set.delete(l); it.key = [...set].sort().join(','); it.keySource = ''; refreshChip(i);
};
App.impApplyKeys = () => {
  const map = parseKeyText($('imp-keys').value);
  const nos = Object.keys(map).map(Number); if (!nos.length) return ($('imp-keys-msg').textContent = 'Tidak ada baris kunci yang terbaca. Contoh: 1. B');
  let ok = 0, bad = 0; const used = new Set();
  IMP.items.forEach((it) => {
    if (map[it.no] === undefined || it.type === 'ES' || it.type === 'MJ') return;
    const k = it.type === 'IS' ? String(map[it.no]).trim() : normalizeKey(it.type, map[it.no], it.options.length);
    used.add(it.no); if (k) { it.key = k; it.keySource = 'daftar kunci'; ok++; } else bad++;
  });
  const unknown = nos.filter((n) => !used.has(n));
  const y = $('imp-list').scrollTop; $('imp-list').innerHTML = listHtml(); $('imp-list').scrollTop = y; updMissing();
  $('imp-keys-msg').innerHTML = `<b class="text-emerald-700">${ok} kunci diterapkan</b>${bad ? `, <b class="text-rose-600">${bad} tidak valid</b>` : ''}${unknown.length ? `, nomor tidak ditemukan/esai: ${unknown.slice(0, 8).join(', ')}` : ''}`;
};

// ---------- Simpan ----------
App.impSave = async () => {
  const items = IMP.items.filter((i) => i.include);
  if (!items.length) return toast('Pilih minimal 1 soal', 'warning');
  const bad = items.filter((i) => ['PG', 'PGK'].includes(i.type) && (!Array.isArray(i.options) || i.options.length < 2));
  if (bad.length) return toast(`Soal No. ${bad.slice(0, 5).map((b) => b.no).join(', ')} bertipe pilihan ganda tetapi pilihan jawabannya < 2. Ubah tipenya atau hilangkan centang.`, 'error');
  const noKey = missing();
  const go = async () => {
    const btn = $('imp-save'), st = $('imp-status'); btn.disabled = true;
    const kelas = isAdmin() ? Number($('imp-kelas').value) : myKelas();
    await guard(async () => {
      let mapelId = $('imp-mapel').value;
      if (mapelId === '__new__') mapelId = must(await sb.from('subjects').insert({ name: IMP.newMapel, kelas, guru_id: S.user.id }).select('id').single()).id;
      const rows = []; let imgFail = 0;
      for (let n = 0; n < items.length; n++) {
        const it = items[n]; st.textContent = `Menyiapkan ${n + 1}/${items.length}…`;
        let image_path = null;
        if (it.imageBlob) { try { image_path = await uploadQImage(it.imageBlob); } catch (e) { imgFail++; console.warn(e); } }
        rows.push({ q: { kelas, guru_id: S.user.id, mapel_id: mapelId || null, type: it.type, weight: IMP.weights[it.type] || 10, text: it.text, options: it.options, image_path }, key: String(it.key || '') });
      }
      st.textContent = 'Menyimpan ke database…';
      await insertQuestions(rows);
      await reload('questions', 'subjects');
      IMP.items.forEach((i) => i.thumb && URL.revokeObjectURL(i.thumb));
      closeModal(); renderContent();
      toast(`${rows.length} soal berhasil diimpor${imgFail ? ` (${imgFail} gambar gagal diunggah)` : ''}${noKey ? `. ${noKey} soal belum punya kunci — klik Edit pada soal tersebut` : ''}`, noKey ? 'warning' : 'success');
    });
    if ($('imp-save')) { $('imp-save').disabled = false; st.textContent = ''; }
  };
  if (noKey) { confirmBox('Sebagian soal belum punya kunci', `${noKey} soal belum memiliki kunci jawaban. Soal tetap diimpor, tetapi nilai otomatisnya tidak akan benar sebelum kunci diisi (lewat tombol Edit). Lanjutkan impor?`, go); }
  else go();
};

// ---------- Edit soal & kunci ----------
function editKeyHtml(type, key, n) {
  const L = LET.slice(0, Math.max(n, 2));
  if (type === 'PG') return `<label class="text-xs font-semibold">Kunci jawaban</label><select id="e-key" class="${INP}"><option value="">— belum diisi —</option>${L.map((l) => `<option ${key === l ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (type === 'PGK') { const s = new Set(String(key || '').split(',')); return `<label class="text-xs font-semibold">Kunci jawaban (boleh lebih dari satu)</label><div class="flex flex-wrap gap-4 mt-2">${L.map((l) => `<label class="flex items-center gap-1.5 text-sm"><input type="checkbox" class="e-key accent-[#3B5BDB]" value="${l}" ${s.has(l) ? 'checked' : ''}>${l}</label>`).join('')}</div>`; }
  if (type === 'BS') return `<label class="text-xs font-semibold">Kunci jawaban</label><select id="e-key" class="${INP}"><option value="">— belum diisi —</option>${['Benar', 'Salah'].map((l) => `<option ${key === l ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (type === 'IS') return `<label class="text-xs font-semibold">Kunci jawaban singkat (tidak peka huruf besar/kecil). Beberapa jawaban benar dipisah tanda <b>|</b></label><input id="e-key" value="${esc(key || '')}" placeholder="perangkat keras|hardware" class="${INP}">`;
  if (type === 'MJ') return `<label class="text-xs font-semibold">Pasangan (satu baris satu pasangan, Premis:Jawaban)</label><textarea id="e-key" rows="4" class="${INP} font-mono">${esc(String(key || '').split('|').join('\n'))}</textarea>`;
  return '<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">Soal Esai dinilai manual oleh guru di menu Hasil & Nilai.</div>';
}
function readEditKey(type) {
  if (type === 'PGK') return [...document.querySelectorAll('.e-key:checked')].map((c) => c.value).join(',');
  if (type === 'ES') return '';
  return ($('e-key')?.value || '').trim();
}
App.openEditSoal = (id) => {
  const q = S.questions.find((x) => x.id === id); if (!q) return;
  const isOpt = q.type === 'PG' || q.type === 'PGK';
  openModal(`Edit Soal — ${QTYPES[q.type].label}`, `<form onsubmit="App.saveEditSoal(event,'${id}')" class="space-y-4">
    <div><label class="text-xs font-semibold">Teks pertanyaan</label><textarea id="e-text" rows="4" required class="${INP}">${esc(q.text)}</textarea></div>
    <div class="max-w-[10rem]"><label class="text-xs font-semibold">Bobot</label><input id="e-weight" type="number" min="1" value="${q.weight}" required class="${INP}"></div>
    ${isOpt ? `<div><label class="text-xs font-semibold">Pilihan jawaban (satu baris satu pilihan, 2–6 pilihan)</label><textarea id="e-opts" rows="5" oninput="App.editOptsChanged('${q.type}')" class="${INP}">${esc(q.options.join('\n'))}</textarea></div>` : ''}
    <div id="e-key-box">${editKeyHtml(q.type, S.keys[id] ?? '', isOpt ? q.options.length : 0)}</div>
    <div class="flex justify-end"><button class="${BTN}">Simpan Perubahan</button></div></form>`);
};
App.editOptsChanged = (type) => {
  const n = Math.min(6, Math.max(2, $('e-opts').value.split('\n').filter((l) => l.trim()).length));
  $('e-key-box').innerHTML = editKeyHtml(type, readEditKey(type), n);
};
App.saveEditSoal = (e, id) => {
  e.preventDefault();
  guard(async () => {
    const q = S.questions.find((x) => x.id === id); let options = q.options, key = readEditKey(q.type);
    if (q.type === 'PG' || q.type === 'PGK') {
      options = $('e-opts').value.split('\n').map((l) => l.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 6) throw new Error('Pilihan jawaban harus 2–6 baris');
      key = normalizeKey(q.type, key, options.length);
    } else if (q.type === 'MJ') { const m = buildMJ(key.split('\n').join('|')); options = m.options; key = m.key; }
    must(await sb.from('questions').update({ text: $('e-text').value.trim(), weight: Number($('e-weight').value) || q.weight, options }).eq('id', id));
    must(await sb.from('question_keys').upsert({ question_id: id, answer: key }));
    await reload('questions'); closeModal(); renderContent();
    if (q.type !== 'ES' && !key) toast('Tersimpan, tetapi kunci jawaban masih kosong', 'warning');
  }, 'Soal diperbarui');
};
