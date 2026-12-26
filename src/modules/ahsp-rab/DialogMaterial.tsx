// Ubah satu sumber daya: nama, kategori, dan satuan; gabungkan yang dobel; hapus yang tidak dipakai.
// Isi kumpulan resmi mengikuti dokumennya, jadi di sana hanya kategorinya yang bisa diubah.
import { useState } from 'react'
import { tanya } from '../../layout/Tanya'
import type { SumberDaya } from '../../lib/db-types'
import { angkaRupiah, satuanTampil } from '../../lib/format'
import { lengkapDulu } from '../../layout/arahkan'
import { Dialog } from '../../layout/Dialog'
import { gabungSumberDaya, hapusSumberDaya, ubahSumberDaya, type AhspLengkap } from './api-pustaka'
import { cariMirip, CONTOH_NAMA, kategoriTampil, LABEL_JENIS_SD, rapikanNama, samaNama } from './material-core'
import { PilihKategori } from './PilihKategori'
import { PilihSatuan } from './PilihSatuan'
import { samaSatuan } from './satuan-core'

export function DialogMaterial(p: {
  sd: SumberDaya
  resmi: boolean
  /** Langsung membuka bagian penggabungan. */
  gabungAwal?: boolean
  /** Sumber daya yang boleh jadi tujuan penggabungan (kumpulan ini dan kumpulan resmi). */
  semua: SumberDaya[]
  ahsp: AhspLengkap[]
  harga: Map<string, bigint>
  /** Mis. "Kota Bogor 2026". */
  ketHarga: string
  pilihanKategori: string[]
  onSelesai: (pesan: string) => void
  onTutup: () => void
}) {
  const { sd } = p
  const [nama, setNama] = useState(sd.nama)
  const [satuan, setSatuan] = useState(sd.satuan)
  const kategoriAwal = kategoriTampil(sd)
  const [kategori, setKategori] = useState(kategoriAwal)
  const [gabung, setGabung] = useState(!!p.gabungAwal)
  const [cari, setCari] = useState('')
  const [tujuan, setTujuan] = useState<SumberDaya | null>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)

  const pemakai = p.ahsp.filter((a) => a.komponen.some((k) => k.sumber_daya_id === sd.id))
  const sejenis = p.semua.filter((s) => s.id !== sd.id && s.jenis === sd.jenis)
  const kembar = sejenis.find((s) => s.nama !== sd.nama && samaSatuan(s.satuan, satuan) && samaNama(s.nama, nama))
  const calon = sejenis.filter((s) => samaSatuan(s.satuan, sd.satuan))
  const q = cari.trim().toLowerCase()
  const tampil = q ? calon.filter((s) => s.nama.toLowerCase().includes(q) || s.kode.toLowerCase().includes(q)).slice(0, 8) : cariMirip(sd.nama, sd.jenis, calon, 5)
  const berubah = nama !== sd.nama || satuan !== sd.satuan || kategori !== kategoriAwal
  const rp = (id: string) => { const h = p.harga.get(id); return h === undefined ? 'belum ada harga' : `Rp ${angkaRupiah(h)}` }

  async function jalankan(kerja: () => Promise<void>, pesan: string) {
    setProses(true)
    setGalat(null)
    try {
      await kerja()
      p.onSelesai(pesan)
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
      setProses(false)
    }
  }
  const siap = () => lengkapDulu(
    [!nama.trim(), 'Isi uraian dulu', '#um-nama'], [!kategori.trim(), 'Pilih kategori dulu', '#um-kategori'], [!satuan.trim(), 'Pilih satuan dulu', '#um-satuan'],
    [!berubah, 'Belum ada yang diubah', p.resmi ? '#um-kategori' : '#um-nama'])
  const simpan = () => siap() && jalankan(() => ubahSumberDaya(sd.id, {
    ...(p.resmi ? {} : { nama: rapikanNama(nama), satuan: satuan.trim() }),
    ...(kategori !== kategoriAwal ? { kategori: kategori.trim() } : {}),
  }), `${rapikanNama(nama)} tersimpan`)
  const hapus = async () => {
    if (!lengkapDulu([pemakai.length > 0, `Masih dipakai di ${pemakai.length} analisa. Gabungkan dengan yang lain dulu supaya analisanya beralih.`, '#um-gabung'])) return
    if (await tanya(`Hapus ${sd.nama} beserta harga dasarnya di semua daerah dan tahun?`)) void jalankan(() => hapusSumberDaya(sd.id), `${sd.nama} dihapus`)
  }

  return (
    <Dialog judul={`Ubah ${sd.kode}`} onTutup={p.onTutup}>
      <p className="form-ket">{LABEL_JENIS_SD[sd.jenis]}, {rp(sd.id)} di {p.ketHarga}. {pemakai.length ? `Dipakai di ${pemakai.length} analisa.` : 'Belum dipakai di analisa.'}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="um-nama">Uraian</label>
          <input id="um-nama" className="input" value={nama} readOnly={p.resmi} onChange={(e) => setNama(e.target.value)} />
          {p.resmi ? <p className="form-ket mt-1">Nama dan satuan mengikuti dokumen resmi.</p>
            : kembar ? <p className="field-error">Sudah ada {kembar.kode} {kembar.nama}. Gabungkan saja bila barangnya sama.</p>
              : <p className="form-ket mt-1">Urutannya jenis, ukuran, lalu merek. Contoh: {CONTOH_NAMA}</p>}
        </div>
        <div>
          <label className="label" htmlFor="um-kategori">Kategori</label>
          <PilihKategori id="um-kategori" pilihan={p.pilihanKategori} value={kategori} onChange={setKategori} />
        </div>
        <div>
          <label className="label" htmlFor="um-satuan">Satuan</label>
          <PilihSatuan id="um-satuan" jenis={sd.jenis} value={satuan} disabled={p.resmi} onChange={setSatuan} />
          {!samaSatuan(satuan, sd.satuan) && satuan.trim() && <p className="field-error">Harga dan koefisien tidak ikut dihitung ulang</p>}
        </div>
      </div>
      {gabung && (
        <div className="grup-form space-y-2">
          {!tujuan ? (
            <>
              <label className="label" htmlFor="um-cari">Gabungkan ke</label>
              <input id="um-cari" className="input" autoFocus autoComplete="off" value={cari} placeholder="Cari kode atau uraian" onChange={(e) => setCari(e.target.value)} />
              {tampil.map((s) => (
                <button key={s.id} type="button" className="popover-pilihan" onClick={() => setTujuan(s)}>
                  <span className="grow">{s.nama} <span className="popover-ket">{s.kode}</span></span><span className="num whitespace-nowrap">{rp(s.id)} / {satuanTampil(s.satuan)}</span>
                </button>
              ))}
              {!tampil.length && <p className="form-ket">{q ? 'Tidak ada yang cocok.' : 'Ketik untuk mencari.'} Hanya yang satuannya sama ({satuanTampil(sd.satuan)}) yang bisa dipilih.</p>}
            </>
          ) : (
            <>
              <p className="text-sm">{pemakai.length ? `${pemakai.length} analisa yang memakai ${sd.nama} beralih ke ` : `${sd.nama} digabung ke `}<strong>{tujuan.kode} {tujuan.nama}</strong>, lalu {sd.kode} dihapus dari daftar.</p>
              <p className="text-sm">Harga di {p.ketHarga}: {p.harga.has(tujuan.id) || !p.harga.has(sd.id) ? `${rp(sd.id)} menjadi ${rp(tujuan.id)}` : `${rp(sd.id)}, disalin karena ${tujuan.kode} belum punya harga`}. RAB yang belum terkunci ikut berubah, yang sudah terkunci tetap.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className="btn" disabled={proses} onClick={() => setTujuan(null)}>Ganti pilihan</button>
                <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void jalankan(() => gabungSumberDaya(sd.id, tujuan.id), `${sd.nama} digabung ke ${tujuan.nama}`)}>{proses ? 'Menggabungkan' : 'Gabungkan'}</button>
              </div>
            </>
          )}
        </div>
      )}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {!p.resmi && (
          <>
            <button id="um-gabung" type="button" className="btn" aria-expanded={gabung} disabled={proses} onClick={() => { setGabung(!gabung); setTujuan(null) }}>{gabung ? 'Batal gabung' : 'Gabungkan dengan yang lain'}</button>
            <button type="button" className="btn btn-ghost btn-danger" disabled={proses} onClick={hapus}>Hapus</button>
          </>
        )}
        {!gabung && <button type="button" className="btn btn-primary ml-auto" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan' : 'Simpan'}</button>}
      </div>
    </Dialog>
  )
}
