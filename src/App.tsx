import { Route, Routes } from 'react-router-dom'
import { AuthGate } from './auth/AuthGate'
import { HalamanMasuk } from './auth/HalamanMasuk'
import { AppShell } from './layout/AppShell'
import { DaftarProyek } from './modules/proyek/DaftarProyek'
import { HalamanProyek, HalamanProyekBaru } from './modules/proyek/HalamanProyek'
import { HalamanAnggota } from './modules/tim/HalamanAnggota'
import { HalamanPapanNama } from './modules/dokumen/PapanNama'
import { HalamanPustaka } from './modules/ahsp-rab/HalamanPustaka'
import { HalamanRab } from './modules/ahsp-rab/HalamanRab'
import { HalamanGaleri } from './modules/pengawasan/HalamanGaleri'
import { HalamanKebutuhan } from './modules/ahsp-rab/HalamanKebutuhan'
import { HalamanCetakKebutuhan, HalamanCetakRab } from './modules/dokumen/CetakRab'

function BelumAda({ judul }: { judul: string }) {
  return <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{judul}</p>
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
                <Route path="/" element={<DaftarProyek />} />
                <Route path="/proyek/baru" element={<HalamanProyekBaru />} />
                <Route path="/proyek/:id" element={<HalamanProyek />} />
                <Route path="/anggota" element={<HalamanAnggota />} />
                <Route path="/pustaka" element={<HalamanPustaka />} />
                <Route path="/proyek/:id/rab" element={<HalamanRab />} />
                <Route path="/proyek/:id/kebutuhan" element={<HalamanKebutuhan />} />
                <Route path="/proyek/:id/galeri" element={<HalamanGaleri />} />
                <Route path="/proyek/:id/cetak/rab" element={<HalamanCetakRab />} />
                <Route path="/proyek/:id/cetak/kebutuhan" element={<HalamanCetakKebutuhan />} />
                <Route path="/proyek/:id/cetak/papan-nama" element={<HalamanPapanNama />} />
                <Route path="*" element={<BelumAda judul="Halaman tidak ditemukan." />} />
              </Routes>
            </AppShell>
          </AuthGate>
        }
      />
    </Routes>
  )
}
