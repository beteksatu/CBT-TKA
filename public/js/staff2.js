// =====================================================================
// ADMIN & GURU (2/2): Bank Soal, Ujian (jadwal), Monitoring Live, Hasil & Laporan
// =====================================================================
import {
  sb, S, App, $, esc, toast, openModal, closeModal, confirmBox, guard, must, parseCSV, download, toCSV, slug,
  badge, kelasOptions, examState, examStats, participantsOf, studentStatus, attemptOf, reload, reloadLive, renderContent,
  INP, BTN, BTN2, BTN3, STATE_CLS, STU_CLS, QTYPES, scheduleText, fmtDT, toInputDT, fromInputDT, isAnswered, imgUrl, compressImage,
} from './core.js';
import { isAdmin, myKelas, mapelName, roomName, visibleExams, pageHead, tableWrap, liveTable, lockBanner } from './staff.js';

const P = App.pages;
const match = (...v) => !S.search || v.some((x) => String(x ?? '').toLowerCase().includes(S.search));
const THEAD = 'bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200';
const LET = ['A', 'B', 'C', 'D', 'E', 'F'];
const L4 = LET.slice(0, 4);

// ===================== BANK SOAL =====================
P.bank_soal = () => {
  const adm = isAdmin();
  const fk = S.fSoalKelas || '', ft = S.fSoalTipe || '';
  const list = S.questions.filter((q) => (adm || q.kelas === myKelas()) && (!fk || q.kelas === Number(fk)) && (!ft || q.type === ft) && match(q.text));
  return `<div class="fade-in space-y-5">
    ${pageHead('Bank Soal (6 Tipe & Bobot Kustom)', 'PG, PG Kompleks, Benar-Salah, Menjodohkan, Isian Singkat, dan Esai.', `
      ${adm ? `<select onchange="S_.fSoalKelas=this.value;App.rerender()" class="${INP} !mt-0 !w-auto">${kelasOptions(fk, true)}</select>` : ''}
      <select onchange="S_.fSoalTipe=this.value;App.rerender()" class="${INP} !mt-0 !w-auto"><option value="">Semua Tipe</option>${Object.entries(QTYPES).map(([k, v]) => `<option value="${k}" ${ft === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <button onclick="App.soalTemplate()" class="${BTN2}"><i class="fa-solid fa-download mr-1.5"></i>Template CSV</button>
      <label class="${BTN2} cursor-pointer"><i class="fa-solid fa-file-csv mr-1.5"></i>Impor CSV<input type="file" accept=".csv" class="hidden" onchange="App.importSoal(event)"></label>
      <button onclick="App.openImport()" class="${BTN3}"><i class="fa-solid fa-file-word mr-1.5"></i>Impor dari Word</button>
      <button onclick="App.openSoal()" class="${BTN}"><i class="fa-solid fa-plus mr-1.5"></i>Buat Soal</button>`)}
    <div class="space-y-3">${list.map((q, i) => {
      const t = QTYPES[q.type];
      const key = q.type === 'ES' ? 'Koreksi manual guru' : q.type === 'MJ' ? (S.keys[q.id] || '').replace(/\|/g, ' • ') : (S.keys[q.id] ?? '');
      return `<div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-wrap justify-between gap-4">
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2 mb-2">
            <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">#${i + 1}</span>
            <span class="px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${t.badge}">${t.label}</span>
            <span class="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-xs font-semibold">Bobot ${q.weight}</span>
            <span class="text-xs text-slate-400">Kelas ${q.kelas} • ${esc(mapelName(q.mapel_id))}</span></div>
          <p class="text-sm font-semibold text-slate-800 whitespace-pre-line">${esc(q.text)}</p>
          ${q.image_path ? `<img src="${esc(imgUrl(q.image_path))}" loading="lazy" alt="Foto soal" onclick="App.zoomImg(this.src)" class="mt-2 max-h-40 max-w-full rounded-lg border cursor-zoom-in">` : ''}
          ${['PG', 'PGK'].includes(q.type) ? `<ul class="text-xs text-slate-600 mt-1.5 grid sm:grid-cols-2 gap-x-4">${q.options.map((o, j) => `<li><b>${LET[j]}.</b> ${esc(o)}</li>`).join('')}</ul>` : ''}
          ${q.type !== 'ES' && !String(S.keys[q.id] ?? '').trim() ? '<p class="text-xs text-rose-600 mt-1.5 font-semibold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Kunci jawaban belum diisi — nilai otomatis belum akurat</p>' : `<p class="text-xs text-emerald-700 mt-1.5 font-medium">Kunci: ${esc(key)}</p>`}</div>
        <div class="self-start flex gap-2"><button title="Edit soal & kunci" onclick="App.openEditSoal('${q.id}')" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"><i class="fa-solid fa-pen mr-1"></i>Edit</button><button title="${q.image_path ? 'Ganti / hapus foto' : 'Tambah foto'}" onclick="App.openSoalFoto('${q.id}')" class="px-3 py-1.5 rounded-lg ${q.image_path ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-700'} text-xs font-semibold hover:opacity-80"><i class="fa-solid fa-image mr-1"></i>${q.image_path ? 'Foto' : '+ Foto'}</button>
        <button onclick="App.deleteSoal('${q.id}')" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100"><i class="fa-solid fa-trash"></i></button></div></div>`;
    }).join('') || '<div class="bg-white p-10 rounded-2xl border text-center text-slate-400 text-sm">Belum ada soal.</div>'}</div></div>`;
};
window.S_ = S;

App.openSoal = () => {
  const k = isAdmin() ? 1 : myKelas();
  openModal('Buat Soal Baru', `
    <form onsubmit="App.saveSoal(event)" class="space-y-4">
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label class="text-xs font-semibold">Tipe</label><select id="f-q-type" onchange="App.soalFields()" class="${INP}">${Object.entries(QTYPES).map(([c, v]) => `<option value="${c}">${c} — ${v.label}</option>`).join('')}</select></div>
        <div><label class="text-xs font-semibold">Kelas</label><select id="f-q-kelas" ${isAdmin() ? '' : 'disabled'} onchange="App.soalMapel()" class="${INP}">${kelasOptions(k)}</select></div>
        <div><label class="text-xs font-semibold">Mapel</label><select id="f-q-mapel" class="${INP}"></select></div>
        <div><label class="text-xs font-semibold">Bobot</label><input type="number" id="f-q-weight" value="10" min="1" required class="${INP}"></div></div>
      <div><label class="text-xs font-semibold">Teks Pertanyaan</label><textarea id="f-q-text" rows="3" required class="${INP}"></textarea></div>
      <div><label class="text-xs font-semibold">Foto Soal (opsional, JPG/PNG/WebP — otomatis dikecilkan)</label>
        <input type="file" id="f-q-img" accept="image/*" onchange="App.previewImg(this,'f-q-prev')" class="${INP} !py-1.5 file:mr-3 file:px-3 file:py-1 file:rounded-lg file:border-0 file:bg-slate-100 file:text-xs file:font-semibold">
        <div id="f-q-prev" class="mt-2"></div></div>
      <div id="soal-fields"></div>
      <div class="flex justify-end"><button class="${BTN}">Simpan Soal</button></div></form>`);
  App.soalMapel(); App.soalFields();
};
App.soalMapel = () => {
  const k = Number($('f-q-kelas').value);
  $('f-q-mapel').innerHTML = `<option value="">— Tanpa mapel —</option>` + S.subjects.filter((m) => m.kelas === k).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
};
App.soalFields = () => {
  const t = $('f-q-type').value, box = $('soal-fields');
  if (t === 'PG' || t === 'PGK') {
    box.innerHTML = `<div class="grid grid-cols-2 gap-2.5 mb-3">${L4.map((l) => `<input id="f-q-${l}" placeholder="Opsi ${l}" required class="${INP} !mt-0">`).join('')}</div>
      <label class="text-xs font-semibold">Kunci Jawaban ${t === 'PGK' ? '(boleh lebih dari satu)' : ''}</label>
      ${t === 'PG' ? `<select id="f-q-key" class="${INP}">${L4.map((l) => `<option>${l}</option>`).join('')}</select>`
        : `<div class="flex gap-4 mt-2">${L4.map((l) => `<label class="flex items-center gap-1.5 text-sm"><input type="checkbox" class="q-key accent-[#3B5BDB]" value="${l}">${l}</label>`).join('')}</div>`}`;
  } else if (t === 'BS') box.innerHTML = `<label class="text-xs font-semibold">Kunci Jawaban</label><select id="f-q-key" class="${INP}"><option>Benar</option><option>Salah</option></select>`;
  else if (t === 'MJ') box.innerHTML = `<label class="text-xs font-semibold">Pasangan (satu baris satu pasangan, format <code>Premis:Jawaban</code>)</label><textarea id="f-q-pairs" rows="4" required placeholder="Langit:Biru&#10;Daun:Hijau&#10;Arang:Hitam" class="${INP} font-mono"></textarea>`;
  else if (t === 'IS') box.innerHTML = `<label class="text-xs font-semibold">Kunci Jawaban Singkat (tidak peka huruf besar/kecil). Beberapa jawaban benar dipisah tanda | , contoh: perangkat keras|hardware</label><input id="f-q-key" required class="${INP}">`;
  else box.innerHTML = `<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">Soal Esai dinilai manual oleh guru melalui menu <b>Hasil & Nilai</b>.</div>`;
};

