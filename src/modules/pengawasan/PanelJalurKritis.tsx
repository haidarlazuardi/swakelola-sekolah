// Ringkasan jalur kritis di halaman kurva S: rangkaian pekerjaan yang menentukan tanggal selesai.
import { KartuLipat } from '../../layout/KartuLipat'
import type { RabMenu } from '../../lib/db-types'
import { NAMA_TAHAP, type JalurKritis } from './jalur-kritis-core'

export function PanelJalurKritis({ jalur, menu, aktif, onAktif }: { jalur: JalurKritis; menu: RabMenu[]; aktif: boolean; onAktif: (v: boolean) => void }) {
  const kritis = [...jalur.longgar.values()].filter((x) => x === 0).length
  if (!jalur.rangkaian.length) return null
  const bangunan = menu.find((m) => m.id === jalur.rangkaian[0].menuId)?.nama
  return (
    <KartuLipat kunci="jalur-kritis" judul="Jalur kritis" sebut="Jalur kritis" kanan={<span className="badge num">{kritis} item kritis</span>} alat={
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={aktif} onChange={(e) => onAktif(e.target.checked)} />Tandai di tabel
        </label>}>
      <p className="text-sm">{kritis} dari {jalur.longgar.size} item lapangan kritis: bila mundur seminggu, tanggal selesai ikut mundur.</p>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Rangkaian penentu tanggal selesai{bangunan ? `, ${bangunan}` : ''}:</p>
      <ol className="flex flex-wrap gap-2 text-sm">
        {jalur.rangkaian.map((r) => (
          <li key={r.tahap}>
            <span className={`badge${r.longgar === 0 ? ' bad' : ''}`}>
              {NAMA_TAHAP[r.tahap]} · {r.mulai === r.selesai ? `M${r.mulai}` : `M${r.mulai}–M${r.selesai}`} · {r.longgar === 0 ? 'kritis' : `longgar ${r.longgar} minggu`}
            </span>
          </li>
        ))}
      </ol>
      <p className="form-ket">Kelonggaran dihitung dari urutan kerja, dengan anggapan tenaga bisa ditambah saat mengejar.</p>
    </KartuLipat>
  )
}
