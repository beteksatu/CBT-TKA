// =====================================================================
// SISWA: Beranda ujian, token, pengerjaan (autosave server), mode ketat
// (pelanggaran => ujian terkunci => perlu persetujuan guru), riwayat hasil
// =====================================================================
import {
  sb, S, App, $, esc, toast, openModal, closeModal, confirmBox, must, badge, examState, scheduleText, fmtDT,
  reload, show, hide, isAnswered, QTYPES, STATE_CLS, INP, BTN, imgUrl,
} from './core.js';

const P = App.pages;
const LET = ['A', 'B', 'C', 'D', 'E', 'F'];
const SID = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; // unik per pemuatan halaman
const mapelName = (id) => S.subjects.find((m) => m.id === id)?.name || '';
const myAttempt = (examId) => S.attempts.find((a) => a.exam_id === examId && a.student_id === S.user.id);
const tryFullscreen = () => { try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch { /* abaikan */ } };
const exitFs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Beranda ----------
P.student_home = () => {
  const list = S.exams.filter((e) => e.status === 'Aktif' && myAttempt(e.id)?.status !== 'selesai');
  const done = S.exams.filter((e) => myAttempt(e.id)?.status === 'selesai');
  return `<div class="fade-in space-y-5">
    <div><h1 class="text-xl sm:text-2xl font-extrabold text-slate-900">Beranda Ujian — Kelas ${S.user.kelas}</h1>
    <p class="text-xs text-slate-500">Ujian aktif dari guru kelas Anda. Tombol mulai aktif saat jadwal ujian tiba.</p></div>
    <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 leading-relaxed">
      <b><i class="fa-solid fa-triangle-exclamation mr-1"></i>Aturan ujian:</b> selama mengerjakan, <b>jangan</b> berpindah tab/aplikasi, membuka menu lain, keluar layar penuh, atau memuat ulang halaman.
      Pada ujian bermode ketat: pelanggaran pertama dan kedua mendapat <b>peringatan kecurangan</b>; pelanggaran <b>ketiga mengunci ujian</b> dan Anda hanya dapat melanjutkan dengan <b>token baru dari guru</b> atau <b>mengulang</b> atas keputusan guru.</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${list.map((e) => {
      const st = examState(e), a = myAttempt(e.id);
      let btn;
      if (a?.status === 'terkunci') btn = `<button onclick="App.openLock('${e.id}')" class="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow"><i class="fa-solid fa-lock mr-1.5"></i>Ujian Terkunci — Masukkan Token Lanjut</button>`;
      else if (a?.status === 'mengerjakan' && st !== 'Selesai') btn = `<button onclick="App.beginExam('${e.id}')" class="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow">Buka Kembali Ujian <i class="fa-solid fa-arrow-right ml-1.5"></i></button>`;
      else if (st === 'Berlangsung') btn = `<button onclick="App.askToken('${e.id}')" class="w-full py-3 rounded-xl bg-gradient-to-r from-[#3B5BDB] to-[#4C6EF5] text-white text-sm font-semibold shadow hover:opacity-95">Mulai Kerjakan Ujian <i class="fa-solid fa-arrow-right ml-1.5"></i></button>`;
      else if (st === 'Terjadwal') btn = `<button disabled class="w-full py-3 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"><i class="fa-regular fa-clock mr-1.5"></i>Dimulai ${fmtDT(e.start_at)}</button>`;
      else btn = `<button disabled class="w-full py-3 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed">Waktu ujian telah berakhir</button>`;
      return `<div class="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4"><div>
        <div class="flex flex-wrap gap-1.5">${badge(a?.status === 'terkunci' ? 'Terkunci' : st, a?.status === 'terkunci' ? 'bg-rose-100 text-rose-700' : STATE_CLS[st])}${e.lock_on_violation !== false ? badge('Mode ketat', 'bg-slate-800 text-white') : ''}</div>
        <h3 class="text-base sm:text-lg font-bold text-slate-900 mt-2">${esc(e.title)}</h3>
        <p class="text-xs text-slate-500">${esc(mapelName(e.mapel_id))}</p>
        <p class="text-xs text-slate-600 mt-2"><i class="fa-regular fa-calendar mr-1 text-[#3B5BDB]"></i>${esc(scheduleText(e))}</p>
        <p class="text-xs text-slate-600 mt-1"><i class="fa-regular fa-clock mr-1 text-[#3B5BDB]"></i>${e.duration} menit • <i class="fa-solid fa-list-check mx-1 text-[#3B5BDB]"></i>${e.question_ids.length} soal</p></div>${btn}</div>`;
    }).join('') || '<div class="col-span-full bg-white p-10 rounded-2xl border text-center text-slate-400">Tidak ada ujian aktif untuk kelas Anda saat ini.</div>'}</div>
    ${done.length ? `<p class="text-xs text-slate-500">${done.length} ujian sudah Anda selesaikan — lihat di menu <b>Riwayat Hasil</b>.</p>` : ''}</div>`;
};

