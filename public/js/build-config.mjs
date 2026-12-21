// Membuat public/js/config.js dari environment variable (dijalankan saat build di Vercel)
import { writeFileSync, mkdirSync } from 'node:fs';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const domain = (process.env.EMAIL_DOMAIN || 'cbt-tka.id').trim();

if (!url || !anon) {
  console.error('❌ SUPABASE_URL dan SUPABASE_ANON_KEY wajib diisi (Vercel > Settings > Environment Variables, atau file .env).');
  process.exit(1);
}
mkdirSync('public/js', { recursive: true });
writeFileSync(
  'public/js/config.js',
  `// File ini dibuat otomatis oleh scripts/build-config.mjs — jangan diedit / di-commit\n` +
  `export const CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, EMAIL_DOMAIN: domain }, null, 2)};\n`
);
console.log('✅ public/js/config.js dibuat');
