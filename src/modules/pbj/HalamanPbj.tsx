// Rantai PBJ per pembelian: daftar paket + editor tujuh langkah (perencanaan s.d. bukti bayar).
import { lengkapDulu } from '../../layout/arahkan'
import { useMemo, useState, type ReactNode } from 'react'
import { tanya } from '../../layout/Tanya'
import { InputRupiah } from '../../layout/InputRupiah'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { izinkanPindah, usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah, formatTanggal, rupiahKetik, satuanTampil } from '../../lib/format'
import { kebutuhanSumberDaya } from '../ahsp-rab/ahsp-core'
import { useRab } from '../ahsp-rab/api-rab'
import { PilihSatuan } from '../ahsp-rab/PilihSatuan'
import { SKALA } from '../ahsp-rab/desimal'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { simpanTransaksi, tambahMaterialBanyak, useKeuangan, type DataKeuangan } from '../keuangan/api-keuangan'
import { butuhSpk } from '../keuangan/bukti-core'
import { kekuranganSaldo, LABEL_KATEGORI_TRX, type Kas, type KategoriTrx } from '../keuangan/keuangan-core'
import { nomorBukuBaru } from '../keuangan/kuitansi-core'
import { nomorBpbBerikut } from '../logistik/logistik-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hapusPbj, simpanPbj, usePbj } from './api-pbj'
import {
  barangUntukLogistik, hargaAkhir, langkahPbj, pbjKosong, penyediaTermurah, periksaPbj, totalNego, totalPenawaran,
  type KunciLangkah, type Pbj, type PbjItem,
} from './pbj-core'

