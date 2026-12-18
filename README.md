# Kas XII SIJA v2

Web kas kelas: iuran bulanan, kas mingguan (bisa dilibur/diaktifkan bendahara), konfirmasi QRIS, transaksi. Backend: Supabase. Build: Vite.

## Struktur
```
index.html            # kerangka HTML
src/css/style.css     # semua styling (responsif: HP, tablet, desktop)
src/js/supabase.js    # koneksi Supabase (baca dari .env)
src/js/lib.js         # data, format, hitung tagihan mingguan + libur
src/js/app.js         # tampilan & aksi
.env.example          # contoh variabel (salin jadi .env)
.github/workflows/    # auto-deploy ke GitHub Pages
```

## Jalankan lokal
1. Install Node.js 20+.
2. `cp .env.example .env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (Supabase > Settings > API).
3. `npm install` lalu `npm run dev`.

## Deploy ke GitHub Pages (key tidak masuk repo)
1. Push ke GitHub **pakai git** (`git add .` / `git push`). File `.env` otomatis diabaikan lewat `.gitignore`.
   Jangan upload lewat drag-and-drop di web GitHub: cara itu mengabaikan `.gitignore`, jadi `.env` bisa ikut terupload.
2. Repo > Settings > Secrets and variables > Actions > New repository secret. Buat: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEFAULT_PIN`.
3. Repo > Settings > Pages > Source: **GitHub Actions**.
4. Tiap push ke `main`, web otomatis ter-build dan ter-deploy.

## Catatan keamanan (penting)
- Anon key **tetap terlihat** di browser (tab Network / file JS hasil build). Itu normal: key ini memang dirancang publik. `.env` + Secrets hanya menjaga key **tidak ada di repo**.
- Pengaman sebenarnya adalah **Row Level Security (RLS)** di Supabase. Aktifkan RLS di tabel `kas_store`, jangan pernah pakai `service_role` key di frontend.
- PIN bendahara disimpan di data dan dicek di browser, jadi bukan pengaman kuat. Untuk yang benar-benar aman, pakai Supabase Auth.
- PIN default di repo sudah dihapus; ganti PIN lewat menu Pengaturan.

## Kas mingguan: libur & aktif
Tab **Mingguan** > kartu status. **Liburkan**: minggu ini tetap ditagih, mulai Senin depan tagihan tidak bertambah. **Aktifkan lagi**: minggu saat diaktifkan langsung ditagih lagi, lalu lanjut tiap minggu.
