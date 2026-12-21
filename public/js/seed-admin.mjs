// Membuat akun ADMIN pertama. Jalankan: npm run seed:admin
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
const DOMAIN = (process.env.EMAIL_DOMAIN || 'cbt-tka.id').trim();
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !ADMIN_USERNAME || !ADMIN_PASSWORD) {
  console.error('❌ Isi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_USERNAME, ADMIN_PASSWORD di file .env');
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 8) { console.error('❌ ADMIN_PASSWORD minimal 8 karakter'); process.exit(1); }

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const username = ADMIN_USERNAME.trim().toLowerCase();

const { data, error } = await sb.auth.admin.createUser({
  email: `${username}@${DOMAIN}`, password: ADMIN_PASSWORD, email_confirm: true,
});
if (error) { console.error('❌ Gagal membuat user auth:', error.message); process.exit(1); }

const { error: pErr } = await sb.from('profiles').insert({
  id: data.user.id, username, name: ADMIN_NAME || 'Administrator', role: 'admin',
});
if (pErr) {
  await sb.auth.admin.deleteUser(data.user.id);
  console.error('❌ Gagal membuat profil (sudah menjalankan schema.sql?):', pErr.message);
  process.exit(1);
}
console.log(`✅ Admin dibuat. Login dengan username "${username}".`);
