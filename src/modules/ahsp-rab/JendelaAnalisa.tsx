// Jendela analisa harga satuan format A–F (A tenaga, B material, C alat, D, E overhead dan keuntungan, F): membuat analisa
// custom tanpa meninggalkan RAB (disalin dari analisa yang mirip), atau membuat/mengubah analisa dari halaman Analisa.
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { tanya } from '../../layout/Tanya'
import { InputRupiah } from '../../layout/InputRupiah'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import type { JenisSumberDaya, SumberDaya } from '../../lib/db-types'
import { angkaRupiah, parseRupiah, satuanTampil } from '../../lib/format'
import { lengkapDulu } from '../../layout/arahkan'
import { Dialog } from '../../layout/Dialog'
import { hitungAnalisa, KATEGORI_KODE, kategoriKode, kodeBerikut, kodeKategoriBerikut, tenagaBawaan } from './analisa-baru-core'
import { cocokAhsp, saranDariUraian } from './cari-analisa-core'
import { cariMirip, CONTOH_NAMA, rapikanNama } from './material-core'
import { SudahAda } from './SudahAda'
import { PilihSatuan } from './PilihSatuan'
import { KepalaAnalisa } from './TabelAnalisa'
import { daftarAhsp, daftarSumberDaya, imporSumberDaya, simpanAhsp, simpanHargaDasar, useHargaDasar, usePustaka, useSumberDaya, type AhspLengkap, type KomponenSimpan } from './api-pustaka'
import { desDb, formatDes, keTeksDb, parseDesKetik } from './desimal'

const BAGIAN: { jenis: JenisSumberDaya; huruf: 'A' | 'B' | 'C'; judul: string; sebut: string }[] = [
  { jenis: 'upah', huruf: 'A', judul: 'Tenaga kerja', sebut: 'tenaga kerja' },
  { jenis: 'bahan', huruf: 'B', judul: 'Material', sebut: 'material' },
  { jenis: 'alat', huruf: 'C', judul: 'Peralatan', sebut: 'peralatan' },
]
const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 15 } as const

interface Baris {
  kunci: number
  jenis: JenisSumberDaya
  /** Sumber daya yang sudah ada; null = sumber daya baru yang diisi di sini. */
  sd: SumberDaya | null
  nama: string
  satuan: string
  /** Harga dasar yang diketik: untuk sumber daya baru, atau yang belum punya harga di daerah dan tahun ini. */
  hargaTeks: string
  koefisien: string
  /** Nama yang sudah dipastikan memang baru walau mirip dengan yang ada. */
  tetapBaru?: string
}

