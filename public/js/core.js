// =====================================================================
// CORE: koneksi Supabase, state, utilitas UI, autentikasi, router
// =====================================================================
import { CONFIG } from './config.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

export const APP_VERSION = '4.1';
export const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});
export const App = (window.App = { pages: {} });
export const S = {
  user: null, settings: { school_name: '', academic_year: '', kkm: 75 },
  rooms: [], subjects: [], siswa: [], guru: [], exams: [], secrets: {}, questions: [], keys: {},
  roomStudents: [], attempts: [], attMap: new Map(), lockTokens: {},
  menu: '', search: '', timers: {}, monitor: null,
};

// ---------- Kelas CSS ringkas ----------
export const INP = 'w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-[#3B5BDB] focus:border-[#3B5BDB] outline-none';
export const BTN = 'px-4 py-2 rounded-xl bg-[#3B5BDB] hover:bg-[#364FC7] text-white text-xs font-semibold';
export const BTN2 = 'px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50';
export const BTN3 = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer';
export const STATE_CLS = { Berlangsung: 'bg-emerald-100 text-emerald-700', Terjadwal: 'bg-blue-100 text-blue-700', Selesai: 'bg-slate-200 text-slate-600', Nonaktif: 'bg-amber-100 text-amber-700' };
export const STU_CLS = { 'Belum Login': 'bg-slate-100 text-slate-600', Login: 'bg-blue-100 text-blue-700', Mengerjakan: 'bg-amber-100 text-amber-700', Terkunci: 'bg-rose-100 text-rose-700', Selesai: 'bg-emerald-100 text-emerald-700' };
export const QTYPES = {
  PG: { label: 'Pilihan Ganda', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  PGK: { label: 'PG Kompleks', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  BS: { label: 'Benar - Salah', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  MJ: { label: 'Menjodohkan', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  IS: { label: 'Isian Singkat', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  ES: { label: 'Esai / Uraian', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

// ---------- Utilitas ----------
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const badge = (t, cls) => `<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${cls}">${esc(t)}</span>`;
export const emailOf = (u) => `${String(u).trim().toLowerCase()}@${CONFIG.EMAIL_DOMAIN}`;
export const kelasOptions = (sel, withAll = false) =>
  (withAll ? `<option value="">Semua Kelas</option>` : '') + [1, 2, 3, 4, 5, 6].map((k) => `<option value="${k}" ${Number(sel) === k ? 'selected' : ''}>Kelas ${k}</option>`).join('');
export const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const pad = (n) => String(n).padStart(2, '0');
export function toInputDT(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromInputDT = (v) => (v ? new Date(v).toISOString() : null);
export const show = (id) => { const e = $(id); e.classList.remove('hidden'); e.classList.add('flex'); };
export const hide = (id) => { const e = $(id); e.classList.add('hidden'); e.classList.remove('flex'); };
export const isStaff = () => S.user && S.user.role !== 'siswa';
export const isAnswered = (v) => v !== undefined && v !== null && v !== '' && !(typeof v === 'object' && !Object.values(v).some(Boolean));

export function toast(msg, type = 'info') {
  const colors = { success: 'bg-emerald-600', error: 'bg-rose-600', warning: 'bg-amber-500', info: 'bg-[#1E2547]' };
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
  const el = document.createElement('div');
  el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2.5 fade-in ${colors[type]}`;
  el.innerHTML = `<i class="fa-solid ${icons[type]}"></i><span class="flex-1">${esc(msg)}</span>`;
  $('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

export function openModal(title, html, wide = false) {
  $('modal-title').innerHTML = title;
  $('modal-body').innerHTML = html;
  $('modal-box').className = `bg-white rounded-2xl shadow-2xl border border-slate-200 w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} overflow-hidden my-6 fade-in`;
  show('generic-modal');
}
export function closeModal() {
  hide('generic-modal');
  clearInterval(S.timers.mon); S.monitor = null; S.roomView = null;
}
App.closeModal = closeModal;

export function confirmBox(title, text, onYes, danger = false) {
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  const y = $('confirm-yes-btn');
  y.className = `px-4 py-2 rounded-xl text-white text-sm font-semibold shadow-sm ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#3B5BDB] hover:bg-[#364FC7]'}`;
  y.onclick = () => { hide('confirm-modal'); onYes(); };
  show('confirm-modal');
}
App.closeConfirm = () => hide('confirm-modal');

export async function guard(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg, 'success'); return r; }
  catch (e) { toast(e.message || String(e), 'error'); console.error(e); return undefined; }
}
const must = (r) => { if (r.error) throw r.error; return r.data; };
export { must };

export async function fetchAll(table, cols = '*', build = (q) => q) {
  const out = [], size = 1000;
  for (let from = 0; ; from += size) {
    const data = must(await build(sb.from(table).select(cols)).range(from, from + size - 1));
    out.push(...data);
    if (data.length < size) break;
  }
  return out;
}

export async function api(action, payload = {}) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Sesi berakhir, silakan login ulang');
  const r = await fetch('/api/admin-users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ action, ...payload }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const old = /tidak dikenal/i.test(j.error || '') ? ' — Folder api di GitHub/Vercel belum diperbarui. Unggah ulang api/admin-users.js dan vercel.json, tunggu deployment Ready, lalu muat ulang (Ctrl + F5).' : '';
    throw new Error((j.error || `Permintaan gagal (${r.status})`) + old);
  }
  return j;
}

// ---------- CSV ----------
export function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = [];
    } else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim() !== '')) rows.push(row);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
export const toCSV = (rows) => rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
export function download(filename, content, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`File ${filename} diunduh`, 'success');
}
export const slug = (s) => String(s || 'semua').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'semua';

