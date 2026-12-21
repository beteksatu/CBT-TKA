// =====================================================================
// KARTU PESERTA UJIAN: judul ujian + identitas siswa + username & kata sandi
// Kata sandi dibuat otomatis (acak) oleh server, lalu dicetak / diunduh.
// =====================================================================
import {
  S, App, $, esc, toast, openModal, closeModal, confirmBox, guard, api, download, toCSV, slug, badge, kelasOptions,
  examState, scheduleText, participantsOf, renderContent, brandName, bucketUrl, INP, BTN, BTN2, BTN3, STATE_CLS,
} from './core.js';
import { isAdmin, myKelas, mapelName, roomName, visibleExams, pageHead, tableWrap } from './staff.js';

const P = App.pages;
const K = { exam: '', kelas: '', mode: 'reset', sel: new Set(), last: null };

// ---------- CSS kartu (dipakai pratinjau, cetak, dan file unduhan) ----------
const KP_CSS = `
@page { size: A4; margin: 8mm; }
.kp-page { display: grid; grid-template-columns: repeat(2, 95mm); gap: 4mm; justify-content: center; page-break-after: always; break-after: page; margin: 0 auto 8mm; }
.kp-page:last-child { page-break-after: auto; break-after: auto; }
.kp-card { box-sizing: border-box; width: 95mm; height: 62mm; border: 0.35mm dashed #64748b; border-radius: 2.5mm; padding: 3mm 3.5mm; display: flex; flex-direction: column; gap: 1.4mm; background: #fff; color: #0f172a; font-family: Arial, Helvetica, sans-serif; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
.kp-head { display: flex; align-items: center; gap: 2.5mm; padding-bottom: 1.4mm; border-bottom: 0.4mm solid #1e2547; }
.kp-logo { width: 9mm; height: 9mm; object-fit: contain; }
.kp-kicker { font-size: 6.5pt; letter-spacing: .08em; font-weight: 700; color: #3b5bdb; }
.kp-school { font-size: 8.5pt; font-weight: 800; line-height: 1.15; }
.kp-exam { font-size: 8pt; line-height: 1.25; }
.kp-exam b { display: block; font-size: 9pt; color: #1e2547; }
.kp-exam span { display: block; color: #475569; font-size: 6.8pt; }
.kp-id { width: 100%; border-collapse: collapse; font-size: 7.8pt; }
.kp-id td { padding: 0.35mm 0; vertical-align: top; }
.kp-id td:first-child { width: 17mm; color: #64748b; }
.kp-id td:nth-child(2) { width: 2mm; }
.kp-id td:last-child { font-weight: 700; }
.kp-cred { margin-top: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 2mm; }
.kp-cred div { border: 0.35mm solid #1e2547; border-radius: 1.5mm; padding: 1mm 2mm; background: #f1f5f9; }
.kp-cred span { display: block; font-size: 6pt; color: #475569; text-transform: uppercase; letter-spacing: .05em; }
.kp-cred b { display: block; font-family: 'Courier New', monospace; font-size: 10.5pt; letter-spacing: .03em; word-break: break-all; }
.kp-foot { font-size: 6pt; color: #64748b; text-align: center; }
@media screen and (max-width: 760px) { .kp-page { grid-template-columns: 95mm; } }
`;

function ensureCss() {
  if (!document.getElementById('kp-css')) { const st = document.createElement('style'); st.id = 'kp-css'; st.textContent = KP_CSS; document.head.appendChild(st); }
}

// ---------- Halaman ----------
const ex = () => S.exams.find((e) => e.id === K.exam) || null;
function pool() {
  const e = ex();
  const list = e ? participantsOf(e) : S.siswa.filter((s) => (isAdmin() ? (!K.kelas || s.kelas === Number(K.kelas)) : s.kelas === myKelas()));
  return list.filter((s) => !S.search || [s.name, s.username, s.nis].some((v) => String(v ?? '').toLowerCase().includes(S.search)));
}

