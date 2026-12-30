import { useState } from 'react'
import type { RabItem, RabMenu, SumberFoto } from '../../lib/db-types'
import { tambahKeAntrean, type TagFoto } from './antrean-foto'
import { KATEGORI_FOTO, kategoriFoto, type KategoriFoto } from './foto-core'
import { IsianTag, PAKAI_ARAH } from './IsianTag'
import { usePanduan } from '../../layout/panduan'
import { siapkanFotoCap, useCapFoto } from './cap-foto'
import type { IsiCap } from './cap-foto-core'
import { PilihanCap } from './PilihanCap'

const TAG_AWAL: TagFoto = { menu_id: null, rab_item_id: null, tahap: 'progres', arah: null, keterangan: '' }
const TAHAP_KATEGORI: Record<KategoriFoto, TagFoto['tahap']> = { eksisting: 'nol', mingguan: 'progres', akhir: 'seratus' }

export function FormUnggah({ proyekId, penggunaId, files, sumber, cap, menu, item, onSelesai, onBatal }: {
  proyekId: string
  penggunaId: string
  files: File[]
  sumber: SumberFoto
  /** Isi cap untuk foto kamera. */
  cap?: IsiCap
  menu: RabMenu[]
  item: Pick<RabItem, 'id' | 'menu_id' | 'uraian'>[]
  onSelesai: () => void
  onBatal: () => void
}) {
  const [tag, setTag] = useState<TagFoto>(TAG_AWAL)
  const [pakaiCap, setPakaiCap] = useCapFoto()
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<{ nama: string; pesan: string }[]>([])

  const panduan = usePanduan()
  async function simpan() {
    setProses(true)
    // Satu per satu: tiap foto langsung masuk antrean setelah dikompres, jadi bila HP kehabisan memori
    // di tengah jalan, foto yang sudah diproses tidak ikut hilang.
    const gagal: { nama: string; pesan: string }[] = []
    try {
      for (const file of files) {
        try {
          await tambahKeAntrean(proyekId, await siapkanFotoCap(file, sumber, pakaiCap && cap ? cap : null), tag, sumber, penggunaId)
        } catch (e) {
          gagal.push({ nama: file.name, pesan: e instanceof Error ? e.message : 'Gagal memproses foto' })
        }
      }
      if (gagal.length) setGalat(gagal)
      else {
        if (tag.tahap === 'nol') panduan('foto-eksisting', proyekId)
        onSelesai()
      }
    } finally {
      setProses(false)
    }
  }

  return (
    <div className="card space-y-3">
      <p className="form-ket">Digunakan untuk: memberi kategori dan tag pada foto supaya masuk ke laporan yang tepat.</p>
      <p className="text-sm">{files.length} foto dipilih. Kategori dan tag berlaku untuk semuanya.</p>
      <fieldset className="flex flex-wrap items-center gap-3">
        <legend className="label">Kategori</legend>
        {KATEGORI_FOTO.map((k) => (
          <label key={k.id} className="inline-flex items-center gap-2 text-sm">
            <input type="radio" name="unggah-kategori" value={k.id} checked={kategoriFoto(tag.tahap) === k.id} disabled={proses}
              onChange={() => { const tahap = TAHAP_KATEGORI[k.id]; setTag({ ...tag, tahap, arah: PAKAI_ARAH[tahap] ? tag.arah : null }) }} />
            {k.label}
          </label>
        ))}
      </fieldset>
      <IsianTag awalan="unggah" nilai={tag} ubah={setTag} menu={menu} item={item} />
      {cap && sumber === 'kamera' && <PilihanCap nilai={pakaiCap} onUbah={setPakaiCap} />}
      {galat.length > 0 && (
        <ul className="space-y-1" role="alert">
          {galat.map((g, i) => <li key={i} className="field-error">{g.pesan}</li>)}
        </ul>
      )}
      <div className="flex gap-2">
        {galat.length > 0 ? (
          <button type="button" className="btn" onClick={onSelesai}>Tutup</button>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>
              {proses ? 'Memproses…' : `Simpan ${files.length} foto`}
            </button>
            <button type="button" className="btn" disabled={proses} onClick={onBatal}>Batal</button>
          </>
        )}
      </div>
    </div>
  )
}