// ---------- Status ujian & peserta ----------
export function examState(e) {
  if (e.status !== 'Aktif') return 'Nonaktif';
  const n = Date.now();
  if (e.start_at && n < new Date(e.start_at)) return 'Terjadwal';
  if (e.end_at && n > new Date(e.end_at)) return 'Selesai';
  return 'Berlangsung';
}
export function scheduleText(e) {
  if (!e.start_at && !e.end_at) return 'Tanpa batas jadwal';
  return `${fmtDT(e.start_at)} – ${e.end_at ? fmtDT(e.end_at) : 'tanpa batas'}`;
}
export function participantsOf(e) {
  let list = S.siswa.filter((s) => s.kelas === e.kelas);
  if (e.room_id) {
    const ids = new Set(S.roomStudents.filter((r) => r.room_id === e.room_id).map((r) => r.student_id));
    if (ids.size) list = list.filter((s) => ids.has(s.id));
  }
  return list;
}
export const attemptOf = (examId, studentId) => S.attMap.get(`${examId}|${studentId}`);
export function studentStatus(e, s) {
  const a = attemptOf(e.id, s.id);
  if (a) return a.status === 'selesai' ? 'Selesai' : a.status === 'terkunci' ? 'Terkunci' : 'Mengerjakan';
  if (s.last_seen && Date.now() - new Date(s.last_seen) < 90000) return 'Login';
  return 'Belum Login';
}
export function examStats(e) {
  const list = participantsOf(e);
  const c = { total: list.length, 'Belum Login': 0, Login: 0, Mengerjakan: 0, Terkunci: 0, Selesai: 0 };
  list.forEach((s) => c[studentStatus(e, s)]++);
  c.pct = c.total ? Math.round((c.Selesai / c.total) * 100) : 0;
  return c;
}
const indexAttempts = () => { S.attMap = new Map(S.attempts.map((a) => [`${a.exam_id}|${a.student_id}`, a])); };
const ATT_COLS = 'id,exam_id,student_id,status,started_at,finished_at,last_seen,answered,violations,auto_score,essay_score,essay_detail,max_score,final_score,essay_graded,lock_reason,locked_at';

