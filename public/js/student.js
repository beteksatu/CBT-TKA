// =====================================================================
// SISWA: Beranda ujian, token, pengerjaan (autosave server), riwayat hasil
// =====================================================================
import {
  sb, S, App, $, esc, toast, openModal, closeModal, confirmBox, guard, must, badge, examState, scheduleText, fmtDT,
  reload, renderContent, show, hide, isAnswered, QTYPES, STATE_CLS, INP, BTN,
} from './core.js';

const P = App.pages;
const LET = ['A', 'B', 'C', 'D'];
const mapelName = (id) => S.subjects.find((m) => m.id === id)?.name || '';
const myAttempt = (examId) => S.attempts.find((a) => a.exam_id === examId && a.student_id === S.user.id);

// ---------- Beranda ----------
P.student_home = () => {
  const list = S.exams.filter((e) => e.status === 'Aktif' && !myAttempt(e.id)?.finished_at);
  const done = S.exams.filter((e) => myAttempt(e.id)?.status === 'selesai');
  return `<div class="fade-in space-y-6">
    <div><h1 class="text-2xl font-extrabold text-slate-900">Beranda Ujian — Kelas ${S.user.kelas}</h1>
    <p class="text-xs text-slate-500">Ujian aktif dari guru kelas Anda. Tombol mulai aktif saat jadwal ujian tiba.</p></div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${list.map((e) => {
      const st = examState(e), a = myAttempt(e.id);
      let btn;
      if (a?.status === 'mengerjakan' && st !== 'Selesai') btn = `<button onclick="App.beginExam('${e.id}')" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow">Lanjutkan Ujian <i class="fa-solid fa-arrow-right ml-1.5"></i></button>`;
      else if (st === 'Berlangsung') btn = `<button onclick="App.askToken('${e.id}')" class="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#3B5BDB] to-[#4C6EF5] text-white text-sm font-semibold shadow hover:opacity-95">Mulai Kerjakan Ujian <i class="fa-solid fa-arrow-right ml-1.5"></i></button>`;
      else if (st === 'Terjadwal') btn = `<button disabled class="w-full py-2.5 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"><i class="fa-regular fa-clock mr-1.5"></i>Dimulai ${fmtDT(e.start_at)}</button>`;
      else btn = `<button disabled class="w-full py-2.5 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed">Waktu ujian telah berakhir</button>`;
      return `<div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4"><div>
        ${badge(st, STATE_CLS[st])}<h3 class="text-lg font-bold text-slate-900 mt-2">${esc(e.title)}</h3>
        <p class="text-xs text-slate-500">${esc(mapelName(e.mapel_id))}</p>
        <p class="text-xs text-slate-600 mt-2"><i class="fa-regular fa-calendar mr-1 text-[#3B5BDB]"></i>${esc(scheduleText(e))}</p>
        <p class="text-xs text-slate-600 mt-1"><i class="fa-regular fa-clock mr-1 text-[#3B5BDB]"></i>${e.duration} menit • <i class="fa-solid fa-list-check mx-1 text-[#3B5BDB]"></i>${e.question_ids.length} soal</p></div>${btn}</div>`;
    }).join('') || '<div class="col-span-full bg-white p-10 rounded-2xl border text-center text-slate-400">Tidak ada ujian aktif untuk kelas Anda saat ini.</div>'}</div>
    ${done.length ? `<p class="text-xs text-slate-500">${done.length} ujian sudah Anda selesaikan — lihat di menu <b>Riwayat Hasil</b>.</p>` : ''}</div>`;
};

P.student_history = () => {
  const rows = S.attempts.filter((a) => a.student_id === S.user.id && a.status === 'selesai').sort((x, y) => new Date(y.finished_at) - new Date(x.finished_at));
  return `<div class="fade-in space-y-4"><h1 class="text-2xl font-extrabold text-slate-900">Riwayat Hasil Ujian</h1>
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
    <input id="f-token" required autocomplete="off" placeholder="TOKEN" class="${INP} text-center font-mono text-lg tracking-widest uppercase">
    <div class="flex justify-end"><button class="${BTN}">Mulai Ujian</button></div></form>`);
  setTimeout(() => $('f-token')?.focus(), 50);
};
App.submitToken = (ev, examId) => { ev.preventDefault(); const t = $('f-token').value; closeModal(); App.beginExam(examId, t); };

// ---------- Runner ----------
let R = null;
App.runnerActive = () => !!R;

App.beginExam = (examId, token = '') => guard(async () => {
  const { data, error } = await sb.rpc('start_attempt', { p_exam: examId, p_token: token });
  if (error) throw new Error(error.message);
  if (data.expired) { await reload('attempts'); renderContent(); throw new Error('Waktu ujian telah habis. Jawaban Anda otomatis dikumpulkan.'); }
  const exam = S.exams.find((e) => e.id === examId);
  const qrows = must(await sb.from('questions').select('*').in('id', data.question_ids));
  const questions = data.question_ids.map((id) => qrows.find((q) => q.id === id)).filter(Boolean);
  if (!questions.length) throw new Error('Soal tidak dapat dimuat. Hubungi pengawas.');
  R = { exam, questions, idx: 0, answers: data.answers || {}, doubts: data.doubts || {}, endAt: Date.now() + data.remaining * 1000, violations: 0, timer: null, hb: null, saveT: null, busy: false };
  hide('view-app'); show('view-exam-runner');
  $('runner-title').textContent = exam.title; $('runner-subtitle').textContent = `${S.user.name} • Kelas ${S.user.kelas}`;
  renderQ();
  R.timer = setInterval(tick, 1000); tick();
  R.hb = setInterval(() => sb.rpc('heartbeat', { p_exam: exam.id }).then(() => {}, () => {}), 20000);
  window.addEventListener('beforeunload', warnLeave); document.addEventListener('visibilitychange', onVis);
  sb.rpc('heartbeat', { p_exam: exam.id }).then(() => {}, () => {});
});
const warnLeave = (e) => { if (R) { e.preventDefault(); e.returnValue = ''; } };
function onVis() {
  if (!R || !document.hidden) return;
  R.violations++; queueSave(300);
  toast(`Peringatan: Anda meninggalkan halaman ujian (${R.violations}×). Aktivitas ini tercatat.`, 'warning');
}
function tick() {
  const left = Math.max(0, Math.round((R.endAt - Date.now()) / 1000));
  $('runner-timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('runner-timer').parentElement.classList.toggle('!bg-rose-600/40', left <= 60);
  if (left <= 0) finish(true);
}
function queueSave(ms = 1200) { clearTimeout(R.saveT); $('runner-save').textContent = 'Menyimpan…'; R.saveT = setTimeout(saveNow, ms); }
async function saveNow() {
  if (!R || R.busy) return;
  const { data, error } = await sb.rpc('save_answers', { p_exam: R.exam.id, p_answers: R.answers, p_doubts: R.doubts, p_violations: R.violations });
  if (!R) return;
  if (error) { $('runner-save').textContent = '⚠ Gagal menyimpan — periksa koneksi'; return; }
  if (data === -1) return finish(true, true);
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
  try {
    if (!alreadyGraded) must(await sb.rpc('submit_attempt', { p_exam: R.exam.id, p_answers: R.answers, p_doubts: R.doubts, p_violations: R.violations }));
  } catch (e) { R.busy = false; R.timer = setInterval(tick, 1000); toast('Gagal mengumpulkan: ' + (e.message || e) + '. Coba lagi.', 'error'); return; }
  window.removeEventListener('beforeunload', warnLeave); document.removeEventListener('visibilitychange', onVis);
  R = null;
  await reload('attempts');
  hide('view-exam-runner'); show('view-app'); App.go('student_history');
  toast(timeUp ? 'Waktu habis — jawaban otomatis dikumpulkan.' : 'Ujian berhasil dikumpulkan!', timeUp ? 'warning' : 'success');
}

// ---------- Tampilan soal ----------
function renderQ() {
  const q = R.questions[R.idx], v = R.answers[q.id];
  $('runner-q-num').textContent = `Soal ${R.idx + 1}/${R.questions.length}`;
  $('runner-q-type').textContent = QTYPES[q.type]?.label || q.type;
  $('runner-q-weight').textContent = `Bobot: ${q.weight} poin`;
  $('runner-q-text').textContent = q.text;
  $('runner-doubt').checked = !!R.doubts[q.id];
  const box = $('runner-q-input'); let h = '';
  const optBtn = (active, key, label, onclick, multi) => `<button onclick="${onclick}" class="w-full text-left p-4 rounded-xl border-2 transition flex items-center gap-3 ${active ? 'border-[#3B5BDB] bg-indigo-50 font-semibold text-[#1E2547]' : 'border-slate-200 hover:border-indigo-300 bg-white'}">
      <span class="w-7 h-7 shrink-0 ${multi ? 'rounded-md' : 'rounded-lg'} flex items-center justify-center text-xs font-bold ${active ? 'bg-[#3B5BDB] text-white' : 'bg-slate-100 text-slate-600'}">${multi && active ? '<i class="fa-solid fa-check"></i>' : esc(key[0])}</span><span>${esc(label)}</span></button>`;
  if (q.type === 'PG') h = q.options.map((o, i) => optBtn(v === LET[i], LET[i], o, `App.setAns('${q.id}','${LET[i]}')`)).join('');
  else if (q.type === 'BS') h = ['Benar', 'Salah'].map((o) => optBtn(v === o, o, o, `App.setAns('${q.id}','${o}')`)).join('');
  else if (q.type === 'PGK') { const sel = v ? v.split(',') : []; h = `<p class="text-xs text-slate-500 mb-2">Pilih satu atau lebih jawaban yang benar:</p>` + q.options.map((o, i) => optBtn(sel.includes(LET[i]), LET[i], `${LET[i]}. ${o}`, `App.togglePGK('${q.id}','${LET[i]}')`, true)).join(''); }
  else if (q.type === 'MJ') { const cur = v || {}; h = `<p class="text-xs text-slate-500 mb-2">Pilih pasangan yang tepat:</p>` + q.options.left.map((l) => `
      <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200"><span class="font-semibold text-sm text-slate-800">${esc(l)}</span>
      <select onchange="App.setMJ('${q.id}',${esc(JSON.stringify(l)).replace(/'/g, '&#39;')},this.value)" class="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"><option value="">-- Pilih Pasangan --</option>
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
    return `<button onclick="App.runnerGo(${i})" class="h-9 rounded-lg text-xs font-bold ${cls} ${i === R.idx ? 'ring-2 ring-offset-1 ring-[#3B5BDB]' : ''}">${i + 1}</button>`;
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
App.runnerNav = (d) => { const t = R.idx + d; if (t >= 0 && t < R.questions.length) { R.idx = t; renderQ(); } };
App.runnerGo = (i) => { R.idx = i; renderQ(); };
