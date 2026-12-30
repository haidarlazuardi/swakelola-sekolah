// Kartu "Item tertinggal" di dashboard sekolah: item terbesar yang tertinggal dan rekapnya per bangunan.
import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { formatTanggal } from '../../lib/format'
import { useLayarHp } from '../../layout/useLayarHp'
import { hurufMenu } from '../ahsp-rab/rab-tabel-core'
import { formatPersen } from './ringkas'
import { tertinggalPerMenu, type Target } from './target-core'

const Kurang = ({ n }: { n: number }) => <span className="num whitespace-nowrap" style={{ color: 'var(--danger)' }}>−{formatPersen(n)}</span>

export function ItemTertinggal({ proyekId, target: t, tanggal, menu }: {
  proyekId: string; target: Target; tanggal: string
  /** Bangunan urut seperti di RAB. */
  menu: { id: string; nama: string }[]
}) {
  const hp = useLayarHp()
  if (!t.kejar.length) return null
  const per = new Map(tertinggalPerMenu(t).map((m) => [m.menuId, m]))
  const baris = menu.flatMap((m, i) => { const x = per.get(m.id); return x ? [{ ...x, nama: m.nama, huruf: hurufMenu(i) }] : [] })
  // Pekerjaan yang sama di beberapa bangunan dibedakan dengan nama bangunannya
  const terbesar = t.kejar.slice(0, 3)
  const sebut = (b: (typeof terbesar)[number]) => (terbesar.filter((x) => x.uraian === b.uraian).length > 1 ? `${b.uraian} (${menu.find((m) => m.id === b.menu_id)?.nama ?? ''})` : b.uraian)
  return (
    <section className="card space-y-3" aria-label="Item tertinggal">
      <div className="flex flex-wrap items-center gap-2">
        <TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--danger)' }} />
        <h2 className="font-semibold text-lg">Item tertinggal</h2>
        <span className="badge bad num">{t.kejar.length} item</span>
        <span className="text-sm mr-auto" style={{ color: 'var(--text-secondary)' }}>s.d. {formatTanggal(tanggal)}, minggu ke-{t.minggu}</span>
        {!hp && <Link to={`/proyek/${proyekId}/harian?isi=hari-ini`} className="btn">Buka target di harian</Link>}
      </div>
      <p className="text-sm">Terbesar: {terbesar.map((b, i) => <span key={b.id}>{i > 0 && ', '}<strong>{sebut(b)}</strong> (<Kurang n={(b.bobot * b.kurang) / b.volume} />)</span>)}.</p>
      {hp ? (
        <ul className="daftar-tipis" aria-label="Item tertinggal per bangunan">
          {baris.map((m) => <li key={m.menuId}><span><span className="block">{m.nama}</span><span className="sel-ket">{m.jumlah} item · minggu ini {formatPersen(m.realisasi)} dari {formatPersen(m.rencana)}</span></span><strong><Kurang n={m.kurang} /></strong></li>)}
        </ul>
      ) : (
        <table className="tabel w-full text-sm" aria-label="Item tertinggal per bangunan">
          <thead><tr><th scope="col" style={{ width: 48 }}>No</th><th scope="col">Bangunan</th><th scope="col" className="text-right">Rencana minggu ini</th><th scope="col" className="text-right">Realisasi minggu ini</th><th scope="col" className="text-right">Kurang kumulatif</th><th scope="col" className="text-right">Item</th></tr></thead>
          <tbody>{baris.map((m) => (
            <tr key={m.menuId}><td className="text-center">{m.huruf}</td><td>{m.nama}</td><td className="num text-right">{formatPersen(m.rencana)}</td><td className="num text-right">{formatPersen(m.realisasi)}</td><td className="text-right"><strong><Kurang n={m.kurang} /></strong></td><td className="num text-right">{m.jumlah}</td></tr>
          ))}</tbody>
        </table>
      )}
      {hp && <Link to={`/proyek/${proyekId}/harian?isi=hari-ini`} className="btn">Buka target di harian</Link>}
    </section>
  )
}
