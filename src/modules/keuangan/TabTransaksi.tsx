// Tab Transaksi: catat, cari, dan lengkapi bukti setiap transaksi buku kas.
import { lengkapDulu } from '../../layout/arahkan'
import { flushSync } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { aksiAda } from '../../layout/MenuAksi'
import { InputRupiah } from '../../layout/InputRupiah'
import { usePanduan } from '../../layout/panduan'
import { PilihBaris } from '../../layout/PilihBaris'
import { tanya } from '../../layout/Tanya'
import { formatTanggal, parseRupiah } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { hariIniIso } from '../pengawasan/ringkas'
import { hapusTransaksi, simpanTransaksi, type DataKeuangan } from './api-keuangan'
import { Bidang, hapusBanyak, hapusSatu, rp, tanyaSaldo, TombolHapus, type Jalankan } from './bagian'
import { butuhSpk, kaitanTransaksi } from './bukti-core'
import { DialogBukti } from './DialogBukti'
import { KODE_REKENING } from './kode-rekening'
import {
  kekuranganSaldo, LABEL_KATEGORI_TRX, LABEL_PAJAK, SARINGAN_KOSONG, saringTrx, type JenisPajak, type JenisTrx, type Kas, type KategoriTrx,
} from './keuangan-core'
import { nomorBukuBaru, nomorSemua, pemakaiNomor, uraianRekening } from './kuitansi-core'
import { ditutupSampai, terkunci } from './tutup-core'

/** Daftar periksa Tutup buku membuka tab ini dengan hanya transaksi yang perlu dibereskan. */
export interface Fokus { label: string; ids: string[] }

const PER_TAMPIL = 50

