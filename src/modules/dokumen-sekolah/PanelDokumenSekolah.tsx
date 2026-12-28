// Panel dokumen administrasi pihak sekolah di halaman Dokumen proyek: Admin/TL mengisi nomor & tanggal, semua anggota bisa membuka.
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { useJabatan } from '../tim/useJabatan'
import { simpanDokumenSekolah, useDokumenSekolah, type DokSekolah, type JenisDokSekolah } from './api-dokumen-sekolah'

const DAFTAR: { jenis: JenisDokSekolah; judul: string; ke: string; ket: string }[] = [
  { jenis: 'pendahuluan', judul: 'Laporan Pendahuluan', ke: 'pendahuluan', ket: 'Bantuan yang diterima, PKS, dana tahap I, dokumentasi 0%' },
  { jenis: 'kemajuan', judul: 'Laporan Kemajuan', ke: 'kemajuan', ket: 'Pernyataan Kepala Sekolah, persen kemajuan s.d. tanggal laporan, foto 0% & ≥50%' },
  { jenis: 'bast_p2sp', judul: 'BAST P2SP ke Kepala Sekolah', ke: 'bast/p2sp', ket: 'Nilai akhir mengikuti CCO terakhir yang disetujui' },
  { jenis: 'bast_dinas', judul: 'BAST Kepala Sekolah ke PPK', ke: 'bast/dinas', ket: 'Nama & NIP PPK ditulis tangan saat tanda tangan' },
]

function Baris({ proyekId, item, awal, boleh }: { proyekId: string; item: (typeof DAFTAR)[number]; awal: DokSekolah | undefined; boleh: boolean }) {
  const qc = useQueryClient()
  const [nomor, setNomor] = useState(awal?.nomor ?? '')
  const [tanggal, setTanggal] = useState(awal?.tanggal ?? '')
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const idN = `ds-nomor-${item.jenis}`
  const idT = `ds-tanggal-${item.jenis}`
  async function simpan() {
    setProses(true); setPesan(null); setGalat(null)
    try {
      await simpanDokumenSekolah(proyekId, { jenis: item.jenis, nomor, tanggal: tanggal || null })
      await qc.invalidateQueries({ queryKey: ['dokumen-sekolah', proyekId] })
      setPesan('Tersimpan.')
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    } finally {
      setProses(false)
    }
  }
  return (
    <li className="list-row space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold mr-auto">{item.judul}</span>
        <Link to={`/proyek/${proyekId}/cetak/sekolah/${item.ke}`} className="btn btn-sm">Buka (PDF &amp; Excel)</Link>
      </div>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{item.ket}</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grow">
          <label className="label" htmlFor={idN}>Nomor surat</label>
          <input id={idN} aria-label={`Nomor ${item.judul}`} className="input" disabled={!boleh} value={nomor} onChange={(e) => setNomor(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={idT}>Tanggal</label>
          <input id={idT} aria-label={`Tanggal ${item.judul}`} type="date" className="input" disabled={!boleh} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </div>
        {boleh && <button type="button" className="btn btn-sm" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan'}</button>}
      </div>
      {pesan && <p className="text-xs" role="status">{pesan}</p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
    </li>
  )
}

export function PanelDokumenSekolah({ proyekId }: { proyekId: string }) {
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const q = useDokumenSekolah(proyekId)
  const boleh = !!pengguna?.team_leader || jabatan.includes('admin')
  return (
    <div className="card space-y-2">
      <h2 className="font-semibold">Administrasi sekolah</h2>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Dibuat atas nama sekolah dan diurus Admin. Isi dokumen diambil dari data proyek; cukup isi nomor dan tanggal surat.</p>
      {q.isLoading ? <div className="animate-pulse h-20" aria-label="Memuat" /> : (
        <ul className="space-y-2">
          {DAFTAR.map((d) => <Baris key={d.jenis} proyekId={proyekId} item={d} awal={q.data?.get(d.jenis)} boleh={boleh} />)}
        </ul>
      )}
    </div>
  )
}
