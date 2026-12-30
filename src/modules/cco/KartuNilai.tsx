// Empat kartu nilai di atas halaman CCO, MC 0%, dan Backup volume: nilai awal, tambah, kurang, nilai sesudahnya.
import type { ReactNode } from 'react'
import { formatRupiah } from '../../lib/format'

export interface Nilai { nilaiKontrak: number; tambah: number; kurang: number; nilaiCco: number }

export function KartuNilai({ nilai: n, label, judul, children }: {
  nilai: Nilai
  /** Sebutan nilai awal dan nilai sesudahnya. */
  label: [awal: string, sesudah: string]
  judul: string
  /** Keterangan di bawah kartu. */
  children?: ReactNode
}) {
  const kartu = [
    [label[0], formatRupiah(n.nilaiKontrak), undefined], ['Pekerjaan tambah', `${n.tambah ? '+ ' : ''}${formatRupiah(n.tambah)}`, n.tambah ? 'var(--success)' : undefined],
    ['Pekerjaan kurang', `${n.kurang ? '− ' : ''}${formatRupiah(n.kurang)}`, n.kurang ? 'var(--danger)' : undefined], [label[1], formatRupiah(n.nilaiCco), undefined],
  ] as const
  return (
    <section role="status" aria-label={judul} className="space-y-2">
      <dl className="kartu-nilai">
        {kartu.map(([l, v, warna]) => <div key={l}><dt>{l}</dt><dd className="num" style={{ color: warna }}>{v}</dd></div>)}
      </dl>
      {children}
    </section>
  )
}
