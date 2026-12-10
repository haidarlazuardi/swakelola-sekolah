import { Link, useParams } from 'react-router-dom'
import type { JenisSumberDaya } from '../../lib/db-types'
import { formatRupiah } from '../../lib/format'
import { kebutuhanSumberDaya, type Kebutuhan } from './ahsp-core'
import { useRab } from './api-rab'
import { formatDes } from './desimal'
import { keBarisRab } from './rab-data'

export const JUDUL_JENIS: Record<JenisSumberDaya, string> = { bahan: 'Bahan', upah: 'Upah (HOK)', alat: 'Alat' }
const rp = (n: bigint | null) => (n === null ? '—' : formatRupiah(Number(n)))

export function kelompokKebutuhan(k: Kebutuhan[]) {
  return (['bahan', 'upah', 'alat'] as const)
    .map((jenis) => {
      const isi = k.filter((x) => x.jenis === jenis)
      return { jenis, isi, subtotal: isi.reduce((s, x) => s + (x.biaya ?? 0n), 0n), lengkap: isi.every((x) => x.biaya !== null) }
    })
    .filter((g) => g.isi.length > 0)
}

export function HalamanKebutuhan() {
  const { id } = useParams()
  const q = useRab(id)
  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!q.data) return <p className="list-row text-sm" role="alert">RAB tidak bisa dimuat.</p>
  const grup = kelompokKebutuhan(kebutuhanSumberDaya(keBarisRab(q.data.item, q.data.komponen)))

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Kebutuhan material dan HOK · {q.data.proyek.nama_sekolah}</h1>
        <Link to={`/proyek/${id}/rab`} className="btn btn-sm">Kembali ke RAB</Link>
        <Link to={`/proyek/${id}/cetak/kebutuhan`} className="btn btn-sm">Cetak</Link>
      </div>
      {grup.length === 0 && <p className="card text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada baris RAB berbasis AHSP.</p>}
      {grup.map((g) => (
        <article key={g.jenis} className="card space-y-2">
          <h2 className="font-semibold">{JUDUL_JENIS[g.jenis]}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: 'var(--bg-table-head)' }}>
                  <th className="p-2 text-left">Kode</th><th className="p-2 text-left">Uraian</th><th className="p-2">Satuan</th>
                  <th className="p-2 text-right">Kuantitas</th><th className="p-2 text-right">Harga</th><th className="p-2 text-right">Biaya</th>
                </tr>
              </thead>
              <tbody>
                {g.isi.map((x) => (
                  <tr key={x.sumber_daya_id} aria-label={`${x.kode} ${x.nama}`} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    <td className="p-2">{x.kode}</td>
                    <td className="p-2" style={{ overflowWrap: 'anywhere' }}>
                      {x.nama}
                      {x.harga === null && <> <span className="badge warn">Harga belum ada</span></>}
                    </td>
                    <td className="p-2 text-center">{x.satuan}</td>
                    <td className="p-2 num">{formatDes(x.kuantitas)}</td>
                    <td className="p-2 num">{rp(x.harga)}</td>
                    <td className="p-2 num">{rp(x.biaya)}</td>
                  </tr>
                ))}
                <tr style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <td className="p-2 font-semibold" colSpan={5}>Subtotal {JUDUL_JENIS[g.jenis].toLowerCase()}{!g.lengkap && ' (belum lengkap)'}</td>
                  <td className="p-2 num font-semibold" data-testid={`subtotal-${g.jenis}`}>{formatRupiah(Number(g.subtotal))}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      ))}
    </section>
  )
}
