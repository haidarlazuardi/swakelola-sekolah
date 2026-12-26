// Logistik: material masuk/keluar (format BUKU MATERIAL klien), nomor urut BPB, dan sisa stok. Dicatat Admin (atau TL).
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { tanya } from '../../layout/Tanya'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { ringkasHasil, satuPerSatu } from '../../layout/pilih-baris-core'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { useSesi } from '../../auth/useSesi'
import { bacaAngka } from '../../lib/angka-ketik'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { kebutuhanSumberDaya } from '../ahsp-rab/ahsp-core'
import { PilihSatuan } from '../ahsp-rab/PilihSatuan'
import { useRab } from '../ahsp-rab/api-rab'
import { unduhBuffer } from '../ahsp-rab/excel-io'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { namaFileDokumen } from '../dokumen/nama-file'
import { hapusMaterial, tambahMaterial, ubahMaterial, useKeuangan } from '../keuangan/api-keuangan'
import { hariIniIso } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { bukuMaterialKeExcel } from './excel-logistik'
import { bukuMaterial, nomorBpbBerikut } from './logistik-core'

const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })

const kosong = () => ({ tanggal: hariIniIso(), jenis: 'masuk' as 'masuk' | 'keluar', nama: '', satuan: '', volume: '', bpb: '', keterangan: '' })