P.student_history = () => {
  const rows = S.attempts.filter((a) => a.student_id === S.user.id && a.status === 'selesai').sort((x, y) => new Date(y.finished_at) - new Date(x.finished_at));
  return `<div class="fade-in space-y-4"><h1 class="text-xl sm:text-2xl font-extrabold text-slate-900">Riwayat Hasil Ujian</h1>
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left text-sm">
    <thead class="bg-slate-50 text-xs text-slate-500 uppercase border-b"><tr><th class="px-5 py-3">Ujian</th><th class="px-5 py-3">Selesai</th><th class="px-5 py-3 text-center">Skor Otomatis</th><th class="px-5 py-3 text-center">Skor Esai</th><th class="px-5 py-3 text-center">Nilai</th><th class="px-5 py-3">Status</th></tr></thead>
    <tbody class="divide-y divide-slate-100">${rows.map((a) => { const e = S.exams.find((x) => x.id === a.exam_id); return `<tr>
      <td class="px-5 py-3 font-semibold">${esc(e?.title || '-')}<div class="text-[11px] text-slate-400 font-normal">${esc(mapelName(e?.mapel_id))}</div></td>
      <td class="px-5 py-3 text-xs">${fmtDT(a.finished_at)}</td><td class="px-5 py-3 text-center font-mono">${a.auto_score}/${a.max_score}</td><td class="px-5 py-3 text-center font-mono">${a.essay_graded ? a.essay_score : '-'}</td>
      <td class="px-5 py-3 text-center font-extrabold text-[#3B5BDB]">${a.essay_graded ? a.final_score : `<span class="text-slate-400" title="Sementara">${a.final_score}*</span>`}</td>
      <td class="px-5 py-3">${badge(a.essay_graded ? 'Final' : 'Menunggu koreksi esai', a.essay_graded ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}</td></tr>`; }).join('')
      || '<tr><td colspan="6" class="px-5 py-8 text-center text-slate-400">Anda belum mengerjakan ujian.</td></tr>'}</tbody></table></div></div>
    <p class="text-[11px] text-slate-400">* Nilai sementara — belum termasuk soal esai.</p></div>`;
};

// ---------- Token & mulai ----------
App.askToken = (examId) => {
  const e = S.exams.find((x) => x.id === examId);
  openModal('Masukkan Token Ujian', `<form onsubmit="App.submitToken(event,'${examId}')" class="space-y-4">
    <p class="text-sm text-slate-600"><b>${esc(e.title)}</b><br>Durasi ${e.duration} menit. Minta token kepada pengawas/guru.</p>
    ${e.lock_on_violation !== false ? '<p class="text-xs p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">Ujian ini <b>mode ketat</b>: ujian akan dibuka dalam layar penuh. Berpindah tab/aplikasi atau memuat ulang halaman = pelanggaran. Dua pelanggaran pertama diberi peringatan, pelanggaran ketiga mengunci ujian.</p>' : ''}
    <input id="f-token" required autocomplete="off" placeholder="TOKEN" class="${INP} text-center font-mono text-lg tracking-widest uppercase">
    <div class="flex justify-end"><button class="${BTN} !py-2.5">Mulai Ujian</button></div></form>`);
  setTimeout(() => $('f-token')?.focus(), 50);
};
App.submitToken = (ev, examId) => { ev.preventDefault(); const t = $('f-token').value; tryFullscreen(); closeModal(); App.beginExam(examId, t, true); };

// ---------- Runner ----------
let R = null;                 // state ujian berjalan
let L = { examId: null, poll: null };   // state layar kunci
App.runnerActive = () => !!R;

App.beginExam = async (examId, token = '', fsDone = false) => {
  if (!fsDone) tryFullscreen();
  try {
    const { data, error } = await sb.rpc('start_attempt', { p_exam: examId, p_token: token, p_session: SID });
    if (error) throw new Error(error.message);
    if (data.locked) { exitFs(); await reload('attempts'); return showLock(examId, data.reason, data.violations); }
    if (data.expired) { exitFs(); await reload('attempts'); App.rerender(); throw new Error('Waktu ujian telah habis. Jawaban Anda otomatis dikumpulkan.'); }
    await launch(examId, data);
  } catch (e) {
    exitFs(); toast(e.message || String(e), 'error'); console.error(e);
    if (!R) { hide('view-exam-runner'); hide('view-warn'); if (L.examId === null || $('view-lock').classList.contains('hidden')) show('view-app'); }
  }
};

async function launch(examId, data) {
  const exam = S.exams.find((e) => e.id === examId);
  const qrows = must(await sb.from('questions').select('*').in('id', data.question_ids));
  const questions = data.question_ids.map((id) => qrows.find((q) => q.id === id)).filter(Boolean);
  if (!questions.length) throw new Error('Soal tidak dapat dimuat. Hubungi pengawas.');
  hideLock();
  R = { exam, questions, idx: 0, answers: data.answers || {}, doubts: data.doubts || {}, endAt: Date.now() + data.remaining * 1000, timer: null, hb: null, saveT: null, blurT: null, busy: false, locking: false, fsWas: !!document.fullscreenElement, lastSoft: 0, lastViol: 0, reporting: false };
  try {
    hide('view-app'); show('view-exam-runner');
    $('runner-title').textContent = exam.title; $('runner-subtitle').textContent = `${S.user.name} • Kelas ${S.user.kelas}`;
    applyFs(); renderQ(); arm();
    R.timer = setInterval(tick, 1000); tick();
    R.hb = setInterval(() => sb.rpc('heartbeat', { p_exam: exam.id }).then(() => {}, () => {}), 20000);
    sb.rpc('heartbeat', { p_exam: exam.id }).then(() => {}, () => {});
    if (data.warn) showWarning(data.warn, data.warn_reason || 'Halaman ujian ditutup atau dimuat ulang');
  } catch (e) { stopRunner(); R = null; hide('view-exam-runner'); hide('view-warn'); show('view-app'); throw e; }
}

// ----- Penjaga pelanggaran -----
const onVis = () => { if (document.hidden) violate('Berpindah tab / aplikasi lain'); };
const onBlur = () => { if (!R) return; clearTimeout(R.blurT); R.blurT = setTimeout(() => { if (R && !document.hasFocus()) violate('Meninggalkan jendela ujian (membuka menu/aplikasi lain)'); }, 900); };
const onFocus = () => { if (R) clearTimeout(R.blurT); };
const onFs = () => {
  if (!R) return;
  if (document.fullscreenElement) { R.fsWas = true; return; }
  if (R.fsWas) { R.fsWas = false; violate('Keluar dari mode layar penuh'); }
};
const onKey = (e) => {
  const k = (e.key || '').toLowerCase();
  if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (e.ctrlKey && ['u', 's', 'p'].includes(k)) || (e.metaKey && e.altKey && ['i', 'j', 'c'].includes(k))) { e.preventDefault(); e.stopPropagation(); }
};
const onPop = () => { history.pushState({ exam: 1 }, '', location.href); toast('Tombol kembali dinonaktifkan selama ujian.', 'warning'); };
const stopEv = (e) => e.preventDefault();
const warnLeave = (e) => { if (R) { e.preventDefault(); e.returnValue = ''; } };
const BLOCKED = ['contextmenu', 'copy', 'cut', 'paste', 'dragstart'];
function arm() {
  document.addEventListener('visibilitychange', onVis); window.addEventListener('blur', onBlur); window.addEventListener('focus', onFocus);
  document.addEventListener('fullscreenchange', onFs); document.addEventListener('keydown', onKey, true);
  BLOCKED.forEach((t) => document.addEventListener(t, stopEv, true));
  window.addEventListener('popstate', onPop); window.addEventListener('beforeunload', warnLeave);
  history.pushState({ exam: 1 }, '', location.href);
}
function disarm() {
  document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus);
  document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey, true);
  BLOCKED.forEach((t) => document.removeEventListener(t, stopEv, true));
  window.removeEventListener('popstate', onPop); window.removeEventListener('beforeunload', warnLeave);
}
function stopRunner() {
  if (!R) return;
  clearInterval(R.timer); clearInterval(R.hb); clearTimeout(R.saveT); clearTimeout(R.blurT);
  disarm(); exitFs(); hide('view-warn');
}

