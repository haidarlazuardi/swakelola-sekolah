// Foto bukti ukuran satu item pekerjaan: foto galeri yang ditandai item ini. Bisa dipotret, diunggah, atau diambil dari galeri.
import { useState } from 'react'
import type { SumberFoto } from '../../lib/db-types'
import { tambahKeAntrean } from '../pengawasan/antrean-foto'
import { AntreanFoto, useAntreanProyek } from '../pengawasan/AntreanProyek'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { pakaiItem } from '../pengawasan/api-galeri'
import { itemPakai } from '../pengawasan/galeri-grup-core'
import { LepasPakai } from '../pengawasan/LepasPakai'
import { siapkanFotoCap, useCapFoto } from '../pengawasan/cap-foto'
import type { IsiCap } from '../pengawasan/cap-foto-core'
import { PilihanCap } from '../pengawasan/PilihanCap'
import { PilihDariGaleri, teksFoto, UbinFoto } from '../pengawasan/PilihDariGaleri'
import { PilihFile } from '../pengawasan/PilihFile'

export function FotoBukti({ proyekId, item, pengunggah, tanggalLaporan, cap }: {
  proyekId: string
  item: { id: string; menu_id: string; uraian: string }
  /** Id pengguna yang boleh menambah foto; kosong = hanya melihat. */
  pengunggah?: string
  tanggalLaporan: ReadonlySet<string>
  /** Isi cap untuk foto kamera. */
  cap?: IsiCap
}) {
  const foto = (useFoto(proyekId).data ?? []).filter((f) => itemPakai(f).includes(item.id))
  const url = useUrlTanda(foto.map((f) => f.path_thumb)).data
  const antre = useAntreanProyek(proyekId).filter((a) => a.tag.rab_item_id === item.id)
  const [pakaiCap, setPakaiCap] = useCapFoto()
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string[]>([])
  const [pilih, setPilih] = useState(false)

  async function unggah(files: File[], sumber: SumberFoto) {
    if (!pengunggah) return
    setProses(true); setGalat([])
    const gagal: string[] = []
    for (const file of files) {
      try {
        await tambahKeAntrean(proyekId, await siapkanFotoCap(file, sumber, pakaiCap && cap ? cap : null), { menu_id: item.menu_id, rab_item_id: item.id, tahap: 'progres', arah: null, keterangan: item.uraian }, sumber, pengunggah)
      } catch (e) { gagal.push(e instanceof Error ? e.message : `Gagal memproses ${file.name}`) }
    }
    setGalat(gagal); setProses(false)
  }
  return (
    <section className="space-y-2" aria-label="Foto bukti item ini">
      <h3 className="font-semibold text-sm">Foto bukti item ini <span className="badge num">{foto.length} foto</span></h3>
      {foto.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {foto.map((f) => <li key={f.id}><UbinFoto src={url?.get(f.path_thumb)} alt={teksFoto(f)} />{pengunggah && f.rab_item_id !== item.id && <LepasPakai proyekId={proyekId} foto={f} cocok={(k) => k.rab_item_id === item.id} />}</li>)}
        </ul>
      ) : !antre.length && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada foto untuk item ini.</p>}
      <AntreanFoto xs={antre} />
      {pengunggah && (
        <div className="flex flex-wrap gap-2">
          {proses ? <span className="btn" role="status">Memproses foto…</span> : (
            <>
              <PilihFile label="Kamera" sumber="kamera" onPilih={(f, s) => void unggah(f, s)} />
              <PilihFile label="Unggah" sumber="galeri" onPilih={(f, s) => void unggah(f, s)} />
              <button type="button" className="btn" onClick={() => setPilih(true)}>Dari galeri</button>
            </>
          )}
        </div>
      )}
      {pengunggah && cap && <PilihanCap nilai={pakaiCap} onUbah={setPakaiCap} />}
      {galat.length > 0 && <ul role="alert">{galat.map((g, i) => <li key={i} className="field-error">{g}</li>)}</ul>}
      {pilih && (
        <PilihDariGaleri proyekId={proyekId} judul={`Foto bukti ${item.uraian}`} tanggalLaporan={tanggalLaporan} kecuali={(f) => itemPakai(f).includes(item.id)}
          onPakai={(ids) => pakaiItem(proyekId, ids, item.id, item.menu_id)} onTutup={() => setPilih(false)} />
      )}
    </section>
  )
}