const rp = (n: number | null) => (n === null ? '—' : formatRupiah(n))
const DOK: Partial<Record<KunciLangkah, string>> = {
  perencanaan: 'perencanaan', pembandingan: 'pembandingan', negosiasi: 'negosiasi', pemesanan: 'pemesanan', pemeriksaan: 'pemeriksaan', bast: 'bast',
}
/** Jumlah barang: koma = desimal; titik = ribuan hanya bila diikuti tepat tiga angka ("1.250"), selain itu desimal ("2.5"). */
export const angka = (s: string) => {
  const t = s.trim()
  const ribuan = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)
  const n = Number(ribuan ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const teksAngka = (n: number) => (n ? String(n).replace('.', ',') : '')

function useBolehPbj(proyekId: string) {
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const tl = !!pengguna?.team_leader
  return bisa({ teamLeader: tl, jabatan }, 'kelola_keuangan') || tl
}

export function HalamanPbj() {
  const { id, pbjId } = useParams()
  return pbjId ? <EditorPbj proyekId={id!} pbjId={pbjId} /> : <DaftarPbj proyekId={id!} />
}

function DaftarPbj({ proyekId }: { proyekId: string }) {
  const q = usePbj(proyekId)
  const qP = useProyek(proyekId)
  const boleh = useBolehPbj(proyekId)
  if (q.isLoading || qP.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat PBJ" />
  if (q.isError) return <p className="list-row text-sm" role="alert">{(q.error as Error).message}</p>
  const daftar = [...(q.data ?? [])].sort((a, b) => b.tanggal_perencanaan.localeCompare(a.tanggal_perencanaan))
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">PBJ</h1>
        {boleh && <Link to={`/proyek/${proyekId}/pbj/baru`} className="btn btn-primary btn-sm">Paket PBJ baru</Link>}
      </div>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        Satu paket = satu pembelian. Tiap paket menghasilkan tujuh bukti PBJ: perencanaan, hasil pembandingan, negosiasi, surat pemesanan, surat hasil pemeriksaan, berita acara serah terima, dan bukti pembayaran.
      </p>
      {daftar.length === 0 && <p className="card text-sm">Belum ada paket PBJ.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {daftar.map((p) => {
          const l = langkahPbj(p)
          const n = l.filter((x) => x.selesai).length
          const total = totalNego(p)
          return (
            <Link key={p.id} to={`/proyek/${proyekId}/pbj/${p.id}`} className="list-row block space-y-1">
              <span className="flex items-start gap-2">
                <span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{p.kategori}</span>
                <span className={`badge ${n === 7 ? 'ok' : 'warn'} ml-auto num`}>{n}/7 langkah</span>
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                {formatTanggal(p.tanggal_perencanaan)} · {p.item.length} barang · {total !== null ? `nilai ${rp(total)}` : `alokasi ${rp(p.alokasi)}`}
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                {l.find((x) => !x.selesai)?.label ? `Berikutnya: ${l.find((x) => !x.selesai)!.label.toLowerCase()}` : 'Lengkap'}
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function Bagian({ judul, cetak, selesai, children }: { judul: string; cetak?: string; selesai?: boolean; children: ReactNode }) {
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold mr-auto">{judul}</h2>
        {selesai !== undefined && <span className={`badge ${selesai ? 'ok' : ''}`}>{selesai ? 'Lengkap' : 'Belum'}</span>}
        {cetak && <Link to={cetak} className="btn btn-sm btn-ghost">Cetak</Link>}
      </div>
      {children}
    </section>
  )
}

function Bidang({ id, label, children, lebar }: { id: string; label: string; children: ReactNode; lebar?: boolean }) {
  return <div className={lebar ? 'sm:col-span-2' : undefined}><label className="label" htmlFor={id}>{label}</label>{children}</div>
}

function EditorPbj({ proyekId, pbjId }: { proyekId: string; pbjId: string }) {
  const q = usePbj(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qK = useKeuangan(proyekId)
  const boleh = useBolehPbj(proyekId)
  // Paket baru dibuat sekali: id yang berganti akan memasang ulang form dan menghapus isiannya
  const [kosong] = useState(() => pbjKosong(proyekId, hariIniIso()))
  if (q.isLoading || qP.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat PBJ" />
  const ada = q.data?.find((x) => x.id === pbjId)
  if (pbjId !== 'baru' && !ada) return <p className="list-row text-sm" role="alert">Paket PBJ tidak ditemukan.</p>
  const awal = ada ?? { ...kosong, lokasi_serah: qP.data?.proyek.nama_sekolah ?? '' }
  return <FormPbj key={awal.id} awal={awal} baru={!ada} boleh={boleh} rab={qR.data} keu={qK.data} />
}

type Rab = ReturnType<typeof useRab>['data']

function FormPbj({ awal, baru, boleh, rab, keu }: { awal: Pbj; baru: boolean; boleh: boolean; rab: Rab; keu: DataKeuangan | undefined }) {
  const trx = keu?.transaksi ?? []
  const material = keu?.material ?? []
  const qc = useQueryClient()
  const nav = useNavigate()
  const [p, setP] = useState<Pbj>(awal)
  const [galat, setGalat] = useState<string[]>([])
  const [tersimpan, setTersimpan] = useState(() => JSON.stringify(awal))
  usePenjagaKeluar(boleh && JSON.stringify(p) !== tersimpan, { simpan: () => simpan({ tetap: true }) })
  const [bayar, setBayar] = useState({ tanggal: awal.tanggal_bast ?? hariIniIso(), kas: 'bank' as Kas, kategori: 'bahan' as KategoriTrx })
  // Id tetap selama form terbuka: ketuk dua kali / kirim ulang setelah galat tidak menggandakan transaksi
  const [idBayar] = useState(() => crypto.randomUUID() as string)
  /** Barang yang tidak ikut dimasukkan ke Logistik (mis. jasa). */
  const [lewati, setLewati] = useState<ReadonlySet<string>>(new Set())
  const [proses, setProses] = useState(false)
  const [pesan, setPesan] = useState<string | null>(null)
  const dasar = `/proyek/${p.proyek_id}/pbj/${p.id}/cetak`
  const ubah = (x: Partial<Pbj>) => setP((s) => ({ ...s, ...x }))
  const ubahItem = (id: string, x: Partial<PbjItem>) => setP((s) => ({ ...s, item: s.item.map((i) => (i.id === id ? { ...i, ...x } : i)) }))
  const setHarga = (itemId: string, penyediaId: string, kunci: 'harga' | 'harga_nego', nilai: number | null) =>
    setP((s) => ({
      ...s,
      item: s.item.map((i) => {
        if (i.id !== itemId) return i
        const ada = i.harga.find((h) => h.penyedia_id === penyediaId)
        if (kunci === 'harga' && nilai === null) return { ...i, harga: i.harga.filter((h) => h.penyedia_id !== penyediaId) }
        if (!ada) return kunci === 'harga' ? { ...i, harga: [...i.harga, { penyedia_id: penyediaId, harga: nilai ?? 0, harga_nego: null }] } : i
        return { ...i, harga: i.harga.map((h) => (h.penyedia_id === penyediaId ? { ...h, [kunci]: nilai } : h)) }
      }),
    }))
  const langkah = langkahPbj(p)
  const sel = (k: KunciLangkah) => langkah.find((l) => l.kunci === k)!.selesai
  const termurah = penyediaTermurah(p)
  const nego = totalNego(p)
  const bahan = useMemo(() => (rab ? kebutuhanSumberDaya(keBarisRab(rab.item, rab.komponen)).filter((k) => k.jenis === 'bahan') : []), [rab])
  const cocok = bahan.find((b) => b.nama.toLowerCase() === p.kategori.trim().toLowerCase())
  const keluar = trx.filter((t) => t.jenis === 'keluar').sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const dibayar = trx.find((t) => t.id === p.transaksi_id)
  const dis = !boleh

  /** Simpan paket, didahului/diikuti langkah lain bila ada; semuanya berhenti di kesalahan pertama.
   * `tetap`: paket baru tidak dibukakan halamannya, karena pengguna sedang menuju halaman lain. */
  async function simpan(o: { paket?: Pbj; sebelum?: () => Promise<unknown>; sesudah?: () => Promise<unknown>; teks?: string; tetap?: boolean } = {}): Promise<boolean> {
    const paket = o.paket ?? p
    const [g, ...lain] = periksaPbj(paket)
    setGalat([]); setPesan(null)
    if (!lengkapDulu([!!g, `${g?.pesan}${lain.length ? ` Setelah ini masih ada ${lain.length} isian lain.` : ''}`, g?.tujuan])) return false
    setProses(true)
    try {
      if (o.sebelum) { await o.sebelum(); await qc.invalidateQueries({ queryKey: ['keuangan', p.proyek_id] }) }
      if (o.paket) setP(paket)
      await simpanPbj(paket)
      setTersimpan(JSON.stringify(paket))
      if (o.sesudah) { await o.sesudah(); await qc.invalidateQueries({ queryKey: ['keuangan', p.proyek_id] }) }
      await qc.invalidateQueries({ queryKey: ['pbj', p.proyek_id] })
      setPesan(o.teks ?? 'Tersimpan.')
      if (baru && !o.tetap) izinkanPindah()
      if (baru && !o.tetap) nav(`/proyek/${p.proyek_id}/pbj/${p.id}`, { replace: true })
      return true
    } catch (e) {
      setGalat([e instanceof Error ? e.message : 'Gagal menyimpan'])
      return false
    } finally {
      setProses(false)
    }
  }
  async function catatBayar() {
    if (nego === null || !keu) return
    const penyedia = p.penyedia.find((s) => s.id === p.penyedia_terpilih)?.nama.trim() ?? ''
    const t = {
      id: idBayar, tanggal: bayar.tanggal, uraian: `Pembelian ${p.kategori.trim()}`, jenis: 'keluar' as const, kas: bayar.kas, ke_kas: null,
      kategori: bayar.kategori, nominal: nego, penerima: penyedia, nomor_bukti: nomorBukuBaru(trx, bayar.tanggal),
      kode_rekening: '', kode_kegiatan: '', penerima_wakil: '', penerima_jabatan: '',
    }
    const kurang = kekuranganSaldo(trx, keu.pajak, t)
    if (kurang > 0 && !await tanya(`Saldo ${bayar.kas === 'bank' ? 'bank' : 'kas tunai'} kurang ${rp(kurang)}. Tetap catat? Periksa dulu apakah kasnya sudah benar atau ada dana masuk dan pindah buku yang belum dicatat.`, { ya: 'Tetap catat' })) return
    await simpan({ paket: { ...p, transaksi_id: idBayar }, sebelum: () => simpanTransaksi({ ...t, proyek_id: p.proyek_id, pajak: [] }), teks: 'Pembayaran tercatat di Keuangan dan ditautkan ke paket ini.' })
  }
  const untukLogistik = barangUntukLogistik(p, material)
  const pilihLogistik = untukLogistik.belum.filter((i) => !lewati.has(i.id))
  async function kirimLogistik() {
    const bpb = Number(nomorBpbBerikut(material))
    const toko = p.penyedia.find((s) => s.id === p.penyedia_terpilih)?.nama.trim()
    const rows = pilihLogistik.map((i, n) => ({
      proyek_id: p.proyek_id, pbj_id: p.id, tanggal: p.tanggal_bast ?? p.tanggal_pemeriksaan ?? hariIniIso(), nama: i.nama.trim(), satuan: i.satuan.trim(),
      jenis: 'masuk' as const, volume: i.jumlah, keterangan: [toko && `Dari ${toko}`, `PBJ ${p.kategori.trim()}`].filter(Boolean).join(', '), nomor_bpb: String(bpb + n),
    }))
    await simpan({ sesudah: () => tambahMaterialBanyak(rows), teks: `${rows.length} barang masuk ke Logistik.` })
  }
  async function hapus() {
    if (!await tanya(`Hapus paket PBJ "${p.kategori}" beserta semua isiannya? Tindakan ini tidak bisa dibatalkan.`)) return
    try {
      await hapusPbj(p.id)
      await qc.invalidateQueries({ queryKey: ['pbj', p.proyek_id] })
      izinkanPindah()
      nav(`/proyek/${p.proyek_id}/pbj`)
    } catch (e) {
      setGalat([e instanceof Error ? e.message : 'Gagal menghapus'])
    }
  }
  const cetak = (k: KunciLangkah) => (!baru && DOK[k] ? `${dasar}/${DOK[k]}` : undefined)

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto" style={{ overflowWrap: 'anywhere' }}>{baru ? 'Paket PBJ baru' : `PBJ · ${awal.kategori}`}</h1>
        {!baru && <Link to={`${dasar}/semua`} className="btn btn-sm btn-ghost">Cetak semua dokumen</Link>}
        <Link to={`/proyek/${p.proyek_id}/pbj`} className="btn btn-sm">Semua paket</Link>
      </div>
      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Langkah PBJ">
        {langkah.map((l, i) => <li key={l.kunci}><span className={`badge ${l.selesai ? 'ok' : ''}`}>{i + 1}. {l.label}</span></li>)}
      </ol>

      <Bagian judul="1. Perencanaan" cetak={cetak('perencanaan')} selesai={sel('perencanaan')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang id="pbj-kategori" label="Kategori barang/jasa">
            <input id="pbj-kategori" className="input" list="pbj-bahan" disabled={dis} value={p.kategori} placeholder="mis. Semen, Material atap"
              onChange={(e) => ubah({ kategori: e.target.value })} />
            <datalist id="pbj-bahan">{bahan.map((b) => <option key={b.sumber_daya_id} value={b.nama} />)}</datalist>
          </Bidang>
          <Bidang id="pbj-tanggal" label="Tanggal perencanaan">
            <input id="pbj-tanggal" type="date" className="input" disabled={dis} value={p.tanggal_perencanaan} onChange={(e) => ubah({ tanggal_perencanaan: e.target.value })} />
          </Bidang>
          <Bidang id="pbj-spek" label="Spesifikasi / ruang lingkup" lebar>
            <input id="pbj-spek" className="input" disabled={dis} value={p.spesifikasi} onChange={(e) => ubah({ spesifikasi: e.target.value })} />
          </Bidang>
          <Bidang id="pbj-serah" label="Waktu serah terima">
            <input id="pbj-serah" type="date" className="input" disabled={dis} value={p.waktu_serah ?? ''} onChange={(e) => ubah({ waktu_serah: e.target.value || null })} />
          </Bidang>
          <Bidang id="pbj-lokasi" label="Lokasi serah terima">
            <input id="pbj-lokasi" className="input" disabled={dis} value={p.lokasi_serah} onChange={(e) => ubah({ lokasi_serah: e.target.value })} />
          </Bidang>
          <Bidang id="pbj-alokasi" label="Alokasi anggaran (Rp)">
            <InputRupiah id="pbj-alokasi" disabled={dis} value={p.alokasi || ''}
              onChange={(e) => ubah({ alokasi: rupiahKetik(e.target.value) ?? 0 })} />
          </Bidang>
          <Bidang id="pbj-syarat" label="Persyaratan penyedia">
            <textarea id="pbj-syarat" className="input" rows={3} disabled={dis} value={p.persyaratan} onChange={(e) => ubah({ persyaratan: e.target.value })} />
          </Bidang>
        </div>
        {boleh && cocok && !p.item.some((i) => i.nama === cocok.nama) && (
          <button type="button" className="btn btn-sm" onClick={() => {
            const jumlah = Math.round((Number(cocok.kuantitas) / Number(SKALA)) * 100) / 100
            setP((s) => ({
              ...s,
              alokasi: s.alokasi || Number(cocok.biaya ?? 0n),
              item: [...s.item, { id: crypto.randomUUID(), urutan: s.item.length + 1, nama: cocok.nama, satuan: cocok.satuan, jumlah, spesifikasi: '', sesuai: null, kondisi_baik: null, harga: [] }],
            }))
          }}>Isi dari kebutuhan RAB ({cocok.nama})</button>
        )}
      </Bagian>

      <Bagian judul="Barang/jasa">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Nama</th><th className="p-2">Satuan</th><th className="p-2 text-right">Jumlah</th><th className="p-2 text-left">Spesifikasi</th>{boleh && <th className="p-2" />}
            </tr></thead>
            <tbody>
              {p.item.map((i, n) => (
                <tr key={i.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <td className="p-1"><input aria-label={`Nama barang ${n + 1}`} className="input" disabled={dis} value={i.nama} onChange={(e) => ubahItem(i.id, { nama: e.target.value })} /></td>
                  <td className="p-1" style={{ minWidth: '5.5rem' }}><PilihSatuan jenis="bahan" aria-label={`Satuan barang ${n + 1}`} disabled={dis} value={i.satuan} onChange={(v) => ubahItem(i.id, { satuan: v })} /></td>
                  <td className="p-1"><input aria-label={`Jumlah barang ${n + 1}`} className="input num w-24" inputMode="decimal" disabled={dis} defaultValue={teksAngka(i.jumlah)} onBlur={(e) => ubahItem(i.id, { jumlah: angka(e.target.value) })} /></td>
                  <td className="p-1"><input aria-label={`Spesifikasi barang ${n + 1}`} className="input" disabled={dis} value={i.spesifikasi} onChange={(e) => ubahItem(i.id, { spesifikasi: e.target.value })} /></td>
                  {boleh && <td className="p-1"><button type="button" className="btn btn-sm btn-ghost" aria-label={`Hapus barang ${i.nama || n + 1}`} onClick={() => setP((s) => ({ ...s, item: s.item.filter((x) => x.id !== i.id) }))}>Hapus</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {boleh && (
          <button id="pbj-tambah-barang" type="button" className="btn btn-sm" onClick={() => setP((s) => ({ ...s, item: [...s.item, { id: crypto.randomUUID(), urutan: s.item.length + 1, nama: '', satuan: '', jumlah: 1, spesifikasi: '', sesuai: null, kondisi_baik: null, harga: [] }] }))}>Tambah barang</button>
        )}
      </Bagian>

      <Bagian judul="2. Penawaran dan hasil pembandingan" cetak={cetak('pembandingan')} selesai={sel('pembandingan')}>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Bandingkan minimal dua calon penyedia. Penawaran termurah yang lengkap ditandai.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {p.penyedia.map((s, n) => {
            const total = totalPenawaran(p, s.id)
            return (
              <div key={s.id} className="list-row space-y-2">
                <div className="flex items-center gap-2">
                  <p className="font-semibold mr-auto">Penyedia {n + 1}</p>
                  {termurah === s.id && <span className="badge ok">Termurah</span>}
                  {boleh && <button type="button" className="btn btn-sm btn-ghost" aria-label={`Hapus penyedia ${s.nama || n + 1}`}
                    onClick={() => setP((x) => ({ ...x, penyedia_terpilih: x.penyedia_terpilih === s.id ? null : x.penyedia_terpilih, penyedia: x.penyedia.filter((y) => y.id !== s.id), item: x.item.map((i) => ({ ...i, harga: i.harga.filter((h) => h.penyedia_id !== s.id) })) }))}>Hapus</button>}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Bidang id={`py-nama-${n}`} label="Nama toko/penyedia"><input id={`py-nama-${n}`} className="input" disabled={dis} value={s.nama} onChange={(e) => setP((x) => ({ ...x, penyedia: x.penyedia.map((y) => (y.id === s.id ? { ...y, nama: e.target.value } : y)) }))} /></Bidang>
                  <Bidang id={`py-kirim-${n}`} label="Estimasi pengiriman"><input id={`py-kirim-${n}`} className="input" disabled={dis} value={s.estimasi_kirim} onChange={(e) => setP((x) => ({ ...x, penyedia: x.penyedia.map((y) => (y.id === s.id ? { ...y, estimasi_kirim: e.target.value } : y)) }))} /></Bidang>
                  <Bidang id={`py-alamat-${n}`} label="Alamat" lebar><input id={`py-alamat-${n}`} className="input" disabled={dis} value={s.alamat} onChange={(e) => setP((x) => ({ ...x, penyedia: x.penyedia.map((y) => (y.id === s.id ? { ...y, alamat: e.target.value } : y)) }))} /></Bidang>
                </div>
                {p.item.map((i) => {
                  const h = i.harga.find((x) => x.penyedia_id === s.id)
                  return (
                    <div key={i.id} className="flex items-center gap-2 text-sm">
                      <label className="grow" htmlFor={`hg-${s.id}-${i.id}`}>Harga satuan {i.nama || 'barang'}</label>
                      <InputRupiah id={`hg-${s.id}-${i.id}`} className="input w-40" disabled={dis} value={h ? h.harga : ''}
                        onChange={(e) => setHarga(i.id, s.id, 'harga', rupiahKetik(e.target.value))} />
                    </div>
                  )
                })}
                <p className="text-sm">Total penawaran: <strong className="num">{rp(total)}</strong></p>
              </div>
            )
          })}
        </div>
        {boleh && <button type="button" className="btn btn-sm" onClick={() => setP((s) => ({ ...s, penyedia: [...s.penyedia, { id: crypto.randomUUID(), urutan: s.penyedia.length + 1, nama: '', alamat: '', estimasi_kirim: '' }] }))}>Tambah penyedia</button>}
      </Bagian>

      <Bagian judul="3. Negosiasi" cetak={cetak('negosiasi')} selesai={sel('negosiasi')}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Bidang id="ng-pilih" label="Penyedia terpilih">
            <select id="ng-pilih" className="input" disabled={dis} value={p.penyedia_terpilih ?? ''} onChange={(e) => ubah({ penyedia_terpilih: e.target.value || null })}>
              <option value="">Pilih penyedia</option>
              {p.penyedia.map((s) => <option key={s.id} value={s.id}>{s.nama || 'Tanpa nama'}{s.id === termurah ? ' (termurah)' : ''}</option>)}
            </select>
          </Bidang>
          <Bidang id="ng-tanggal" label="Tanggal negosiasi"><input id="ng-tanggal" type="date" className="input" disabled={dis} value={p.tanggal_negosiasi ?? ''} onChange={(e) => ubah({ tanggal_negosiasi: e.target.value || null })} /></Bidang>
          <Bidang id="ng-kirim" label="Biaya pengiriman (Rp)"><InputRupiah id="ng-kirim" disabled={dis} value={p.biaya_kirim || ''} onChange={(e) => ubah({ biaya_kirim: rupiahKetik(e.target.value) ?? 0 })} /></Bidang>
        </div>
        {p.penyedia_terpilih && p.item.map((i) => {
          const h = i.harga.find((x) => x.penyedia_id === p.penyedia_terpilih)
          return (
            <div key={i.id} className="flex flex-wrap items-center gap-2 text-sm">
              <label className="grow" htmlFor={`ng-${i.id}`}>Harga nego {i.nama} (penawaran {rp(h?.harga ?? null)})</label>
              <InputRupiah id={`ng-${i.id}`} className="input w-44" disabled={dis} readOnly={!h} onClick={() => lengkapDulu([!h && !dis, `Isi harga penawaran ${i.nama || 'barang ini'} dulu`, `#hg-${p.penyedia_terpilih}-${i.id}`])} placeholder="Sama dengan penawaran"
                value={h?.harga_nego ?? ''}
                onChange={(e) => setHarga(i.id, p.penyedia_terpilih!, 'harga_nego', rupiahKetik(e.target.value))} />
              <span className="num w-40 text-right">{rp(hargaAkhir(i, p.penyedia_terpilih!) === null ? null : Math.round(i.jumlah * hargaAkhir(i, p.penyedia_terpilih!)!))}</span>
            </div>
          )
        })}
        <p className="text-sm">Total hasil negosiasi: <strong className="num">{rp(nego)}</strong>{nego !== null && <> · bukti bayar: kuitansi{butuhSpk(nego) && ' dan SPK'}</>}</p>
        {nego !== null && p.alokasi > 0 && nego > p.alokasi && <p className="field-error">Total melebihi alokasi anggaran {rp(p.alokasi)}.</p>}
      </Bagian>

      <Bagian judul="4. Surat pemesanan" cetak={cetak('pemesanan')} selesai={sel('pemesanan')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang id="ps-nomor" label="Nomor surat"><input id="ps-nomor" className="input" disabled={dis} value={p.nomor_pemesanan} onChange={(e) => ubah({ nomor_pemesanan: e.target.value })} /></Bidang>
          <Bidang id="ps-tanggal" label="Tanggal surat"><input id="ps-tanggal" type="date" className="input" disabled={dis} value={p.tanggal_pemesanan ?? ''} onChange={(e) => ubah({ tanggal_pemesanan: e.target.value || null })} /></Bidang>
        </div>
      </Bagian>

      <Bagian judul="5. Pemeriksaan barang/jasa" cetak={cetak('pemeriksaan')} selesai={sel('pemeriksaan')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang id="pr-tanggal" label="Tanggal pemeriksaan"><input id="pr-tanggal" type="date" className="input" disabled={dis} value={p.tanggal_pemeriksaan ?? ''} onChange={(e) => ubah({ tanggal_pemeriksaan: e.target.value || null })} /></Bidang>
          <Bidang id="pr-pemeriksa" label="Nama pemeriksa barang"><input id="pr-pemeriksa" className="input" disabled={dis} value={p.pemeriksa} onChange={(e) => ubah({ pemeriksa: e.target.value })} /></Bidang>
        </div>
        {p.item.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="grow">{i.nama}</span>
            <label className="sr-only" htmlFor={`pr-s-${i.id}`}>Spesifikasi {i.nama}</label>
            <select id={`pr-s-${i.id}`} className="input w-36" disabled={dis} value={i.sesuai === null ? '' : i.sesuai ? 'ya' : 'tidak'} onChange={(e) => ubahItem(i.id, { sesuai: e.target.value === '' ? null : e.target.value === 'ya' })}>
              <option value="">Spesifikasi?</option><option value="ya">Sesuai</option><option value="tidak">Belum sesuai</option>
            </select>
            <label className="sr-only" htmlFor={`pr-k-${i.id}`}>Kondisi {i.nama}</label>
            <select id={`pr-k-${i.id}`} className="input w-32" disabled={dis} value={i.kondisi_baik === null ? '' : i.kondisi_baik ? 'ya' : 'tidak'} onChange={(e) => ubahItem(i.id, { kondisi_baik: e.target.value === '' ? null : e.target.value === 'ya' })}>
              <option value="">Kondisi?</option><option value="ya">Baik</option><option value="tidak">Rusak</option>
            </select>
          </div>
        ))}
      </Bagian>

      <Bagian judul="6. Berita acara serah terima" cetak={cetak('bast')} selesai={sel('bast')}>
        <Bidang id="bast-tanggal" label="Tanggal serah terima"><input id="bast-tanggal" type="date" className="input sm:w-56" disabled={dis} value={p.tanggal_bast ?? ''} onChange={(e) => ubah({ tanggal_bast: e.target.value || null })} /></Bidang>
        {untukLogistik.sudah > 0 && <p className="text-sm"><span className="badge ok">{untukLogistik.sudah} barang sudah masuk Logistik</span> <Link to={`/proyek/${p.proyek_id}/logistik`} className="underline">Buka Logistik</Link></p>}
        {boleh && keu && p.tanggal_bast && untukLogistik.belum.length > 0 && (
          <fieldset id="pbj-logistik" className="grup-form space-y-2">
            <legend className="label">Barang yang masuk ke Logistik</legend>
            {untukLogistik.belum.map((i) => (
              <label key={i.id} className="flex items-center gap-2 text-sm min-h-[40px]">
                <input type="checkbox" checked={!lewati.has(i.id)} onChange={() => setLewati((s) => { const b = new Set(s); if (!b.delete(i.id)) b.add(i.id); return b })} />
                <span>{i.nama} · <span className="num">{teksAngka(i.jumlah)}</span> {satuanTampil(i.satuan)}</span>
              </label>
            ))}
            <button type="button" className="btn btn-sm" disabled={proses} onClick={() => lengkapDulu([!pilihLogistik.length, 'Centang barang yang masuk ke Logistik dulu', '#pbj-logistik input', { salahSatu: true }]) && void kirimLogistik()}>Masukkan ke Logistik</button>
          </fieldset>
        )}
      </Bagian>

      <Bagian judul="7. Bukti pembayaran" cetak={dibayar ? `/proyek/${p.proyek_id}/keuangan/cetak/kuitansi/${dibayar.id}` : undefined} selesai={sel('bayar')}>
        <Bidang id="by-trx" label="Transaksi pembayaran (dari buku kas)">
          <select id="by-trx" className="input" disabled={dis} value={p.transaksi_id ?? ''} onChange={(e) => ubah({ transaksi_id: e.target.value || null })}>
            <option value="">Belum dibayar</option>
            {keluar.map((t) => <option key={t.id} value={t.id}>{formatTanggal(t.tanggal)} · {t.uraian} · {rp(t.nominal)}</option>)}
          </select>
        </Bidang>
        {dibayar && nego !== null && dibayar.nominal !== nego && (
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Nominal transaksi {rp(dibayar.nominal)} berbeda dengan hasil negosiasi {rp(nego)}.</p>
        )}
        {boleh && keu && !p.transaksi_id && (nego === null
          ? <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Isi hasil negosiasi dulu supaya pembayarannya bisa dicatat dari sini, atau pilih transaksi yang sudah ada di Keuangan.</p>
          : (
            <fieldset className="grup-form space-y-2">
              <legend className="label">Belum ada di Keuangan? Catat dari sini</legend>
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
                <Bidang id="by-tanggal" label="Tanggal bayar"><input id="by-tanggal" type="date" className="input" value={bayar.tanggal} onChange={(e) => setBayar({ ...bayar, tanggal: e.target.value })} /></Bidang>
                <Bidang id="by-kas" label="Dari kas"><select id="by-kas" className="input" value={bayar.kas} onChange={(e) => setBayar({ ...bayar, kas: e.target.value as Kas })}><option value="bank">Bank</option><option value="tunai">Tunai</option></select></Bidang>
                <Bidang id="by-kategori" label="Kategori"><select id="by-kategori" className="input" value={bayar.kategori} onChange={(e) => setBayar({ ...bayar, kategori: e.target.value as KategoriTrx })}>
                  {(['bahan', 'alat', 'operasional', 'lainnya'] as KategoriTrx[]).map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
                </select></Bidang>
              </div>
              <button type="button" className="btn btn-sm" disabled={proses} onClick={() => lengkapDulu([!bayar.tanggal, 'Isi tanggal bayar dulu', '#by-tanggal']) && void catatBayar()}>Catat {rp(nego)} ke Keuangan</button>
              <p className="form-ket">Pajak dan kode rekening kuitansinya dilengkapi di Keuangan.</p>
            </fieldset>
          ))}
      </Bagian>

      {galat.length > 0 && <ul className="field-error" role="alert">{galat.map((g) => <li key={g}>{g}</li>)}</ul>}
      {boleh && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan paket'}</button>
          {pesan && <span className="text-sm" role="status">{pesan}</span>}
          {!baru && <button type="button" className="btn btn-ghost btn-danger ml-auto" onClick={() => void hapus()}>Hapus paket</button>}
        </div>
      )}
    </section>
  )
}
