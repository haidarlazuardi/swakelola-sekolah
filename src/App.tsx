import { Link, Route, Routes } from 'react-router-dom'
import { AuthGate } from './auth/AuthGate'
import { HalamanMasuk } from './auth/HalamanMasuk'
import { AppShell } from './layout/AppShell'
import { Beranda } from './modules/kendali/Beranda'
import { DaftarProyek } from './modules/proyek/DaftarProyek'
import { lazy, Suspense } from 'react'
import { HalamanProyekBaru } from './modules/proyek/HalamanProyek'
import { HalamanMenuProyek } from './modules/proyek/HalamanMenuProyek'
import { HalamanInfoProyek } from './modules/proyek/HalamanInfoProyek'
import { HalamanPbj } from './modules/pbj/HalamanPbj'
import { HalamanLogistik } from './modules/logistik/HalamanLogistik'
import { HalamanBackup } from './modules/cco/HalamanBackup'
import { HalamanBackupRencana } from './modules/cco/HalamanBackupRencana'
import { HalamanKerusakan } from './modules/perencanaan/HalamanKerusakan'

const HalamanPetaFoto = lazy(() => import('./modules/pengawasan/HalamanPetaFoto'))
import { HalamanGantiSandi } from './modules/akun/HalamanGantiSandi'
import { HalamanAnggota } from './modules/tim/HalamanAnggota'
import { HalamanTim } from './modules/tim/StrukturTim'
import { HalamanPustaka } from './modules/ahsp-rab/HalamanPustaka'
import { HalamanRab } from './modules/ahsp-rab/HalamanRab'
import { HalamanGaleri } from './modules/pengawasan/HalamanGaleri'
import { HalamanKebutuhan } from './modules/ahsp-rab/HalamanKebutuhan'
import { HalamanHarian } from './modules/pengawasan/HalamanHarian'
import { HalamanJadwal } from './modules/pengawasan/HalamanJadwal'
import { HalamanIsiMingguan } from './modules/pengawasan/HalamanIsiMingguan'
import { HalamanMc0 } from './modules/pengawasan/HalamanMc0'
import { HalamanLaporan } from './modules/pengawasan/HalamanLaporan'
import { HalamanDokumenProyek } from './modules/dokumen-proyek/HalamanDokumenProyek'
import { HalamanRiwayat } from './modules/riwayat/HalamanRiwayat'
import { RUTE_DOKUMEN } from './modules/dokumen/rute-cetak'
import { RuteDokumen } from './modules/dokumen/AturDokumen'
import { HalamanBundel } from './modules/dokumen/HalamanBundel'
import { HalamanKeuangan } from './modules/keuangan/HalamanKeuangan'
import { JALUR_GMAIL } from './lib/supabase'
import { HalamanUangTl } from './modules/uang-tl/HalamanUangTl'
import { KembaliGmail } from './modules/uang-tl/KembaliGmail'
import { HalamanCco } from './modules/cco/HalamanCco'
import { HalamanCetakKeuanganHub } from './modules/dokumen/CetakKeuangan'

function BelumAda({ judul }: { judul: string }) {
  return (
    <div className="card space-y-2">
      <h1 className="text-lg font-semibold">{judul}</h1>
      <p className="text-sm">Alamatnya mungkin salah ketik atau halamannya sudah dipindah.</p>
      <Link to="/proyek" className="btn">Ke daftar proyek</Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/masuk" element={<HalamanMasuk />} />
      <Route
        path="*"
        element={
          <AuthGate>
            <AppShell>
              <Routes>
                <Route path="/" element={<Beranda />} />
                <Route path="/proyek" element={<DaftarProyek />} />
                <Route path="/proyek/baru" element={<HalamanProyekBaru />} />
                <Route path="/proyek/:id" element={<HalamanMenuProyek />} />
                <Route path="/proyek/:id/info" element={<HalamanInfoProyek />} />
                <Route path="/proyek/:id/pbj" element={<HalamanPbj />} />
                <Route path="/proyek/:id/logistik" element={<HalamanLogistik />} />
                <Route path="/proyek/:id/backup" element={<HalamanBackup />} />
                <Route path="/proyek/:id/rab/backup" element={<HalamanBackupRencana />} />
                <Route path="/proyek/:id/pbj/:pbjId" element={<HalamanPbj />} />
                <Route path="/proyek/:id/kerusakan" element={<HalamanKerusakan />} />
                <Route path="/ganti-sandi" element={<HalamanGantiSandi />} />
                <Route path="/keuangan" element={<HalamanUangTl />} />
                <Route path={JALUR_GMAIL} element={<KembaliGmail />} />
                <Route path="/anggota" element={<HalamanAnggota />} />
                <Route path="/tim" element={<HalamanTim />} />
                <Route path="/pustaka" element={<HalamanPustaka />} />
                <Route path="/pustaka/:pustakaId" element={<HalamanPustaka />} />
                <Route path="/proyek/:id/analisa" element={<HalamanPustaka />} />
                <Route path="/proyek/:id/analisa/:pustakaId" element={<HalamanPustaka />} />
                <Route path="/proyek/:id/rab" element={<HalamanRab />} />
                <Route path="/proyek/:id/kebutuhan" element={<HalamanKebutuhan />} />
                <Route path="/proyek/:id/galeri" element={<HalamanGaleri />} />
                <Route path="/proyek/:id/galeri/peta" element={<Suspense fallback={<div className="card animate-pulse h-40" aria-label="Memuat peta" />}><HalamanPetaFoto /></Suspense>} />
                <Route path="/proyek/:id/harian" element={<HalamanHarian />} />
                <Route path="/proyek/:id/harian/minggu/:n" element={<HalamanIsiMingguan />} />
                <Route path="/proyek/:id/jadwal" element={<HalamanJadwal />} />
                <Route path="/proyek/:id/mc0" element={<HalamanMc0 />} />
                <Route path="/proyek/:id/dokumen" element={<HalamanDokumenProyek />} />
                <Route path="/proyek/:id/riwayat" element={<HalamanRiwayat />} />
                <Route path="/proyek/:id/keuangan" element={<HalamanKeuangan />} />
                <Route path="/proyek/:id/cco" element={<HalamanCco />} />
                <Route path="/proyek/:id/keuangan/cetak" element={<HalamanCetakKeuanganHub />} />
                {/* Atur TTD & live edit tersedia di semua halaman dokumen */}
                <Route element={<RuteDokumen />}>
                  <Route path="/proyek/:id/laporan" element={<HalamanLaporan />} />
                  {RUTE_DOKUMEN.map((r) => <Route key={r.pola} path={r.pola} element={r.el} />)}
                  <Route path="/proyek/:id/cetak/bundel" element={<HalamanBundel />} />
                </Route>
                <Route path="*" element={<BelumAda judul="Halaman tidak ditemukan" />} />
              </Routes>
            </AppShell>
          </AuthGate>
        }
      />
    </Routes>
  )
}