// ---------- Muat data ----------
export async function loadData() {
  const staff = isStaff();
  const s = must(await sb.from('settings').select('*').eq('id', 1).maybeSingle());
  if (s) S.settings = s;
  const jobs = [
    fetchAll('rooms', '*', (q) => q.order('name').order('id')),
    fetchAll('subjects', '*', (q) => q.order('name').order('id')),
    fetchAll('exams', '*', (q) => q.order('start_at', { ascending: false, nullsFirst: true }).order('id')),
    fetchAll('exam_attempts', ATT_COLS, (q) => q.order('id')),
  ];
  if (staff) {
    jobs.push(
      fetchAll('profiles', '*', (q) => q.eq('role', 'siswa').order('kelas').order('name').order('id')),
      fetchAll('exam_secrets', '*', (q) => q.order('exam_id')),
      fetchAll('questions', '*', (q) => q.order('created_at').order('id')),
      fetchAll('question_keys', '*', (q) => q.order('question_id')),
      fetchAll('room_students', '*', (q) => q.order('room_id').order('student_id')),
      fetchAll('attempt_tokens', '*', (q) => q.order('attempt_id')),
    );
    if (S.user.role === 'admin') jobs.push(fetchAll('profiles', '*', (q) => q.eq('role', 'guru').order('kelas').order('name').order('id')));
  }
  const r = await Promise.all(jobs);
  [S.rooms, S.subjects, S.exams, S.attempts] = r;
  if (staff) {
    S.siswa = r[4];
    S.secrets = Object.fromEntries(r[5].map((x) => [x.exam_id, x.token]));
    S.questions = r[6];
    S.keys = Object.fromEntries(r[7].map((x) => [x.question_id, x.answer]));
    S.roomStudents = r[8];
    S.lockTokens = Object.fromEntries(r[9].map((x) => [x.attempt_id, x.token]));
    S.guru = r[10] || [];
  }
  indexAttempts();
}
export async function reload(...names) {
  const map = {
    rooms: async () => (S.rooms = await fetchAll('rooms', '*', (q) => q.order('name').order('id'))),
    subjects: async () => (S.subjects = await fetchAll('subjects', '*', (q) => q.order('name').order('id'))),
    exams: async () => {
      S.exams = await fetchAll('exams', '*', (q) => q.order('start_at', { ascending: false, nullsFirst: true }).order('id'));
      if (isStaff()) S.secrets = Object.fromEntries((await fetchAll('exam_secrets', '*', (q) => q.order('exam_id'))).map((x) => [x.exam_id, x.token]));
    },
    questions: async () => {
      S.questions = await fetchAll('questions', '*', (q) => q.order('created_at').order('id'));
      S.keys = Object.fromEntries((await fetchAll('question_keys', '*', (q) => q.order('question_id'))).map((x) => [x.question_id, x.answer]));
    },
    roomStudents: async () => (S.roomStudents = await fetchAll('room_students', '*', (q) => q.order('room_id').order('student_id'))),
    users: async () => {
      S.siswa = await fetchAll('profiles', '*', (q) => q.eq('role', 'siswa').order('kelas').order('name').order('id'));
      if (S.user.role === 'admin') S.guru = await fetchAll('profiles', '*', (q) => q.eq('role', 'guru').order('kelas').order('name').order('id'));
    },
    attempts: async () => {
      S.attempts = await fetchAll('exam_attempts', ATT_COLS, (q) => q.order('id')); indexAttempts();
      if (isStaff()) S.lockTokens = Object.fromEntries((await fetchAll('attempt_tokens', '*', (q) => q.order('attempt_id'))).map((x) => [x.attempt_id, x.token]));
    },
  };
  for (const n of names) await map[n]();
}
export async function reloadLive() {
  if (isStaff()) S.siswa = await fetchAll('profiles', '*', (q) => q.eq('role', 'siswa').order('kelas').order('name').order('id'));
  await reload('attempts');
}

// ---------- Autentikasi ----------
App.login = async (e) => {
  e.preventDefault();
  const btn = $('login-btn'); btn.disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: emailOf($('login-username').value), password: $('login-password').value });
  btn.disabled = false;
  if (error) return toast('Username atau kata sandi salah', 'error');
  await enterApp();
};

