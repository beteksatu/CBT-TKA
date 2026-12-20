// =====================================================================
// ADMIN & GURU (1/2): Dashboard, Siswa, Guru, Ruang, Mapel, Pengaturan
// =====================================================================
import {
  sb, S, App, $, esc, toast, openModal, closeModal, confirmBox, guard, must, api, parseCSV, download, toCSV,
  badge, kelasOptions, examState, examStats, participantsOf, studentStatus, attemptOf, reload, renderContent,
  INP, BTN, BTN2, BTN3, STATE_CLS, STU_CLS, scheduleText, fmtDT, bucketUrl, brandName, applyBranding, cacheBrand, compressImage,
} from './core.js';

const P = App.pages;
export const isAdmin = () => S.user.role === 'admin';
export const myKelas = () => S.user.kelas;
export const mapelName = (id) => S.subjects.find((m) => m.id === id)?.name || '-';
export const roomName = (id) => S.rooms.find((r) => r.id === id)?.name || '-';
export const visibleExams = () => S.exams.filter((e) => isAdmin() || e.kelas === myKelas());
const match = (...vals) => !S.search || vals.some((v) => String(v ?? '').toLowerCase().includes(S.search));
export const pageHead = (title, sub, actions = '') => `
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div><h1 class="text-2xl font-extrabold text-slate-900">${title}</h1>${sub ? `<p class="text-xs text-slate-500 mt-0.5">${sub}</p>` : ''}</div>
    <div class="flex flex-wrap items-center gap-2">${actions}</div>
  </div>`;
export const tableWrap = (inner) => `<div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"><div class="overflow-x-auto">${inner}</div></div>`;
const TH = 'px-5 py-3 font-semibold';
const THEAD = 'bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200';

function genPw(n = 8) {
  const cs = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return [...a].map((x) => cs[x % cs.length]).join('');
}
App.genPw = () => { const el = $('f-pw'); if (el) { el.value = genPw(); el.type = 'text'; } };

