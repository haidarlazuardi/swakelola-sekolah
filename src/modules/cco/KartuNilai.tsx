// Empat kartu nilai di atas halaman CCO, MC 0%, dan Backup volume: nilai awal, tambah, kurang, nilai sesudahnya.
import type { ReactNode } from 'react'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { formatRupiah } from '../../lib/format'

export interface Nilai { nilaiKontrak: number; tambah: number; kurang: number; nilaiCco: number }

export function KartuNilai({ kunci, nilai: n, label, judul, children }: {
  kunci: string
  nilai: Nilai
  /** Sebutan nilai awal dan nilai sesudahnya. */
  label: [awal: string, sesudah: string]
  judul: string
  /** Keterangan di bawah kartu. */
  children?: ReactNode
}) {
  const l = useLipat(kunci)
  const kartu = [
    [label[0], formatRupiah(n.nilaiKontrak), undefined], ['Pekerjaan tambah', `${n.tambah ? '+ ' : ''}${formatRupiah(n.tambah)}`, n.tambah ? 'var(--success)' : undefined],
    ['Pekerjaan kurang', `${n.kurang ? '− ' : ''}${formatRupiah(n.kurang)}`, n.kurang ? 'var(--danger)' : undefined], [label[1], formatRupiah(n.nilaiCco), undefined],
  ] as const
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <JudulLipat judul={judul} l={l} />
        {l.lipat && <span className="text-sm num text-left">{label[1]} <strong>{formatRupiah(n.nilaiCco)}</strong></span>}
      </div>
      <section id={l.idIsi} hidden={l.lipat} role="status" aria-label={judul} className="space-y-2 pt-1">
      <dl className="kartu-nilai">
        {kartu.map(([nama, v, warna]) => <div key={nama}><dt>{nama}</dt><dd className="num" style={{ color: warna }}>{v}</dd></div>)}
      </dl>
      {children}
      </section>
    </div>
  )
}