P.kartu = () => {
  const list = pool(), e = ex();
  const selected = list.filter((s) => K.sel.has(s.id)).length;
  return `<div class="fade-in space-y-5">
    ${pageHead('Cetak Kartu Peserta Ujian', 'Kartu berisi judul ujian, identitas siswa, serta username & kata sandi login. Kata sandi dibuat otomatis lalu dicetak atau diunduh sebagai file.')}
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4 no-print">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="text-xs font-semibold">Ujian (judul tertera di kartu)</label>
          <select onchange="App.kSet('exam',this.value)" class="${INP}"><option value="">— Tanpa ujian (kartu login umum) —</option>${visibleExams().map((x) => `<option value="${x.id}" ${K.exam === x.id ? 'selected' : ''}>${esc(x.title)} (Kls ${x.kelas})</option>`).join('')}</select></div>
        ${!e && isAdmin() ? `<div><label class="text-xs font-semibold">Kelas</label><select onchange="App.kSet('kelas',this.value)" class="${INP}">${kelasOptions(K.kelas, true)}</select></div>` : (e ? `<div class="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-slate-700"><b>${esc(e.title)}</b> ${badge(examState(e), STATE_CLS[examState(e)])}<br>${esc(mapelName(e.mapel_id))} • Kelas ${e.kelas}<br>${esc(scheduleText(e))}<br>Ruang: ${esc(e.room_id ? roomName(e.room_id) : '-')}</div>` : '')}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label class="flex items-start gap-2.5 p-3 rounded-xl border ${K.mode === 'reset' ? 'border-[#3B5BDB] bg-indigo-50' : 'border-slate-200'} cursor-pointer text-xs"><input type="radio" name="kmode" ${K.mode === 'reset' ? 'checked' : ''} onchange="App.kSet('mode','reset')" class="mt-0.5 accent-[#3B5BDB]"><span><b>Buat kata sandi baru otomatis</b> (disarankan)<br><span class="text-slate-500">Kata sandi acak 8 karakter dibuat dan dicetak di kartu. Kata sandi lama siswa <b>diganti</b>.</span></span></label>
        <label class="flex items-start gap-2.5 p-3 rounded-xl border ${K.mode === 'blank' ? 'border-[#3B5BDB] bg-indigo-50' : 'border-slate-200'} cursor-pointer text-xs"><input type="radio" name="kmode" ${K.mode === 'blank' ? 'checked' : ''} onchange="App.kSet('mode','blank')" class="mt-0.5 accent-[#3B5BDB]"><span><b>Tanpa kata sandi</b><br><span class="text-slate-500">Kolom kata sandi dikosongkan (diisi tulis tangan). Kata sandi siswa tidak berubah.</span></span></label>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2"><span class="text-xs text-slate-500"><b id="k-count">${selected}</b> dari ${list.length} siswa dipilih</span>
        <button onclick="App.kBuild()" class="${BTN3} !px-5 !py-2.5 !text-sm"><i class="fa-solid fa-id-card mr-1.5"></i>Buat Kartu</button></div>
    </div>
    ${tableWrap(`<table class="w-full text-left text-sm"><thead class="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200"><tr>
      <th class="px-4 py-3 w-10"><input type="checkbox" onchange="App.kAll(this.checked)" ${list.length && selected === list.length ? 'checked' : ''} class="accent-[#3B5BDB]" title="Pilih semua"></th>
      <th class="px-4 py-3">Nama</th><th class="px-4 py-3">NIS</th><th class="px-4 py-3">Kelas</th><th class="px-4 py-3">Username</th></tr></thead>
      <tbody class="divide-y divide-slate-100">${list.map((s) => `<tr class="hover:bg-slate-50">
        <td class="px-4 py-2.5"><input type="checkbox" class="k-chk accent-[#3B5BDB]" ${K.sel.has(s.id) ? 'checked' : ''} onchange="App.kSel('${s.id}',this.checked)"></td>
        <td class="px-4 py-2.5 font-semibold text-slate-900">${esc(s.name)}</td><td class="px-4 py-2.5 font-mono text-xs">${esc(s.nis || '-')}</td>
        <td class="px-4 py-2.5 text-xs">Kelas ${s.kelas}</td><td class="px-4 py-2.5 font-mono text-xs text-slate-500">${esc(s.username)}</td></tr>`).join('') || '<tr><td colspan="5" class="px-5 py-8 text-center text-slate-400">Tidak ada siswa.</td></tr>'}</tbody></table>`)}
  </div>`;
};
App.kSet = (k, v) => { K[k] = v; if (k === 'exam' || k === 'kelas') K.sel = new Set(); renderContent(); };
App.kSel = (id, on) => { on ? K.sel.add(id) : K.sel.delete(id); $('k-count').textContent = pool().filter((s) => K.sel.has(s.id)).length; };
App.kAll = (on) => { pool().forEach((s) => (on ? K.sel.add(s.id) : K.sel.delete(s.id))); renderContent(); };

