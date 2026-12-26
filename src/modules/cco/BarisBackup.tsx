// Satu pekerjaan di tabel Backup volume, bergaya lembar Excel: tiap hitungan satu baris (nama, perhitungan, koefisien besi, hasil),
// sedangkan uraian, satuan, volume, dan keterangan menyatu setinggi semua barisnya.
import { useState } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import type { TabelPilih } from '../../layout/PilihBaris'
import { bacaAngka } from '../../lib/angka-ketik'
import { satuanTampil } from '../../lib/format'
import { BARIS_KOSONG, hitungBaris, hitungSemuaBaris, KOEFISIEN_BESI, namaBerikut, petunjukHitung, type BarisHitung } from './backup-core'

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 })
const teksKoef = (n: number) => String(n).replace('.', ',')
const IKON = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const

export function BarisBackup({ nomor, uraian, satuan, baris, fokus, bolehUbah, proses, keterangan, pilihan, idBaris, onUbah, onKeterangan, onPilihAnalisa }: {
  nomor: string
  uraian: string
  satuan: string
  baris: BarisHitung[]
  /** Dibuka dari sel volumenya di RAB: langsung siap diketik. */
  fokus: boolean
  bolehUbah: boolean
  proses: boolean
  /** undefined = kolom keterangan tidak ditampilkan. */
  keterangan?: string
  /** Klik kanan dan centang per baris hitungan. */
  pilihan: TabelPilih
  idBaris: (n: number) => string
  onUbah: (baris: BarisHitung[]) => void
  onKeterangan: (teks: string) => void
  /** Pekerjaan tanpa satuan: buka pilihan analisa di tombolnya. undefined = tidak bisa memilih. */
  onPilihAnalisa?: (jangkar: HTMLElement) => void
}) {
  // Baris yang baru ditambah langsung siap diketik.
  const [barisBaru, setBarisBaru] = useState<number | null>(null)
  const isi = baris.length ? baris : [BARIS_KOSONG]
  const ubah = (n: number, x: Partial<BarisHitung>) => onUbah(isi.map((b, j) => (j === n ? { ...b, ...x } : b)))
  const total = hitungSemuaBaris(baris)
  const s = satuanTampil(satuan)
  const petunjuk = petunjukHitung(satuan)
  const bukanKg = !!satuan.trim() && satuan.trim().toLowerCase() !== 'kg'
  const gabung = isi.length

  return isi.map((b, n) => {
    const h = hitungBaris(b)
    const nama = n === 0 ? uraian : `${n + 1} ${uraian}`
    const koef = bacaAngka(b.koef ?? '').nilai
    const besi = KOEFISIEN_BESI.find((x) => x.koef === koef)
    return (
      <tr key={n} {...pilihan.baris(idBaris(n))} aria-label={n === 0 ? uraian : `Baris ${n + 1} ${uraian}`}>
        {pilihan.kotak(idBaris(n))}
        {n === 0 && <td rowSpan={gabung}>{nomor}</td>}
        {n === 0 && <td rowSpan={gabung} className="kiri kolom-uraian" style={{ overflowWrap: 'anywhere' }}>{uraian}</td>}
        <td className="p-0">
          {bolehUbah
            ? <input aria-label={`Nama baris ${nama}`} className="sel sel-isian" title={b.nama} maxLength={40} value={b.nama} disabled={proses} onChange={(e) => ubah(n, { nama: e.target.value })} />
            : <span className="sel">{baris.length ? b.nama : ''}</span>}
        </td>
        <td className="p-0 kiri">
          {bolehUbah ? (
            <>
              <div className="flex items-center">
                <input data-hitung={idBaris(n)} aria-label={`Perhitungan ${nama}`} className="sel sel-isian kiri min-w-0 flex-1" inputMode="decimal" placeholder={n === 0 ? petunjuk.isi : undefined} title={b.rumus ? undefined : `Contoh: ${petunjuk.contoh}`}
                  value={b.rumus} aria-invalid={!!h.galatRumus || undefined} autoFocus={barisBaru === n || (fokus && n === 0)} disabled={proses} onChange={(e) => ubah(n, { rumus: e.target.value })} />
                {n === 0 ? (
                  <button type="button" className="btn btn-sm btn-icon btn-ghost shrink-0" aria-label={`Tambah baris perhitungan ${uraian}`} title="Tambah baris perhitungan" disabled={proses}
                    onClick={() => { setBarisBaru(isi.length); onUbah([...isi, { ...BARIS_KOSONG, nama: namaBerikut(isi) }]) }}><Plus {...IKON} /></button>
                ) : (
                  <button type="button" className="btn btn-sm btn-icon btn-ghost shrink-0" aria-label={`Hapus baris perhitungan ${nama}`} title="Hapus baris" disabled={proses}
                    onClick={() => { setBarisBaru(null); onUbah(isi.filter((_, j) => j !== n)) }}><Trash2 {...IKON} /></button>
                )}
              </div>
              {h.galatRumus && <p className="field-error sel-galat">{h.galatRumus}</p>}
            </>
          ) : <span className="sel kiri">{b.rumus || '—'}</span>}
        </td>
        <td className="p-0">
          {bolehUbah ? (
            <>
              <div className="flex items-center">
                <input aria-label={`Koefisien besi ${nama}`} className="sel sel-isian min-w-0 flex-1" inputMode="decimal" value={b.koef ?? ''} aria-invalid={!!h.galatKoef || undefined}
                  disabled={proses} onChange={(e) => ubah(n, { koef: e.target.value || null })} />
                <span className="sel-pilih">
                  <ChevronDown {...IKON} />
                  <select aria-label={`Pilih besi ${nama}`} title="Pilih ukuran besi" disabled={proses} value={besi ? String(besi.koef) : ''}
                    onChange={(e) => ubah(n, { koef: e.target.value ? teksKoef(Number(e.target.value)) : null })}>
                    <option value="">{b.koef && !besi ? 'Isi manual' : 'Bukan besi'}</option>
                    {KOEFISIEN_BESI.map((x) => <option key={x.nama} value={x.koef}>{x.nama} mm ({teksKoef(x.koef)})</option>)}
                  </select>
                </span>
              </div>
              {besi && <p className="sel-ket sel-bawah">{besi.nama} mm</p>}
              {h.galatKoef && <p className="field-error sel-galat">{h.galatKoef}</p>}
            </>
          ) : <span className="sel">{b.koef ?? ''}{besi && <span className="sel-ket">{besi.nama} mm</span>}</span>}
        </td>
        <td>
          {h.nilai !== null && fmt(h.nilai)}
          {h.nilai !== null && b.koef !== null && <span className={`sel-ket block${bukanKg ? ' belum-diisi' : ''}`}>{bukanKg ? `kg, satuan ${s}` : 'kg'}</span>}
        </td>
        {n === 0 && (
          <>
            {!s && onPilihAnalisa ? (
              <td rowSpan={gabung} className="p-0">
                <button type="button" className="sel sel-analisa" aria-label={`Pilih analisa ${uraian}`} aria-haspopup="dialog" title="Pilih analisa, satuannya ikut terisi" disabled={proses} onClick={(e) => onPilihAnalisa(e.currentTarget)}>
                  <span className="sel-ket belum-diisi">Pilih analisa</span><ChevronDown {...IKON} />
                </button>
              </td>
            ) : <td rowSpan={gabung}>{s || <span className="sel-ket belum-diisi" title="Satuan mengikuti analisa yang dipilih perencana">Pilih analisa</span>}</td>}
            <td rowSpan={gabung} data-testid="vol-backup" className="font-semibold">
              {total.salah ? <span className="belum-diisi">Periksa</span> : total.nilai === null ? <span className="belum-diisi">Belum diisi</span> : fmt(total.nilai)}
            </td>
            {keterangan !== undefined && (
              <td rowSpan={gabung} className="p-0 kiri">
                {bolehUbah
                  ? <textarea aria-label={`Keterangan ${uraian}`} className="sel sel-isian sel-catatan kiri" rows={1} maxLength={500} placeholder="Tulis catatan" value={keterangan} disabled={proses} onChange={(e) => onKeterangan(e.target.value)} />
                  : <span className="sel kiri whitespace-pre-wrap">{keterangan || '—'}</span>}
              </td>
            )}
          </>
        )}
      </tr>
    )
  })
}