export function buildMJ(pairsText) {
  const pairs = pairsText.split('|').map((l) => l.trim()).filter(Boolean);
  if (pairs.length < 2) throw new Error('Menjodohkan minimal 2 pasangan');
  const left = [], right = [];
  pairs.forEach((p) => {
    const parts = p.split(':');
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) throw new Error(`Format pasangan salah: "${p}" (gunakan Premis:Jawaban, tanpa tanda titik dua tambahan)`);
    left.push(parts[0].trim()); right.push(parts[1].trim());
  });
  return { options: { left, right: [...new Set(right)].sort() }, key: pairs.map((p) => p.split(':').map((x) => x.trim()).join(':')).join('|') };
}
export async function insertQuestions(items) { // items: [{q, key}]
  for (let i = 0; i < items.length; i += 100) {
    const chunk = items.slice(i, i + 100);
    const rows = must(await sb.from('questions').insert(chunk.map((x) => x.q)).select('id'));
    must(await sb.from('question_keys').insert(rows.map((r, j) => ({ question_id: r.id, answer: chunk[j].key }))));
  }
}
App.saveSoal = (e) => {
  e.preventDefault();
  guard(async () => {
    const type = $('f-q-type').value; let options = [], key = '';
    if (type === 'PG' || type === 'PGK') {
      options = L4.map((l) => $(`f-q-${l}`).value.trim());
      key = type === 'PG' ? $('f-q-key').value : [...document.querySelectorAll('.q-key:checked')].map((c) => c.value).join(',');
      if (!key) throw new Error('Pilih minimal satu kunci jawaban');
    } else if (type === 'BS') { options = ['Benar', 'Salah']; key = $('f-q-key').value; }
    else if (type === 'MJ') { const m = buildMJ($('f-q-pairs').value.split('\n').join('|')); options = m.options; key = m.key; }
    else if (type === 'IS') key = $('f-q-key').value.trim();
    const file = $('f-q-img').files[0];
    const image_path = file ? await uploadQImage(file) : null;
    try {
      await insertQuestions([{ q: { kelas: Number($('f-q-kelas').value), guru_id: S.user.id, mapel_id: $('f-q-mapel').value || null, type, weight: Number($('f-q-weight').value) || 10, text: $('f-q-text').value.trim(), options, image_path }, key }]);
    } catch (e) { removeQImage(image_path); throw e; }
    await reload('questions'); closeModal(); renderContent();
  }, 'Soal disimpan');
};
export async function uploadQImage(file) {
  const blob = await compressImage(file);
  const path = `${S.user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('question-images').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error('Gagal mengunggah foto: ' + error.message + ' (pastikan update_v2.sql sudah dijalankan)');
  return path;
}
export const removeQImage = (path) => { if (path) sb.storage.from('question-images').remove([path]).then(() => {}, () => {}); };

App.openSoalFoto = (id) => {
  const q = S.questions.find((x) => x.id === id);
  openModal('Foto Soal', `<form onsubmit="App.saveSoalFoto(event,'${id}')" class="space-y-4">
    <p class="text-xs text-slate-500 line-clamp-2">${esc(q.text)}</p>
    ${q.image_path ? `<div><div class="text-xs font-semibold mb-1">Foto saat ini</div><img src="${esc(imgUrl(q.image_path))}" class="max-h-56 max-w-full rounded-lg border"></div>` : '<p class="text-sm text-slate-500">Soal ini belum memiliki foto.</p>'}
    <div><label class="text-xs font-semibold">${q.image_path ? 'Ganti dengan foto baru' : 'Pilih foto'}</label>
      <input type="file" id="f-q-img2" accept="image/*" onchange="App.previewImg(this,'f-q-prev2')" class="${INP} !py-1.5">
      <div id="f-q-prev2" class="mt-2"></div></div>
    <div class="flex flex-wrap justify-between gap-2">
      ${q.image_path ? `<button type="button" onclick="App.removeSoalFoto('${id}')" class="px-4 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold"><i class="fa-solid fa-trash mr-1"></i>Hapus foto</button>` : '<span></span>'}
      <button class="${BTN}">Simpan Foto</button></div></form>`);
};
App.saveSoalFoto = (e, id) => {
  e.preventDefault();
  guard(async () => {
    const file = $('f-q-img2').files[0]; if (!file) throw new Error('Pilih file foto terlebih dahulu');
    const old = S.questions.find((x) => x.id === id).image_path;
    const path = await uploadQImage(file);
    must(await sb.from('questions').update({ image_path: path }).eq('id', id));
    removeQImage(old); await reload('questions'); closeModal(); renderContent();
  }, 'Foto disimpan');
};
App.removeSoalFoto = (id) => guard(async () => {
  const old = S.questions.find((x) => x.id === id).image_path;
  must(await sb.from('questions').update({ image_path: null }).eq('id', id));
  removeQImage(old); await reload('questions'); closeModal(); renderContent();
}, 'Foto dihapus');

App.deleteSoal = (id) => confirmBox('Hapus Soal?', 'Soal akan dihapus dari bank soal dan dari paket ujian yang memakainya.', () =>
  guard(async () => {
    const oldImg = S.questions.find((x) => x.id === id)?.image_path;
    must(await sb.from('questions').delete().eq('id', id)); removeQImage(oldImg);
    // bersihkan referensi pada paket ujian
    for (const e of S.exams.filter((x) => x.question_ids.includes(id))) must(await sb.from('exams').update({ question_ids: e.question_ids.filter((x) => x !== id) }).eq('id', e.id));
    await reload('questions', 'exams'); renderContent();
  }, 'Soal dihapus'), true);

App.soalTemplate = () => download('template_bank_soal.csv', toCSV([
  ['kelas', 'mapel', 'tipe', 'bobot', 'pertanyaan', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'kunci'],
  [1, 'Matematika Dasar', 'PG', 10, 'Hasil 2 + 2 = ?', 3, 4, 5, 6, 'B'],
  [1, 'Matematika Dasar', 'PGK', 20, 'Pilih bilangan ganjil', 1, 2, 3, 4, 'A,C'],
  [1, 'Matematika Dasar', 'BS', 10, 'Matahari terbit di timur', '', '', '', '', 'Benar'],
  [1, 'Bahasa Indonesia', 'MJ', 20, 'Jodohkan warna', 'Langit:Biru|Daun:Hijau', '', '', '', 'Langit:Biru|Daun:Hijau'],
  [1, 'Bahasa Indonesia', 'IS', 10, 'Ibukota Indonesia?', '', '', '', '', 'Jakarta'],
  [1, 'Bahasa Indonesia', 'ES', 30, 'Jelaskan manfaat olahraga!', '', '', '', '', ''],
]));
App.importSoal = (ev) => {
  const f = ev.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => guard(async () => {
    const items = [], errs = [];
    parseCSV(r.result).forEach((row, i) => {
      if (!row.pertanyaan || !row.tipe) return;
      try {
        const type = row.tipe.toUpperCase(); if (!QTYPES[type]) throw new Error('tipe tidak dikenal');
        const kelas = isAdmin() ? Number(row.kelas) || 1 : myKelas();
        const mp = S.subjects.find((m) => m.kelas === kelas && m.name.toLowerCase() === (row.mapel || '').toLowerCase());
        let options = [], key = (row.kunci || '').trim();
        if (type === 'PG' || type === 'PGK') {
          options = [row.opsi_a, row.opsi_b, row.opsi_c, row.opsi_d]; if (options.some((o) => !o)) throw new Error('opsi A–D harus lengkap');
          key = key.toUpperCase().replace(/\s/g, ''); if (!key) throw new Error('kunci kosong');
        } else if (type === 'BS') { options = ['Benar', 'Salah']; key = /^b/i.test(key) ? 'Benar' : 'Salah'; }
        else if (type === 'MJ') { const m = buildMJ(row.opsi_a || key); options = m.options; key = m.key; }
        else if (type === 'ES') key = '';
        items.push({ q: { kelas, guru_id: S.user.id, mapel_id: mp?.id || null, type, weight: Number(row.bobot) || 10, text: row.pertanyaan, options }, key });
      } catch (er) { errs.push(`Baris ${i + 2}: ${er.message}`); }
    });
    if (items.length) { await insertQuestions(items); await reload('questions'); renderContent(); }
    if (errs.length) openModal('Sebagian baris dilewati', `<p class="text-sm mb-2">${items.length} soal diimpor. ${errs.length} baris bermasalah:</p><div class="text-xs max-h-60 overflow-y-auto border rounded-xl divide-y">${errs.map((x) => `<div class="px-3 py-2">${esc(x)}</div>`).join('')}</div>`);
    else toast(`${items.length} soal berhasil diimpor`, 'success');
  })();
  ev.target.value = ''; r.readAsText(f);
};

// ===================== UJIAN (JADWAL) =====================
P.ujian = () => {
  const list = visibleExams().filter((e) => match(e.title));
  return `<div class="fade-in space-y-5">
    ${pageHead('Jadwal & Paket Ujian', 'Atur tanggal, jam pelaksanaan, ruang, durasi, token, dan soal. Ujian otomatis muncul di dashboard siswa saat jadwalnya tiba.', `<button onclick="App.openExam()" class="${BTN}"><i class="fa-solid fa-plus mr-1.5"></i>Buat Ujian</button>`)}
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${list.map((e) => {
      const st = examState(e), c = examStats(e);
      return `<div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
        <div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-slate-900">${esc(e.title)}</h3><div class="text-xs text-slate-500">${esc(mapelName(e.mapel_id))}</div></div>${badge(st, STATE_CLS[st])}</div>
        <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-slate-700"><i class="fa-regular fa-calendar-check mr-1.5 text-[#3B5BDB]"></i><b>Jadwal:</b> ${esc(scheduleText(e))}</div>
        <div class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <span><i class="fa-solid fa-layer-group mr-1 text-[#3B5BDB]"></i>Kelas ${e.kelas}</span>
          <span><i class="fa-regular fa-clock mr-1 text-[#3B5BDB]"></i>${e.duration} menit</span>
          <span><i class="fa-solid fa-door-open mr-1 text-[#3B5BDB]"></i>${esc(e.room_id ? roomName(e.room_id) : 'Tanpa ruang')}</span>
          <span><i class="fa-solid fa-key mr-1 text-[#3B5BDB]"></i>Token: <b class="font-mono">${esc(S.secrets[e.id] || '-')}</b></span>
          <span><i class="fa-solid fa-list-check mr-1 text-[#3B5BDB]"></i>${e.question_ids.length} soal</span>
          <span><i class="fa-solid fa-users mr-1 text-[#3B5BDB]"></i>${c.total} peserta</span>
          ${e.lock_on_violation !== false ? '<span class="px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">MODE KETAT</span>' : ''}</div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button onclick="App.openMonitor('${e.id}')" class="${BTN2}"><i class="fa-solid fa-tower-broadcast mr-1"></i>Monitoring</button>
          <button onclick="App.openExam('${e.id}')" class="${BTN2}"><i class="fa-solid fa-pen mr-1"></i>Edit & Jadwal</button>
          <button onclick="App.toggleExam('${e.id}')" class="${BTN2}">${e.status === 'Aktif' ? '<i class="fa-solid fa-pause mr-1"></i>Nonaktifkan' : '<i class="fa-solid fa-play mr-1"></i>Aktifkan'}</button>
          <button onclick="App.deleteExam('${e.id}')" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold"><i class="fa-solid fa-trash"></i></button></div></div>`;
    }).join('') || '<div class="col-span-full bg-white p-10 rounded-2xl border text-center text-slate-400 text-sm">Belum ada ujian. Klik "Buat Ujian".</div>'}</div></div>`;
};
const genToken = () => { const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(6); crypto.getRandomValues(a); return [...a].map((x) => cs[x % cs.length]).join(''); };

App.openExam = (id) => {
  const e = id ? S.exams.find((x) => x.id === id) : null;
  const kls = e ? e.kelas : (isAdmin() ? 1 : myKelas());
  S.examSel = new Set(e ? e.question_ids : []); S.examMapelF = '';
  openModal(e ? 'Edit Ujian & Jadwal' : 'Buat Ujian Baru', `
    <form onsubmit="App.saveExam(event,'${id || ''}')" class="space-y-4">
      <div><label class="text-xs font-semibold">Judul Ujian</label><input id="f-e-title" required value="${esc(e?.title || '')}" placeholder="UTS Semester Ganjil" class="${INP}"></div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div><label class="text-xs font-semibold">Kelas</label><select id="f-e-kelas" ${isAdmin() ? '' : 'disabled'} onchange="App.examKelas()" class="${INP}">${kelasOptions(kls)}</select></div>
        <div><label class="text-xs font-semibold">Mata Pelajaran</label><select id="f-e-mapel" class="${INP}"></select></div>
        <div><label class="text-xs font-semibold">Ruang Ujian</label><select id="f-e-room" class="${INP}"><option value="">— Tanpa ruang —</option>${S.rooms.map((r) => `<option value="${r.id}" ${e?.room_id === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div></div>
      <div class="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-3">
        <div class="text-xs font-bold text-[#1E2547]"><i class="fa-regular fa-calendar-check mr-1.5"></i>Jadwal Pelaksanaan</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Mulai (tanggal & jam)</label><input type="datetime-local" id="f-e-start" value="${toInputDT(e?.start_at)}" class="${INP}"></div>
          <div><label class="text-xs font-semibold">Selesai (tanggal & jam)</label><input type="datetime-local" id="f-e-end" value="${toInputDT(e?.end_at)}" class="${INP}"></div></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="text-xs font-semibold">Durasi (menit)</label><input type="number" min="1" id="f-e-dur" value="${e?.duration || 30}" required class="${INP}"></div>
          <div><label class="text-xs font-semibold">Token</label><div class="flex gap-1.5"><input id="f-e-tok" required value="${esc(S.secrets[e?.id] || genToken())}" class="${INP} font-mono uppercase"><button type="button" onclick="App.newToken()" title="Acak token" class="${BTN2} mt-1"><i class="fa-solid fa-shuffle"></i></button></div></div>
          <div><label class="text-xs font-semibold">Status</label><select id="f-e-status" class="${INP}"><option ${e?.status !== 'Nonaktif' ? 'selected' : ''}>Aktif</option><option ${e?.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option></select></div></div>
        <label class="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 text-xs cursor-pointer"><input type="checkbox" id="f-e-lock" ${e?.lock_on_violation === false ? '' : 'checked'} class="mt-0.5 accent-[#3B5BDB]">
          <span><b>Mode ketat</b> — siswa yang berpindah tab/aplikasi, keluar layar penuh, atau memuat ulang halaman mendapat <b>peringatan kecurangan</b> pada pelanggaran ke-1 dan ke-2. Pelanggaran <b>ke-3 mengunci ujian</b>; siswa hanya bisa lanjut dengan <b>token baru dari guru</b> atau <b>mengulang</b> atas persetujuan guru. Jika dimatikan, pelanggaran hanya dicatat.</span></label>
        <p class="text-[11px] text-slate-500">Siswa hanya bisa memulai ujian di antara waktu mulai dan selesai. Kosongkan jadwal bila ujian boleh dibuka kapan saja. Waktu pengerjaan tiap siswa dibatasi durasi atau waktu selesai, mana yang lebih dulu.</p></div>
      <div><div class="flex flex-wrap items-center justify-between gap-2"><label class="text-xs font-semibold">Pilih Soal (<span id="sel-count">0</span> dipilih)</label>
        <div class="flex gap-1.5"><select id="f-e-mfilter" onchange="App.examFilter()" class="${INP} !mt-0 !w-auto !py-1 text-xs"></select>
        <button type="button" onclick="App.examPickAll(true)" class="${BTN2} !py-1">Pilih semua</button><button type="button" onclick="App.examPickAll(false)" class="${BTN2} !py-1">Kosongkan</button></div></div>
        <div id="exam-q-list" class="mt-2 max-h-56 overflow-y-auto border rounded-xl divide-y"></div></div>
      <div class="flex justify-end"><button class="${BTN}">Simpan Ujian</button></div></form>`, true);
  App.examKelas(e?.mapel_id);
};
App.newToken = () => { $('f-e-tok').value = genToken(); };
App.examKelas = (mapelSel) => {
  const k = Number($('f-e-kelas').value);
  const subs = S.subjects.filter((m) => m.kelas === k);
  $('f-e-mapel').innerHTML = `<option value="">— Tanpa mapel —</option>` + subs.map((m) => `<option value="${m.id}" ${m.id === mapelSel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  $('f-e-mfilter').innerHTML = `<option value="">Semua mapel</option>` + subs.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  S.examSel = new Set([...S.examSel].filter((id) => S.questions.find((q) => q.id === id)?.kelas === k));
  App.examFilter();
};
const visibleQ = () => { const k = Number($('f-e-kelas').value), m = $('f-e-mfilter').value; return S.questions.filter((q) => q.kelas === k && (!m || q.mapel_id === m)); };
App.examFilter = () => {
  $('exam-q-list').innerHTML = visibleQ().map((q) => `<label class="flex items-start gap-2.5 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs">
    <input type="checkbox" ${S.examSel.has(q.id) ? 'checked' : ''} onchange="App.examToggle('${q.id}',this.checked)" class="mt-0.5 accent-[#3B5BDB]">
    <span class="flex-1"><b class="text-[#3B5BDB]">${q.type}</b> • ${q.weight} poin — ${esc(q.text.slice(0, 110))}</span></label>`).join('') || '<div class="px-3 py-6 text-center text-xs text-slate-400">Belum ada soal untuk kelas/mapel ini.</div>';
  $('sel-count').textContent = S.examSel.size;
};
App.examToggle = (id, on) => { on ? S.examSel.add(id) : S.examSel.delete(id); $('sel-count').textContent = S.examSel.size; };
App.examPickAll = (on) => { visibleQ().forEach((q) => (on ? S.examSel.add(q.id) : S.examSel.delete(q.id))); App.examFilter(); };

App.saveExam = (e, id) => {
  e.preventDefault();
  guard(async () => {
    const start = fromInputDT($('f-e-start').value), end = fromInputDT($('f-e-end').value);
    if (start && end && new Date(end) <= new Date(start)) throw new Error('Waktu selesai harus setelah waktu mulai');
    if (!S.examSel.size) throw new Error('Pilih minimal 1 soal');
    const kelas = Number($('f-e-kelas').value);
    const order = S.questions.filter((q) => S.examSel.has(q.id)).map((q) => q.id);
    const row = { title: $('f-e-title').value.trim(), kelas, mapel_id: $('f-e-mapel').value || null, room_id: $('f-e-room').value || null,
      duration: Number($('f-e-dur').value), start_at: start, end_at: end, status: $('f-e-status').value, question_ids: order, lock_on_violation: $('f-e-lock').checked };
    let eid = id;
    if (id) must(await sb.from('exams').update(row).eq('id', id));
    else eid = must(await sb.from('exams').insert({ ...row, guru_id: S.user.id }).select('id').single()).id;
    must(await sb.from('exam_secrets').upsert({ exam_id: eid, token: $('f-e-tok').value.trim().toUpperCase() }));
    await reload('exams'); closeModal(); renderContent();
  }, 'Ujian & jadwal disimpan');
};
App.toggleExam = (id) => { const e = S.exams.find((x) => x.id === id); guard(async () => { must(await sb.from('exams').update({ status: e.status === 'Aktif' ? 'Nonaktif' : 'Aktif' }).eq('id', id)); await reload('exams'); renderContent(); }); };
App.deleteExam = (id) => confirmBox('Hapus Ujian?', 'Seluruh hasil/jawaban siswa pada ujian ini ikut terhapus permanen.', () =>
  guard(async () => { must(await sb.from('exams').delete().eq('id', id)); await reload('exams', 'attempts'); renderContent(); }, 'Ujian dihapus'), true);

// ===================== MONITORING LIVE =====================
P.monitoring = () => {
  const f = S.monFilter || 'Semua';
  const list = visibleExams().filter((e) => match(e.title) && (f === 'Semua' || examState(e) === f));
  return `<div class="fade-in space-y-5">
    ${pageHead('Monitoring Live', 'Pantau status login, pengerjaan, dan penyelesaian peserta secara real-time.', `
      <select onchange="S_.monFilter=this.value;App.rerender()" class="${INP} !mt-0 !w-auto">${['Semua', 'Berlangsung', 'Terjadwal', 'Selesai', 'Nonaktif'].map((x) => `<option ${f === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <span class="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>Live</span>`)}
    ${lockBanner(list)}${liveTable(list)}</div>`;
};
const isOnline = (iso) => iso && Date.now() - new Date(iso) < 90000;
const ago = (iso) => { if (!iso) return '-'; const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000)); return s < 60 ? `${s} dtk lalu` : s < 3600 ? `${Math.round(s / 60)} mnt lalu` : fmtDT(iso); };

App.openMonitor = (examId) => {
  S.monitor = { examId, studentId: null, detail: null };
  const e = S.exams.find((x) => x.id === examId);
  openModal(`<i class="fa-solid fa-tower-broadcast"></i> Monitoring — ${esc(e.title)}`, renderMonitor(), true);
  clearInterval(S.timers.mon); S.timers.mon = setInterval(() => App.refreshMonitor(), 5000);
};
App.refreshMonitor = async () => {
  if (!S.monitor || document.hidden) return;
  try {
    await reloadLive();
    if (!S.monitor) return;
    if (S.monitor.studentId) await loadDetail();
    $('modal-body').innerHTML = renderMonitor();
  } catch (e) { console.error(e); }
};
async function loadDetail() {
  const e = S.exams.find((x) => x.id === S.monitor.examId), a = attemptOf(e.id, S.monitor.studentId);
  S.monitor.detail = a ? must(await sb.from('exam_attempts').select('answers,doubts').eq('id', a.id).single()) : null;
}
App.monitorDetail = async (sid) => { S.monitor.studentId = sid; await guard(loadDetail); $('modal-body').innerHTML = renderMonitor(); };
App.approveResume = (attId) => guard(async () => {
  const { data, error } = await sb.rpc('approve_resume', { p_attempt: attId });
  if (error) throw new Error(error.message);
  await reloadLive();
  if (S.monitor) $('modal-body').innerHTML = renderMonitor();
  toast(`Token lanjut: ${data} — berikan kepada siswa`, 'success');
});
App.redoAttempt = (attId) => confirmBox('Suruh Siswa Mengulang?', 'Jawaban & waktu pengerjaan siswa ini dihapus. Siswa harus mengerjakan dari awal dengan token ujian.', () =>
  guard(async () => {
    must(await sb.from('exam_attempts').delete().eq('id', attId));
    await reloadLive(); if (S.monitor) $('modal-body').innerHTML = renderMonitor();
  }, 'Siswa diizinkan mengulang'), true);
App.monitorBack = () => { S.monitor.studentId = null; S.monitor.detail = null; $('modal-body').innerHTML = renderMonitor(); };

function fmtAns(q, v) {
  if (!isAnswered(v)) return '<span class="text-slate-400 italic">belum dijawab</span>';
  if (q.type === 'MJ') return Object.entries(v).filter(([, r]) => r).map(([l, r]) => `${esc(l)} → ${esc(r)}`).join('; ');
  if (q.type === 'PG' || q.type === 'PGK') return String(v).split(',').map((k) => `<b>${esc(k)}</b>. ${esc(q.options[LET.indexOf(k)] ?? '')}`).join('; ');
  return esc(String(v).slice(0, 160));
}
function renderMonitor() {
  const m = S.monitor, e = S.exams.find((x) => x.id === m.examId), c = examStats(e);
  if (m.studentId) {
    const s = S.siswa.find((x) => x.id === m.studentId), a = attemptOf(e.id, s.id), d = m.detail || { answers: {}, doubts: {} };
    const qs = e.question_ids.map((id) => S.questions.find((q) => q.id === id)).filter(Boolean);
    const ans = qs.filter((q) => isAnswered(d.answers[q.id])).length, doubt = qs.filter((q) => d.doubts[q.id]).length;
    return `<div class="space-y-4">
      <button onclick="App.monitorBack()" class="${BTN2}"><i class="fa-solid fa-arrow-left mr-1.5"></i>Kembali ke daftar peserta</button>
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div><div class="font-bold text-slate-900">${esc(s.name)}</div><div class="text-xs text-slate-500">NIS ${esc(s.nis || '-')} • Kelas ${s.kelas} • Aktif terakhir ${ago(a?.last_seen || s.last_seen)}</div></div>
        <div class="flex items-center gap-2">${badge(studentStatus(e, s), STU_CLS[studentStatus(e, s)])}${a?.violations ? badge(`${a.violations} pelanggaran`, 'bg-rose-100 text-rose-700') : ''}</div></div>
      <div class="grid grid-cols-3 gap-3 text-center">
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-100"><div class="text-2xl font-extrabold text-emerald-700">${ans}</div><div class="text-[11px] text-emerald-800 font-semibold">Sudah dijawab</div></div>
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><div class="text-2xl font-extrabold text-slate-700">${qs.length - ans}</div><div class="text-[11px] text-slate-600 font-semibold">Belum dijawab</div></div>
        <div class="p-3 rounded-xl bg-amber-50 border border-amber-100"><div class="text-2xl font-extrabold text-amber-700">${doubt}</div><div class="text-[11px] text-amber-800 font-semibold">Ragu-ragu</div></div></div>
      <div class="flex flex-wrap gap-1.5">${qs.map((q, i) => `<span title="Soal ${i + 1}" class="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${d.doubts[q.id] ? 'bg-amber-400 text-amber-950' : isAnswered(d.answers[q.id]) ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'}">${i + 1}</span>`).join('')}</div>
      <div class="border rounded-xl divide-y max-h-80 overflow-y-auto">${qs.map((q, i) => `<div class="px-4 py-2.5 text-xs flex gap-3"><b class="w-6 text-slate-500">${i + 1}.</b>
        <div class="flex-1 min-w-0"><div class="font-semibold text-slate-800 truncate">${esc(q.text)}</div><div class="mt-0.5 text-slate-600">${fmtAns(q, d.answers[q.id])}</div></div>
        ${isAnswered(d.answers[q.id]) ? '<i class="fa-solid fa-circle-check text-emerald-500 mt-0.5"></i>' : '<i class="fa-regular fa-circle text-slate-300 mt-0.5"></i>'}</div>`).join('')}</div></div>`;
  }
  const total = e.question_ids.length;
  return `<div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span>${esc(scheduleText(e))} • ${esc(e.room_id ? roomName(e.room_id) : 'Tanpa ruang')} • ${total} soal</span>${badge(examState(e), STATE_CLS[examState(e)])}</div>
    <div class="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3 text-center">${[['Peserta', c.total, 'bg-slate-50 text-slate-700'], ['Belum Login', c['Belum Login'], 'bg-slate-100 text-slate-600'], ['Login', c.Login, 'bg-blue-50 text-blue-700'], ['Mengerjakan', c.Mengerjakan, 'bg-amber-50 text-amber-700'], ['Terkunci', c.Terkunci, 'bg-rose-50 text-rose-700'], ['Selesai', c.Selesai, 'bg-emerald-50 text-emerald-700']]
      .map(([l, n, cl]) => `<div class="p-3 rounded-xl ${cl}"><div class="text-2xl font-extrabold">${n}</div><div class="text-[11px] font-semibold">${l}</div></div>`).join('')}</div>
    <div class="border rounded-xl overflow-hidden"><div class="max-h-[50vh] overflow-y-auto"><table class="w-full text-left text-sm">
      <thead class="${THEAD} sticky top-0"><tr><th class="px-4 py-2.5">Peserta</th><th class="px-4 py-2.5">Status</th><th class="px-4 py-2.5 w-44">Terjawab</th><th class="px-4 py-2.5">Aktif terakhir</th><th class="px-4 py-2.5"></th></tr></thead>
      <tbody class="divide-y divide-slate-100">${participantsOf(e).map((s) => {
        const st = studentStatus(e, s), a = attemptOf(e.id, s.id), n = a?.answered || 0, pct = total ? Math.round((n / total) * 100) : 0;
        const stale = a && a.status === 'mengerjakan' && !isOnline(a.last_seen);
        return `<tr class="hover:bg-slate-50"><td class="px-4 py-2.5"><div class="font-semibold text-slate-900">${esc(s.name)}</div><div class="text-[11px] text-slate-400">NIS ${esc(s.nis || '-')}</div></td>
          <td class="px-4 py-2.5">${badge(st, STU_CLS[st])}${stale ? ' <span class="text-[10px] text-rose-500 font-semibold">terputus</span>' : ''}${a?.violations ? ` <span class="text-[10px] text-rose-500" title="Jumlah pelanggaran">⚠${a.violations}</span>` : ''}${a?.status === 'terkunci' && a.lock_reason ? `<div class="text-[11px] text-rose-600 mt-0.5 max-w-[16rem]">${esc(a.lock_reason)}</div>` : ''}</td>
          <td class="px-4 py-2.5">${a ? `<div class="flex items-center gap-2"><div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden"><div class="h-full ${a.status === 'selesai' ? 'bg-emerald-500' : 'bg-[#3B5BDB]'}" style="width:${a.status === 'selesai' ? 100 : pct}%"></div></div><span class="text-[11px] font-mono text-slate-600">${n}/${total}</span></div>` : '<span class="text-xs text-slate-300">-</span>'}</td>
          <td class="px-4 py-2.5 text-xs text-slate-500">${ago(a?.last_seen || s.last_seen)}</td>
          <td class="px-4 py-2.5 text-right"><div class="flex flex-wrap gap-1.5 justify-end">${a?.status === 'terkunci' ? `${S.lockTokens[a.id] ? `<span class="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-bold">Token: ${esc(S.lockTokens[a.id])}</span>` : ''}
            <button onclick="App.approveResume('${a.id}')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">${S.lockTokens[a.id] ? 'Token baru' : 'Setujui lanjut'}</button>
            <button onclick="App.redoAttempt('${a.id}')" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">Suruh ulang</button>` : ''}
          ${a ? `<button onclick="App.monitorDetail('${s.id}')" class="px-3 py-1.5 rounded-lg bg-[#1E2547] hover:bg-[#3B5BDB] text-white text-xs font-semibold">Lihat soal</button>` : ''}</div></td></tr>`;
      }).join('') || '<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400 text-xs">Belum ada peserta.</td></tr>'}</tbody></table></div></div>
    ${c.Terkunci ? '<p class="text-xs p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800"><b>Siswa terkunci:</b> pilih <b>Setujui lanjut</b> untuk membuat token baru (berikan ke siswa; waktu pengerjaan berhenti selama terkunci), atau <b>Suruh ulang</b> untuk menghapus pengerjaan sehingga siswa mengerjakan dari awal.</p>' : ''}
    <p class="text-[11px] text-slate-400">Diperbarui otomatis tiap 5 detik. "Login" = siswa sudah masuk aplikasi tetapi belum memulai ujian.</p></div>`;
}

// ===================== HASIL & LAPORAN =====================
const H = () => (S.hasil ||= { kelas: '', mapel: '', exam: '' });
function resultRows() {
  const h = H(), adm = isAdmin();
  return S.attempts.filter((a) => a.status === 'selesai').map((a) => {
    const e = S.exams.find((x) => x.id === a.exam_id), s = S.siswa.find((x) => x.id === a.student_id);
    return e && s ? { a, e, s } : null;
  }).filter(Boolean)
    .filter(({ e }) => (adm || e.kelas === myKelas()) && (!h.kelas || e.kelas === Number(h.kelas)) && (!h.mapel || e.mapel_id === h.mapel) && (!h.exam || e.id === h.exam))
    .filter(({ s, e }) => match(s.name, e.title))
    .sort((x, y) => new Date(y.a.finished_at) - new Date(x.a.finished_at));
}
App.setHasil = (k, v) => { const h = H(); h[k] = v; if (k === 'kelas') { h.mapel = ''; h.exam = ''; } if (k === 'mapel') h.exam = ''; renderContent(); };
P.hasil = () => {
  const h = H(), adm = isAdmin(), rows = resultRows(), kkm = S.settings.kkm || 75;
  const kl = adm ? h.kelas : String(myKelas());
  const subs = S.subjects.filter((m) => !kl || m.kelas === Number(kl));
  const exs = visibleExams().filter((e) => (!kl || e.kelas === Number(kl)) && (!h.mapel || e.mapel_id === h.mapel));
  const avg = rows.length ? Math.round(rows.reduce((t, r) => t + r.a.final_score, 0) / rows.length) : 0;
  return `<div class="fade-in space-y-5">
    ${pageHead('Hasil, Laporan & Koreksi Esai', 'Filter berdasarkan kelas, mata pelajaran, atau ujian yang diikuti, lalu unduh laporannya.')}
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-end gap-3 no-print">
      ${adm ? `<div><label class="text-[11px] font-semibold text-slate-500">Kelas</label><select onchange="App.setHasil('kelas',this.value)" class="${INP}">${kelasOptions(h.kelas, true)}</select></div>` : ''}
      <div><label class="text-[11px] font-semibold text-slate-500">Mata Pelajaran</label><select onchange="App.setHasil('mapel',this.value)" class="${INP}"><option value="">Semua Mapel</option>${subs.map((m) => `<option value="${m.id}" ${h.mapel === m.id ? 'selected' : ''}>${esc(m.name)}${adm && !kl ? ` (Kls ${m.kelas})` : ''}</option>`).join('')}</select></div>
      <div class="min-w-[14rem]"><label class="text-[11px] font-semibold text-slate-500">Jenis / Nama Ujian</label><select onchange="App.setHasil('exam',this.value)" class="${INP}"><option value="">Semua Ujian</option>${exs.map((e) => `<option value="${e.id}" ${h.exam === e.id ? 'selected' : ''}>${esc(e.title)} (Kls ${e.kelas})</option>`).join('')}</select></div>
      <div class="flex flex-wrap gap-2 ml-auto">
        <button onclick="App.exportHasil('csv')" class="${BTN3}"><i class="fa-solid fa-file-csv mr-1.5"></i>Unduh CSV</button>
        <button onclick="App.exportHasil('xls')" class="${BTN3} !bg-teal-600 hover:!bg-teal-700"><i class="fa-solid fa-file-excel mr-1.5"></i>Unduh Excel</button>
        <button onclick="window.print()" class="${BTN2}"><i class="fa-solid fa-print mr-1.5"></i>Cetak / PDF</button></div></div>
    <div class="grid grid-cols-3 gap-3 text-center"><div class="bg-white rounded-xl border p-3"><div class="text-2xl font-extrabold text-slate-900">${rows.length}</div><div class="text-[11px] font-semibold text-slate-500">Hasil ditampilkan</div></div>
      <div class="bg-white rounded-xl border p-3"><div class="text-2xl font-extrabold text-[#3B5BDB]">${avg}</div><div class="text-[11px] font-semibold text-slate-500">Rata-rata nilai</div></div>
      <div class="bg-white rounded-xl border p-3"><div class="text-2xl font-extrabold text-emerald-600">${rows.filter((r) => r.a.final_score >= kkm).length}</div><div class="text-[11px] font-semibold text-slate-500">Tuntas (KKM ${kkm})</div></div></div>
    ${tableWrap(`<table class="w-full text-left text-sm"><thead class="${THEAD}"><tr><th class="px-4 py-3">Siswa</th><th class="px-4 py-3">Kelas</th><th class="px-4 py-3">Ujian</th><th class="px-4 py-3">Selesai</th><th class="px-4 py-3 text-center">Otomatis</th><th class="px-4 py-3 text-center">Esai</th><th class="px-4 py-3 text-center">Nilai</th><th class="px-4 py-3">Status</th><th class="px-4 py-3 no-print"></th></tr></thead>
      <tbody class="divide-y divide-slate-100">${rows.map(({ a, e, s }) => `<tr class="hover:bg-slate-50">
        <td class="px-4 py-2.5 font-semibold text-slate-900">${esc(s.name)}<div class="text-[11px] text-slate-400 font-normal">NIS ${esc(s.nis || '-')}</div></td>
        <td class="px-4 py-2.5 text-xs">Kelas ${e.kelas}</td><td class="px-4 py-2.5 text-xs">${esc(e.title)}<div class="text-[11px] text-slate-400">${esc(mapelName(e.mapel_id))}</div></td>
        <td class="px-4 py-2.5 text-xs text-slate-500">${fmtDT(a.finished_at)}</td>
        <td class="px-4 py-2.5 text-center font-mono text-xs">${a.auto_score}/${a.max_score}</td><td class="px-4 py-2.5 text-center font-mono text-xs">${a.essay_score}</td>
        <td class="px-4 py-2.5 text-center font-extrabold ${a.final_score >= kkm ? 'text-emerald-600' : 'text-rose-600'}">${a.final_score}</td>
        <td class="px-4 py-2.5">${badge(a.essay_graded ? 'Final' : 'Perlu koreksi esai', a.essay_graded ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}</td>
        <td class="px-4 py-2.5 text-right whitespace-nowrap no-print"><button onclick="App.openKoreksi('${a.id}')" class="px-3 py-1.5 rounded-lg bg-[#1E2547] hover:bg-[#3B5BDB] text-white text-xs font-semibold">Koreksi Esai</button>
          <button title="Reset agar siswa dapat mengulang" onclick="App.resetAttempt('${a.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs"><i class="fa-solid fa-rotate-left"></i></button></td></tr>`).join('') || '<tr><td colspan="9" class="px-5 py-10 text-center text-slate-400">Belum ada hasil untuk filter ini.</td></tr>'}</tbody></table>`)}</div>`;
};
App.exportHasil = (fmt) => {
  const rows = resultRows(), h = H(), kkm = S.settings.kkm || 75;
  if (!rows.length) return toast('Tidak ada data untuk diunduh pada filter ini', 'warning');
  const head = ['No', 'NIS', 'Nama', 'Kelas', 'Mapel', 'Ujian', 'Waktu Selesai', 'Skor Otomatis', 'Skor Esai', 'Skor Maks', 'Nilai (0-100)', 'Keterangan', 'Status Koreksi'];
  const body = rows.map(({ a, e, s }, i) => [i + 1, s.nis || '', s.name, e.kelas, mapelName(e.mapel_id), e.title, fmtDT(a.finished_at), a.auto_score, a.essay_score, a.max_score, a.final_score, a.final_score >= kkm ? 'Tuntas' : 'Belum Tuntas', a.essay_graded ? 'Final' : 'Perlu koreksi esai']);
  const ex = S.exams.find((x) => x.id === h.exam);
  const kelasPart = h.kelas ? 'kelas-' + h.kelas : (isAdmin() ? 'semua-kelas' : 'kelas-' + myKelas());
  const name = `hasil_${kelasPart}_${ex ? slug(ex.title) : (h.mapel ? slug(mapelName(h.mapel)) : 'semua-ujian')}_${new Date().toISOString().slice(0, 10)}`;
  if (fmt === 'csv') return download(`${name}.csv`, toCSV([head, ...body]));
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><h3>Laporan Hasil Ujian — ${esc(S.settings.school_name)}</h3><table border="1"><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr>${body.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
  download(`${name}.xls`, html, 'application/vnd.ms-excel;charset=utf-8;');
};
App.resetAttempt = (id) => confirmBox('Reset Pengerjaan?', 'Jawaban & nilai siswa ini dihapus sehingga ia dapat mengerjakan ujian dari awal.', () =>
  guard(async () => { must(await sb.from('exam_attempts').delete().eq('id', id)); await reload('attempts'); renderContent(); }, 'Pengerjaan direset'), true);

App.openKoreksi = (attId) => guard(async () => {
  const a = S.attempts.find((x) => x.id === attId), s = S.siswa.find((x) => x.id === a.student_id), e = S.exams.find((x) => x.id === a.exam_id);
  const full = must(await sb.from('exam_attempts').select('answers').eq('id', attId).single());
  const es = e.question_ids.map((id) => S.questions.find((q) => q.id === id)).filter((q) => q && q.type === 'ES');
  openModal(`Koreksi Esai — ${esc(s.name)}`, `<form onsubmit="App.saveKoreksi(event,'${attId}')">
    ${es.map((q) => `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 mb-3">
      <div class="flex justify-between text-xs font-bold"><span class="text-[#3B5BDB]">Esai</span><span class="text-amber-700">Maks ${q.weight} poin</span></div>
      <p class="text-sm font-semibold text-slate-800 whitespace-pre-line">${esc(q.text)}</p>
      <div class="p-3 rounded-lg bg-white border text-sm text-slate-700 whitespace-pre-line">${esc(full.answers[q.id] || '') || '<em class="text-slate-400">Tidak dijawab</em>'}</div>
      <div class="flex items-center gap-2"><label class="text-xs font-semibold">Nilai (0–${q.weight}):</label><input type="number" data-q="${q.id}" min="0" max="${q.weight}" value="${a.essay_detail?.[q.id] ?? 0}" class="essay-in w-24 px-3 py-1 rounded-lg border text-sm font-bold"></div></div>`).join('') || '<p class="text-sm text-slate-500 mb-4">Ujian ini tidak memiliki soal esai.</p>'}
    <div class="flex justify-end"><button class="${BTN3} !text-sm">Simpan Nilai Akhir</button></div></form>`);
});
App.saveKoreksi = (ev, attId) => {
  ev.preventDefault();
  guard(async () => {
    const a = S.attempts.find((x) => x.id === attId), detail = {}; let sum = 0;
    document.querySelectorAll('.essay-in').forEach((i) => {
      const q = S.questions.find((x) => x.id === i.dataset.q), v = Math.max(0, Math.min(q.weight, Number(i.value) || 0));
      detail[i.dataset.q] = v; sum += v;
    });
    const final = a.max_score ? Math.round(((a.auto_score + sum) * 100) / a.max_score) : 0;
    must(await sb.from('exam_attempts').update({ essay_detail: detail, essay_score: sum, final_score: final, essay_graded: true }).eq('id', attId));
    await reload('attempts'); closeModal(); renderContent();
  }, 'Nilai esai disimpan & nilai akhir diperbarui');
};