export function HalamanLogistik() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qK = useKeuangan(proyekId)
  const qR = useRab(proyekId)
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'kelola_keuangan') || tl
  const [f, setF] = useState(kosong)
  /** Mutasi yang sedang diubah lewat form; null = mencatat mutasi baru. */
  const [ubahId, setUbahId] = useState<string | null>(null)
  const [asli, setAsli] = useState('')
  const kotor = ubahId ? JSON.stringify(f) !== asli : !!(f.nama.trim() || f.volume.trim() || f.keterangan.trim())
  usePenjagaKeluar(kotor, { simpan: () => catat() })
  const [pilih, setPilih] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)

  if (qP.isLoading || qK.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat logistik" />
  if (!qP.data || !qK.data) return <GalatMuat teks="Logistik tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const mutasi = qK.data.material
  const buku = bukuMaterial(mutasi)
  const bpb = f.bpb || (ubahId ? '' : nomorBpbBerikut(mutasi))
  const bahanRab = qR.data ? kebutuhanSumberDaya(keBarisRab(qR.data.item, qR.data.komponen)).filter((k) => k.jenis === 'bahan') : []
  const saran = new Map<string, string>()
  for (const b of buku) saran.set(b.nama, b.satuan)
  for (const k of bahanRab) if (!saran.has(k.nama)) saran.set(k.nama, k.satuan)
  const aktif = buku.find((b) => b.kunci === pilih) ?? buku[0]

  async function jalankan(fn: () => Promise<unknown>) {
    setGalat(null); setProses(true)
    try { await fn(); await qc.invalidateQueries({ queryKey: ['keuangan', proyekId] }); return true }
    catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan'); return false }
    finally { setProses(false) }
  }

  async function catat(): Promise<boolean> {
    const v = bacaAngka(f.volume).nilai ?? NaN
    if (!lengkapDulu([!f.nama.trim(), 'Isi nama materialnya dulu', '#lg-nama'], [!f.satuan.trim(), 'Pilih satuannya dulu', '#lg-satuan'], [!(v > 0), 'Isi volume lebih dari 0', '#lg-volume'])) return false
    const isi = {
      tanggal: f.tanggal, nama: f.nama.trim(), satuan: f.satuan.trim(), jenis: f.jenis, volume: v,
      keterangan: f.keterangan.trim(), nomor_bpb: f.jenis === 'masuk' ? bpb.trim() : '',
    }
    const ok = await jalankan(() => (ubahId ? ubahMaterial(ubahId, isi) : tambahMaterial({ proyek_id: proyekId, ...isi })))
    if (!ok) return false
    if (ubahId) selesaiUbah()
    else setF({ ...f, nama: '', satuan: '', volume: '', bpb: '', keterangan: '' })
    return true
  }
  const selesaiUbah = () => { setUbahId(null); setAsli(''); setF(kosong()); setGalat(null) }
  async function ubah(id: string) {
    const m = mutasi.find((x) => x.id === id)
    if (!m || (kotor && !await tanya('Buka mutasi ini? Isian yang belum disimpan akan hilang.', { ya: 'Buka', bahaya: true }))) return
    const isi = { tanggal: m.tanggal, jenis: m.jenis, nama: m.nama, satuan: m.satuan, volume: String(m.volume).replace('.', ','), bpb: m.nomor_bpb, keterangan: m.keterangan }
    setF(isi); setAsli(JSON.stringify(isi)); setUbahId(id); setGalat(null)
    document.getElementById('lg-form')?.scrollIntoView?.({ block: 'center' })
  }

  const hapus = async (r: { id: string }) => { if (await tanya('Hapus mutasi ini?')) void jalankan(() => hapusMaterial(r.id)) }
  async function hapusBanyak(ids: string[]) {
    if (!await tanya(`Hapus ${ids.length} mutasi ${aktif.nama}? Tidak bisa dikembalikan.`)) return
    let hasil: string | null = null
    await jalankan(async () => { const h = await satuPerSatu(ids, hapusMaterial); if (h.gagal.length) hasil = ringkasHasil(h, 'mutasi') })
    if (hasil) setGalat(hasil)
  }
  const bukuPer = new Map(buku.map((b) => [b.kunci, b]))
  const mutasiPer = new Map((aktif?.baris ?? []).map((r) => [r.id, r]))

  async function unduh() {
    const cari = (p: string) => qP.data!.pejabat.find((x) => x.peran === p)
    const buf = await bukuMaterialKeExcel({
      buku, lokasi: proyek.kabupaten ?? '', jabatanKepala: `Kepala ${proyek.nama_sekolah}`,
      pejabat: { kepala_sekolah: cari('kepala_sekolah')?.nama, nip_kepala: cari('kepala_sekolah')?.nip, pelaksana: cari('pelaksana')?.nama, sekretaris: cari('sekretaris')?.nama },
    })
    unduhBuffer(buf, namaFileDokumen('Buku Material', proyek.nama_sekolah).replace(/\.pdf$/, '.xlsx'))
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Logistik</h1>
        <Link to={`/proyek/${proyekId}/keuangan/cetak/material`} className="btn btn-sm">Cetak buku material</Link>
        <button type="button" className="btn btn-sm" onClick={() => { if (lengkapDulu([!buku.length, 'Belum ada mutasi material untuk diunduh. Catat dulu materialnya.', boleh ? '#lg-nama' : null])) void unduh() }}>Unduh Excel</button>
      </div>

      {boleh && (
        <div id="lg-form" className="card space-y-3">
        <h2 className="font-semibold">{ubahId ? 'Ubah mutasi' : 'Catat mutasi material'}</h2>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-6 items-end">
          <div><label className="label" htmlFor="lg-tanggal">Tanggal</label>
            <input id="lg-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></div>
          <div><label className="label" htmlFor="lg-jenis">Mutasi</label>
            <select id="lg-jenis" className="input" value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value as 'masuk' | 'keluar' })}>
              <option value="masuk">Masuk</option><option value="keluar">Keluar/terpakai</option>
            </select></div>
          <div className="col-span-2"><label className="label" htmlFor="lg-nama">Material</label>
            <input id="lg-nama" className="input" list="lg-daftar" value={f.nama}
              onChange={(e) => { const nama = e.target.value; setF({ ...f, nama, satuan: f.satuan || saran.get(nama) || '' }) }} />
            <datalist id="lg-daftar">{[...saran.keys()].map((n) => <option key={n} value={n} />)}</datalist></div>
          <div><label className="label" htmlFor="lg-satuan">Satuan</label>
            <PilihSatuan id="lg-satuan" jenis="bahan" value={f.satuan} onChange={(v) => setF({ ...f, satuan: v })} /></div>
          <div><label className="label" htmlFor="lg-volume">Volume</label>
            <input id="lg-volume" className="input num" inputMode="decimal" value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })} /></div>
          {f.jenis === 'masuk' && (
            <div><label className="label" htmlFor="lg-bpb">No. BPB</label>
              <input id="lg-bpb" className="input" value={bpb} onChange={(e) => setF({ ...f, bpb: e.target.value })} /></div>
          )}
          <div className={`col-span-2 md:col-span-4 ${f.jenis === 'masuk' ? 'xl:col-span-5' : 'xl:col-span-6'}`}><label className="label" htmlFor="lg-ket">Keterangan</label>
            <input id="lg-ket" className="input" value={f.keterangan} placeholder={f.jenis === 'keluar' ? 'Dipakai untuk pekerjaan …' : 'Dari toko …'} onChange={(e) => setF({ ...f, keterangan: e.target.value })} /></div>
        </div>
          <div className="flex justify-end gap-2">
            {ubahId && <button type="button" className="btn" onClick={selesaiUbah}>Batal</button>}
            <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void catat()}>{ubahId ? 'Simpan perubahan' : 'Catat mutasi'}</button>
          </div>
        </div>
      )}
      {galat && <p className="field-error" role="alert">{galat}</p>}

      <PilihBaris urut={buku.map((b) => b.kunci)} sebutan="material" label={(id) => bukuPer.get(id)!.nama}
        aksi={(id) => [{ label: 'Lihat buku materialnya', jalankan: () => { setPilih(id); document.getElementById('lg-buku')?.scrollIntoView?.({ block: 'center' }) } }]}
        salin={{ kepala: ['Material', 'Satuan', 'Masuk', 'Keluar', 'Sisa'], baris: (id) => { const b = bukuPer.get(id)!; return [b.nama, satuanTampil(b.satuan), b.masuk, b.keluar, b.sisa] } }}>
      {(t) => (<>
      {buku.length > 0 && <div className="flex justify-end">{t.tombol()}</div>}
      <div className="overflow-x-auto">
        <table className="tabel w-full text-sm" aria-label="Sisa stok material">
          <thead><tr>{t.kepala}<th className="p-2 text-left">Material</th><th className="p-2">Sat</th><th className="p-2 text-right">Masuk</th><th className="p-2 text-right">Keluar</th><th className="p-2 text-right">Sisa</th></tr></thead>
          <tbody>
            {buku.length === 0 && <tr><td colSpan={6} className="p-2" style={{ color: 'var(--text-secondary)' }}>Belum ada mutasi material.</td></tr>}
            {buku.map((b) => (
              <tr key={b.kunci} {...t.baris(b.kunci)}>
                {t.kotak(b.kunci)}
                <td className="p-2">{b.nama}</td><td className="p-2 text-center">{satuanTampil(b.satuan)}</td>
                <td className="p-2 num">{angka(b.masuk)}</td><td className="p-2 num">{angka(b.keluar)}</td>
                <td className="p-2 num">{b.sisa < 0 ? <span className="badge bad" title="Keluar melebihi masuk">{angka(b.sisa)}</span> : angka(b.sisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>)}
      </PilihBaris>

      {aktif && (
        <div className="card space-y-3">
          <div className="max-w-sm"><label className="label" htmlFor="lg-buku">Buku material</label>
            <select id="lg-buku" className="input" value={aktif.kunci} onChange={(e) => setPilih(e.target.value)}>
              {buku.map((b) => <option key={b.kunci} value={b.kunci}>{b.nama} ({satuanTampil(b.satuan)})</option>)}
            </select></div>
          <PilihBaris key={aktif.kunci} urut={aktif.baris.map((r) => r.id)} sebutan="mutasi" label={(id) => `mutasi ${aktif.nama} nomor ${mutasiPer.get(id)!.no}`}
            aksi={(id) => aksiAda(boleh && { label: 'Ubah mutasi', jalankan: () => void ubah(id) }, boleh && { label: 'Hapus mutasi', bahaya: true, jalankan: () => hapus({ id }) })}
            aksiBanyak={(ids) => aksiAda(boleh && { label: 'Hapus', bahaya: true, jalankan: () => void hapusBanyak(ids) })}
            salin={{ kepala: ['No', 'Tanggal', 'No. urut BPB', 'Masuk', 'Keluar', 'Sisa', 'Satuan', 'Keterangan'], baris: (id) => { const r = mutasiPer.get(id)!; return [r.no, formatTanggal(r.tanggal), r.nomor_bpb, r.masuk, r.keluar, r.sisa, satuanTampil(aktif.satuan), r.keterangan] } }}>
          {(t) => (<>
          <div className="flex justify-end">{t.tombol()}</div>
          <div className="overflow-x-auto">
            <table className="tabel w-full text-sm" aria-label={`Buku material ${aktif.nama}`}>
              <thead>
                <tr>{t.kepala}<th className="p-2">No</th><th className="p-2">Tanggal</th><th className="p-2">No. urut BPB</th><th className="p-2 text-right">Masuk</th><th className="p-2 text-right">Keluar</th><th className="p-2 text-right">Sisa</th><th className="p-2 text-left">Keterangan</th>{boleh && <th className="p-2"><span className="sr-only">Aksi</span></th>}</tr>
              </thead>
              <tbody>
                {aktif.baris.map((r) => (
                  <tr key={r.id} {...t.baris(r.id)}>
                    {t.kotak(r.id)}
                    <td className="p-2 text-center num">{r.no}</td><td className="p-2 text-center">{formatTanggal(r.tanggal)}</td><td className="p-2 text-center">{r.nomor_bpb}</td>
                    <td className="p-2 num">{r.masuk == null ? '' : `${angka(r.masuk)} ${satuanTampil(aktif.satuan)}`}</td>
                    <td className="p-2 num">{r.keluar == null ? '' : `${angka(r.keluar)} ${satuanTampil(aktif.satuan)}`}</td>
                    <td className="p-2 num">{angka(r.sisa)}</td><td className="p-2">{r.keterangan}</td>
                    {boleh && (
                      <td className="p-2 text-right whitespace-nowrap">
                        <button type="button" className="btn btn-icon btn-ghost" aria-label={`Ubah mutasi ${aktif.nama} ${formatTanggal(r.tanggal)}`} onClick={() => void ubah(r.id)}>
                          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label={`Hapus mutasi ${aktif.nama} ${formatTanggal(r.tanggal)}`}
                          onClick={() => hapus(r)}>
                          <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>)}
          </PilihBaris>
        </div>
      )}
    </section>
  )
}
