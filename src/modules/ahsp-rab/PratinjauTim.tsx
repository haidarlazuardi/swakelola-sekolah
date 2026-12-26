// Impor RAB lengkap dari file Excel tim: harga material/upah/alat per kategori dan analisa masuk pustaka acuan baru
// (nama file/sekolah), pustaka itu jadi acuan RAB proyek, lalu sheet RAB terpilih menjadi bangunan di RAB.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Pustaka } from '../../lib/db-types'
import { formatRupiah } from '../../lib/format'
import { buatPustaka, imporAhsp, imporSumberDaya } from './api-pustaka'
import { imporRab, simpanPengaturan } from './api-rab'
import { keImporRab, type HasilWorkbook } from './impor-workbook'
import { LABEL_KATEGORI } from './rab-tabel-core'

const potong = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

export function PratinjauTim(p: {
  proyekId: string; kantorId: string; daerah: string; tahun: number; pustaka: Pustaka[]
  hasil: HasilWorkbook; namaBerkas: string
  /** Langkah yang sedang berjalan; tampil di dialog impor. */
  status: string | null; onStatus: (s: string | null) => void
  onBatal: () => void; onSelesai: (ringkas: string) => unknown
}) {
  const qc = useQueryClient()
  const { hasil } = p
  const [pilih, setPilih] = useState<Set<string>>(() => new Set(hasil.sheetRab.filter((s) => s.dirujukRekap).map((s) => s.sheet)))
  const [nama, setNama] = useState(() => `Excel ${hasil.info.namaSekolah ?? p.namaBerkas.replace(/\.xlsx$/i, '')} ${hasil.info.tahun ?? p.tahun}`.replace(/\s+/g, ' ').trim().slice(0, 80))
  const [galat, setGalat] = useState<string | null>(null)
  const sibuk = p.status !== null
  const setStatus = p.onStatus

  async function impor() {
    if (!pilih.size || !nama.trim()) return
    setGalat(null)
    let langkah = 'pustaka'
    try {
      setStatus('Menyiapkan pustaka acuan…')
      const ada = p.pustaka.find((x) => x.nama.trim().toLowerCase() === nama.trim().toLowerCase() && x.jenis === 'acuan')
      const pustakaId = ada ? ada.id : (await buatPustaka(p.kantorId, nama.trim())).id
      langkah = 'harga material dan upah'
      for (const [i, bagian] of potong(hasil.sumberDaya, 400).entries()) {
        setStatus(`Menyimpan harga material dan upah… (${i * 400 + bagian.length}/${hasil.sumberDaya.length})`)
        await imporSumberDaya(bagian, p.daerah, p.tahun, pustakaId)
      }
      langkah = 'analisa'
      for (const [i, bagian] of potong(hasil.ahsp, 150).entries()) {
        setStatus(`Menyimpan analisa… (${i * 150 + bagian.length}/${hasil.ahsp.length})`)
        await imporAhsp(bagian, pustakaId)
      }
      langkah = 'pengaturan RAB'
      setStatus('Memasang pustaka acuan RAB…')
      await simpanPengaturan(p.proyekId, p.daerah, p.tahun, pustakaId)
      langkah = 'RAB'
      setStatus('Menyusun RAB…')
      await imporRab(p.proyekId, keImporRab(hasil, [...pilih]))
      await qc.invalidateQueries({ predicate: (q) => ['pustaka', 'sumber_daya', 'harga_dasar', 'ahsp', 'rab'].includes(String(q.queryKey[0])) })
      setStatus(null)
      const dipilih = hasil.sheetRab.filter((x) => pilih.has(x.sheet))
      await p.onSelesai(`${dipilih.length} bangunan, ${dipilih.reduce((n, x) => n + x.item.length, 0)} item diimpor`)
    } catch (e) {
      setGalat(`Gagal menyimpan ${langkah}: ${e instanceof Error ? e.message : 'coba lagi'}`)
    } finally {
      setStatus(null)
    }
  }

  const jumlah = (j: string) => hasil.sumberDaya.filter((s) => s.jenis === j).length
  const kategori = new Set(hasil.sumberDaya.filter((s) => s.jenis === 'bahan' && s.kategori).map((s) => s.kategori)).size
  const alihkan = (sheet: string) => setPilih((x) => { const y = new Set(x); if (y.has(sheet)) y.delete(sheet); else y.add(sheet); return y })

  return (
        <section className="space-y-3" aria-label="Pratinjau impor Excel tim">
          <ul className="text-sm space-y-1">
            <li>Harga dasar: {jumlah('bahan')} material dalam {kategori} kategori, {jumlah('upah')} upah, {jumlah('alat')} alat · harga untuk {p.daerah} {p.tahun}</li>
            <li>Analisa: {hasil.ahsp.length} analisa{hasil.ahsp.some((a) => a.overhead_persen > 0) ? ` (${hasil.ahsp.filter((a) => a.overhead_persen > 0).length} dengan overhead + profit)` : ''}</li>
          </ul>
          <div>
            <label className="label" htmlFor="iw-nama">Nama kumpulan analisa resmi</label>
            <input id="iw-nama" className="input" value={nama} maxLength={80} disabled={sibuk} onChange={(e) => setNama(e.target.value)} />
            <p className="form-ket">Harga dasar dan analisa dari file disimpan dengan nama ini lalu dipakai untuk RAB proyek. Nama yang sudah ada diperbarui.</p>
          </div>
          <fieldset id="iw-sheet" className="space-y-1">
            <legend className="label">Sheet RAB yang diimpor (satu sheet = satu bangunan)</legend>
            {hasil.sheetRab.map((s) => (
              <label key={s.sheet} className="flex items-start gap-2 text-sm list-row cursor-pointer">
                <input type="checkbox" className="mt-1" checked={pilih.has(s.sheet)} disabled={sibuk} onChange={() => alihkan(s.sheet)}
                  aria-label={`${s.menu.nama} · ${s.sheet}`} />
                <span className="grow">
                  <span className="font-semibold">{LABEL_KATEGORI[s.menu.kategori]} · {s.menu.nama} ({s.menu.jumlah} {s.menu.satuan.toLowerCase()})</span>
                  <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Sheet {s.sheet} · {s.item.length} item ({s.item.filter((i) => i.kode_ahsp).length} memakai analisa) · total Excel <span className="num">{formatRupiah(Number(s.total))}</span>
                  </span>
                </span>
                {s.dirujukRekap && <span className="badge ok">Dirujuk rekap</span>}
                {s.tersembunyi && <span className="badge">Tersembunyi di Excel</span>}
              </label>
            ))}
          </fieldset>
          {hasil.peringatan.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer">{hasil.peringatan.length} catatan impor (harga yang beda, baris yang dilewati)</summary>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">{hasil.peringatan.slice(0, 80).map((x, i) => <li key={i}>{x}</li>)}</ul>
              {hasil.peringatan.length > 80 && <p className="form-ket">… dan {hasil.peringatan.length - 80} catatan lain.</p>}
            </details>
          )}
          {galat && <p className="field-error" role="alert">{galat}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn" disabled={sibuk} onClick={p.onBatal}>Batal</button>
            <button type="button" className="btn btn-primary" disabled={sibuk} onClick={() => {
              if (lengkapDulu([!nama.trim(), 'Isi nama kumpulan analisa dulu', '#iw-nama'], [!pilih.size, 'Centang sheet RAB yang mau diimpor', '#iw-sheet input', { salahSatu: true }])) void impor()
            }}>Impor ke RAB</button>
          </div>
        </section>
  )
}
