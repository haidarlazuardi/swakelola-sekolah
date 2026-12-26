// Bundel cetak: beberapa dokumen A4 dalam satu PDF (ala "Isi bundel PDF" RumpakaSupervisor).
// Tiap dokumen dirender lewat rutenya sendiri (parameter dari path), dipisah ganti halaman.
import { lengkapDulu } from '../../layout/arahkan'
import { Link, Routes, Route, UNSAFE_RouteContext as KonteksRute, useParams, useSearchParams } from 'react-router-dom'
import { useProyek } from '../proyek/api'
import { AreaCetak, cetakArea } from './AreaCetak'
import { KonteksBundel, kertasBawaan, type PilihanKertas } from './HalamanA4'
import { namaFileDokumen } from './nama-file'
import { RUTE_DOKUMEN } from './rute-cetak'

const AKAR = { outlet: null, matches: [], isDataRoute: false }

export function IsiBundel({ proyekId, path, kertas = kertasBawaan }: { proyekId: string; path: string[]; kertas?: PilihanKertas }) {
  if (!path.length) return <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Centang dokumen yang ingin dimasukkan ke bundel.</p>
  // Rute dokumen dicocokkan dari akar (bukan relatif ke rute halaman ini), jadi konteks rute induk dikosongkan.
  return (
    <KonteksBundel.Provider value={kertas}>
      <KonteksRute.Provider value={AKAR}>
      {path.map((p, i) => (
        <Routes key={`${i}-${p}`} location={`/proyek/${proyekId}/${p}`}>
          {RUTE_DOKUMEN.map((r) => <Route key={r.pola} path={r.pola} element={r.el} />)}
          <Route path="*" element={<p className="text-sm" role="alert">Dokumen tidak dikenal: {p}</p>} />
        </Routes>
      ))}
      </KonteksRute.Provider>
    </KonteksBundel.Provider>
  )
}

export function HalamanBundel() {
  const { id } = useParams()
  const [q] = useSearchParams()
  const p = useProyek(id)
  const path = q.getAll('d')
  const judul = q.get('judul') || 'Dokumen'
  const sekolah = p.data?.proyek.nama_sekolah ?? ''
  return (
    <section className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Bundel {judul} · {path.length} dokumen</h1>
        <Link id="bundel-kembali" to={`/proyek/${id}/laporan`} className="btn btn-sm">Kembali ke cetak</Link>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => { if (lengkapDulu([!path.length, 'Bundelnya masih kosong. Pilih dulu dokumennya di halaman cetak.', '#bundel-kembali'])) void cetakArea(namaFileDokumen(`Bundel ${judul}`, sekolah).replace(/\.pdf$/, '')) }}>Cetak / simpan PDF</button>
      </div>
      <AreaCetak keterangan={sekolah}>
        <IsiBundel proyekId={id!} path={path} />
      </AreaCetak>
    </section>
  )
}
