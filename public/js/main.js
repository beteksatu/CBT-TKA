import { boot, recoverBlank } from './core.js';
import './staff.js';
import './staff2.js';
import './soal-import.js';
import './kartu.js';
import './student.js';

boot().catch((e) => {
  console.error(e);
  document.getElementById('view-boot').innerHTML = '<div class="text-center p-6"><div class="text-rose-300 font-semibold mb-2">Gagal memuat aplikasi</div><div class="text-xs text-indigo-200">Periksa file js/config.js dan koneksi Supabase.<br>' + String(e.message || e) + '</div></div>';
});

window.addEventListener('error', () => recoverBlank());
window.addEventListener('unhandledrejection', () => recoverBlank());
