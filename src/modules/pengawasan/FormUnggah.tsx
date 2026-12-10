import { useState } from 'react'
import type { RabItem, RabMenu, SumberFoto } from '../../lib/db-types'
import { tambahKeAntrean, type TagFoto } from './antrean-foto'
import { IsianTag } from './IsianTag'
import { siapkanFoto } from './kompres'

const TAG_AWAL: TagFoto = { menu_id: null, rab_item_id: null, tahap: 'progres', arah: null, keterangan: '' }

export function FormUnggah({ proyekId, penggunaId, files, sumber, menu, item, onSelesai, onBatal }: {
  proyekId: string
  penggunaId: string
  files: File[]
  sumber: SumberFoto
  menu: RabMenu[]
  item: Pick<RabItem, 'id' | 'menu_id' | 'uraian'>[]
  onSelesai: () => void
  onBatal: () => void
}) {
  const [tag, setTag] = useState<TagFoto>(TAG_AWAL)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<{ nama: string; pesan: string }[]>([])

  async function simpan() {
    setProses(true)
    // Satu per satu: tiap foto langsung masuk antrean setelah dikompres, jadi bila HP kehabisan memori
    // di tengah jalan, foto yang sudah diproses tidak ikut hilang.
    const gagal: { nama: string; pesan: string }[] = []
    try {
      for (const file of files) {
        try {
          await tambahKeAntrean(proyekId, await siapkanFoto(file), tag, sumber, penggunaId)
        } catch (e) {
          gagal.push({ nama: file.name, pesan: e instanceof Error ? e.message : 'Gagal memproses foto' })
        }
      }
      if (gagal.length) setGalat(gagal)
      else onSelesai()
    } finally {
      setProses(false)
    }
  }

  return (
    <div className="card space-y-3">
      <p className="text-sm">{files.length} foto dipilih. Tag berlaku untuk semuanya.</p>
      <IsianTag awalan="unggah" nilai={tag} ubah={setTag} menu={menu} item={item} />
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