const WARN_LIMIT = 2; // peringatan sebelum terkunci (pelanggaran ke-3 mengunci)
async function violate(reason) {
  if (!R || R.busy || R.locking || R.reporting) return;
  if (Date.now() - R.lastViol < 3000) return; // satu aksi bisa memicu beberapa event sekaligus
  R.lastViol = Date.now();
  const exam = R.exam;
  if (exam.lock_on_violation === false) { // mode longgar: hanya dicatat
    toast(`Peringatan: ${reason}. Pelanggaran dicatat.`, 'warning');
    sb.rpc('report_violation', { p_exam: exam.id, p_session: SID, p_reason: reason, p_answers: null, p_doubts: null }).then(() => {}, () => {});
    return;
  }
  R.reporting = true;
  let data = null;
  for (let i = 0; i < 3 && !data; i++) {
    const r = await sb.rpc('report_violation', { p_exam: exam.id, p_session: SID, p_reason: reason, p_answers: R?.answers ?? null, p_doubts: R?.doubts ?? null });
    if (!R) return;
    if (!r.error) data = r.data; else await sleep(1000);
  }
  R.reporting = false; R.lastViol = Date.now();
  if (data?.locked) {
    R.locking = true; stopRunner(); R = null; hide('view-exam-runner');
    return showLock(exam.id, data.reason || `Pelanggaran ke-3: ${reason}`, data.violations);
  }
  showWarning(data?.warn ?? null, reason);
}
const WARN_TEXT = {
  1: 'Anda terdeteksi melakukan tindakan yang TIDAK DIPERBOLEHKAN selama ujian. Ini adalah peringatan kecurangan PERTAMA. Dilarang berpindah tab atau aplikasi, membuka menu lain, keluar dari layar penuh, atau memuat ulang halaman. Jika Anda melanggar lagi, Anda akan menerima peringatan kedua yang terakhir.',
  2: 'Ini adalah peringatan kecurangan KEDUA dan TERAKHIR. Jika Anda melakukan satu pelanggaran lagi, ujian Anda akan TERKUNCI, waktu pengerjaan dihentikan, dan Anda hanya dapat melanjutkan setelah mendapat persetujuan dan token baru dari guru, atau diminta mengulang dari awal.',
};
function showWarning(n, reason) {
  if (!$('view-warn')) { toast('Peringatan kecurangan: ' + (reason || 'pelanggaran aturan ujian') + '. Pelanggaran ke-3 mengunci ujian.', 'warning'); return; }
  const last = n === WARN_LIMIT;
  $('warn-title').textContent = n ? `PERINGATAN KECURANGAN ${n} DARI ${WARN_LIMIT}${last ? ' (TERAKHIR)' : ''}` : 'PERINGATAN KECURANGAN';
  $('warn-reason').textContent = reason || 'Pelanggaran aturan ujian';
  $('warn-text').textContent = (WARN_TEXT[n] || WARN_TEXT[1]) + ' Pelanggaran ini dicatat dan dapat dilihat oleh guru.';
  $('warn-dots').innerHTML = [1, 2, 3].map((i) => `<span class="w-9 h-2.5 rounded-full ${i <= (n || 0) ? (i === 3 ? 'bg-rose-600' : 'bg-white') : 'bg-white/30'}"></span>`).join('')
    + `<span class="text-[11px] font-semibold text-white/90 ml-1 self-center">Ke-3 = ujian terkunci</span>`;
  show('view-warn');
}
App.ackWarning = () => { hide('view-warn'); if (R) R.lastViol = Date.now(); tryFullscreen(); };

