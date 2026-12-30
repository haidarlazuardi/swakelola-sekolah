// Foto satu tanggal laporan: tampil di formulir harian dan cetak harian. Di formulir, foto bisa langsung dipotret,
// diunggah, atau diambil dari galeri tanpa pindah halaman.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { SumberFoto } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { tambahKeAntrean } from './antrean-foto'
import { AntreanFoto, useAntreanProyek } from './AntreanProyek'
import { useFoto, useUrlTanda } from './api-foto'
import { pakaiTanggal } from './api-galeri'
import { LepasPakai } from './LepasPakai'
import { tanggalFoto, tanggalPakai } from './galeri-grup-core'
import { siapkanFotoCap, useCapFoto } from './cap-foto'
import type { IsiCap } from './cap-foto-core'
import { PilihanCap } from './PilihanCap'
import { PilihDariGaleri, teksFoto, UbinFoto } from './PilihDariGaleri'
import { PilihFile } from './PilihFile'

/** Tanggal lokal (zona perangkat) dari waktu ambil foto. */
export function tanggalLokal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function useFotoTanggal(proyekId: string, tanggal: string, batas = 12) {
  const f = useFoto(proyekId)
  const semua = (f.data ?? []).filter((x) => tanggalPakai(x).includes(tanggal))
  const foto = semua.slice(0, batas)
  const url = useUrlTanda(foto.map((x) => x.path_thumb)).data
  return { foto, url, jumlah: semua.length }
}

export interface PilihanItemFoto { id: string; menu_id: string; uraian: string }

export function FotoTanggal({ proyekId, tanggal, pengunggah, tanggalLaporan, item = [], cap }: {
  proyekId: string
  tanggal: string
  /** Id pengguna yang boleh menambah foto; kosong = hanya melihat. */
  pengunggah?: string
  /** Tanggal yang sudah punya laporan harian, untuk menandai foto yang sudah dipakai. */
  tanggalLaporan?: ReadonlySet<string>
  /** Pekerjaan yang bisa dipilih sebagai keterangan foto. */
  item?: PilihanItemFoto[]
  /** Isi cap untuk foto kamera. */
  cap?: IsiCap
}) {
  const { foto, url, jumlah } = useFotoTanggal(proyekId, tanggal, 60)
  return (
    <div className="space-y-3">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{jumlah ? <><span className="num">{jumlah}</span> foto untuk tanggal ini.</> : 'Belum ada foto untuk tanggal ini.'}</p>
      {foto.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {foto.map((x) => <li key={x.id}><UbinFoto src={url?.get(x.path_thumb)} alt={teksFoto(x)} />{x.keterangan && <span className="block truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{x.keterangan}</span>}
            {pengunggah && tanggalFoto(x) !== tanggal && <LepasPakai proyekId={proyekId} foto={x} cocok={(k) => k.tanggal === tanggal} />}</li>)}
        </ul>
      )}
      {pengunggah && <TambahFoto proyekId={proyekId} tanggal={tanggal} pengunggah={pengunggah} tanggalLaporan={tanggalLaporan ?? new Set()} item={item} cap={cap} />}
      <Link to={`/proyek/${proyekId}/galeri`} className="btn btn-sm btn-ghost">Atur di galeri</Link>
    </div>
  )
}

function TambahFoto({ proyekId, tanggal, pengunggah, tanggalLaporan, item, cap }: {
  proyekId: string; tanggal: string; pengunggah: string; tanggalLaporan: ReadonlySet<string>; item: PilihanItemFoto[]; cap?: IsiCap
}) {
  const [itemId, setItemId] = useState('')
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string[]>([])
  const [pakaiCap, setPakaiCap] = useCapFoto()
  const [pilihGaleri, setPilihGaleri] = useState(false)
  const antre = useAntreanProyek(proyekId).filter((a) => (a.tag.tanggal_laporan ?? tanggalLokal(a.meta.diambilPada ?? new Date(a.dibuat).toISOString())) === tanggal)

  async function unggah(files: File[], sumber: SumberFoto) {
    setProses(true); setGalat([])
    const gagal: string[] = []
    const it = item.find((i) => i.id === itemId)
    // Satu per satu supaya foto yang sudah siap tidak ikut hilang bila HP kehabisan memori
    for (const file of files) {
      try {
        await tambahKeAntrean(proyekId, await siapkanFotoCap(file, sumber, pakaiCap && cap ? cap : null), {
          menu_id: it?.menu_id ?? null, rab_item_id: it?.id ?? null, tahap: 'progres', arah: null, keterangan: it?.uraian ?? '', tanggal_laporan: tanggal,
        }, sumber, pengunggah)
      } catch (e) { gagal.push(e instanceof Error ? e.message : `Gagal memproses ${file.name}`) }
    }
    setGalat(gagal); setProses(false)
  }
  return (
    <>
      <AntreanFoto xs={antre} />
      {item.length > 0 && (
        <div>
          <label className="label" htmlFor="hr-foto-item">Foto pekerjaan</label>
          <select id="hr-foto-item" className="input" value={itemId} disabled={proses} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Umum (tanpa pekerjaan)</option>
            {item.map((i) => <option key={i.id} value={i.id}>{i.uraian}</option>)}
          </select>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {proses ? <span className="btn" role="status">Memproses foto…</span> : (
          <>
            <PilihFile label="Kamera" sumber="kamera" onPilih={(f, s) => void unggah(f, s)} />
            <PilihFile label="Unggah" sumber="galeri" onPilih={(f, s) => void unggah(f, s)} />
            <button type="button" className="btn" onClick={() => setPilihGaleri(true)}>Dari galeri</button>
          </>
        )}
      </div>
      {cap && <PilihanCap nilai={pakaiCap} onUbah={setPakaiCap} />}
      {galat.length > 0 && <ul role="alert">{galat.map((g, i) => <li key={i} className="field-error">{g}</li>)}</ul>}
      {pilihGaleri && (
        <PilihDariGaleri proyekId={proyekId} judul={`Foto untuk laporan ${formatTanggal(tanggal)}`} tanggalLaporan={tanggalLaporan} kecuali={(f) => tanggalPakai(f).includes(tanggal)}
          onPakai={(ids) => pakaiTanggal(proyekId, ids, tanggal)} onTutup={() => setPilihGaleri(false)} />
      )}
    </>
  )
}
