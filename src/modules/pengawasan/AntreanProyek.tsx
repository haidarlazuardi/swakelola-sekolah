// Foto yang masih di antrean HP (belum terkirim), dipakai galeri dan formulir harian.
import { useEffect, useState } from 'react'
import { tanya } from '../../layout/Tanya'
import { ambilBerkas, buangDariAntrean, cobaLagi, daftarAntrean, EVENT_BERUBAH, type ItemAntrean } from './antrean-foto'

export function useAntreanProyek(proyekId: string): ItemAntrean[] {
  const [xs, setXs] = useState<ItemAntrean[]>([])
  useEffect(() => {
    let hidup = true
    const muat = () => void daftarAntrean(proyekId).then((r) => hidup && setXs(r)).catch(() => undefined)
    muat()
    window.addEventListener(EVENT_BERUBAH, muat)
    return () => {
      hidup = false
      window.removeEventListener(EVENT_BERUBAH, muat)
    }
  }, [proyekId])
  return xs
}

export function GambarLokal({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let u: string | null = null
    let hidup = true
    void ambilBerkas(id).then((b) => {
      if (!hidup || !b) return
      u = URL.createObjectURL(b.thumb)
      setSrc(u)
    })
    return () => {
      hidup = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [id])
  return src ? <img src={src} alt={alt} className="aspect-square w-full rounded object-cover" /> : null
}

/** Foto yang belum sampai ke server: yang menunggu giliran dipisah dari yang ditolak, dan yang ditolak bisa dicoba lagi. */
export function AntreanFoto({ xs }: { xs: ItemAntrean[] }) {
  const menunggu = xs.filter((a) => a.status === 'menunggu'), gagal = xs.filter((a) => a.status === 'gagal')
  return (
    <>
      {menunggu.length > 0 && (
        <div className="space-y-1">
          <p className="badge info" role="status">{menunggu.length} foto menunggu dikirim</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">{menunggu.map((a) => <li key={a.id}><GambarLokal id={a.id} alt={a.tag.keterangan || 'Foto menunggu dikirim'} /></li>)}</ul>
        </div>
      )}
      {gagal.length > 0 && (
        <div className="space-y-1">
          <p className="badge bad" role="alert">{gagal.length} foto gagal dikirim</p>
          <ul className="space-y-2">
            {gagal.map((a) => (
              <li key={a.id} className="list-row flex flex-wrap items-center gap-2">
                <span className="w-14 shrink-0"><GambarLokal id={a.id} alt={a.tag.keterangan || 'Foto gagal dikirim'} /></span>
                <span className="mr-auto min-w-0 text-sm">Ditolak server, belum masuk laporan.{a.pesan && <span className="form-ket block">Rincian: {a.pesan}</span>}</span>
                <button type="button" className="btn btn-sm" onClick={() => void cobaLagi(a.id)}>Coba lagi</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void (async () => { if (await tanya('Buang foto ini dari antrean? Foto belum terkirim dan akan hilang.')) await buangDariAntrean(a.id) })()}>Buang</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