// ----- Ukuran tulisan (diatur siswa) -----
const FS_STEPS = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
let fsIdx = (() => { try { const i = FS_STEPS.indexOf(Number(localStorage.getItem('cbt_fs'))); return i >= 0 ? i : 1; } catch { return 1; } })();
function applyFs() {
  const v = FS_STEPS[fsIdx], el = $('runner-scale');
  if (el) el.style.setProperty('--qfs', v);
  const b = $('runner-fs'); if (b) b.textContent = `${Math.round(v * 100)}%`;
  try { localStorage.setItem('cbt_fs', String(v)); } catch { /* abaikan */ }
}
App.fontSize = (d) => { fsIdx = Math.min(FS_STEPS.length - 1, Math.max(0, fsIdx + d)); applyFs(); };
App.fontReset = () => { fsIdx = 1; applyFs(); };

// ----- Layar terkunci -----
function showLock(examId, reason, violations) {
  clearInterval(L.poll);
  L = { examId, poll: null };
  hide('view-app'); hide('view-exam-runner'); hide('view-warn'); show('view-lock');
  $('lock-reason').textContent = reason || 'Pelanggaran terdeteksi'; $('lock-count').textContent = violations ?? 1;
  $('lock-form').classList.remove('hidden'); $('lock-home').classList.add('hidden'); $('lock-msg').textContent = ''; $('lock-token').value = '';
  L.poll = setInterval(pollLock, 4000);
}
function hideLock() { clearInterval(L.poll); hide('view-lock'); }
async function pollLock() {
  const { data, error } = await sb.from('exam_attempts').select('status').eq('exam_id', L.examId).eq('student_id', S.user.id).maybeSingle();
  if (error) return;
  if (!data) { // guru menghapus pengerjaan => harus mengulang
    clearInterval(L.poll);
    $('lock-form').classList.add('hidden'); $('lock-home').classList.remove('hidden');
    $('lock-msg').innerHTML = '<b class="text-emerald-700">Guru mengizinkan Anda mengulang ujian dari awal.</b><br>Kembali ke beranda lalu mulai ulang dengan token ujian.';
  } else if (data.status === 'selesai') App.leaveLock();
}
App.openLock = async (examId) => {
  const { data } = await sb.from('exam_attempts').select('lock_reason,violations').eq('exam_id', examId).eq('student_id', S.user.id).maybeSingle();
  showLock(examId, data?.lock_reason, data?.violations);
};
App.leaveLock = async () => {
  hideLock(); show('view-app'); await reload('attempts'); App.go('student_home');
};
App.submitResume = async (ev) => {
  ev.preventDefault(); tryFullscreen();
  try {
    const { data, error } = await sb.rpc('resume_attempt', { p_exam: L.examId, p_token: $('lock-token').value, p_session: SID });
    if (error) throw new Error(error.message);
    if (data.expired) { exitFs(); await App.leaveLock(); return toast('Waktu ujian telah habis. Jawaban otomatis dikumpulkan.', 'warning'); }
    await launch(L.examId, data);
    toast('Ujian dilanjutkan. Jangan tinggalkan halaman ujian.', 'success');
  } catch (e) {
    exitFs(); toast(e.message || String(e), 'error'); console.error(e);
    if (!R) { hide('view-exam-runner'); show('view-lock'); }
  }
};
App.onLogout = () => { hideLock(); if (R) { stopRunner(); R = null; } };
App.onStudentReady = () => { // mis. halaman dimuat ulang saat ujian berjalan / terkunci
  const a = S.attempts.find((x) => x.student_id === S.user.id && ['mengerjakan', 'terkunci'].includes(x.status));
  const e = a && S.exams.find((x) => x.id === a.exam_id);
  if (!e || e.status !== 'Aktif') return;
  if (a.status === 'terkunci') showLock(e.id, a.lock_reason, a.violations);
  else App.beginExam(e.id, '', true);
};