export function JendelaAnalisa(p: {
  uraianAwal: string
  daerah: string
  tahun: number
  /** Pustaka acuan RAB; sumber daya yang ditawarkan hanya dari pustaka ini dan pustaka Custom. */
  pustakaAcuan: string | null
  /** Kode analisa yang sudah ada di pustaka tujuan (untuk usulan kode dan cegah tabrakan). */
  kodeCustom: string[]
  /** Pustaka tujuan; kosong = pustaka Custom kantor. Pustaka acuan hanya memakai sumber dayanya sendiri. */
  pustakaTujuan?: string
  /** AHSP yang diubah (kode tetap); kosong = analisa baru. */
  awal?: AhspLengkap
  /** Analisa resmi yang diubah untuk proyek: isinya disalin jadi analisa custom baru, yang resmi tetap. */
  salinDari?: AhspLengkap
  /** Penjelasan akibat menyimpan, mis. perubahan ikut ke RAB proyek lain. */
  catatan?: string
  /** Pekerjaan RAB yang belum punya analisa; bila dipilih, analisa barunya langsung dipakai di sana. */
  pekerjaan?: { id: string; uraian: string; ruang: string }[]
  /** Analisa yang bisa disalin sebagai contoh; yang paling mirip dengan uraian langsung dipakai. */
  contoh?: AhspLengkap[]
  /** Teks tombol simpan, mis. "Simpan analisa" dari halaman Analisa. */
  labelSimpan?: string
  onSimpan: (a: AhspLengkap, pekerjaanId: string | null) => void
  onTutup: () => void
}) {
  const qc = useQueryClient()
  const semuaPustaka = usePustaka().data ?? []
  const custom = p.pustakaTujuan ? semuaPustaka.find((x) => x.id === p.pustakaTujuan) : semuaPustaka.find((x) => x.jenis === 'custom')
  const semuaSd = useSumberDaya().data ?? []
  const hargaDasar = useHargaDasar(p.daerah, p.tahun).data
  const harga = useMemo(() => new Map((hargaDasar ?? []).map((h) => [h.sumber_daya_id, BigInt(h.harga)])), [hargaDasar])
  const sdBoleh = custom?.jenis === 'acuan'
    ? semuaSd.filter((s) => s.pustaka_id === custom.id)
    : semuaSd.filter((s) => s.pustaka_id === p.pustakaAcuan || s.pustaka_id === custom?.id || !p.pustakaAcuan)
  const ubahan = !!p.awal
  // Kode analisa custom diatur web per kategori pekerjaan (BTN-0001, ATP-0003); kode analisa resmi diketik sesuai dokumennya
  const kodeOtomatis = !ubahan && custom?.jenis !== 'acuan'
  const [kategori, setKategori] = useState(() => kategoriKode(p.awal?.uraian ?? p.uraianAwal))
  const [kategoriDipilih, setKategoriDipilih] = useState(false)
  const [kodeKetik, setKodeKetik] = useState(p.awal?.kode ?? '')
  const kode = kodeOtomatis ? kodeKategoriBerikut(kategori, p.kodeCustom) : kodeKetik
  const [uraian, setUraian] = useState(p.awal?.uraian ?? p.uraianAwal)
  const [satuan, setSatuan] = useState(p.awal?.satuan ?? '')
  const persenTeks = (n: number | string | undefined) => formatDes(desDb(n ?? 0) ?? 0n, 2)
  const [opTeks, setOpTeks] = useState(() => persenTeks(p.awal?.overhead_persen))
  const [salinan, setSalinan] = useState<AhspLengkap | null>(null)
  const [cariContoh, setCariContoh] = useState<string | null>(null)
  const [baris, setBaris] = useState<Baris[]>([])
  const [disentuh, setDisentuh] = useState(false)
  const [pekerjaanId, setPekerjaanId] = useState('')

  const dariAnalisa = (a: AhspLengkap): Baris[] => a.komponen.flatMap((k, i) => {
    const sd = semuaSd.find((s) => s.id === k.sumber_daya_id)
    return sd ? [{ kunci: -1 - i, jenis: sd.jenis, sd, nama: sd.nama, satuan: sd.satuan, hargaTeks: '', koefisien: formatDes(desDb(k.koefisien) ?? 0n, 6) }] : []
  })
  const salin = (a: AhspLengkap) => { setSalinan(a); setCariContoh(null); setSatuan(a.satuan); setOpTeks(persenTeks(a.overhead_persen)); setBaris(dariAnalisa(a)) }
  // Mulai kosong: pekerja, tukang, kepala tukang, dan mandor langsung disiapkan dengan koefisien kosong
  const mulaiKosong = () => {
    setSalinan(null); setCariContoh(null); setSatuan(''); setOpTeks('0')
    setBaris(tenagaBawaan(sdBoleh).map((sd, i) => ({ kunci: -1000 - i, jenis: 'upah', sd, nama: sd.nama, satuan: sd.satuan, hargaTeks: '', koefisien: '' })))
  }
  const mulaiDariUraian = (teks: string) => {
    const mirip = saranDariUraian((p.contoh ?? []).filter((a) => a.komponen.length > 0), teks, 1)[0]
    if (mirip) salin(mirip)
    else mulaiKosong()
  }
  /** Uraian mengikuti pekerjaan yang dipilih selama belum diketik sendiri; isinya selama belum disentuh. */
  const pilihPekerjaan = (id: string) => {
    const nama = (x: string) => p.pekerjaan?.find((k) => k.id === x)?.uraian ?? ''
    const lama = nama(pekerjaanId)
    setPekerjaanId(id)
    if (uraian.trim() && uraian !== lama) return
    setUraian(nama(id))
    if (!kategoriDipilih) setKategori(kategoriKode(nama(id)))
    if (!disentuh) mulaiDariUraian(nama(id))
  }
  // Isi awal menunggu daftar sumber daya termuat
  const terisiAwal = useRef(false)
  useEffect(() => {
    if (terisiAwal.current || !semuaSd.length) return
    terisiAwal.current = true
    if (p.awal) { setBaris(dariAnalisa(p.awal)); return }
    if (p.salinDari) { salin(p.salinDari); return }
    mulaiDariUraian(p.uraianAwal)
  })
  const [cari, setCari] = useState<Record<JenisSumberDaya, string>>({ upah: '', bahan: '', alat: '' })
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const [nomor, setNomor] = useState(1)

  const hargaBaris = (b: Baris): bigint | null => {
    const ada = b.sd ? harga.get(b.sd.id) : undefined
    if (ada !== undefined) return ada
    const n = b.hargaTeks.trim() ? parseRupiah(b.hargaTeks) : null
    return n === null ? null : BigInt(n)
  }
  const op = parseDesKetik(opTeks.trim() || '0')
  const opSalah = op === null || op < 0n || op > 10_000_000n
  const opAngka = opSalah ? 0 : Number(op) / 1e6
  // Baris yang koefisiennya dikosongkan (mis. tenaga bawaan yang tidak dipakai) tidak ikut disimpan
  const dipakai = baris.filter((b) => b.koefisien.trim() !== '')
  const hasil = hitungAnalisa(dipakai.map((b) => ({ jenis: b.jenis, koefisien: b.koefisien, harga: hargaBaris(b) })), opAngka)
  const kodeDipakai = !ubahan && !kodeOtomatis && p.kodeCustom.some((k) => k.toLowerCase() === kode.trim().toLowerCase())
  const mirip = (b: Baris) => (b.sd || b.tetapBaru === b.nama.trim() ? [] : cariMirip(b.nama, b.jenis, sdBoleh))
  const kurang = (b: Baris) => {
    const k = parseDesKetik(b.koefisien)
    if (k === null || k <= 0n) return 'Koefisien harus angka lebih dari 0'
    if (!b.sd && (!b.nama.trim() || !b.satuan.trim())) return 'Nama dan satuan wajib diisi'
    if (!b.sd && parseRupiah(b.hargaTeks) === null) return 'Isi harga dasarnya'
    return null
  }
  const terisi = disentuh || uraian !== p.uraianAwal
  // Salinan analisa resmi yang isinya masih sama tidak perlu disimpan
  /** Tunjuk isian pertama yang belum beres, urut dari atas; true = siap disimpan. */
  const siap = () => {
    const pada = (b: Baris | undefined, isian: string) => (b ? `[data-baris="${b.kunci}"] ${isian}` : null)
    const salah = dipakai.find((b) => kurang(b))
    const kembar = dipakai.find((b) => mirip(b).length)
    const tanpaKoef = baris.find((b) => !b.sd && !b.koefisien.trim() && (b.nama.trim() || b.hargaTeks.trim()))
    const k = salah && parseDesKetik(salah.koefisien)
    return lengkapDulu(
      [!custom, 'Kumpulan analisa custom kantor belum tersedia. Hubungi Team Leader.', '#an-custom'],
      [!uraian.trim(), 'Isi uraian analisa dulu', '#an-uraian'],
      [!satuan.trim(), 'Pilih satuan analisa dulu', '#an-satuan'],
      [!kode.trim(), 'Isi kode analisa dulu', '#an-kode'],
      [kodeDipakai, 'Kode ini sudah dipakai. Ganti kodenya.', '#an-kode'],
      [!!p.salinDari && !terisi, 'Belum ada yang diubah dari analisa resminya. Ubah koefisien atau isinya dulu.', '[data-koef]'],
      [!!salah && (!k || k <= 0n), 'Koefisien harus angka lebih dari 0', pada(salah, '[data-koef]')],
      [!!salah && !salah.sd && !salah.nama.trim(), 'Isi namanya dulu', pada(salah, '[aria-label^="Nama "]')],
      [!!salah && !salah.sd && !salah.satuan.trim(), 'Pilih satuannya dulu', pada(salah, '[aria-label^="Satuan "]')],
      [!!salah, 'Isi harga dasarnya dulu', pada(salah, '[aria-label^="Harga dasar "]')],
      [!!kembar, 'Sudah ada yang mirip. Pakai yang ada, atau pilih Tetap buat baru.', pada(kembar, '[role="group"]')],
      [!!tanpaKoef, 'Isi koefisiennya dulu', pada(tanpaKoef, '[data-koef]')],
      [!dipakai.length, 'Isi koefisien tenaga, material, atau alat yang dipakai', baris.length ? '[data-koef]' : '[aria-label^="Cari "]'],
      [opSalah, 'Overhead dan keuntungan diisi 0 sampai 10', '#an-op'],
    )
  }

  const tambahBaris = (jenis: JenisSumberDaya, sd: SumberDaya | null, nama = '') => {
    setCari((c) => ({ ...c, [jenis]: '' }))
    // Sumber daya yang sudah ada di analisa tidak digandakan
    if (sd && baris.some((b) => b.sd?.id === sd.id)) return
    setDisentuh(true)
    setBaris((x) => [...x, { kunci: nomor, jenis, sd, nama: sd?.nama ?? nama, satuan: sd?.satuan ?? (jenis === 'upah' ? 'OH' : ''), hargaTeks: '', koefisien: '' }])
    setNomor((n) => n + 1)
    fokusBaris.current = nomor
  }
  // Setelah baris ditambah, kursor pindah ke koefisiennya
  const fokusBaris = useRef<number | null>(null)
  const tabel = useRef<HTMLTableElement>(null)
  useEffect(() => {
    if (fokusBaris.current === null) return
    tabel.current?.querySelector<HTMLInputElement>(`[data-koef="${fokusBaris.current}"]`)?.focus()
    fokusBaris.current = null
  })
  const ubahBaris = (kunci: number, u: Partial<Baris>) => { setDisentuh(true); setBaris((x) => x.map((b) => (b.kunci === kunci ? { ...b, ...u } : b))) }
  /** Ganti baris baru dengan sumber daya yang sudah ada; bila sudah tercantum di analisa, baris barunya dibuang. */
  const pakaiYangAda = (b: Baris, sd: SumberDaya) => {
    if (baris.some((x) => x.sd?.id === sd.id)) { setDisentuh(true); setBaris((x) => x.filter((y) => y.kunci !== b.kunci)) }
    else ubahBaris(b.kunci, { sd, nama: sd.nama, satuan: sd.satuan, hargaTeks: '' })
  }
  const tutup = async () => { if (!terisi || await tanya('Buang analisa yang sedang diisi?')) p.onTutup() }

  async function simpan() {
    if (!siap() || !custom) return
    setProses(true)
    setGalat(null)
    try {
      // Daftar di HP bisa basi: cek kode ke server tepat sebelum menyimpan supaya tidak menimpa analisa/bahan orang lain
      // (impor_ahsp & impor_sumber_daya memperbarui baris berkode sama).
      const [ahspSegar, sdSegar] = await Promise.all([
        qc.fetchQuery({ queryKey: ['ahsp'], queryFn: daftarAhsp, staleTime: 0 }),
        qc.fetchQuery({ queryKey: ['sumber_daya'], queryFn: daftarSumberDaya, staleTime: 0 }),
      ])
      const kodeCustomSegar = ahspSegar.filter((a) => a.pustaka_id === custom.id).map((a) => a.kode)
      let k = kode.trim()
      if (!ubahan && kodeCustomSegar.some((x) => x.toLowerCase() === k.toLowerCase())) {
        if (!kodeOtomatis) throw new Error(`Kode ${k} sudah dipakai. Ganti kodenya.`)
        k = kodeKategoriBerikut(kategori, kodeCustomSegar)
      }
      const kodeSdAda = sdSegar.filter((s) => s.pustaka_id === custom.id).map((s) => s.kode)
      const baru: { kode: string; nama: string; jenis: JenisSumberDaya; satuan: string; harga: bigint }[] = []
      const komponen: KomponenSimpan[] = []
      for (const b of dipakai) {
        const koef = keTeksDb(parseDesKetik(b.koefisien)!)
        if (b.sd) { komponen.push({ sumber_daya_id: b.sd.id, koefisien: koef }); continue }
        const k = kodeBerikut('SDK', [...kodeSdAda, ...baru.map((x) => x.kode)])
        baru.push({ kode: k, nama: rapikanNama(b.nama), jenis: b.jenis, satuan: b.satuan.trim(), harga: BigInt(parseRupiah(b.hargaTeks)!) })
        komponen.push({ kode_sumber_daya: k, koefisien: koef })
      }
      // Harga dasar yang tadinya kosong tersimpan untuk daerah dan tahun ini; yang sudah ada hanya diubah di tab Harga dasar
      for (const b of dipakai) if (b.sd && !harga.has(b.sd.id) && b.hargaTeks.trim()) await simpanHargaDasar(b.sd.id, p.daerah, p.tahun, BigInt(parseRupiah(b.hargaTeks)!))
      if (baru.length) await imporSumberDaya(baru, p.daerah, p.tahun, custom.id)
      await simpanAhsp({ kode: k, uraian: uraian.trim(), satuan: satuan.trim(), overhead_persen: opAngka, komponen }, custom.id)
      await Promise.all([qc.invalidateQueries({ queryKey: ['sumber_daya'] }), qc.invalidateQueries({ queryKey: ['harga_dasar'] })])
      const semua = await qc.fetchQuery({ queryKey: ['ahsp'], queryFn: daftarAhsp, staleTime: 0 })
      const a = semua.find((x) => x.pustaka_id === custom.id && x.kode === k)
      if (!a) throw new Error('Analisa tersimpan tetapi belum termuat. Muat ulang halaman lalu pilih dari daftar analisa.')
      p.onSimpan(a, pekerjaanId || null)
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan analisa')
    } finally {
      setProses(false)
    }
  }

  const angkaHasil = { A: hasil.A, B: hasil.B, C: hasil.C }
  return (
    <Dialog judul={ubahan || p.salinDari ? 'Ubah analisa' : 'Analisa baru'} onTutup={tutup} lebar="max-w-5xl">
      {!custom && <p id="an-custom" className="field-error" role="alert">Kumpulan analisa custom kantor belum tersedia. Hubungi Team Leader.</p>}
      {p.catatan && <p className="form-ket">{p.catatan}</p>}
      {!!p.pekerjaan?.length && (
        <div><label className="label" htmlFor="an-pekerjaan">Dipakai untuk pekerjaan (boleh kosong)</label>
          <select id="an-pekerjaan" className="input" value={pekerjaanId} onChange={(e) => pilihPekerjaan(e.target.value)}>
            <option value="">Belum dipakai di RAB</option>
            {p.pekerjaan.map((k) => <option key={k.id} value={k.id}>{k.uraian} ({k.ruang})</option>)}
          </select></div>
      )}
      {!ubahan && p.contoh && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="badge info">Custom</span>
          <span className="mr-auto" style={{ color: 'var(--text-secondary)' }}>{salinan ? `Disalin dari ${salinan.kode} ${salinan.uraian}` : 'Mulai dari kosong'}</span>
          <button type="button" className="btn btn-sm" aria-expanded={cariContoh !== null} onClick={() => setCariContoh(cariContoh === null ? '' : null)}>{salinan ? 'Ganti contoh' : 'Salin dari contoh'}</button>
          {salinan && <button type="button" className="btn btn-sm" onClick={async () => { if (!disentuh || await tanya('Buang isian analisa dan mulai dari kosong?')) mulaiKosong() }}>Mulai kosong</button>}
        </div>
      )}
      {cariContoh !== null && (
        <div className="list-row space-y-1">
          <label className="label" htmlFor="an-contoh">Cari analisa untuk disalin</label>
          <input id="an-contoh" className="input" autoFocus autoComplete="off" value={cariContoh} onChange={(e) => setCariContoh(e.target.value)} />
          {(cariContoh.trim() ? cocokAhsp(p.contoh ?? [], cariContoh) : saranDariUraian(p.contoh ?? [], uraian)).map((a) => (
            <button key={a.id} type="button" className="popover-pilihan" onClick={async () => { if (!disentuh || await tanya('Ganti isian analisa dengan contoh ini?')) { salin(a); setDisentuh(false) } }}>
              <span className="grow">{a.uraian}</span><span className="popover-ket">{a.kode} / {satuanTampil(a.satuan)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><label className="label" htmlFor="an-uraian">Uraian analisa</label>
          <input id="an-uraian" className="input" value={uraian} required
            onChange={(e) => { setUraian(e.target.value); if (!kategoriDipilih) setKategori(kategoriKode(e.target.value)) }} /></div>
        <div><label className="label" htmlFor="an-satuan">Satuan analisa</label>
          <PilihSatuan id="an-satuan" jenis="pekerjaan" value={satuan} onChange={(v) => { setSatuan(v); setDisentuh(true) }} /></div>
        {kodeOtomatis ? (
          <div><label className="label" htmlFor="an-kat">Kategori pekerjaan</label>
            <select id="an-kat" className="input" value={kategori} onChange={(e) => { setKategori(e.target.value); setKategoriDipilih(true) }}>
              {KATEGORI_KODE.map((k) => <option key={k.nama} value={k.nama}>{k.nama}</option>)}
            </select>
            <p className="form-ket mt-1">Kode otomatis: <strong>{kode}</strong></p></div>
        ) : (
          <div><label className="label" htmlFor="an-kode">Kode</label>
            <input id="an-kode" className="input" value={kode} readOnly={ubahan} onChange={(e) => setKodeKetik(e.target.value)} aria-invalid={kodeDipakai} />
            {kodeDipakai && <p className="field-error">Kode sudah dipakai</p>}</div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table ref={tabel} className="tabel tabel-rupiah w-full text-sm tabel-isian" style={{ minWidth: 760 }} aria-label="Isi analisa">
          <KepalaAnalisa aksi />
          <tbody>
            {BAGIAN.map((g) => {
              const q = cari[g.jenis].trim().toLowerCase()
              const cocok = q ? sdBoleh.filter((s) => s.jenis === g.jenis && (s.nama.toLowerCase().includes(q) || s.kode.toLowerCase().includes(q))).slice(0, 8) : []
              const tombolCari = (e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter' && q) { e.preventDefault(); if (cocok[0]) tambahBaris(g.jenis, cocok[0]); else tambahBaris(g.jenis, null, cari[g.jenis].trim()) }
                if (e.key === 'Escape' && q) { e.stopPropagation(); setCari((c) => ({ ...c, [g.jenis]: '' })) }
              }
              return (
                <Fragment key={g.jenis}>
                  <tr className="baris-judul" aria-label={g.judul}><td>{g.huruf}</td><td className="kiri">{g.judul}</td><td /><td /><td /><td className="kanan">{angkaRupiah(angkaHasil[g.huruf])}</td><td /></tr>
                  {baris.filter((b) => b.jenis === g.jenis).map((b, i) => {
                    const h = hargaBaris(b)
                    const k = parseDesKetik(b.koefisien)
                    const label = b.nama.trim() || `${g.sebut} baru`
                    const j = h !== null && k !== null && k >= 0n ? hitungAnalisa([{ jenis: b.jenis, koefisien: b.koefisien, harga: h }]).D : null
                    const salah = b.koefisien.trim() ? kurang(b) : null
                    const miripBaris = mirip(b)
                    const hargaTetap = b.sd && harga.has(b.sd.id)
                    return (
                      <tr key={b.kunci} data-baris={b.kunci}>
                        <td>{i + 1}</td>
                        <td className="kiri">
                          {b.sd ? <>{b.sd.nama} <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{b.sd.kode}</span></>
                            : <input className="input" aria-label={`Nama ${g.sebut} baru`} value={b.nama} placeholder={b.jenis === 'bahan' ? `Mis. ${CONTOH_NAMA}` : undefined} onChange={(e) => ubahBaris(b.kunci, { nama: e.target.value })} />}
                          {miripBaris.length > 0 && <SudahAda daftar={miripBaris} label={label} onPakai={(sd) => pakaiYangAda(b, sd)} onTetapBaru={() => ubahBaris(b.kunci, { tetapBaru: b.nama.trim() })} />}
                          {salah && <p className="field-error">{salah}</p>}
                        </td>
                        <td>{b.sd ? satuanTampil(b.sd.satuan) : <PilihSatuan jenis={b.jenis} aria-label={`Satuan ${g.sebut} baru`} value={b.satuan} onChange={(v) => ubahBaris(b.kunci, { satuan: v })} />}</td>
                        <td>
                          <input className="input text-center" data-koef={b.kunci} inputMode="decimal" aria-label={`Koefisien ${label}`} value={b.koefisien} aria-invalid={!!salah}
                            onChange={(e) => ubahBaris(b.kunci, { koefisien: e.target.value })} />
                        </td>
                        <td className="kanan">{hargaTetap ? angkaRupiah(h) : <InputRupiah tanpaRp aria-label={`Harga dasar ${label}`} placeholder="Isi harga" value={b.hargaTeks} onChange={(e) => ubahBaris(b.kunci, { hargaTeks: e.target.value })} />}</td>
                        <td className="kanan">{j === null ? '' : angkaRupiah(j)}</td>
                        <td><button type="button" className="btn btn-icon btn-sm btn-ghost btn-danger" aria-label={`Hapus ${label}`} onClick={() => { setDisentuh(true); setBaris((x) => x.filter((y) => y.kunci !== b.kunci)) }}><Trash2 {...IKON} /></button></td>
                      </tr>
                    )
                  })}
                  <tr className="baris-kosong">
                    <td />
                    <td className="kiri">
                      <input className="input" aria-label={`Cari ${g.sebut}`} placeholder={`Ketik untuk cari atau tambah ${g.sebut}`} autoComplete="off" value={cari[g.jenis]}
                        onChange={(e) => setCari((c) => ({ ...c, [g.jenis]: e.target.value }))} onKeyDown={tombolCari} />
                      {q && (
                        <div className="mt-1">
                          {cocok.map((s) => (
                            <button key={s.id} type="button" className="popover-pilihan" onClick={() => tambahBaris(g.jenis, s)}>
                              <span className="grow">{s.nama} <span className="popover-ket">{s.kode}</span></span>
                              <span className="num whitespace-nowrap">{harga.has(s.id) ? angkaRupiah(harga.get(s.id)!) : 'belum ada harga'} / {satuanTampil(s.satuan)}</span>
                            </button>
                          ))}
                          <button type="button" className="popover-pilihan" onClick={() => tambahBaris(g.jenis, null, cari[g.jenis].trim())}><Plus {...IKON} /><span className="grow">Tambah "{cari[g.jenis].trim()}" sebagai {g.sebut} baru</span></button>
                        </div>
                      )}
                    </td>
                    <td /><td /><td /><td /><td />
                  </tr>
                </Fragment>
              )
            })}
            <tr className="baris-judul" aria-label="Jumlah"><td>D</td><td className="kiri">Jumlah tenaga, material, dan peralatan</td><td /><td /><td /><td className="kanan" data-testid="analisa-D">{angkaRupiah(hasil.D)}</td><td /></tr>
            <tr className="baris-judul" aria-label="Overhead">
              <td>E</td><td className="kiri"><label htmlFor="an-op">Overhead dan keuntungan (%)</label>{opSalah && <p className="field-error">Isi 0 sampai 10</p>}</td><td>%</td>
              <td><input id="an-op" className="input text-center" inputMode="decimal" value={opTeks} aria-invalid={opSalah || undefined} onChange={(e) => { setOpTeks(e.target.value.replace(/[^\d.,]/g, '')); setDisentuh(true) }} /></td>
              <td /><td className="kanan" data-testid="analisa-E">{angkaRupiah(hasil.E)}</td><td />
            </tr>
            <tr className="baris-ruang" aria-label="Harga satuan"><td>F</td><td className="kiri">Harga satuan{satuan.trim() ? ` per ${satuanTampil(satuan.trim())}` : ''}</td><td /><td /><td /><td className="kanan" data-testid="analisa-F">{angkaRupiah(hasil.F)}</td><td /></tr>
          </tbody>
        </table>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <p className="form-ket mr-auto">{hasil.lengkap ? 'Harga dasar yang belum ada bisa diketik di sini, lalu tersimpan untuk daerah dan tahun ini.' : <span className="belum-diisi">Ada harga dasar yang belum diisi, jadi harga satuan belum lengkap.</span>}</p>
        <button type="button" className="btn" onClick={tutup}>Batal</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan' : p.pekerjaan && !pekerjaanId ? 'Simpan analisa' : p.labelSimpan ?? 'Simpan dan pakai di RAB'}</button>
      </div>
    </Dialog>
  )
}