// ---------- Membuat kartu ----------
App.kBuild = () => {
  const list = pool().filter((s) => K.sel.has(s.id));
  if (!list.length) return toast('Centang minimal 1 siswa terlebih dahulu', 'warning');
  const run = () => guard(async () => {
   try {
    const pw = new Map(), failed = [];
    if (K.mode === 'reset') {
      openModal('Membuat kartu…', '<div class="p-6 text-center text-sm text-slate-600"><i class="fa-solid fa-circle-notch fa-spin mr-2"></i><span id="kp-prog">Menyiapkan…</span></div>');
      for (let i = 0; i < list.length; i += 25) {
        $('kp-prog').textContent = `Membuat kata sandi ${Math.min(i + 25, list.length)} / ${list.length}…`;
        const r = await api('bulk_reset', { userIds: list.slice(i, i + 25).map((s) => s.id) });
        r.results.forEach((x) => pw.set(x.userId, x.password)); failed.push(...(r.failed || []));
      }
    }
    const rows = list.filter((s) => K.mode !== 'reset' || pw.has(s.id)).map((s) => ({ s, password: pw.get(s.id) || '' }));
    if (!rows.length) throw new Error('Tidak ada kartu yang berhasil dibuat');
    K.last = { rows, exam: ex(), failed, reset: K.mode === 'reset' };
    showPreview();
   } catch (e) { closeModal(); throw e; }
  });
  if (K.mode === 'reset') confirmBox('Buat kata sandi baru?', `Kata sandi login ${list.length} siswa akan DIGANTI dengan kata sandi acak baru yang dicetak di kartu. Kata sandi lama tidak berlaku lagi dan kata sandi baru hanya tampil sekali. Lanjutkan?`, run);
  else run();
};

// ---------- Susunan kartu ----------
function cardHtml(r, e, logo) {
  const s = r.s;
  return `<div class="kp-card">
    <div class="kp-head">${logo ? `<img class="kp-logo" src="${esc(logo)}" alt="">` : ''}<div><div class="kp-kicker">KARTU PESERTA UJIAN</div><div class="kp-school">${esc(brandName())}</div></div></div>
    ${e ? `<div class="kp-exam"><b>${esc(e.title)}</b><span>${esc(mapelName(e.mapel_id) === '-' ? '' : `${mapelName(e.mapel_id)} • `)}Kelas ${e.kelas} • ${e.duration} menit</span><span>${esc(scheduleText(e))}${e.room_id ? ` • ${esc(roomName(e.room_id))}` : ''}</span></div>` : '<div class="kp-exam"><b>Kartu Akses Login Ujian</b></div>'}
    <table class="kp-id"><tr><td>Nama</td><td>:</td><td>${esc(s.name)}</td></tr><tr><td>NIS</td><td>:</td><td>${esc(s.nis || '-')}</td></tr><tr><td>Kelas</td><td>:</td><td>${s.kelas}</td></tr></table>
    <div class="kp-cred"><div><span>Username</span><b>${esc(s.username)}</b></div><div><span>Kata sandi</span><b>${r.password ? esc(r.password) : '&nbsp;'}</b></div></div>
    <div class="kp-foot">Masuk di ${esc(location.host)} • Rahasiakan kata sandi Anda</div></div>`;
}
function pagesHtml(rows, e, logo) {
  const pages = [];
  for (let i = 0; i < rows.length; i += 8) pages.push(`<section class="kp-page">${rows.slice(i, i + 8).map((r) => cardHtml(r, e, logo)).join('')}</section>`);
  return pages.join('');
}
const fileBase = () => `kartu-peserta_${slug(K.last.exam?.title || 'login')}_${new Date().toISOString().slice(0, 10)}`;

