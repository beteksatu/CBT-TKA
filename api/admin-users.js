// Vercel Serverless Function — manajemen akun (butuh SERVICE ROLE KEY, hanya di server)
// POST /api/admin-users  { action: 'create' | 'bulk_create' | 'reset_password' | 'update' | 'delete', ... }
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const DOMAIN = (process.env.EMAIL_DOMAIN || 'cbt-tka.id').trim();
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const emailOf = (username) => `${String(username).trim().toLowerCase()}@${DOMAIN}`;
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/i;

function genPassword(n = 8) {
  const cs = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let o = ''; for (let i = 0; i < n; i++) o += cs[randomInt(cs.length)];
  return o;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Aturan hak akses: admin bebas; guru hanya boleh mengelola SISWA di kelasnya sendiri
function assertCanManage(me, target) {
  if (me.role === 'admin') return;
  if (me.role === 'guru' && target.role === 'siswa' && Number(target.kelas) === Number(me.kelas)) return;
  throw new HttpError(403, 'Anda tidak berhak mengelola akun ini');
}

function validate(u) {
  if (!['admin', 'guru', 'siswa'].includes(u.role)) throw new HttpError(400, 'Peran tidak valid');
  if (!u.name || !String(u.name).trim()) throw new HttpError(400, 'Nama wajib diisi');
  if (!USERNAME_RE.test(u.username || '')) throw new HttpError(400, 'Username 3–30 karakter (huruf, angka, titik, strip, garis bawah)');
  if (!u.password || String(u.password).length < 6) throw new HttpError(400, 'Kata sandi minimal 6 karakter');
  if (u.role !== 'admin') {
    const k = Number(u.kelas);
    if (!(k >= 1 && k <= 6)) throw new HttpError(400, 'Kelas harus 1–6');
  }
}

async function createOne(me, u) {
  validate(u);
  assertCanManage(me, u);
  const { data, error } = await admin.auth.admin.createUser({
    email: emailOf(u.username), password: String(u.password), email_confirm: true,
  });
  if (error) {
    const dup = /already|registered|exists/i.test(error.message);
    throw new HttpError(dup ? 409 : 400, dup ? `Username "${u.username}" sudah dipakai` : error.message);
  }
  const { error: pErr } = await admin.from('profiles').insert({
    id: data.user.id,
    username: String(u.username).trim().toLowerCase(),
    name: String(u.name).trim(),
    role: u.role,
    kelas: u.role === 'admin' ? null : Number(u.kelas),
    nis: u.role === 'siswa' ? (u.nis || null) : null,
    nip: u.role === 'guru' ? (u.nip || null) : null,
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id); // rollback
    throw new HttpError(400, pErr.message.includes('profiles_username_uq') ? `Username "${u.username}" sudah dipakai` : pErr.message);
  }
  return data.user.id;
}

async function getTarget(id) {
  const { data, error } = await admin.from('profiles').select('*').eq('id', id).single();
  if (error || !data) throw new HttpError(404, 'Akun tidak ditemukan');
  return data;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new HttpError(500, 'Environment variable SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diatur');
    }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'Belum login');
    const { data: auth, error: aErr } = await admin.auth.getUser(token);
    if (aErr || !auth?.user) throw new HttpError(401, 'Sesi tidak valid, silakan login ulang');
    const { data: me } = await admin.from('profiles').select('id, role, kelas').eq('id', auth.user.id).single();
    if (!me || !['admin', 'guru'].includes(me.role)) throw new HttpError(403, 'Akses ditolak');

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { action } = body;

    if (action === 'create') {
      const id = await createOne(me, body.user || {});
      return res.status(200).json({ ok: true, id });
    }

    if (action === 'bulk_create') {
      const users = Array.isArray(body.users) ? body.users.slice(0, 300) : [];
      let created = 0; const failed = [];
      for (const u of users) {
        try { await createOne(me, u); created++; }
        catch (e) { failed.push({ username: u.username || '(kosong)', error: e.message }); }
      }
      return res.status(200).json({ ok: true, created, failed });
    }

    if (action === 'reset_password') {
      const target = await getTarget(body.userId);
      assertCanManage(me, target);
      if (!body.password || String(body.password).length < 6) throw new HttpError(400, 'Kata sandi minimal 6 karakter');
      const { error } = await admin.auth.admin.updateUserById(target.id, { password: String(body.password) });
      if (error) throw new HttpError(400, error.message);
      return res.status(200).json({ ok: true });
    }

    // Buat kata sandi acak baru untuk banyak siswa sekaligus (untuk kartu peserta)
    if (action === 'bulk_reset') {
      const ids = Array.isArray(body.userIds) ? body.userIds.slice(0, 60) : [];
      const { data: targets } = await admin.from('profiles').select('id, role, kelas, username').in('id', ids);
      const queue = [...(targets || [])], results = [], failed = [];
      const worker = async () => {
        while (queue.length) {
          const t = queue.shift();
          try {
            if (t.role !== 'siswa') throw new Error('Hanya akun siswa');
            assertCanManage(me, t);
            const pw = genPassword();
            const { error } = await admin.auth.admin.updateUserById(t.id, { password: pw });
            if (error) throw new Error(error.message);
            results.push({ userId: t.id, username: t.username, password: pw });
          } catch (e) { failed.push({ userId: t.id, username: t.username, error: e.message }); }
        }
      };
      await Promise.all(Array.from({ length: 5 }, worker));
      return res.status(200).json({ ok: true, results, failed });
    }

    if (action === 'update') {
      const target = await getTarget(body.userId);
      assertCanManage(me, target);
      const p = body.patch || {};
      const patch = {};
      if (p.name !== undefined) patch.name = String(p.name).trim();
      if (p.nis !== undefined && target.role === 'siswa') patch.nis = p.nis || null;
      if (p.nip !== undefined && target.role === 'guru') patch.nip = p.nip || null;
      if (p.kelas !== undefined && me.role === 'admin' && target.role !== 'admin') patch.kelas = Number(p.kelas);
      if (p.username !== undefined && p.username.toLowerCase() !== target.username) {
        if (!USERNAME_RE.test(p.username)) throw new HttpError(400, 'Format username tidak valid');
        const { error } = await admin.auth.admin.updateUserById(target.id, { email: emailOf(p.username), email_confirm: true });
        if (error) throw new HttpError(400, error.message);
        patch.username = p.username.trim().toLowerCase();
      }
      if (Object.keys(patch).length) {
        const { error } = await admin.from('profiles').update(patch).eq('id', target.id);
        if (error) throw new HttpError(400, error.message);
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'delete') {
      const target = await getTarget(body.userId);
      if (target.id === me.id) throw new HttpError(400, 'Tidak dapat menghapus akun sendiri');
      assertCanManage(me, target);
      const { error } = await admin.auth.admin.deleteUser(target.id); // profil ikut terhapus (cascade)
      if (error) throw new HttpError(400, error.message);
      return res.status(200).json({ ok: true });
    }

    throw new HttpError(400, 'Aksi tidak dikenal');
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message || 'Terjadi kesalahan server' });
  }
}