export function TabTransaksi({ proyekId, d, boleh, jalankan, segarkan, fokus, lepasFokus, keTab }: {
  proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan; segarkan: () => Promise<unknown>
  fokus: Fokus | null; lepasFokus: () => void; keTab: (t: 'upah' | 'transport') => void
}) {
  // id dibuat di HP: kirim ulang setelah galat/ketuk dua kali memperbarui transaksi yang sama, tidak menggandakannya
  const kosong = () => ({ id: crypto.randomUUID() as string, tanggal: hariIniIso(), jenis: 'keluar' as JenisTrx, kas: 'tunai' as Kas, ke_kas: 'tunai' as Kas, kategori: 'bahan' as KategoriTrx, uraian: '', penerima: '', nominal: '', nomor_bukti: '', kode_rekening: '', kode_kegiatan: '', penerima_wakil: '', penerima_jabatan: '' })
  const [f, setF] = useState(kosong)
  const navigate = useNavigate()
  const panduan = usePanduan()
  const [proses, setProses] = useState(false)
  const [pajak, setPajak] = useState<{ jenis: JenisPajak; nominal: string; disetor_pada?: string | null; ntpn?: string }[]>([])
  /** Isi form saat dibuka lewat Ubah; pembanding untuk "ada isian yang belum disimpan". */
  const [asli, setAsli] = useState('')
  /** Transaksi yang dibuka lewat Ubah dan sudah punya data kuitansi: lipatannya langsung terbuka. */
  const [adaKuitansi, setAdaKuitansi] = useState(false)
  /** Transaksi yang baru disimpan: digulir ke tempatnya di daftar dan ditandai. */
  const [baru, setBaru] = useState<string | null>(null)
  const barisBaru = useRef<HTMLDivElement>(null)
  const [saring, setSaring] = useState(SARINGAN_KOSONG)
  const [batas, setBatas] = useState(PER_TAMPIL)
  const adaBaru = !!baru && d.transaksi.some((t) => t.id === baru)
  useEffect(() => { if (adaBaru) barisBaru.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }) }, [adaBaru, baru])
  const semuaUrut = [...d.transaksi].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const kunci = ditutupSampai(d.tutup)
  const kaitan = kaitanTransaksi(d)
  const nomor = nomorSemua(d.transaksi)
  const cocok = saringTrx(fokus ? semuaUrut.filter((t) => fokus.ids.includes(t.id)) : semuaUrut, saring)
  const urut = cocok.slice(0, batas)
  const bulanAda = [...new Set(semuaUrut.map((t) => t.tanggal.slice(0, 7)))]
  const kategoriAda = [...new Set(semuaUrut.map((t) => t.kategori))]
  const disaring = JSON.stringify(saring) !== JSON.stringify(SARINGAN_KOSONG)
  const ubahSaring = (x: Partial<typeof saring>) => { setSaring({ ...saring, ...x }); setBatas(PER_TAMPIL) }
  const jumlahJenis = (j: JenisTrx) => cocok.filter((t) => t.jenis === j).reduce((s, t) => s + t.nominal, 0)
  const trxPer = new Map(semuaUrut.map((t) => [t.id, t]))
  const [bukti, setBukti] = useState<string | null>(null)
  const [galatNomor, setGalatNomor] = useState<string | null>(null)
  /** Transaksi dari daftar upah/transport: nominal dan kategorinya mengikuti daftar itu. */
  const terkait = kaitan.upah.has(f.id) ? 'upah' : kaitan.transport.has(f.id) ? 'transport' : null
  const sedangUbah = d.transaksi.some((t) => t.id === f.id)
  const kotor = asli ? JSON.stringify([f, pajak]) !== asli : !!(f.uraian.trim() || f.penerima.trim() || f.nominal.trim() || pajak.length)
  usePenjagaKeluar(kotor, { simpan: () => simpan() })
  const kosongkan = (tanggal = hariIniIso()) => { setF({ ...kosong(), tanggal }); setPajak([]); setAsli(''); setAdaKuitansi(false); setGalatNomor(null) }

  async function simpan(): Promise<boolean> {
    setGalatNomor(null)
    const n = parseRupiah(f.nominal)
    if (!lengkapDulu([!f.tanggal, 'Isi tanggal transaksi dulu', '#tr-tanggal'],
      [f.tanggal > hariIniIso(), 'Tanggal transaksi belum tiba. Buku kas hanya berisi transaksi yang sudah terjadi.', '#tr-tanggal'],
      [terkunci(f.tanggal, kunci), `Buku sampai ${kunci ? formatTanggal(kunci) : ''} sudah ditutup. Pilih tanggal sesudahnya.`, '#tr-tanggal'],
      [f.jenis === 'pindah' && f.ke_kas === f.kas, 'Kas tujuan harus berbeda dengan kas asal', '#tr-ke'],
      [!f.uraian.trim(), 'Isi uraian dulu', '#tr-uraian'], [!n || n <= 0, 'Isi nominal dulu', '#tr-nominal']) || !n) return false
    const pemakai = f.jenis === 'keluar' ? pemakaiNomor(d.transaksi, f.id, f.nomor_bukti) : undefined
    if (pemakai) { flushSync(() => setGalatNomor(`Sudah dipakai untuk "${pemakai.uraian}"`)); document.getElementById('tr-bukti')?.focus(); return false }
    const pj = pajak.map((p) => ({ jenis: p.jenis, nominal: parseRupiah(p.nominal) ?? 0, disetor_pada: p.disetor_pada ?? null, ...(p.ntpn ? { ntpn: p.ntpn } : {}) }))
    const pajakKosong = pj.findIndex((p) => p.nominal <= 0)
    if (!lengkapDulu([f.jenis === 'keluar' && pajakKosong >= 0, 'Nominal pajak harus diisi', `#tr-pjn-${pajakKosong}`])) return false
    const kurang = kekuranganSaldo(d.transaksi, d.pajak, { id: f.id, tanggal: f.tanggal, jenis: f.jenis, kas: f.kas, ke_kas: f.jenis === 'pindah' ? f.ke_kas : null, nominal: n }, f.jenis === 'keluar' ? pj : [])
    if (kurang > 0 && !await tanyaSaldo(f.kas, kurang)) return false
    setProses(true)
    const ok = await jalankan(() => simpanTransaksi({
      id: f.id, proyek_id: proyekId, tanggal: f.tanggal, uraian: f.uraian.trim(), jenis: f.jenis, kas: f.kas,
      ke_kas: f.jenis === 'pindah' ? f.ke_kas : null,
      kategori: f.jenis === 'masuk' ? 'dana_masuk' : f.jenis === 'pindah' ? 'pindah_buku' : f.kategori,
      nominal: n, penerima: f.penerima.trim(), pajak: f.jenis === 'keluar' ? pj : [],
      // Pengeluaran baru tanpa nomor bukti: nomor BNU disimpan, supaya kuitansi cetak ulang selalu sama
      nomor_bukti: f.nomor_bukti.trim() || (f.jenis === 'keluar' && !sedangUbah ? nomorBukuBaru(d.transaksi, f.tanggal) : ''),
      ...(f.jenis === 'keluar'
        ? { kode_rekening: f.kode_rekening.trim(), kode_kegiatan: f.kode_kegiatan.trim(), penerima_wakil: f.penerima_wakil.trim(), penerima_jabatan: f.penerima_jabatan.trim() }
        : { kode_rekening: '', kode_kegiatan: '', penerima_wakil: '', penerima_jabatan: '' }),
    }))
    setProses(false)
    if (!ok) return false
    if (f.jenis === 'keluar' && !sedangUbah) panduan('transaksi-tersimpan', proyekId, f.id)
    setBaru(f.id)
    kosongkan(f.tanggal)
    return true
  }

  async function ubah(t: DataKeuangan['transaksi'][number]) {
    if (kotor && !await tanya('Buka transaksi ini? Isian yang belum disimpan akan hilang.', { ya: 'Buka', bahaya: true })) return
    const isi: ReturnType<typeof kosong> = { id: t.id, tanggal: t.tanggal, jenis: t.jenis, kas: t.kas, ke_kas: t.ke_kas ?? (t.kas === 'tunai' ? 'bank' : 'tunai'), kategori: t.kategori,
      uraian: t.uraian, penerima: t.penerima, nominal: t.nominal.toLocaleString('id-ID'), nomor_bukti: t.nomor_bukti,
      kode_rekening: t.kode_rekening ?? '', kode_kegiatan: t.kode_kegiatan ?? '', penerima_wakil: t.penerima_wakil ?? '', penerima_jabatan: t.penerima_jabatan ?? '' }
    const pj = d.pajak.filter((p) => p.transaksi_id === t.id).map((p) => ({ jenis: p.jenis, nominal: p.nominal.toLocaleString('id-ID'), disetor_pada: p.disetor_pada, ...(p.ntpn ? { ntpn: p.ntpn } : {}) }))
    setF(isi); setPajak(pj); setAsli(JSON.stringify([isi, pj])); setAdaKuitansi(!!(isi.kode_rekening || isi.kode_kegiatan || isi.penerima_wakil || isi.penerima_jabatan)); setGalatNomor(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const sebutHapus = (t: { id: string; uraian: string }) => `Hapus transaksi ${t.uraian}${kaitan.upah.has(t.id) ? ' (pembayaran upahnya ikut batal)' : kaitan.transport.has(t.id) ? ' (daftar transportnya kembali belum dibayar)' : ''}`
  const trxBukti = bukti ? trxPer.get(bukti) : undefined

  return (
    <div className="space-y-3">
      {trxBukti && <DialogBukti proyekId={proyekId} t={trxBukti} d={d} boleh={boleh} onUbah={segarkan} onTutup={() => setBukti(null)} />}
      {boleh && (
        <div className="card space-y-3">
          <h2 className="font-semibold">{sedangUbah ? 'Ubah transaksi' : 'Catat transaksi'}</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <Bidang id="tr-tanggal" label="Tanggal"><input id="tr-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
            <Bidang id="tr-jenis" label="Jenis">
              <select id="tr-jenis" className="input" disabled={!!terkait} value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value as JenisTrx })}>
                <option value="keluar">Pengeluaran</option><option value="masuk">Dana masuk</option><option value="pindah">Pindah buku</option>
              </select>
            </Bidang>
            <Bidang id="tr-kas" label={f.jenis === 'pindah' ? 'Dari kas' : 'Kas'}>
              <select id="tr-kas" className="input" value={f.kas} onChange={(e) => setF({ ...f, kas: e.target.value as Kas })}>
                <option value="tunai">Tunai</option><option value="bank">Bank</option>
              </select>
            </Bidang>
            {f.jenis === 'pindah' ? (
              <Bidang id="tr-ke" label="Ke kas">
                <select id="tr-ke" className="input" value={f.ke_kas} onChange={(e) => setF({ ...f, ke_kas: e.target.value as Kas })}>
                  <option value="tunai">Tunai</option><option value="bank">Bank</option>
                </select>
              </Bidang>
            ) : f.jenis === 'keluar' ? (
              <Bidang id="tr-kategori" label="Kategori">
                <select id="tr-kategori" className="input" disabled={!!terkait} value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value as KategoriTrx })}>
                  {(['bahan', 'upah', 'alat', 'transport', 'operasional', 'lainnya'] as KategoriTrx[]).map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
                </select>
              </Bidang>
            ) : <div />}
            <div className="sm:col-span-2"><Bidang id="tr-uraian" label="Uraian"><input id="tr-uraian" className="input" value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value })} /></Bidang></div>
            <Bidang id="tr-penerima" label={f.jenis === 'masuk' ? 'Dari' : 'Penerima/toko'}><input id="tr-penerima" className="input" value={f.penerima} onChange={(e) => setF({ ...f, penerima: e.target.value })} /></Bidang>
            <Bidang id="tr-nominal" label="Nominal (Rp)"><InputRupiah id="tr-nominal" disabled={!!terkait} value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
            <Bidang id="tr-bukti" label="Nomor bukti">
              <input id="tr-bukti" className="input" aria-invalid={!!galatNomor || undefined} placeholder={f.jenis === 'keluar' && f.tanggal ? (nomor.get(f.id) ?? nomorBukuBaru(d.transaksi, f.tanggal)) : ''} value={f.nomor_bukti} onChange={(e) => { setF({ ...f, nomor_bukti: e.target.value }); setGalatNomor(null) }} />
              {galatNomor && <p className="field-error" role="alert">{galatNomor}</p>}
            </Bidang>
          </div>
          {terkait && <p className="form-ket">Nominal dan kategori mengikuti daftar {terkait}. Kalau daftarnya salah, hapus transaksi ini lalu catat ulang dari tab {terkait === 'upah' ? 'Upah & HOK' : 'Transport'}.</p>}
          {!sedangUbah && f.jenis === 'keluar' && (f.kategori === 'upah' || f.kategori === 'transport') && (
            <p className="form-ket flex flex-wrap items-center gap-2">Lebih baik dicatat dari daftarnya, supaya daftar {f.kategori === 'upah' ? 'upah' : 'penerima'} dan buku kas selalu sama.
              <button type="button" className="btn btn-sm" onClick={() => keTab(f.kategori as 'upah' | 'transport')}>{f.kategori === 'upah' ? 'Buka Upah & HOK' : 'Buka Transport'}</button></p>
          )}
          {f.jenis === 'keluar' && (
            <details key={f.id} className="card" open={adaKuitansi || undefined}>
              <summary className="cursor-pointer text-sm font-semibold">Data tambahan kuitansi (opsional)</summary>
            <div className="grid gap-3 pt-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <Bidang id="tr-rekening" label="Kode rekening">
                  <input id="tr-rekening" className="input" list="daftar-kode-rekening" value={f.kode_rekening}
                    onChange={(e) => setF({ ...f, kode_rekening: e.target.value.split(' ')[0] })} />
                </Bidang>
                <datalist id="daftar-kode-rekening">
                  {KODE_REKENING.map(([k, u]) => <option key={k} value={k}>{u}</option>)}
                </datalist>
                {f.kode_rekening && <p className="text-xs mt-1" style={{ color: uraianRekening(f.kode_rekening) ? 'var(--text-secondary)' : 'var(--danger)' }}>{uraianRekening(f.kode_rekening) || 'Kode tidak ada di daftar'}</p>}
              </div>
              <Bidang id="tr-kegiatan" label="Kode kegiatan"><input id="tr-kegiatan" className="input" value={f.kode_kegiatan} onChange={(e) => setF({ ...f, kode_kegiatan: e.target.value })} /></Bidang>
              <div />
              <Bidang id="tr-wakil" label="Nama pemilik/direktur toko"><input id="tr-wakil" className="input" value={f.penerima_wakil} onChange={(e) => setF({ ...f, penerima_wakil: e.target.value })} /></Bidang>
              <Bidang id="tr-jabatan" label="Jabatan di toko"><input id="tr-jabatan" className="input" placeholder="Direktur" value={f.penerima_jabatan} onChange={(e) => setF({ ...f, penerima_jabatan: e.target.value })} /></Bidang>
            </div>
            </details>
          )}
          {f.jenis === 'keluar' && (
            <div className="space-y-2">
              {pajak.map((p, i) => (
                <div key={i} className="grid gap-2 grid-cols-[10rem_1fr_auto] items-end">
                  <Bidang id={`tr-pj-${i}`} label="Pajak">
                    <select id={`tr-pj-${i}`} className="input" value={p.jenis} onChange={(e) => setPajak(pajak.map((x, j) => (j === i ? { ...x, jenis: e.target.value as JenisPajak } : x)))}>
                      {(Object.keys(LABEL_PAJAK) as JenisPajak[]).map((k) => <option key={k} value={k}>{LABEL_PAJAK[k]}</option>)}
                    </select>
                  </Bidang>
                  <Bidang id={`tr-pjn-${i}`} label="Nominal pajak"><InputRupiah id={`tr-pjn-${i}`} value={p.nominal} onChange={(e) => setPajak(pajak.map((x, j) => (j === i ? { ...x, nominal: e.target.value } : x)))} /></Bidang>
                  <button type="button" className="btn btn-icon btn-ghost" aria-label="Hapus pajak" onClick={() => setPajak(pajak.filter((_, j) => j !== i))}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-sm" onClick={() => setPajak([...pajak, { jenis: 'pph22', nominal: '' }])}>Tambah pajak dipungut</button>
            </div>
          )}
          <div className="flex justify-end gap-2">
            {sedangUbah && <button type="button" className="btn" onClick={() => kosongkan()}>Batal</button>}
            <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan transaksi'}</button>
          </div>
        </div>
      )}
      {semuaUrut.length > 0 && (
        <div className="card space-y-2" role="search" aria-label="Cari transaksi">
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1"><Bidang id="sr-cari" label="Cari"><input id="sr-cari" type="search" className="input" placeholder="Uraian, toko, nomor, nominal" value={saring.cari} onChange={(e) => ubahSaring({ cari: e.target.value })} /></Bidang></div>
            <Bidang id="sr-bulan" label="Bulan">
              <select id="sr-bulan" className="input" value={saring.bulan} onChange={(e) => ubahSaring({ bulan: e.target.value })}>
                <option value="">Semua bulan</option>
                {bulanAda.map((b) => <option key={b} value={b}>{formatTanggal(`${b}-01`).replace(/^\S+ /, '')}</option>)}
              </select>
            </Bidang>
            <Bidang id="sr-kategori" label="Kategori transaksi">
              <select id="sr-kategori" className="input" value={saring.kategori} onChange={(e) => ubahSaring({ kategori: e.target.value as KategoriTrx | '' })}>
                <option value="">Semua kategori</option>
                {kategoriAda.map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
              </select>
            </Bidang>
            <Bidang id="sr-kas" label="Dari/ke kas">
              <select id="sr-kas" className="input" value={saring.kas} onChange={(e) => ubahSaring({ kas: e.target.value as Kas | '' })}>
                <option value="">Tunai dan bank</option><option value="tunai">Tunai</option><option value="bank">Bank</option>
              </select>
            </Bidang>
          </div>
          {fokus && <p className="flex flex-wrap items-center gap-2 text-sm"><span className="badge warn">{fokus.label}</span><button type="button" className="btn btn-sm btn-ghost" onClick={lepasFokus}>Tampilkan semua</button></p>}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p className="mr-auto" role="status"><span className="num">{cocok.length}</span> transaksi · masuk <span className="num">{rp(jumlahJenis('masuk'))}</span> · keluar <span className="num">{rp(jumlahJenis('keluar'))}</span></p>
            {disaring && <button type="button" className="btn btn-sm btn-ghost" onClick={() => ubahSaring(SARINGAN_KOSONG)}>Hapus saringan</button>}
          </div>
        </div>
      )}
      {urut.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{semuaUrut.length ? 'Tidak ada transaksi yang cocok.' : 'Belum ada transaksi.'}</p> : (
      <PilihBaris urut={urut.map((t) => t.id)} sebutan="transaksi" label={(id) => `transaksi ${trxPer.get(id)!.uraian}`}
        aksi={(id) => {
          const t = trxPer.get(id)!
          const cetak = (apa: string) => () => navigate(`/proyek/${proyekId}/keuangan/cetak/${apa}/${id}`)
          const buka = boleh && !terkunci(t.tanggal, kunci)
          return aksiAda(buka && { label: 'Ubah', jalankan: () => void ubah(t) },
            t.jenis === 'keluar' && { label: 'Cetak kuitansi', jalankan: cetak('kuitansi') }, t.jenis === 'keluar' && butuhSpk(t.nominal) && { label: 'Cetak SPK', jalankan: cetak('bukti') },
            t.jenis === 'keluar' && { label: 'Nota dan setoran pajak', jalankan: () => setBukti(id) },
            t.jenis === 'masuk' && { label: 'Cetak surat dana masuk', jalankan: cetak('dana-masuk') }, buka && hapusSatu(sebutHapus(t), () => void jalankan(() => hapusTransaksi(id))))
        }}
        aksiBanyak={boleh ? hapusBanyak('transaksi', hapusTransaksi, jalankan) : undefined}
        salin={{
          kepala: ['Tanggal', 'Jenis', 'Kategori', 'Kas', 'Uraian', 'Penerima', 'Nomor bukti', 'Nominal (Rp)'],
          baris: (id) => { const t = trxPer.get(id)!; return [formatTanggal(t.tanggal), t.jenis === 'masuk' ? 'Masuk' : t.jenis === 'pindah' ? 'Pindah buku' : 'Keluar', LABEL_KATEGORI_TRX[t.kategori], t.jenis === 'pindah' ? `${t.kas} ke ${t.ke_kas}` : t.kas, t.uraian, t.penerima, nomor.get(id) ?? t.nomor_bukti, t.nominal] },
        }}>
      {(pilihan) => (<>
      <div className="flex justify-end">{pilihan.tombol(true)}</div>
      {urut.map((t) => {
        const pj = d.pajak.filter((p) => p.transaksi_id === t.id)
        const tutup = terkunci(t.tanggal, kunci)
        const jumlahNota = d.nota.filter((n) => n.transaksi_id === t.id).length
        return (
          <div key={t.id} ref={t.id === baru ? barisBaru : undefined} {...pilihan.baris(t.id, `list-row space-y-1${t.id === baru ? ' is-baru' : ''}`)}>
            <div className="flex flex-wrap items-center gap-2">
              {pilihan.centangan(t.id)}
              <span className={`badge ${t.jenis === 'masuk' ? 'ok' : t.jenis === 'pindah' ? 'info' : 'warn'}`}>{t.jenis === 'masuk' ? 'Masuk' : t.jenis === 'pindah' ? 'Pindah buku' : LABEL_KATEGORI_TRX[t.kategori]}</span>
              <span className="mr-auto">{t.uraian}</span>
              {t.id === baru && <span className="badge ok">Baru disimpan</span>}
              <span className="num font-semibold">{rp(t.nominal)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>{formatTanggal(t.tanggal)} · {t.jenis === 'pindah' ? `${t.kas} → ${t.ke_kas}` : t.kas}{t.penerima && ` · ${t.penerima}`}{t.jenis === 'keluar' && ` · ${nomor.get(t.id)}`}</span>
              {tutup && <span className="badge">Buku ditutup</span>}
              {pj.map((p) => (
                <span key={p.id} className="badge">{LABEL_PAJAK[p.jenis]} {rp(p.nominal)} · {p.disetor_pada ? `disetor ${formatTanggal(p.disetor_pada)}${p.ntpn ? '' : ', NTPN kosong'}` : 'belum disetor'}
                  {boleh && !p.disetor_pada && <button type="button" className="btn btn-sm btn-ghost ml-1" onClick={() => setBukti(t.id)}>Catat setoran</button>}
                </span>
              ))}
              <span className="ml-auto flex gap-1">
                {t.jenis === 'keluar' && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/kuitansi/${t.id}`}>Kuitansi</Link>}
                {t.jenis === 'keluar' && butuhSpk(t.nominal) && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/bukti/${t.id}`}>SPK</Link>}
                {t.jenis === 'keluar' && <button type="button" className="btn btn-sm btn-ghost" aria-label={`Nota ${t.uraian}`} onClick={() => setBukti(t.id)}>Nota{jumlahNota > 0 && ` (${jumlahNota})`}</button>}
                {boleh && !tutup && <button type="button" className="btn btn-sm btn-ghost" onClick={() => void ubah(t)}>Ubah</button>}
                {t.jenis === 'masuk' && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/dana-masuk/${t.id}`}>Surat dana masuk</Link>}
                {boleh && !tutup && <TombolHapus label={sebutHapus(t)} onClick={() => void jalankan(() => hapusTransaksi(t.id))} />}
              </span>
            </div>
          </div>
        )
      })}
      {cocok.length > batas && <div className="flex justify-center"><button type="button" className="btn" onClick={() => setBatas(batas + PER_TAMPIL)}>Tampilkan {Math.min(PER_TAMPIL, cocok.length - batas)} lagi</button></div>}
      </>)}
      </PilihBaris>
      )}
    </div>
  )
}