export async function enterApp() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  const { data: prof, error: profErr } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (profErr) console.error(profErr);
  if (!prof && profErr) { await sb.auth.signOut(); showLogin(); return toast('Gagal membaca profil: ' + profErr.message, 'error'); }
  if (!prof) { await sb.auth.signOut(); showLogin(); return toast('Profil akun tidak ditemukan. Hubungi administrator.', 'error'); }
  S.user = prof;
  try { await loadData(); } catch (e) { console.error(e); toast('Gagal memuat data: ' + e.message, 'error'); }
  applyBranding(); cacheBrand();

  hide('view-boot'); hide('view-login'); show('view-app');
  const ini = prof.name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const roleLabel = prof.role === 'admin' ? 'Administrator' : prof.role === 'guru' ? `Guru Kelas ${prof.kelas}` : `Siswa Kelas ${prof.kelas}`;
  $('nav-avatar').textContent = ini; $('nav-username').textContent = prof.name; $('nav-role').textContent = roleLabel;
  $('dd-name').textContent = prof.name; $('dd-role').textContent = roleLabel;
  $('search-box').classList.toggle('md:flex', isStaff()); $('search-box').classList.toggle('hidden', !isStaff());
  $('search-mobile').classList.toggle('hidden', !isStaff());
  buildSidebar(); App.home(); startBackground();
  toast(`Selamat datang, ${prof.name}!`, 'success');
  if (!isStaff()) App.onStudentReady?.();
}

function showLogin() { hide('view-boot'); hide('view-app'); hide('view-exam-runner'); hide('view-lock'); show('view-login'); }

function startBackground() {
  clearInterval(S.timers.hb); clearInterval(S.timers.live);
  const beat = () => sb.rpc('heartbeat', { p_exam: null }).then(() => {}, () => {});
  beat(); S.timers.hb = setInterval(() => { if (!App.runnerActive?.()) beat(); }, 30000);
  if (isStaff()) {
    S.timers.live = setInterval(async () => {
      if (document.hidden) return;
      if (['dashboard', 'monitoring'].includes(S.menu) || S.monitor) {
        if (S.monitor) return; // jendela monitoring memperbarui dirinya sendiri tiap 5 detik
        try { await reloadLive(); } catch { return; }
        renderContent();
      }
    }, 8000);
  }
}

App.logout = async () => {
  App.onLogout?.(); clearInterval(S.timers.hb); clearInterval(S.timers.live); closeModal();
  await sb.auth.signOut();
  S.user = null; $('profile-dropdown').classList.add('hidden'); showLogin();
};
App.toggleProfile = () => $('profile-dropdown').classList.toggle('hidden');
App.toggleSidebar = () => { $('sidebar').classList.toggle('-translate-x-full'); $('sidebar-overlay').classList.toggle('hidden'); };

App.openMyPassword = () => {
  $('profile-dropdown').classList.add('hidden');
  openModal('Ganti Kata Sandi Saya', `
    <form onsubmit="App.saveMyPassword(event)" class="space-y-4">
      <div><label class="text-xs font-semibold">Kata Sandi Baru (min. 6 karakter)</label><input id="my-pw" type="password" minlength="6" required class="${INP}"></div>
      <div><label class="text-xs font-semibold">Ulangi Kata Sandi</label><input id="my-pw2" type="password" minlength="6" required class="${INP}"></div>
      <div class="flex justify-end"><button class="${BTN}">Simpan</button></div>
    </form>`);
};
App.saveMyPassword = async (e) => {
  e.preventDefault();
  if ($('my-pw').value !== $('my-pw2').value) return toast('Kata sandi tidak sama', 'error');
  const { error } = await sb.auth.updateUser({ password: $('my-pw').value });
  if (error) return toast(error.message, 'error');
  closeModal(); toast('Kata sandi berhasil diganti', 'success');
};