function showPreview() {
  ensureCss();
  const L = K.last, logo = bucketUrl('school-assets', S.settings.logo_path);
  L.html = pagesHtml(L.rows, L.exam, logo);
  $('print-root').innerHTML = L.html;
  openModal('<i class="fa-solid fa-id-card"></i> Kartu Peserta Siap Dicetak', `
    <div class="space-y-4">
      <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900"><b>${L.rows.length} kartu</b> dibuat (${Math.ceil(L.rows.length / 8)} halaman A4, 8 kartu per halaman).
        ${L.reset ? '<br><b>Penting:</b> kata sandi baru hanya tampil di sini. Cetak atau unduh sekarang sebelum menutup jendela ini.' : ''}</div>
      ${L.failed.length ? `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">${L.failed.length} siswa gagal diproses: ${L.failed.slice(0, 6).map((f) => esc(f.username || f.userId)).join(', ')}. Coba ulang untuk siswa tersebut.</div>` : ''}
      <div class="flex flex-wrap gap-2">
        <button onclick="App.kPrint()" class="${BTN3}"><i class="fa-solid fa-print mr-1.5"></i>Cetak / Simpan PDF</button>
        <button onclick="App.kDownloadHtml()" class="${BTN2}"><i class="fa-solid fa-file-arrow-down mr-1.5"></i>Unduh file kartu (.html)</button>
        <button onclick="App.kDownloadCsv()" class="${BTN2}"><i class="fa-solid fa-file-csv mr-1.5"></i>Unduh daftar akun (.csv)</button></div>
      <p class="text-[11px] text-slate-500">Tips: pada jendela cetak pilih ukuran <b>A4</b>, skala <b>100%</b>, dan matikan "Headers and footers". Pilih tujuan <b>Simpan sebagai PDF</b> bila ingin file PDF. Gunting mengikuti garis putus-putus.</p>
      <div class="border rounded-xl bg-slate-100 p-3 max-h-[52vh] overflow-auto">${L.html}</div>
    </div>`, true);
}
const endPrint = () => document.body.classList.remove('printing-cards');
window.addEventListener('afterprint', endPrint);
window.matchMedia?.('print').addEventListener?.('change', (e) => { if (!e.matches) endPrint(); });
App.kPrint = () => { document.body.classList.add('printing-cards'); setTimeout(() => window.print(), 50); setTimeout(endPrint, 180000); };

async function logoDataUrl() {
  const url = bucketUrl('school-assets', S.settings.logo_path); if (!url) return '';
  try {
    const b = await (await fetch(url)).blob();
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(url); r.readAsDataURL(b); });
  } catch { return url; }
}
App.kDownloadHtml = async () => {
  const L = K.last, logo = await logoDataUrl();
  const doc = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Kartu Peserta Ujian</title><style>body{margin:0;background:#fff;font-family:Arial,sans-serif}${KP_CSS}.bar{padding:10px;text-align:center;background:#eef2f7;font-size:13px}@media print{.bar{display:none}}</style></head><body><div class="bar">Tekan <b>Ctrl+P</b> (atau tombol di samping) untuk mencetak / simpan PDF. <button onclick="print()">Cetak</button></div>${pagesHtml(L.rows, L.exam, logo)}</body></html>`;
  download(`${fileBase()}.html`, doc, 'text/html;charset=utf-8;');
};
App.kDownloadCsv = () => {
  const L = K.last;
  download(`${fileBase()}.csv`, toCSV([['No', 'Nama', 'NIS', 'Kelas', 'Username', 'Kata Sandi', 'Ujian'],
    ...L.rows.map((r, i) => [i + 1, r.s.name, r.s.nis || '', r.s.kelas, r.s.username, r.password, L.exam?.title || ''])]));
};
