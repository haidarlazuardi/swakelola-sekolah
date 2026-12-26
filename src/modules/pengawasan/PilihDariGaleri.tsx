// Dialog memilih foto yang sudah ada di galeri, dipakai formulir harian dan backup volume. Yang belum dipakai ditaruh di atas.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Foto } from '../../lib/db-types'
import { Dialog } from '../../layout/Dialog'
import { useFoto, useUrlTanda } from './api-foto'
import { LABEL_TAHAP } from './foto-core'
import { pemakaianFoto, tanggalFoto } from './galeri-grup-core'

export const teksFoto = (x: Pick<Foto, 'tahap' | 'keterangan'>) => [LABEL_TAHAP[x.tahap], x.keterangan].filter(Boolean).join(' · ')
export const UbinFoto = ({ src, alt }: { src: string | undefined; alt: string }) => (src
  ? <img src={src} alt={alt} className="aspect-square w-full rounded object-cover" />
  : <div className="aspect-square w-full rounded animate-pulse" style={{ background: 'var(--bg-hover)' }} />)

export function PilihDariGaleri({ proyekId, judul, tanggalLaporan, kecuali, onPakai, onTutup }: {
  proyekId: string
  judul: string
  tanggalLaporan: ReadonlySet<string>
  /** Foto yang sudah ada di tujuan, tidak ditawarkan lagi. */
  kecuali: (f: Foto) => boolean
  onPakai: (ids: string[]) => Promise<void>
  onTutup: () => void
}) {
  const qc = useQueryClient()
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set())
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const foto = (useFoto(proyekId).data ?? []).filter((f) => !kecuali(f)).map((f) => ({ f, pakai: pemakaianFoto(f, tanggalLaporan) }))
    .sort((a, b) => Number(!!a.pakai.length) - Number(!!b.pakai.length) || tanggalFoto(b.f).localeCompare(tanggalFoto(a.f))).slice(0, 60)
  const url = useUrlTanda(foto.map((x) => x.f.path_thumb)).data
  const nJuga = foto.filter((x) => pilih.has(x.f.id) && x.pakai.length).length
  async function pakai() {
    setProses(true); setGalat(null)
    try { await onPakai([...pilih]); await qc.invalidateQueries({ queryKey: ['foto', proyekId] }); onTutup() }
    catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal memakai foto'); setProses(false) }
  }
  return (
    <Dialog judul={judul} onTutup={onTutup}>
      {!foto.length ? <p className="text-sm">Tidak ada foto lain di galeri.</p> : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 overflow-y-auto" style={{ maxHeight: '60vh' }}>
          {foto.map(({ f, pakai: dipakai }) => (
            <li key={f.id}>
              <button type="button" className={`ubin-pilih${pilih.has(f.id) ? ' is-active' : ''}`} aria-pressed={pilih.has(f.id)} aria-label={`Pakai foto ${teksFoto(f)}, ${dipakai.join(', ') || 'belum dipakai'}`}
                onClick={() => setPilih((s) => { const x = new Set(s); if (!x.delete(f.id)) x.add(f.id); return x })}>
                <UbinFoto src={url?.get(f.path_thumb)} alt="" />
                <span className="block truncate text-xs">{dipakai.join(', ') || 'Belum dipakai'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {nJuga > 0 && <p className="form-ket" role="status"><span className="num">{nJuga}</span> foto sudah dipakai di tempat lain dan tetap ada di sana.</p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => {
          if (lengkapDulu([!foto.length, 'Tidak ada foto lain di galeri. Unggah fotonya dulu.', null], [!pilih.size, 'Ketuk dulu foto yang mau dipakai', '.ubin-pilih', { salahSatu: true }])) void pakai()
        }}>{proses ? 'Menyimpan…' : pilih.size ? `Pakai ${pilih.size} foto` : 'Pakai foto'}</button>
      </div>
    </Dialog>
  )
}