// ---------- Menu & router ----------
function menuItems() {
  const r = S.user.role;
  if (r === 'admin') return [
    ['dashboard', 'Dashboard', 'fa-chart-pie'], ['siswa', 'Siswa', 'fa-user-graduate'], ['guru', 'Guru', 'fa-chalkboard-user'],
    ['ruang', 'Ruang', 'fa-door-open'], ['mapel', 'Mata Pelajaran', 'fa-book'], ['bank_soal', 'Bank Soal', 'fa-database'],
    ['ujian', 'Ujian', 'fa-file-signature'], ['kartu', 'Kartu Peserta', 'fa-id-card'], ['monitoring', 'Monitoring Live', 'fa-tower-broadcast'],
    ['hasil', 'Hasil & Laporan', 'fa-chart-column'], ['pengaturan', 'Pengaturan', 'fa-gear']];
  if (r === 'guru') return [
    ['dashboard', 'Dashboard', 'fa-chart-pie'], ['siswa', `Siswa Kelas ${S.user.kelas}`, 'fa-user-graduate'], ['ruang', 'Ruang Ujian', 'fa-door-open'],
    ['mapel', 'Mata Pelajaran', 'fa-book'], ['bank_soal', 'Bank Soal', 'fa-database'], ['ujian', 'Ujian', 'fa-file-signature'],
    ['kartu', 'Kartu Peserta', 'fa-id-card'], ['monitoring', 'Monitoring Live', 'fa-tower-broadcast'], ['hasil', 'Hasil & Nilai', 'fa-square-poll-vertical']];
  return [['student_home', 'Beranda Ujian', 'fa-laptop-file'], ['student_history', 'Riwayat Hasil', 'fa-clock-rotate-left']];
}
function buildSidebar() {
  $('sidebar-menu').innerHTML = menuItems().map(([id, label, icon]) => `
    <button onclick="App.go('${id}')" id="menu-${id}" class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-indigo-100/80 hover:bg-[#2C3560] hover:text-white transition">
      <i class="fa-solid ${icon} w-4 text-center"></i><span class="truncate">${esc(label)}</span></button>`).join('');
}
App.home = () => App.go(S.user.role === 'siswa' ? 'student_home' : 'dashboard');
App.go = (id) => {
  S.menu = id;
  document.querySelectorAll('#sidebar-menu button').forEach((b) => b.classList.remove('sidebar-active'));
  $(`menu-${id}`)?.classList.add('sidebar-active');
  $('sidebar').classList.add('-translate-x-full'); $('sidebar-overlay').classList.add('hidden');
  renderContent();
};
App.search = (v) => { S.search = v.trim().toLowerCase(); renderContent(); };
export function renderContent() {
  const f = App.pages[S.menu];
  $('main-content').innerHTML = f ? f() : '';
}
App.rerender = renderContent;

export async function boot() {
  checkVersion();
  await Promise.race([loadPublicBrand(), new Promise((r) => setTimeout(r, 1500))]);
  const { data: { session } } = await sb.auth.getSession();
  if (session) await enterApp(); else showLogin();
}

// ---------- Foto soal ----------
export const bucketUrl = (bucket, path) => (path ? sb.storage.from(bucket).getPublicUrl(path).data.publicUrl : '');
export const imgUrl = (path) => (path ? sb.storage.from('question-images').getPublicUrl(path).data.publicUrl : '');
App.zoomImg = (url) => openModal('Gambar Soal', `<img src="${esc(url)}" alt="Gambar soal" class="w-full h-auto rounded-lg">`, true);
export async function compressImage(file, max = 1280, quality = 0.82, type = 'image/jpeg') {
  if (!/^image\//.test(file.type)) throw new Error('File harus berupa gambar (JPG/PNG/WebP)');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Gambar tidak dapat dibaca. Gunakan JPG/PNG/WebP.')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const ctx = c.getContext('2d'); if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); } ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Gagal memproses gambar'))), type, quality));
  } finally { URL.revokeObjectURL(url); }
}
App.previewImg = (input, boxId) => {
  const f = input.files[0], box = $(boxId);
  box.innerHTML = f ? `<img src="${URL.createObjectURL(f)}" class="max-h-48 rounded-lg border">` : '';
};

