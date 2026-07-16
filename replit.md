# Jadwal Ganti Oli

Aplikasi PWA + Android untuk melacak jadwal servis kendaraan: odometer otomatis via GPS, pengingat servis, dan riwayat perawatan lengkap.

## Run & Operate

- `pnpm --filter @workspace/jadwal-ganti-oli run dev` — jalankan app web (port dari env PORT)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 18 + Vite + Tailwind CSS v4
- State: localStorage (tidak ada backend)
- Charts: Recharts
- Forms: react-hook-form + zod
- Routing: wouter
- Dark mode: next-themes
- Animasi: framer-motion
- Icons: lucide-react
- PWA: manifest.json + meta tags
- Android: Capacitor (lihat `android-build.md`)

## Where things live

- `artifacts/jadwal-ganti-oli/` — app utama
- `artifacts/jadwal-ganti-oli/src/lib/storage.ts` — semua CRUD localStorage
- `artifacts/jadwal-ganti-oli/src/lib/gps.ts` — GPS tracking logic
- `artifacts/jadwal-ganti-oli/src/lib/notifications.ts` — Web Notification API
- `artifacts/jadwal-ganti-oli/src/lib/constants.tsx` — label + ikon service types
- `artifacts/jadwal-ganti-oli/src/pages/` — semua halaman
- `artifacts/jadwal-ganti-oli/src/hooks/` — React hooks (useVehicles, useGPS, dll)
- `artifacts/jadwal-ganti-oli/public/manifest.json` — PWA manifest
- `artifacts/jadwal-ganti-oli/capacitor.config.ts` — Capacitor Android config
- `artifacts/jadwal-ganti-oli/android-build.md` — panduan build APK

## Architecture decisions

- **Zero backend**: Semua data di localStorage, tidak perlu server atau database.
- **constants.ts → constants.tsx**: File ini berisi JSX jadi harus pakai ekstensi `.tsx`.
- **Mobile-first**: max-width 480px, bottom nav bar 5 tab, mirip native app.
- **Dark mode default**: next-themes dengan preferensi sistem, default dark.
- **Seed data otomatis**: Saat pertama kali dibuka, app membuat 1 kendaraan contoh supaya tidak kosong.

## Product

- Input kendaraan: nama, merek, tipe, tahun, nopol, odometer
- 8 jadwal servis default (oli mesin, gardan, transmisi, filter, busi, kampas rem, CVT) + custom
- GPS odometer otomatis via browser Geolocation API + input manual
- Notifikasi servis berdasarkan km dan tanggal
- Dashboard: odometer, km hari ini, grafik 7 hari, alert urgensi
- Riwayat servis: edit, hapus, export/import JSON
- Dark mode + responsive + PWA installable
- Capacitor-ready untuk build APK Android

## User preferences

- Bahasa Indonesia untuk semua teks UI
- Dark mode sebagai default

## Gotchas

- File yang berisi JSX harus `.tsx`, bukan `.ts` (sudah terjadi pada constants)
- Kapasitor memerlukan `pnpm run build` dulu sebelum `npx cap sync`
- Background GPS di Android memerlukan izin "Allow all the time" (Android 10+)
- Tidak ada API server yang digunakan — jangan tambahkan import dari `@workspace/api-client-react`

## Pointers

- See `android-build.md` untuk panduan lengkap build APK
- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
