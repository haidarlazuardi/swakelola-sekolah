import { useState } from 'react'
import type { Foto, RabItem, RabMenu } from '../../lib/db-types'
import type { TagFoto } from './antrean-foto'
import { useUrlTanda } from './api-foto'
import { LABEL_TAHAP } from './foto-core'
import { IsianTag } from './IsianTag'

function waktu(iso: string | null): string {
  if (!iso) return 'Tidak diketahui'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

export function DetailFoto({ foto, menu, item, namaPengunggah, bolehUbah, bolehHapus, onSimpan, onHapus, onTutup }: {
  foto: Foto
  menu: RabMenu[]
  item: Pick<RabItem, 'id' | 'menu_id' | 'uraian'>[]
  namaPengunggah: string | null
  bolehUbah: boolean
  bolehHapus: boolean
  onSimpan: (tag: TagFoto) => Promise<void>
  onHapus: () => Promise<void>
  onTutup: () => void
}) {
  const url = useUrlTanda([foto.path]).data?.get(foto.path)
  const [tag, setTag] = useState<TagFoto>({
    menu_id: foto.menu_id, rab_item_id: foto.rab_item_id, tahap: foto.tahap, arah: foto.arah, keterangan: foto.keterangan,
  })
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const jalankan = async (f: () => Promise<void>) => {
    setProses(true)
    setGalat(null)
    try {
      await f()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal')
    } finally {
      setProses(false)
    }
  }
  const adaGps = foto.lat !== null && foto.lng !== null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto p-4" style={{ background: 'var(--overlay)' }}>
      <div role="dialog" aria-modal="true" aria-label="Detail foto" className="card w-full max-w-3xl space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold mr-auto">{LABEL_TAHAP[foto.tahap]}{foto.arah ? ` · Arah ${foto.arah}` : ''}</h2>
          <button type="button" className="btn btn-sm" onClick={onTutup}>Tutup</button>
        </div>
        {url
          ? <img src={url} alt={foto.keterangan || LABEL_TAHAP[foto.tahap]} className="w-full rounded" style={{ background: 'var(--bg-hover)' }} />
          : <div className="h-64 animate-pulse rounded" style={{ background: 'var(--bg-hover)' }} aria-label="Memuat foto" />}
        <dl className="grid gap-1 text-sm sm:grid-cols-2">
          <div><dt className="inline" style={{ color: 'var(--text-secondary)' }}>Diambil: </dt><dd className="inline num">{waktu(foto.diambil_pada)}</dd></div>
          <div><dt className="inline" style={{ color: 'var(--text-secondary)' }}>Sumber: </dt><dd className="inline">{foto.sumber === 'kamera' ? 'Kamera' : 'Galeri HP'}</dd></div>
          <div>
            <dt className="inline" style={{ color: 'var(--text-secondary)' }}>Lokasi: </dt>
            <dd className="inline">
              {adaGps
                ? <a className="underline num" href={`https://www.google.com/maps?q=${foto.lat},${foto.lng}`} target="_blank" rel="noreferrer">{Number(foto.lat).toFixed(5)}, {Number(foto.lng).toFixed(5)}</a>
                : 'Tidak ada data lokasi'}
            </dd>
          </div>
          <div><dt className="inline" style={{ color: 'var(--text-secondary)' }}>Diunggah: </dt><dd className="inline">{namaPengunggah ? `${namaPengunggah}, ` : ''}{waktu(foto.dibuat_pada)}</dd></div>
        </dl>
        {bolehUbah && <IsianTag awalan="detail" nilai={tag} ubah={setTag} menu={menu} item={item} />}
        {galat && <p className="field-error" role="alert">{galat}</p>}
        {(bolehUbah || bolehHapus) && (
          <div className="flex gap-2">
            {bolehUbah && (
              <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void jalankan(() => onSimpan(tag))}>Simpan perubahan</button>
            )}
            {bolehHapus && (
              <button type="button" className="btn ml-auto" disabled={proses}
                onClick={() => { if (window.confirm('Hapus foto ini? Tindakan ini tidak bisa dibatalkan.')) void jalankan(onHapus) }}>Hapus foto</button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