// ---------- Responsif: tabel otomatis menjadi kartu di layar kecil ----------
export function decorate(root) {
  if (!root) return;
  root.querySelectorAll('table').forEach((t) => {
    t.classList.add('resp');
    const heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => {
      if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || '');
    }));
  });
}
let _raf = 0;
const _sched = () => { cancelAnimationFrame(_raf); _raf = requestAnimationFrame(() => { decorate($('main-content')); decorate($('modal-body')); }); };
['main-content', 'modal-body'].forEach((id) => new MutationObserver(_sched).observe($(id), { childList: true, subtree: true }));

// ---------- Nama aplikasi & logo sekolah ----------
export function brandName() {
  const n = (S.settings.school_name || '').trim();
  return !n || n === 'Nama Sekolah' ? 'CBT TKA' : `CBT ${n}`;
}
export function applyBranding() {
  const name = brandName(), url = bucketUrl('school-assets', S.settings.logo_path);
  document.querySelectorAll('.brand-name').forEach((e) => { e.textContent = name; e.title = name; });
  document.title = `${name} — Computer-Based Test`;
  document.querySelectorAll('.brand-logo').forEach((box) => {
    if (!box.dataset.def) box.dataset.def = box.innerHTML;
    if (url) { box.innerHTML = `<img src="${esc(url)}" alt="Logo sekolah" class="w-full h-full object-contain">`; box.classList.add('!bg-none', '!bg-white', 'p-0.5'); }
    else { box.innerHTML = box.dataset.def; box.classList.remove('!bg-none', '!bg-white', 'p-0.5'); }
  });
  const fav = $('favicon'); if (fav) fav.href = url || 'data:,';
}
export function cacheBrand() {
  try { localStorage.setItem('cbt_brand', JSON.stringify({ school_name: S.settings.school_name, logo_path: S.settings.logo_path })); } catch { /* abaikan */ }
}
async function loadPublicBrand() {
  try { const c = JSON.parse(localStorage.getItem('cbt_brand') || 'null'); if (c) { Object.assign(S.settings, c); applyBranding(); } } catch { /* abaikan */ }
  try {
    const { data } = await sb.rpc('get_public_settings');
    if (data) { S.settings.school_name = data.school_name; S.settings.logo_path = data.logo_path; applyBranding(); cacheBrand(); }
  } catch { /* belum ada fungsi: pakai nama bawaan */ }
}

// ---------- Pengaman: versi file & layar putih ----------
const VIEWS = ['view-boot', 'view-login', 'view-app', 'view-exam-runner', 'view-lock'];
export function showFatal(msg) {
  if ($('fatal-banner')) return;
  const d = document.createElement('div');
  d.id = 'fatal-banner';
  d.className = 'fixed top-0 inset-x-0 z-[300] bg-rose-700 text-white text-sm p-3 flex flex-wrap items-center justify-center gap-3 shadow-lg';
  d.innerHTML = `<span class="font-semibold text-center">${esc(msg)}</span><button onclick="location.reload()" class="px-3 py-1 rounded-lg bg-white text-rose-700 text-xs font-bold">Muat ulang</button><button onclick="this.parentElement.remove()" class="px-2 text-white/80 text-lg leading-none" aria-label="Tutup">×</button>`;
  document.body.appendChild(d);
}
export function checkVersion() {
  const have = document.querySelector('meta[name="app-version"]')?.content || 'lama';
  if (have !== APP_VERSION) showFatal(`File aplikasi tidak sinkron: index.html versi ${have}, skrip versi ${APP_VERSION}. Unggah ulang SELURUH folder public (terutama index.html) ke GitHub, tunggu Vercel selesai, lalu Ctrl + F5.`);
}
// Bila semua layar tersembunyi (layar putih), pulihkan tampilan terakhir yang aman
export function recoverBlank() {
  setTimeout(() => {
    if (VIEWS.some((v) => $(v) && !$(v).classList.contains('hidden'))) return;
    if (S.user) { show('view-app'); App.go?.(S.user.role === 'siswa' ? 'student_home' : 'dashboard'); } else show('view-login');
    showFatal('Terjadi kesalahan tampilan dan sudah dipulihkan. Jika berulang, tekan Ctrl + F5 atau hubungi administrator.');
  }, 400);
}