// ===================== DASHBOARD & LIVE TABLE =====================
export function liveTable(exams) {
  return tableWrap(`
    <table class="w-full text-left text-sm">
      <thead class="${THEAD}"><tr>
        <th class="${TH} w-12">No</th><th class="${TH}">Ujian</th><th class="${TH}">Ruangan</th><th class="${TH}">Jadwal</th>
        <th class="${TH} text-center">Login</th><th class="${TH} text-center">Mengerjakan</th><th class="${TH} text-center">Terkunci</th><th class="${TH} text-center">Selesai</th>
        <th class="${TH} w-40">Progress</th><th class="${TH}">Status</th><th class="${TH} text-right">Aksi</th></tr></thead>
      <tbody class="divide-y divide-slate-100">
      ${exams.map((e, i) => {
        const c = examStats(e), st = examState(e);
        return `<tr class="hover:bg-slate-50/80">
          <td class="px-5 py-3.5 text-slate-500">${i + 1}</td>
          <td class="px-5 py-3.5 font-semibold text-slate-900">${esc(e.title)} <span class="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">Kls ${e.kelas}</span></td>
          <td class="px-5 py-3.5 text-xs text-slate-600">${esc(e.room_id ? roomName(e.room_id) : '-')}</td>
          <td class="px-5 py-3.5 text-xs text-slate-600">${esc(scheduleText(e))}</td>
          <td class="px-5 py-3.5 text-center font-mono text-xs font-semibold text-blue-700">${c.Login}</td>
          <td class="px-5 py-3.5 text-center font-mono text-xs font-semibold text-amber-700">${c.Mengerjakan}</td>
          <td class="px-5 py-3.5 text-center">${c.Terkunci ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold animate-pulse">${c.Terkunci}</span>` : '<span class="text-slate-300 text-xs">0</span>'}</td>
          <td class="px-5 py-3.5 text-center font-mono text-xs font-semibold text-emerald-700">${c.Selesai}/${c.total}</td>
          <td class="px-5 py-3.5"><div class="flex items-center gap-2"><div class="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden"><div class="h-full bg-[#3B5BDB] rounded-full" style="width:${c.pct}%"></div></div><span class="text-xs font-bold text-[#3B5BDB] w-9 text-right">${c.pct}%</span></div></td>
          <td class="px-5 py-3.5">${badge(st, STATE_CLS[st])}</td>
          <td class="px-5 py-3.5 text-right"><button onclick="App.openMonitor('${e.id}')" class="px-3.5 py-1.5 rounded-lg bg-[#1E2547] hover:bg-[#3B5BDB] text-white text-xs font-semibold transition"><i class="fa-solid fa-eye mr-1"></i>Lihat</button></td>
        </tr>`;
      }).join('') || `<tr><td colspan="11" class="px-5 py-8 text-center text-slate-400">Tidak ada data ujian.</td></tr>`}
      </tbody></table>`);
}
export function lockBanner(exams) {
  const rows = exams.map((e) => [e, examStats(e).Terkunci]).filter(([, n]) => n > 0);
  if (!rows.length) return '';
  return `<div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900">
    <div class="font-bold text-sm"><i class="fa-solid fa-lock mr-1.5"></i>${rows.reduce((t, [, n]) => t + n, 0)} siswa terkunci karena pelanggaran — menunggu persetujuan guru</div>
    <div class="mt-2 flex flex-wrap gap-2">${rows.map(([e, n]) => `<button onclick="App.openMonitor('${e.id}')" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">${esc(e.title)} (${n}) — Tinjau</button>`).join('')}</div></div>`;
}
const statCard = (icon, color, label, value, note) => `
  <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
    <div class="flex items-center gap-3"><div class="w-11 h-11 rounded-xl ${color} flex items-center justify-center text-lg"><i class="fa-solid ${icon}"></i></div><span class="text-xs font-semibold text-slate-500">${label}</span></div>
    <div class="mt-4 text-3xl font-extrabold text-slate-900">${value}</div><div class="mt-2 text-xs font-semibold text-slate-500">${note}</div></div>`;

P.dashboard = () => {
  const adm = isAdmin(), k = myKelas();
  const siswa = adm ? S.siswa : S.siswa.filter((s) => s.kelas === k);
  const exams = visibleExams().filter((e) => match(e.title));
  const aktif = exams.filter((e) => examState(e) === 'Berlangsung');
  const online = siswa.filter((s) => s.last_seen && Date.now() - new Date(s.last_seen) < 90000).length;
  return `<div class="fade-in space-y-6">
    <div><h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">${adm ? 'Dashboard Admin' : `Dashboard Guru Kelas ${k}`}</h1>
    <p class="text-xs sm:text-sm text-slate-500 mt-1">${esc(S.settings.school_name || '')} • TA ${esc(S.settings.academic_year || '')} • Data diperbarui otomatis</p></div>
    ${lockBanner(exams)}
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
      ${statCard('fa-users', 'bg-blue-100 text-[#3B5BDB]', `Total Siswa ${adm ? '' : 'Kls ' + k}`, siswa.length, `<span class="text-emerald-600">${online} sedang online</span>`)}
      ${statCard('fa-chalkboard-user', 'bg-teal-100 text-teal-600', adm ? 'Total Guru' : 'Mata Pelajaran', adm ? S.guru.length : S.subjects.filter((s) => s.kelas === k).length, adm ? 'Kelas 1 – 6' : `Kelas ${k}`)}
      ${statCard(adm ? 'fa-door-open' : 'fa-database', 'bg-purple-100 text-purple-600', adm ? 'Total Ruang' : 'Bank Soal', adm ? S.rooms.length : S.questions.filter((q) => q.kelas === k).length, adm ? `${S.rooms.filter((r) => r.status === 'Tersedia').length} ruang tersedia` : '6 tipe soal')}
      ${statCard('fa-file-circle-check', 'bg-emerald-100 text-emerald-600', 'Ujian Berlangsung', aktif.length, '<span class="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1.5 animate-pulse"></span>Sekarang')}
    </div>
    <div class="space-y-3">
      <div class="flex items-center justify-between"><h2 class="text-base sm:text-lg font-bold text-slate-900">Monitoring Live Ujian</h2>
      <span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>Live</span></div>
      ${liveTable(exams)}
    </div></div>`;
};

// ===================== SISWA & GURU =====================
function usersPage(role) {
  const adm = isAdmin(), isS = role === 'siswa';
  const fk = S[`fk_${role}`] || '';
  const list = (isS ? S.siswa : S.guru)
    .filter((u) => (adm || u.kelas === myKelas()) && (!fk || u.kelas === Number(fk)))
    .filter((u) => match(u.name, u.username, u.nis, u.nip));
  const title = isS ? `Data Siswa ${adm ? '(Semua Kelas)' : `(Kelas ${myKelas()})`}` : 'Data Guru Kelas (1–6)';
  const csvT = isS ? 'nis,nama,username,password,kelas' : 'nip,nama,username,password,kelas';
  return `<div class="fade-in space-y-5">
    ${pageHead(title, isS ? 'Kelola akun peserta ujian. Anda dapat mengganti kata sandi login siswa kapan saja.' : 'Tetapkan guru kelas agar soal, mapel, dan siswa tersinkron otomatis.', `
      ${adm ? `<select onchange="App.setUserKelas('${role}',this.value)" class="${INP} !mt-0 !w-auto">${kelasOptions(fk, true)}</select>` : ''}
      <button onclick="App.downloadUserTemplate('${role}')" class="${BTN2}"><i class="fa-solid fa-download mr-1.5"></i>Template CSV</button>
      <label class="${BTN3}"><i class="fa-solid fa-file-import mr-1.5"></i>Impor CSV<input type="file" accept=".csv" class="hidden" onchange="App.importUsers('${role}',event)"></label>
      <button onclick="App.openUserModal('${role}')" class="${BTN}"><i class="fa-solid fa-plus mr-1.5"></i>Tambah ${isS ? 'Siswa' : 'Guru'}</button>`)}
    ${tableWrap(`<table class="w-full text-left text-sm"><thead class="${THEAD}"><tr>
      <th class="${TH}">${isS ? 'NIS' : 'NIP'}</th><th class="${TH}">Nama</th><th class="${TH}">Username</th><th class="${TH}">Kelas</th><th class="${TH} text-right">Aksi</th></tr></thead>
      <tbody class="divide-y divide-slate-100">${list.map((u) => `<tr class="hover:bg-slate-50">
        <td class="px-5 py-3 font-mono text-xs">${esc((isS ? u.nis : u.nip) || '-')}</td>
        <td class="px-5 py-3 font-semibold text-slate-900">${esc(u.name)}</td>
        <td class="px-5 py-3 font-mono text-xs text-slate-500">${esc(u.username)}</td>
        <td class="px-5 py-3">${badge('Kelas ' + u.kelas, isS ? 'bg-blue-50 text-blue-700' : 'bg-teal-50 text-teal-700')}</td>
        <td class="px-5 py-3 text-right whitespace-nowrap">
          <button title="Ganti kata sandi login" onclick="App.openPw('${u.id}')" class="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-xs font-semibold hover:bg-amber-100"><i class="fa-solid fa-key mr-1"></i>Sandi</button>
          <button title="Edit" onclick="App.openUserModal('${role}','${u.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs hover:bg-slate-200"><i class="fa-solid fa-pen"></i></button>
          <button title="Hapus" onclick="App.deleteUser('${u.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs hover:bg-rose-100"><i class="fa-solid fa-trash"></i></button>
        </td></tr>`).join('') || `<tr><td colspan="5" class="px-5 py-8 text-center text-slate-400">Belum ada data.</td></tr>`}</tbody></table>`)}
    <p class="text-xs text-slate-400">Total ${list.length} akun. Username dipakai untuk login (huruf/angka, tanpa spasi).</p></div>`;
}
P.siswa = () => usersPage('siswa');
P.guru = () => usersPage('guru');
App.setUserKelas = (role, v) => { S[`fk_${role}`] = v; renderContent(); };
const findUser = (id) => S.siswa.find((u) => u.id === id) || S.guru.find((u) => u.id === id);

App.downloadUserTemplate = (role) => download(`template_${role}.csv`,
  role === 'siswa' ? 'nis,nama,username,password,kelas\r\n20260199,Contoh Siswa,siswa.contoh,Rahasia123,1\r\n'
                   : 'nip,nama,username,password,kelas\r\n198901012020,Contoh Guru,guru.contoh,Rahasia123,1\r\n');

App.openUserModal = (role, id) => {
  const u = id ? findUser(id) : null, isS = role === 'siswa', adm = isAdmin();
  openModal(`${u ? 'Edit' : 'Tambah'} ${isS ? 'Siswa' : 'Guru'}`, `
    <form onsubmit="App.saveUser(event,'${role}','${id || ''}')" class="space-y-4">
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-xs font-semibold">${isS ? 'NIS' : 'NIP'}</label><input id="f-u-no" value="${esc(u ? (isS ? u.nis : u.nip) : '')}" class="${INP}"></div>
        <div><label class="text-xs font-semibold">Kelas</label><select id="f-u-kelas" ${adm ? '' : 'disabled'} class="${INP}">${kelasOptions(u ? u.kelas : (adm ? 1 : myKelas()))}</select></div>
      </div>
      <div><label class="text-xs font-semibold">Nama Lengkap</label><input id="f-u-name" required value="${esc(u?.name || '')}" class="${INP}"></div>
      <div><label class="text-xs font-semibold">Username (untuk login)</label><input id="f-u-user" required pattern="[A-Za-z0-9._-]{3,30}" value="${esc(u?.username || '')}" class="${INP} font-mono lowercase"></div>
      ${u ? '<p class="text-xs text-slate-500">Untuk mengganti kata sandi gunakan tombol <b>Sandi</b> pada daftar.</p>' : `
      <div><label class="text-xs font-semibold">Kata Sandi Awal</label>
        <div class="flex gap-2"><input id="f-pw" required minlength="6" value="${genPw()}" class="${INP} font-mono"><button type="button" onclick="App.genPw()" class="${BTN2} mt-1 shrink-0">Acak</button></div></div>`}
      <div class="flex justify-end"><button class="${BTN}">Simpan</button></div>
    </form>`);
};
App.saveUser = (e, role, id) => {
  e.preventDefault();
  const no = $('f-u-no').value.trim();
  const base = { name: $('f-u-name').value.trim(), username: $('f-u-user').value.trim().toLowerCase(), kelas: isAdmin() ? Number($('f-u-kelas').value) : myKelas() };
  guard(async () => {
    if (id) await api('update', { userId: id, patch: { ...base, [role === 'siswa' ? 'nis' : 'nip']: no } });
    else await api('create', { user: { ...base, role, password: $('f-pw').value, [role === 'siswa' ? 'nis' : 'nip']: no } });
    await reload('users'); closeModal(); renderContent();
  }, id ? 'Data diperbarui' : 'Akun berhasil dibuat');
};

// ---- Ganti kata sandi login (siswa / guru) ----
App.openPw = (id) => {
  const u = findUser(id); if (!u) return;
  openModal(`<i class="fa-solid fa-key"></i> Ganti Kata Sandi`, `
    <form onsubmit="App.savePw(event,'${id}')" class="space-y-4">
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"><div class="font-bold text-slate-900">${esc(u.name)}</div>
        <div class="text-xs text-slate-500">Username: <span class="font-mono">${esc(u.username)}</span> • ${u.role === 'siswa' ? 'Siswa' : 'Guru'} Kelas ${u.kelas}</div></div>
      <div><label class="text-xs font-semibold">Kata Sandi Baru (min. 6 karakter)</label>
        <div class="flex gap-2"><input id="f-pw" required minlength="6" value="${genPw()}" class="${INP} font-mono"><button type="button" onclick="App.genPw()" class="${BTN2} mt-1 shrink-0">Acak</button><button type="button" onclick="navigator.clipboard.writeText($('f-pw').value);App.toast('Disalin')" class="${BTN2} mt-1 shrink-0"><i class="fa-regular fa-copy"></i></button></div>
        <p class="text-[11px] text-slate-500 mt-1.5">Catat/salin kata sandi ini lalu berikan kepada pemilik akun. Sandi lama langsung tidak berlaku.</p></div>
      <div class="flex justify-end"><button class="${BTN}">Simpan Kata Sandi</button></div>
    </form>`);
};
App.toast = (m) => toast(m, 'success');
window.$ = $;
App.savePw = (e, id) => {
  e.preventDefault();
  guard(async () => { await api('reset_password', { userId: id, password: $('f-pw').value }); closeModal(); }, 'Kata sandi berhasil diganti');
};
App.deleteUser = (id) => {
  const u = findUser(id);
  confirmBox('Hapus Akun?', `Akun "${u?.name}" beserta riwayat ujiannya akan dihapus permanen.`, () =>
    guard(async () => { await api('delete', { userId: id }); await reload('users', 'attempts', 'roomStudents'); renderContent(); }, 'Akun dihapus'), true);
};

App.importUsers = (role, ev) => {
  const f = ev.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => guard(async () => {
    const rows = parseCSV(r.result).filter((x) => x.nama && x.username);
    if (!rows.length) throw new Error('Tidak ada baris valid. Pastikan kolom: nama, username (lihat template).');
    const users = rows.map((x) => ({
      role, name: x.nama, username: x.username, password: x.password || genPw(),
      kelas: isAdmin() ? Number(x.kelas) || 1 : myKelas(), nis: x.nis, nip: x.nip,
    }));
    const res = await api('bulk_create', { users });
    await reload('users');
    const failedSet = new Set(res.failed.map((x) => x.username));
    const okUsers = users.filter((u) => !failedSet.has(u.username));
    S._lastImport = okUsers;
    openModal('Hasil Impor CSV', `
      <p class="text-sm"><b class="text-emerald-700">${res.created}</b> akun berhasil dibuat, <b class="text-rose-600">${res.failed.length}</b> gagal.</p>
      ${res.failed.length ? `<div class="mt-3 max-h-48 overflow-y-auto text-xs border rounded-xl divide-y">${res.failed.map((x) => `<div class="px-3 py-2"><b>${esc(x.username)}</b> — ${esc(x.error)}</div>`).join('')}</div>` : ''}
      ${okUsers.length ? `<button onclick="App.downloadImported()" class="${BTN} mt-4"><i class="fa-solid fa-download mr-1.5"></i>Unduh daftar username & kata sandi</button>
      <p class="text-[11px] text-slate-500 mt-2">Simpan file ini — kata sandi tidak dapat dilihat lagi (hanya bisa direset).</p>` : ''}`);
    renderContent();
  })();
  ev.target.value = '';
  r.readAsText(f);
};
App.downloadImported = () => download('akun_baru.csv', toCSV([['username', 'password', 'nama', 'kelas'], ...(S._lastImport || []).map((u) => [u.username, u.password, u.name, u.kelas])]));

// ===================== RUANG UJIAN =====================
P.ruang = () => {
  const adm = isAdmin();
  const list = S.rooms.filter((r) => match(r.name));
  return `<div class="fade-in space-y-5">
    ${pageHead('Ruang Ujian', 'Klik kartu ruang untuk melihat & mengatur peserta ujian.', adm ? `<button onclick="App.openRoomForm()" class="${BTN}"><i class="fa-solid fa-plus mr-1.5"></i>Tambah Ruang</button>` : '')}
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
    ${list.map((r) => {
      const n = S.roomStudents.filter((x) => x.room_id === r.id).length;
      const ex = S.exams.filter((e) => e.room_id === r.id && (adm || e.kelas === myKelas()));
      return `<div onclick="App.openRoom('${r.id}')" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md hover:border-[#3B5BDB] cursor-pointer transition flex flex-col gap-3">
        <div class="flex justify-between items-start">
          <div class="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center"><i class="fa-solid fa-door-open"></i></div>
          ${badge(r.status, r.status === 'Tersedia' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}</div>
        <div class="font-bold text-slate-900">${esc(r.name)}</div>
        <div class="flex items-center justify-between text-xs text-slate-500"><span><i class="fa-solid fa-users mr-1"></i><b class="text-slate-800">${n}</b>/${r.capacity} peserta</span><span><i class="fa-solid fa-file-signature mr-1"></i>${ex.length} ujian</span></div>
        <div class="h-1.5 bg-slate-200 rounded-full overflow-hidden"><div class="h-full bg-purple-500" style="width:${Math.min(100, Math.round((n / r.capacity) * 100))}%"></div></div>
        <div class="text-[11px] font-semibold text-[#3B5BDB]">Lihat peserta <i class="fa-solid fa-arrow-right ml-1"></i></div></div>`;
    }).join('') || '<div class="col-span-full bg-white p-10 rounded-2xl border text-center text-slate-400 text-sm">Belum ada ruang.</div>'}
    </div></div>`;
};
App.openRoomForm = (id) => {
  const r = id ? S.rooms.find((x) => x.id === id) : null;
  openModal(r ? 'Edit Ruang' : 'Tambah Ruang Ujian', `
    <form onsubmit="App.saveRoom(event,'${id || ''}')" class="space-y-4">
      <div><label class="text-xs font-semibold">Nama Ruang</label><input id="f-r-name" required value="${esc(r?.name || '')}" placeholder="Ruang 05 — Lab 3" class="${INP}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-xs font-semibold">Kapasitas Kursi</label><input type="number" min="1" id="f-r-cap" value="${r?.capacity || 30}" required class="${INP}"></div>
        <div><label class="text-xs font-semibold">Status</label><select id="f-r-status" class="${INP}">${['Tersedia', 'Digunakan', 'Perbaikan'].map((s) => `<option ${r?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
      <div class="flex justify-end"><button class="${BTN}">Simpan</button></div></form>`);
};
App.saveRoom = (e, id) => {
  e.preventDefault();
  const row = { name: $('f-r-name').value.trim(), capacity: Number($('f-r-cap').value), status: $('f-r-status').value };
  guard(async () => {
    must(id ? await sb.from('rooms').update(row).eq('id', id) : await sb.from('rooms').insert(row));
    await reload('rooms'); closeModal(); renderContent();
  }, 'Ruang disimpan');
};
App.deleteRoom = (id) => confirmBox('Hapus Ruang?', 'Peserta di ruang ini akan dilepas. Ujian terkait tidak dihapus.', () =>
  guard(async () => { must(await sb.from('rooms').delete().eq('id', id)); await reload('rooms', 'roomStudents', 'exams'); closeModal(); renderContent(); }, 'Ruang dihapus'), true);

// ---- Detail ruang: daftar peserta ----
function roomFocusExam(roomId) {
  const ex = S.exams.filter((e) => e.room_id === roomId && (isAdmin() || e.kelas === myKelas()));
  return ex.find((e) => examState(e) === 'Berlangsung') || ex.find((e) => examState(e) === 'Terjadwal') || ex[0] || null;
}
function renderRoom(id) {
  const r = S.rooms.find((x) => x.id === id), adm = isAdmin();
  const ids = new Set(S.roomStudents.filter((x) => x.room_id === id).map((x) => x.student_id));
  const peserta = S.siswa.filter((s) => ids.has(s.id) && (adm || s.kelas === myKelas()));
  const exams = S.exams.filter((e) => e.room_id === id && (adm || e.kelas === myKelas()));
  const focus = roomFocusExam(id);
  const ak = S.roomAddKelas || '';
  const candidates = S.siswa.filter((s) => !ids.has(s.id) && (!ak || s.kelas === Number(ak)));
  return `<div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div><div class="font-bold text-slate-900">${esc(r.name)}</div><div class="text-xs text-slate-500">Kapasitas ${r.capacity} kursi • Terisi <b>${ids.size}</b> • ${badge(r.status, r.status === 'Tersedia' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}</div></div>
      ${adm ? `<div class="flex gap-2"><button onclick="App.openRoomForm('${id}')" class="${BTN2}"><i class="fa-solid fa-pen mr-1"></i>Edit</button><button onclick="App.deleteRoom('${id}')" class="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold"><i class="fa-solid fa-trash mr-1"></i>Hapus</button></div>` : ''}
    </div>
    <div><h4 class="text-sm font-bold text-slate-800 mb-2">Ujian di ruang ini (${exams.length})</h4>
      <div class="flex flex-wrap gap-2">${exams.map((e) => `<span class="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white">${esc(e.title)} • Kls ${e.kelas} • ${badge(examState(e), STATE_CLS[examState(e)])}<br><span class="text-[11px] text-slate-500">${esc(scheduleText(e))}</span></span>`).join('') || '<span class="text-xs text-slate-400">Belum ada ujian dijadwalkan di ruang ini.</span>'}</div></div>
    <div><div class="flex items-center justify-between mb-2"><h4 class="text-sm font-bold text-slate-800">Peserta Ujian (${peserta.length})</h4>
      ${focus ? `<span class="text-[11px] text-slate-500">Status untuk: <b>${esc(focus.title)}</b></span>` : ''}</div>
      <div class="border rounded-xl overflow-hidden"><div class="max-h-72 overflow-y-auto"><table class="w-full text-left text-sm">
        <thead class="${THEAD}"><tr><th class="px-4 py-2">No</th><th class="px-4 py-2">NIS</th><th class="px-4 py-2">Nama</th><th class="px-4 py-2">Kelas</th><th class="px-4 py-2">Status</th>${adm ? '<th class="px-4 py-2"></th>' : ''}</tr></thead>
        <tbody class="divide-y divide-slate-100">${peserta.map((s, i) => { const st = focus && focus.kelas === s.kelas ? studentStatus(focus, s) : null; return `<tr>
          <td class="px-4 py-2 text-slate-500">${i + 1}</td><td class="px-4 py-2 font-mono text-xs">${esc(s.nis || '-')}</td><td class="px-4 py-2 font-semibold">${esc(s.name)}</td>
          <td class="px-4 py-2 text-xs">Kelas ${s.kelas}</td><td class="px-4 py-2">${st ? badge(st, STU_CLS[st]) : '<span class="text-xs text-slate-400">-</span>'}</td>
          ${adm ? `<td class="px-4 py-2 text-right"><button onclick="App.roomRemove('${id}','${s.id}')" title="Keluarkan dari ruang" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-user-minus"></i></button></td>` : ''}</tr>`; }).join('') || `<tr><td colspan="6" class="px-4 py-6 text-center text-slate-400 text-xs">Belum ada peserta. ${adm ? 'Tambahkan siswa di bawah.' : ''} (Jika kosong, semua siswa kelas terkait boleh mengikuti ujian di ruang ini.)</td></tr>`}</tbody></table></div></div></div>
    ${adm ? `<div class="p-4 rounded-xl border border-dashed border-slate-300">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2"><h4 class="text-sm font-bold text-slate-800">Tambah Peserta</h4>
        <select onchange="App.roomAddKelas('${id}',this.value)" class="${INP} !mt-0 !w-auto !py-1.5">${kelasOptions(ak, true)}</select></div>
      <div class="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">${candidates.map((s) => `<label class="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer"><input type="checkbox" class="rm-add accent-[#3B5BDB]" value="${s.id}"><span class="font-semibold">${esc(s.name)}</span><span class="text-slate-400">Kls ${s.kelas}</span></label>`).join('') || '<span class="text-xs text-slate-400">Tidak ada siswa tersedia.</span>'}</div>
      <div class="flex gap-2 mt-3"><button onclick="App.roomAdd('${id}')" class="${BTN}">Tambahkan yang dipilih</button><button onclick="App.roomAddAll('${id}')" class="${BTN2}">Tambah semua yang tampil</button></div></div>` : ''}
  </div>`;
}
App.openRoom = (id) => { S.roomView = id; openModal(`<i class="fa-solid fa-door-open"></i> Peserta Ruang`, renderRoom(id), true); S.roomView = id; };
const refreshRoom = (id) => { $('modal-body').innerHTML = renderRoom(id); renderContent(); };
App.roomAddKelas = (id, v) => { S.roomAddKelas = v; refreshRoom(id); };
async function addStudents(roomId, studentIds) {
  const r = S.rooms.find((x) => x.id === roomId);
  const have = S.roomStudents.filter((x) => x.room_id === roomId).length;
  if (!studentIds.length) return toast('Pilih siswa terlebih dahulu', 'warning');
  if (have + studentIds.length > r.capacity) return toast(`Melebihi kapasitas ruang (${r.capacity}). Sisa kursi: ${r.capacity - have}`, 'error');
  await guard(async () => {
    must(await sb.from('room_students').insert(studentIds.map((s) => ({ room_id: roomId, student_id: s }))));
    await reload('roomStudents'); refreshRoom(roomId);
  }, `${studentIds.length} peserta ditambahkan`);
}
App.roomAdd = (id) => addStudents(id, [...document.querySelectorAll('.rm-add:checked')].map((c) => c.value));
App.roomAddAll = (id) => addStudents(id, [...document.querySelectorAll('.rm-add')].map((c) => c.value));
App.roomRemove = (id, sid) => guard(async () => {
  must(await sb.from('room_students').delete().eq('room_id', id).eq('student_id', sid));
  await reload('roomStudents'); refreshRoom(id);
}, 'Peserta dikeluarkan');

// ===================== MATA PELAJARAN =====================
P.mapel = () => {
  const adm = isAdmin();
  const list = S.subjects.filter((m) => (adm || m.kelas === myKelas()) && match(m.name));
  return `<div class="fade-in space-y-5">
    ${pageHead('Mata Pelajaran' + (adm ? '' : ` — Kelas ${myKelas()}`), 'Mapel dipakai untuk mengelompokkan soal dan ujian.', `<button onclick="App.openMapel()" class="${BTN}"><i class="fa-solid fa-plus mr-1.5"></i>Tambah Mapel</button>`)}
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">${list.map((m) => `
      <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0"><div class="w-10 h-10 rounded-xl bg-indigo-100 text-[#3B5BDB] flex items-center justify-center shrink-0"><i class="fa-solid fa-book"></i></div>
        <div class="min-w-0"><div class="font-bold text-slate-900 text-sm truncate">${esc(m.name)}</div><div class="text-xs text-slate-500">Kelas ${m.kelas}</div></div></div>
        <button onclick="App.deleteMapel('${m.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs"><i class="fa-solid fa-trash"></i></button></div>`).join('') || '<div class="col-span-full bg-white p-8 rounded-2xl border text-center text-slate-400 text-sm">Belum ada mata pelajaran.</div>'}</div></div>`;
};
App.openMapel = () => openModal('Tambah Mata Pelajaran', `
  <form onsubmit="App.saveMapel(event)" class="space-y-4">
    <div><label class="text-xs font-semibold">Nama Mata Pelajaran</label><input id="f-m-name" required class="${INP}" placeholder="Contoh: Seni Budaya"></div>
    ${isAdmin() ? `<div><label class="text-xs font-semibold">Kelas</label><select id="f-m-kelas" class="${INP}">${kelasOptions(1)}</select></div>` : ''}
    <div class="flex justify-end"><button class="${BTN}">Simpan</button></div></form>`);
App.saveMapel = (e) => {
  e.preventDefault();
  guard(async () => {
    must(await sb.from('subjects').insert({ name: $('f-m-name').value.trim(), kelas: isAdmin() ? Number($('f-m-kelas').value) : myKelas(), guru_id: S.user.id }));
    await reload('subjects'); closeModal(); renderContent();
  }, 'Mapel dibuat');
};
App.deleteMapel = (id) => confirmBox('Hapus Mapel?', 'Soal & ujian yang memakai mapel ini tidak ikut terhapus.', () =>
  guard(async () => { must(await sb.from('subjects').delete().eq('id', id)); await reload('subjects'); renderContent(); }, 'Mapel dihapus'), true);

// ===================== PENGATURAN (ADMIN) =====================
P.pengaturan = () => {
  const url = bucketUrl('school-assets', S.settings.logo_path);
  return `<div class="fade-in max-w-2xl space-y-5">
  <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
    <h1 class="text-xl font-extrabold text-slate-900">Pengaturan Sistem</h1>
    <div class="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
      <div class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Nama aplikasi (otomatis)</div>
      <div id="brand-preview" class="text-lg font-extrabold text-[#1E2547] mt-0.5 break-words">${esc(brandName())}</div></div>
    <div class="space-y-3 text-sm">
      <div><label class="text-xs font-semibold text-slate-600">Nama Sekolah / Instansi</label><input id="set-school" oninput="App.previewBrand(this.value)" value="${esc(S.settings.school_name)}" placeholder="Contoh: SD Negeri Betek I Krucil" class="${INP}"></div>
      <div><label class="text-xs font-semibold text-slate-600">Tahun Pelajaran</label><input id="set-year" value="${esc(S.settings.academic_year)}" class="${INP}"></div>
      <div><label class="text-xs font-semibold text-slate-600">Standar KKM (nilai 0–100)</label><input type="number" min="0" max="100" id="set-kkm" value="${S.settings.kkm}" class="${INP}"></div></div>
    <button onclick="App.saveSettings()" class="${BTN} !px-5 !py-2.5 !text-sm">Simpan Pengaturan</button></div>
  <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
    <h2 class="text-base font-extrabold text-slate-900">Logo Sekolah</h2>
    <p class="text-xs text-slate-500">Logo tampil di halaman login, header aplikasi, dan ikon tab browser. Gunakan gambar persegi (PNG transparan paling baik). Gambar otomatis dikecilkan.</p>
    <div class="flex flex-wrap items-center gap-4">
      <div class="w-24 h-24 rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden" id="logo-box">${url ? `<img src="${esc(url)}" class="w-full h-full object-contain">` : '<i class="fa-regular fa-image text-3xl text-slate-300"></i>'}</div>
      <div class="space-y-2"><input type="file" id="set-logo" accept="image/png,image/jpeg,image/webp" onchange="App.pickLogo(this)" class="text-xs">
        <div class="flex flex-wrap gap-2"><button onclick="App.saveLogo()" class="${BTN}">Unggah & Pakai Logo</button>${url ? `<button onclick="App.removeLogo()" class="px-4 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold">Hapus Logo</button>` : ''}</div></div></div></div></div>`;
};
App.previewBrand = (v) => {
  const n = v.trim(); $('brand-preview').textContent = !n || n === 'Nama Sekolah' ? 'CBT TKA' : `CBT ${n}`;
};
App.pickLogo = (input) => {
  const f = input.files[0]; if (!f) return;
  $('logo-box').innerHTML = `<img src="${URL.createObjectURL(f)}" class="w-full h-full object-contain">`;
};
App.saveSettings = () => guard(async () => {
  const row = { school_name: $('set-school').value.trim(), academic_year: $('set-year').value.trim(), kkm: Number($('set-kkm').value) };
  must(await sb.from('settings').update(row).eq('id', 1)); Object.assign(S.settings, row);
  applyBranding(); cacheBrand(); renderContent();
}, 'Pengaturan disimpan — nama aplikasi diperbarui');
const removeLogoFile = (path) => { if (path) sb.storage.from('school-assets').remove([path]).then(() => {}, () => {}); };
App.saveLogo = () => guard(async () => {
  const f = $('set-logo').files[0]; if (!f) throw new Error('Pilih file logo terlebih dahulu');
  const blob = await compressImage(f, 512, 0.92, 'image/png');
  const path = `logo-${Date.now()}.png`;
  const { error } = await sb.storage.from('school-assets').upload(path, blob, { contentType: 'image/png', cacheControl: '31536000' });
  if (error) throw new Error('Gagal mengunggah logo: ' + error.message + ' (pastikan update_v3.sql sudah dijalankan)');
  const old = S.settings.logo_path;
  const { error: e2 } = await sb.from('settings').update({ logo_path: path }).eq('id', 1);
  if (e2) { removeLogoFile(path); throw new Error(e2.message + ' (pastikan update_v3.sql sudah dijalankan)'); }
  S.settings.logo_path = path; removeLogoFile(old); applyBranding(); cacheBrand(); renderContent();
}, 'Logo sekolah diperbarui');
App.removeLogo = () => confirmBox('Hapus Logo?', 'Logo sekolah akan dihapus dan diganti ikon bawaan.', () => guard(async () => {
  const old = S.settings.logo_path;
  must(await sb.from('settings').update({ logo_path: null }).eq('id', 1));
  S.settings.logo_path = null; removeLogoFile(old); applyBranding(); cacheBrand(); renderContent();
}, 'Logo dihapus'), true);
