// Satu tombol "Impor Excel": pilih file, web mengenali bentuknya sendiri, tampilkan pratinjau, lalu impor.
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Pustaka } from '../../lib/db-types'
import { angkaRupiah } from '../../lib/format'
import { lengkapDulu } from '../../layout/arahkan'
import { Dialog } from '../../layout/Dialog'
import type { AhspLengkap } from './api-pustaka'
import { imporRab } from './api-rab'
import { bacaWorkbook, unduhTemplate } from './excel-io'
import { kali, dariRupiah, keRupiah } from './desimal'
import { kategoriLama } from './impor-pintar'
import { kenaliFile, type IsiFile } from './kenali-file'
import { PratinjauTim } from './PratinjauTim'
import { LABEL_KATEGORI } from './rab-tabel-core'

export function ImporExcel(p: {
  proyekId: string; kantorId: string; daerah: string; tahun: number; pustaka: Pustaka[]
  /** Analisa yang boleh dipakai proyek ini; undefined = masih dimuat. */
  ahsp: AhspLengkap[] | undefined
  /** false = database belum mengenal kategori Management dan Sanitasi. */
  kategoriBaru: boolean
  /** Dijalankan sebelum jendela dibuka; false = belum boleh (alasannya sudah ditampilkan pemanggil). */
  siapBuka?: () => Promise<boolean>
  onSelesai: (ringkas: string) => unknown
}) {
  const [buka, setBuka] = useState(false)
  const [isi, setIsi] = useState<(IsiFile & { berkas: string }) | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tutup = () => { if (status) return; setBuka(false); setIsi(null); setGalat(null) }

  async function baca(f: File | undefined) {
    if (!f || !p.ahsp) return
    setIsi(null); setGalat(null); setStatus('Membaca file. File besar bisa 10 sampai 30 detik.')
    try {
      const h = kenaliFile(await bacaWorkbook(f), p.ahsp)
      if (h.jenis === 'asing') setGalat(h.pesan)
      else setIsi({ ...(p.kategoriBaru ? h : h.jenis === 'rab' ? { ...h, data: kategoriLama(h.data) } : { ...h, hasil: { ...h.hasil, sheetRab: h.hasil.sheetRab.map((s) => ({ ...s, menu: kategoriLama({ menu: [s.menu] }).menu[0] })) } }), berkas: f.name })
    } catch (e) {
      setGalat(e instanceof Error ? `File tidak bisa dibaca: ${e.message}` : 'File tidak bisa dibaca')
    } finally {
      setStatus(null)
    }
  }
  const selesai = async (ringkas: string) => { setBuka(false); setIsi(null); await p.onSelesai(ringkas) }

  return (
    <>
      <button type="button" className="btn" onClick={async () => { if (!p.siapBuka || await p.siapBuka()) setBuka(true) }}>Impor Excel</button>
      {buka && (
        <Dialog judul="Impor Excel" onTutup={tutup}>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`btn cursor-pointer${isi ? '' : ' btn-primary'}`}>
              {isi ? 'Ganti file' : 'Pilih file Excel'}
              <input type="file" accept=".xlsx" className="sr-only" aria-label="Pilih file Excel RAB" disabled={!!status || !p.ahsp}
                onChange={(e) => { void baca(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => void unduhTemplate('RAB', { kode: p.ahsp })}>Unduh template</button>
          </div>
          {!isi && <p className="form-ket">Bisa file RAB lengkap dari tim, template web, atau tabel RAB biasa. Isinya ditambahkan di bawah RAB yang sudah ada.</p>}
          {!p.ahsp && <p className="text-sm" role="status">Memuat daftar analisa</p>}
          {status && <p className="text-sm" role="status">{status}</p>}
          {galat && <p className="field-error" role="alert">{galat}</p>}
          {isi?.jenis === 'tim' && <PratinjauTim key={isi.berkas} {...p} hasil={isi.hasil} namaBerkas={isi.berkas} status={status} onStatus={setStatus} onBatal={tutup} onSelesai={selesai} />}
          {isi?.jenis === 'rab' && <PratinjauRab proyekId={p.proyekId} isi={isi} onBatal={tutup} onSelesai={selesai} />}
        </Dialog>
      )}
    </>
  )
}

function PratinjauRab({ proyekId, isi, onBatal, onSelesai }: { proyekId: string; isi: Extract<IsiFile, { jenis: 'rab' }>; onBatal: () => void; onSelesai: (r: string) => Promise<void> }) {
  const qc = useQueryClient()
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const { menu, item } = isi.data
  const per = menu.map((m, i) => ({ m, xs: item.filter((x) => x.menuIndex === i) }))
  const tanpa = item.filter((i) => !i.kode_ahsp).length
  const ringkas = `${menu.length} bangunan, ${item.length} item`
  async function impor() {
    if (!lengkapDulu([isi.galat.length > 0, 'Belum bisa diimpor. Perbaiki baris-baris ini di Excel, lalu pilih filenya lagi.', '#impor-galat'],
      [!item.length, 'File ini belum berisi pekerjaan. Isi dulu di Excel, lalu pilih filenya lagi.', '#impor-ringkas'])) return
    setProses(true)
    setGalat(null)
    try {
      await imporRab(proyekId, isi.data)
      await qc.invalidateQueries({ queryKey: ['rab', proyekId] })
      await onSelesai(`${ringkas} diimpor`)
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal mengimpor')
      setProses(false)
    }
  }
  return (
    <section className="space-y-3" aria-label="Pratinjau impor">
      {per.length > 0 && (
        <div className="overflow-x-auto">
          <table className="tabel tabel-rupiah w-full text-sm" aria-label="Isi file">
            <thead><tr><th scope="col" className="kiri">Bangunan</th><th scope="col">Kategori</th><th scope="col">Item</th><th scope="col">Belum ada analisa</th><th scope="col" className="kanan">Jumlah dari harga di file (Rp)</th></tr></thead>
            <tbody>
              {per.map(({ m, xs }, i) => (
                <tr key={i}>
                  <td className="kiri">{m.nama} ({m.jumlah} {m.satuan.toLowerCase()})</td><td>{LABEL_KATEGORI[m.kategori]}</td><td>{xs.length}</td>
                  <td>{xs.filter((x) => !x.kode_ahsp).length}</td>
                  <td className="kanan">{angkaRupiah(xs.reduce((s, x) => s + (x.harga_manual === null ? 0n : keRupiah(kali(x.volume, dariRupiah(x.harga_manual)))), 0n))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p id="impor-ringkas" className="text-sm">{ringkas} dari sheet {isi.sheet}.{tanpa > 0 && ` ${tanpa} item belum cocok dengan analisa mana pun; analisanya dipilih di tabel RAB setelah impor.`}</p>
      {isi.galat.length > 0 && (
        <div id="impor-galat" className="list-row text-sm space-y-1" role="alert">
          <p className="font-semibold">Perbaiki {isi.galat.length} baris ini di Excel, lalu pilih filenya lagi:</p>
          <ul className="list-disc pl-5">{isi.galat.slice(0, 50).map((g, i) => <li key={i}>Baris {g.baris}: {g.pesan}</li>)}</ul>
          {isi.galat.length > 50 && <p>dan {isi.galat.length - 50} baris lain.</p>}
        </div>
      )}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" disabled={proses} onClick={onBatal}>Batal</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void impor()}>{proses ? 'Mengimpor' : 'Impor ke RAB'}</button>
      </div>
    </section>
  )
}