// ----- Waktu, simpan, kumpulkan -----
function tick() {
  if (!R) return;
  const left = Math.max(0, Math.round((R.endAt - Date.now()) / 1000));
  $('runner-timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('runner-timer').parentElement.classList.toggle('!bg-rose-600/50', left <= 60);
  if (left <= 0) finish(true);
}
function queueSave(ms = 1200) { if (!R) return; clearTimeout(R.saveT); $('runner-save').textContent = 'Menyimpan…'; R.saveT = setTimeout(saveNow, ms); }
async function saveNow() {
  if (!R || R.busy) return;
  const exam = R.exam;
  const { data, error } = await sb.rpc('save_answers', { p_exam: exam.id, p_answers: R.answers, p_doubts: R.doubts, p_session: SID });
  if (!R) return;
  if (error) { $('runner-save').textContent = error.message.includes('perangkat lain') ? '⚠ Ujian dibuka di tempat lain' : '⚠ Gagal menyimpan — periksa koneksi'; return; }
  if (data === -1) return finish(true, true);
  if (data === -2) { stopRunner(); R = null; hide('view-exam-runner'); return App.openLock(exam.id); }
  R.endAt = Date.now() + data * 1000; // sinkron dengan waktu server
  $('runner-save').textContent = 'Tersimpan ✓';
}
App.confirmSubmit = () => {
  const empty = R.questions.filter((q) => !isAnswered(R.answers[q.id])).length;
  confirmBox('Kumpulkan Ujian?', empty ? `Masih ada ${empty} soal belum dijawab. Yakin ingin mengumpulkan sekarang?` : 'Apakah Anda yakin ingin mengakhiri dan mengumpulkan jawaban sekarang?', () => finish(false));
};
async function finish(timeUp, alreadyGraded = false) {
  if (!R || R.busy) return; R.busy = true;
  clearInterval(R.timer); clearInterval(R.hb); clearTimeout(R.saveT);
  const exam = R.exam;
  try {
    if (!alreadyGraded) {
      const { error } = await sb.rpc('submit_attempt', { p_exam: exam.id, p_answers: R.answers, p_doubts: R.doubts, p_session: SID });
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    if (String(e.message).includes('terkunci')) { stopRunner(); R = null; hide('view-exam-runner'); return App.openLock(exam.id); }
    R.busy = false; R.timer = setInterval(tick, 1000); R.hb = setInterval(() => sb.rpc('heartbeat', { p_exam: exam.id }).then(() => {}, () => {}), 20000);
    return toast('Gagal mengumpulkan: ' + (e.message || e) + '. Coba lagi.', 'error');
  }
  stopRunner(); R = null;
  await reload('attempts');
  hide('view-exam-runner'); show('view-app'); App.go('student_history');
  toast(timeUp ? 'Waktu habis — jawaban otomatis dikumpulkan.' : 'Ujian berhasil dikumpulkan!', timeUp ? 'warning' : 'success');
}

// ----- Tampilan soal -----
function renderQ() {
  const q = R.questions[R.idx], v = R.answers[q.id];
  $('runner-q-num').textContent = `Soal ${R.idx + 1}/${R.questions.length}`;
  $('runner-q-type').textContent = QTYPES[q.type]?.label || q.type;
  $('runner-q-weight').textContent = `Bobot: ${q.weight} poin`;
  $('runner-q-text').textContent = q.text;
  $('runner-q-img').innerHTML = q.image_path ? `<img src="${esc(imgUrl(q.image_path))}" alt="Gambar soal" onclick="App.zoomImg(this.src)" class="max-w-full max-h-[50vh] mx-auto rounded-xl border border-slate-200 cursor-zoom-in object-contain bg-slate-50">` : '';
  $('runner-doubt').checked = !!R.doubts[q.id];
  const box = $('runner-q-input'); let h = '';
  const optBase = (active) => `w-full text-left p-3.5 sm:p-4 rounded-xl border-2 transition flex items-center gap-3 ${active ? 'border-[#3B5BDB] bg-indigo-50 text-[#1E2547]' : 'border-slate-200 hover:border-indigo-300 bg-white'}`;
  // Pilihan ganda & benar-salah: tombol bulat (pilih satu)
  const radioBtn = (active, letter, label, onclick) => `<button role="radio" aria-checked="${active}" onclick="${onclick}" class="${optBase(active)}">
      <span class="w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center ${active ? 'border-[#3B5BDB] bg-white' : 'border-slate-400 bg-white'}">${active ? '<span class="w-3 h-3 rounded-full bg-[#3B5BDB]"></span>' : ''}</span>
      ${letter ? `<span class="font-bold text-slate-500 shrink-0">${letter}.</span>` : ''}<span class="min-w-0 break-words ${active ? 'font-semibold' : ''}">${esc(label)}</span></button>`;
  // Pilihan ganda kompleks: kotak centang (pilih lebih dari satu)
  const checkBtn = (active, letter, label, onclick) => `<button role="checkbox" aria-checked="${active}" onclick="${onclick}" class="${optBase(active)}">
      <span class="w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center ${active ? 'bg-[#3B5BDB] border-[#3B5BDB] text-white' : 'bg-white border-slate-400'}">${active ? '<i class="fa-solid fa-check"></i>' : ''}</span>
      <span class="font-bold text-slate-500 shrink-0">${letter}.</span><span class="min-w-0 break-words ${active ? 'font-semibold' : ''}">${esc(label)}</span></button>`;
  if (q.type === 'PG') h = q.options.map((o, i) => radioBtn(v === LET[i], LET[i], o, `App.setAns('${q.id}','${LET[i]}')`)).join('');
  else if (q.type === 'BS') h = ['Benar', 'Salah'].map((o) => radioBtn(v === o, '', o, `App.setAns('${q.id}','${o}')`)).join('');
  else if (q.type === 'PGK') { const sel = v ? v.split(',') : []; h = `<p class="text-xs font-semibold text-indigo-700 mb-2"><i class="fa-regular fa-square-check mr-1.5"></i>Centang SEMUA jawaban yang benar (boleh lebih dari satu):</p>` + q.options.map((o, i) => checkBtn(sel.includes(LET[i]), LET[i], o, `App.togglePGK('${q.id}','${LET[i]}')`)).join(''); }
  else if (q.type === 'MJ') { const cur = v || {}; h = `<p class="text-xs text-slate-500 mb-2">Pilih pasangan yang tepat:</p>` + q.options.left.map((l) => `
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200"><span class="font-semibold text-sm text-slate-800">${esc(l)}</span>
      <select onchange="App.setMJ('${q.id}',${esc(JSON.stringify(l))},this.value)" class="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"><option value="">-- Pilih Pasangan --</option>
      ${q.options.right.map((r) => `<option value="${esc(r)}" ${cur[l] === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`).join(''); }
  else if (q.type === 'IS') h = `<input type="text" value="${esc(v || '')}" oninput="App.setText('${q.id}',this.value)" placeholder="Ketik jawaban singkat Anda..." class="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-[#3B5BDB] outline-none text-sm">`;
  else h = `<textarea rows="6" oninput="App.setText('${q.id}',this.value)" placeholder="Tulis jawaban uraian Anda secara lengkap..." class="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-[#3B5BDB] outline-none text-sm">${esc(v || '')}</textarea>`;
  box.innerHTML = h;
  $('runner-prev').disabled = R.idx === 0;
  const nx = $('runner-next');
  if (R.idx === R.questions.length - 1) { nx.innerHTML = 'Selesai <i class="fa-solid fa-flag-checkered ml-1"></i>'; nx.onclick = App.confirmSubmit; }
  else { nx.innerHTML = 'Selanjutnya <i class="fa-solid fa-chevron-right ml-1"></i>'; nx.onclick = () => App.runnerNav(1); }
  renderGrid();
}
function renderGrid() {
  $('runner-grid').innerHTML = R.questions.map((q, i) => {
    const cls = R.doubts[q.id] ? 'bg-amber-400 text-amber-950' : isAnswered(R.answers[q.id]) ? 'bg-[#3B5BDB] text-white' : 'bg-slate-100 text-slate-600';
    return `<button onclick="App.runnerGo(${i})" class="h-10 sm:h-9 rounded-lg text-xs font-bold ${cls} ${i === R.idx ? 'ring-2 ring-offset-1 ring-[#3B5BDB]' : ''}">${i + 1}</button>`;
  }).join('');
}
App.setAns = (qid, v) => { R.answers[qid] = v; queueSave(); renderQ(); };
App.setText = (qid, v) => { R.answers[qid] = v; queueSave(); renderGrid(); };
App.togglePGK = (qid, k) => {
  let a = R.answers[qid] ? R.answers[qid].split(',').filter(Boolean) : [];
  a = a.includes(k) ? a.filter((x) => x !== k) : [...a, k]; R.answers[qid] = a.sort().join(','); queueSave(); renderQ();
};
App.setMJ = (qid, left, right) => { R.answers[qid] = { ...(R.answers[qid] || {}), [left]: right }; queueSave(); renderGrid(); };
App.toggleDoubt = () => { const q = R.questions[R.idx]; R.doubts[q.id] = $('runner-doubt').checked; queueSave(); renderGrid(); };
App.runnerNav = (d) => { const t = R.idx + d; if (t >= 0 && t < R.questions.length) { R.idx = t; renderQ(); window.scrollTo({ top: 0 }); } };
App.runnerGo = (i) => { R.idx = i; renderQ(); window.scrollTo({ top: 0 }); };
