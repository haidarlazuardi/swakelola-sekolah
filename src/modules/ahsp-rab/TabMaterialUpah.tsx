// Tab "Harga dasar" di halaman Analisa: harga upah, material, dan alat per daerah/tahun, dikelompokkan per kategori
// (seperti lembar Daftar Harga Bahan/Upah Excel tim). Baris bisa digeser ke kategori lain; yang belum rapi diberi tanda.
import { Fragment, useMemo, useState, type DragEvent } from 'react'
import { tanya } from '../../layout/Tanya'
import { InputRupiah } from '../../layout/InputRupiah'
import { PilihSatuan } from './PilihSatuan'
import { GripVertical, Pencil, Plus } from 'lucide-react'
import type { JenisSumberDaya, Pustaka, SumberDaya } from '../../lib/db-types'
import { angkaRupiah, parseRupiah, satuanTampil } from '../../lib/format'
import { aksiAda, MenuAksi } from '../../layout/MenuAksi'
import { usePilihBaris } from '../../layout/PilihBaris'
import { ringkasHasil, satuPerSatu } from '../../layout/pilih-baris-core'
import type { Titik } from '../../layout/Popover'
import { useToast } from '../../layout/Toast'
import { hapusSumberDaya, imporSumberDaya, simpanHargaDasar, ubahSumberDaya, type AhspLengkap } from './api-pustaka'
import { DialogMaterial } from './DialogMaterial'
import { parseSumberDaya } from './excel-core'
import { cariMirip, CONTOH_NAMA, kategoriTampil, kelompokkanSd, kodeSdBerikut, LABEL_JENIS_SD, perluDirapikan, pilihanKategori, rapikanNama, tebakKategori } from './material-core'
import { PanelImpor } from './PanelImpor'
import { lengkapDulu } from '../../layout/arahkan'
import { PilihKategori } from './PilihKategori'
import { SudahAda } from './SudahAda'
import { bacaPersenTkdn } from './tkdn-core'

/** Daftar panjang dipotong supaya HP tetap ringan; saring atau cari untuk mempersempit. */
const BATAS_TAMPIL = 300
const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 14 } as const

interface Baru { kode: string; nama: string; jenis: JenisSumberDaya; kategori: string; satuan: string; harga: string; kodeDiubah: boolean; kategoriDipilih: boolean; tetapBaru: string }

export function TabMaterialUpah(p: {
  pustaka: Pustaka
  sd: SumberDaya[]
  /** Isi semua kumpulan kantor, untuk memeriksa nama yang mirip dan tujuan penggabungan. */
  semuaSd: SumberDaya[]
  resmiId: Set<string>
  ahsp: AhspLengkap[]
  harga: Map<string, bigint>
  hargaSiap: boolean
  boleh: boolean
  daerah: string
  tahun: number
  /** Kolom TKDN ditampilkan. */
  tkdn?: boolean
  /** Pencarian yang sudah terisi waktu halaman dibuka dari tautan. */
  cariAwal?: string
  segarkan: () => Promise<unknown> | void
}) {
  const toast = useToast()
  const [galat, setGalat] = useState<string | null>(null)
  const [cari, setCari] = useState(p.cariAwal ?? '')
  const [jenis, setJenis] = useState<JenisSumberDaya | 'semua'>('semua')
  const [kategori, setKategori] = useState('')
  const [baru, setBaru] = useState<Baru | null>(null)
  const [proses, setProses] = useState(false)
  const siapDaerah = !!p.daerah.trim() && p.tahun >= 2000
  const kodeAda = useMemo(() => p.sd.map((s) => s.kode), [p.sd])
  // Kategori yang baru digeser langsung tampil, tanpa menunggu daftar dimuat ulang
  const [pindah, setPindah] = useState<Record<string, string | null>>({})
  const daftar = useMemo(() => p.sd.map((s) => (s.id in pindah ? { ...s, kategori: pindah[s.id] } : s)), [p.sd, pindah])
  const semuaKategori = useMemo(() => [...new Set(daftar.map(kategoriTampil))].sort((a, b) => a.localeCompare(b, 'id')), [daftar])
  const resmi = p.pustaka.jenis === 'acuan'
  const sebanding = useMemo(() => p.semuaSd.filter((s) => s.pustaka_id === p.pustaka.id || (!resmi && p.resmiId.has(s.pustaka_id))), [p.semuaSd, p.pustaka.id, p.resmiId, resmi])
  const rapikan = useMemo(() => perluDirapikan(daftar, (id) => !siapDaerah || !p.hargaSiap || p.harga.has(id), resmi ? null : sebanding), [daftar, siapDaerah, p.hargaSiap, p.harga, resmi, sebanding])
  const [hanyaRapikan, setHanyaRapikan] = useState(false)
  const saringRapikan = hanyaRapikan && rapikan.size > 0
  const [ubah, setUbah] = useState<{ sd: SumberDaya; gabung?: boolean } | null>(null)
  const [menuKategori, setMenuKategori] = useState<{ jenis: JenisSumberDaya; kategori: string; jangkar: HTMLElement; titik: Titik } | null>(null)
  const [seret, setSeret] = useState<SumberDaya | null>(null)
  const [sorot, setSorot] = useState<string | null>(null)
  const q = cari.trim().toLowerCase()
  const tersaring = daftar.filter((s) => (!saringRapikan || rapikan.has(s.id)) && (jenis === 'semua' || s.jenis === jenis) && (!kategori || kategoriTampil(s) === kategori)
    && (!q || s.kode.toLowerCase().includes(q) || s.nama.toLowerCase().includes(q)))
  const grup = kelompokkanSd(tersaring)
  let sisa = BATAS_TAMPIL

  const bukaBaru = (j: JenisSumberDaya, kat: string) =>
    setBaru({ kode: kodeSdBerikut(j, kodeAda), nama: '', jenis: j, kategori: kat, satuan: '', harga: '', kodeDiubah: false, kategoriDipilih: !!kat, tetapBaru: '' })
  const mirip = baru && baru.tetapBaru !== baru.nama.trim() ? cariMirip(baru.nama, baru.jenis, sebanding) : []

  /** Pindahkan satu atau beberapa item ke satu kategori, dengan tombol urungkan. */
  async function geser(xs: SumberDaya[], kat: string) {
    setSeret(null)
    setSorot(null)
    const isi = xs.filter((s) => kategoriTampil(s) !== kat)
    if (!isi.length) return
    const simpan = async (tujuan: (s: SumberDaya) => string | null) => {
      setGalat(null)
      setPindah((x) => ({ ...x, ...Object.fromEntries(isi.map((s) => [s.id, tujuan(s)])) }))
      const h = await satuPerSatu(isi, (s) => ubahSumberDaya(s.id, { kategori: tujuan(s) }))
      if (h.gagal.length) setGalat(isi.length === 1 ? h.gagal[0].pesan : ringkasHasil(h, 'item', 'dipindah'))
      await p.segarkan()
      setPindah((x) => Object.fromEntries(Object.entries(x).filter(([id]) => !isi.some((s) => s.id === id))))
      return h.berhasil.length
    }
    const n = await simpan(() => kat)
    if (n) toast.tampilkan({ teks: `${isi.length === 1 ? isi[0].nama : `${n} item`} dipindah ke ${kat}`, durasi: 5000, aksi: { label: 'Urungkan', jalankan: () => void simpan((s) => s.kategori ?? null) } })
  }
  const dipakai = useMemo(() => new Set(p.ahsp.flatMap((a) => a.komponen.map((k) => k.sumber_daya_id))), [p.ahsp])
  async function hapus(xs: SumberDaya[]) {
    const bisa = xs.filter((s) => !dipakai.has(s.id))
    const lewat = xs.length - bisa.length
    if (!bisa.length) return
    if (!await tanya(`Hapus ${xs.length === 1 ? xs[0].nama : `${bisa.length} item`} beserta harga dasarnya di semua daerah dan tahun?${lewat ? ` ${lewat} item lain dilewati karena masih dipakai di analisa.` : ''}`)) return
    setGalat(null)
    const h = await satuPerSatu(bisa, (s) => hapusSumberDaya(s.id))
    if (h.gagal.length) setGalat(ringkasHasil(h, 'item'))
    else toast.tampilkan({ teks: `${xs.length === 1 ? xs[0].nama : `${bisa.length} item`} dihapus${lewat ? `, ${lewat} dilewati karena masih dipakai di analisa` : ''}`, durasi: 5000 })
    if (xs.length > 1) pilihan.kosongkan()
    await p.segarkan()
  }
  // Urutan tampil: per kelompok, dipotong di batas yang sama dengan tabelnya
  const urut = grup.flatMap((g) => g.isi).slice(0, BATAS_TAMPIL)
  const per = new Map(urut.map((s) => [s.id, s]))
  const keKategori = (xs: SumberDaya[]) => pilihanKategori(xs[0].jenis, daftar).filter((k) => xs.some((s) => kategoriTampil(s) !== k)).map((k) => ({ label: k, jalankan: () => void geser(xs, k) }))
  const pilihan = usePilihBaris({
    urut: urut.map((s) => s.id), sebutan: 'item', label: (id) => { const s = per.get(id); return s ? `${s.kode} ${s.nama}` : '' },
    aksi: (id) => {
      const s = per.get(id)!
      return aksiAda(p.boleh && { label: 'Ubah', jalankan: () => setUbah({ sd: s }) }, p.boleh && { label: 'Pindah kategori', anak: keKategori([s]) },
        p.boleh && !resmi && { label: 'Gabungkan dengan yang lain', jalankan: () => setUbah({ sd: s, gabung: true }) },
        p.boleh && !resmi && { label: 'Hapus', bahaya: true, mati: dipakai.has(id) && 'Masih dipakai di analisa', jalankan: () => void hapus([s]) })
    },
    aksiBanyak: (ids) => {
      const xs = ids.map((id) => per.get(id)!)
      const campur = xs.some((s) => s.jenis !== xs[0].jenis)
      return aksiAda(p.boleh && { label: 'Pindah kategori', mati: campur && 'Pilih satu jenis saja: upah, material, atau alat', anak: campur ? [] : keKategori(xs) },
        p.boleh && !resmi && { label: 'Hapus', bahaya: true, mati: xs.every((s) => dipakai.has(s.id)) && 'Semuanya masih dipakai di analisa', jalankan: () => void hapus(xs) })
    },
    salin: {
      kepala: ['Kode', 'Uraian', 'Jenis', 'Kategori', 'Satuan', 'Harga Dasar (Rp)', ...(p.tkdn ? ['TKDN (%)'] : [])],
      baris: (id) => { const s = per.get(id)!; return [s.kode, s.nama, LABEL_JENIS_SD[s.jenis], kategoriTampil(s), satuanTampil(s.satuan), p.harga.get(id), ...(p.tkdn ? [teksTkdn(s)] : [])] },
    },
  })
  /** Tempat lepas untuk satu kategori; hanya menerima baris yang sejenis. */
  const lepas = (j: JenisSumberDaya, kat: string) => (seret?.jenis === j ? {
    onDragEnter: (e: DragEvent) => { e.preventDefault(); setSorot(kat) },
    onDragOver: (e: DragEvent) => { e.preventDefault(); if (sorot !== kat) setSorot(kat) },
    onDrop: (e: DragEvent) => { e.preventDefault(); void geser([seret], kat) },
  } : {})

  async function ubahHarga(s: SumberDaya, teks: string) {
    const n = parseRupiah(teks)
    if (n === null) return setGalat(`Harga ${s.kode} tidak terbaca`)
    setGalat(null)
    try {
      await simpanHargaDasar(s.id, p.daerah.trim(), p.tahun, BigInt(n))
      p.segarkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan harga')
    }
  }

  async function ubahTkdn(s: SumberDaya, tkdn_persen: string | null) {
    setGalat(null)
    try {
      await ubahSumberDaya(s.id, { tkdn_persen })
      void p.segarkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan TKDN')
    }
  }

  async function simpanBaru() {
    if (!baru) return
    const n = parseRupiah(baru.harga)
    if (!lengkapDulu([!baru.kode.trim(), 'Isi kode dulu', '#sd-kode'],
      [kodeAda.some((k) => k.toLowerCase() === baru.kode.trim().toLowerCase()), `Kode ${baru.kode.trim()} sudah dipakai`, '#sd-kode'],
      [!baru.nama.trim(), 'Isi uraian dulu', '#sd-nama'], [!baru.satuan.trim(), 'Pilih satuan dulu', '#sd-satuan'], [n === null, 'Isi harga dasar dulu', '#sd-harga'],
      [mirip.length > 0, 'Sudah ada yang mirip. Periksa dulu, lalu pilih Tetap buat baru bila memang berbeda.', '[aria-label="Item baru"] [role="group"]']) || n === null) return
    setProses(true)
    try {
      const kat = baru.kategori.trim().slice(0, 80)
      await imporSumberDaya([{ kode: baru.kode.trim(), nama: rapikanNama(baru.nama), jenis: baru.jenis, satuan: baru.satuan.trim(), harga: BigInt(n), ...(kat ? { kategori: kat } : {}) }],
        p.daerah.trim(), p.tahun, p.pustaka.id)
      setBaru(null)
      setGalat(null)
      p.segarkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    } finally {
      setProses(false)
    }
  }

  return (
    <div className="card space-y-3">
      <p className="form-ket">Digunakan untuk: daftar harga upah tenaga kerja, material, dan sewa alat di {p.daerah || "daerah"} tahun {p.tahun}, dikelompokkan per kategori.{p.boleh && ' Geser baris, klik kanan, atau tekan ikon pensil untuk memindahkannya ke kategori lain.'}</p>
      {p.boleh && siapDaerah && (
        <PanelImpor label="harga dasar" sheet="SUMBER_DAYA" acuan={() => ({ kategori: [...new Set((['bahan', 'upah', 'alat'] as const).flatMap((j) => pilihanKategori(j, daftar)))] })} parse={parseSumberDaya}
          ringkasan={(d) => `${d.length} item (${p.daerah} ${p.tahun})`}
          simpan={async (d) => { await imporSumberDaya(d, p.daerah.trim(), p.tahun, p.pustaka.id); p.segarkan() }} />
      )}
      {!siapDaerah && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Isi daerah dan tahun harga dulu.</p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <div role="radiogroup" aria-label="Saring jenis" className="flex flex-wrap gap-2">
          {(['semua', 'upah', 'bahan', 'alat'] as const).map((j) => (
            <label key={j} className={`seg-btn cursor-pointer${jenis === j ? ' is-active' : ''}`}>
              <input type="radio" name="saring-jenis-sd" className="sr-only" checked={jenis === j} onChange={() => setJenis(j)} />
              {j === 'semua' ? 'Semua' : LABEL_JENIS_SD[j]}
            </label>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="saring-kategori">Kategori</label>
          <select id="saring-kategori" className="input" value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua kategori</option>
            {semuaKategori.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <div className="grow min-w-48">
          <label className="label" htmlFor="cari-sd">Cari</label>
          <input id="cari-sd" className="input" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Kode atau uraian" />
        </div>
        {p.boleh && siapDaerah && !baru && (
          <button type="button" className="btn" onClick={() => bukaBaru(jenis === 'semua' ? 'bahan' : jenis, kategori)}><Plus {...IKON} /> Tambah item</button>
        )}
      </div>

      {rapikan.size > 0 && (
        <div className="pita-status is-perhatian">
          <span className="text-sm mr-auto"><strong>{rapikan.size} item perlu dirapikan.</strong> Alasannya tertulis di bawah nama.</span>
          <button type="button" className="btn btn-sm" aria-pressed={saringRapikan} onClick={() => setHanyaRapikan(!saringRapikan)}>{saringRapikan ? 'Tampilkan semua' : 'Lihat yang perlu dirapikan'}</button>
        </div>
      )}

      {baru && (
        <div className="grup-form space-y-2" aria-label="Item baru">
          <div className="grid gap-2 sm:grid-cols-6 items-end">
            <div><label className="label" htmlFor="sd-jenis">Jenis</label>
              <select id="sd-jenis" className="input" value={baru.jenis}
                onChange={(e) => { const j = e.target.value as JenisSumberDaya; setBaru({ ...baru, jenis: j, kategori: tebakKategori({ jenis: j, nama: baru.nama }) ?? '', kategoriDipilih: false, kode: baru.kodeDiubah ? baru.kode : kodeSdBerikut(j, kodeAda) }) }}>
                <option value="upah">Upah</option><option value="bahan">Material</option><option value="alat">Alat</option>
              </select></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="sd-kategori">Kategori item</label>
              <PilihKategori key={baru.jenis} id="sd-kategori" pilihan={pilihanKategori(baru.jenis, daftar)} value={baru.kategori}
                onChange={(kat) => setBaru({ ...baru, kategori: kat, kategoriDipilih: true })} /></div>
            <div><label className="label" htmlFor="sd-kode">Kode</label>
              <input id="sd-kode" className="input" value={baru.kode} onChange={(e) => setBaru({ ...baru, kode: e.target.value, kodeDiubah: true })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="sd-nama">Uraian</label>
              <input id="sd-nama" className="input" value={baru.nama} placeholder={baru.jenis === 'bahan' ? `Mis. ${CONTOH_NAMA}` : undefined}
                onChange={(e) => setBaru({ ...baru, nama: e.target.value, kategori: baru.kategoriDipilih ? baru.kategori : tebakKategori({ jenis: baru.jenis, nama: e.target.value }) ?? '' })} /></div>
            <div><label className="label" htmlFor="sd-satuan">Satuan</label>
              <PilihSatuan key={baru.jenis} id="sd-satuan" jenis={baru.jenis} value={baru.satuan} onChange={(v) => setBaru({ ...baru, satuan: v })} /></div>
            <div><label className="label" htmlFor="sd-harga">Harga dasar</label>
              <InputRupiah id="sd-harga" value={baru.harga} onChange={(e) => setBaru({ ...baru, harga: e.target.value })} /></div>
          </div>
          {mirip.length > 0 && <SudahAda daftar={mirip} label={baru.nama.trim()} onTetapBaru={() => setBaru({ ...baru, tetapBaru: baru.nama.trim() })} />}
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn" onClick={() => setBaru(null)}>Batal</button>
            <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpanBaru()}>{proses ? 'Menyimpan' : 'Simpan item'}</button>
          </div>
        </div>
      )}

      {pilihan.lapisan}
      {tersaring.length > 0 && <div className="flex justify-end">{pilihan.tombol()}</div>}
      {menuKategori && <MenuAksi jangkar={menuKategori.jangkar} titik={menuKategori.titik} label={`Menu ${menuKategori.kategori}`} onTutup={() => setMenuKategori(null)}
        aksi={[{ label: `Tambah item di ${menuKategori.kategori}`, jalankan: () => bukaBaru(menuKategori.jenis, menuKategori.kategori) }]} />}
      {tersaring.length > BATAS_TAMPIL && (
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Menampilkan {BATAS_TAMPIL} dari {tersaring.length}. Saring atau cari untuk mempersempit.</p>
      )}
      {!tersaring.length && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada item{q || kategori || jenis !== 'semua' ? ' yang cocok' : ''}.</p>}
      <div className="overflow-x-auto">
        <table className="tabel tabel-rupiah tabel-isian w-full text-sm" style={{ minWidth: 640 }} aria-label="Harga dasar">
          <thead>
            <tr>
              {pilihan.kepala}<th scope="col" style={{ width: '12%' }}>Kode</th><th scope="col" className="kiri">Uraian</th>
              <th scope="col" style={{ width: '10%' }}>Satuan</th><th scope="col" className="kanan" style={{ width: '24%' }}>Harga Dasar (Rp)</th>{p.tkdn && <th scope="col" style={{ width: 110 }}>TKDN (%)</th>}{p.boleh && <th scope="col" style={{ width: 52 }} aria-label="Aksi" />}
            </tr>
          </thead>
          <tbody>
            {grup.map((g) => {
              if (sisa <= 0) return null
              const isi = g.isi.slice(0, sisa)
              sisa -= isi.length
              return (
                <Fragment key={`${g.jenis}|${g.kategori}`}>
                  <tr className={`baris-judul${sorot === g.kategori ? ' is-sorot' : ''}`} aria-label={`${g.kategori} · ${g.isi.length} item`}
                    onContextMenu={(e) => { if (!p.boleh || !siapDaerah) return; e.preventDefault(); setMenuKategori({ jenis: g.jenis, kategori: g.kategori, jangkar: e.currentTarget, titik: { x: e.clientX, y: e.clientY } }) }} {...lepas(g.jenis, g.kategori)}>
                    <td colSpan={4 + pilihan.kolom + (p.boleh ? 1 : 0) + (p.tkdn ? 1 : 0)} className="kiri">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold mr-auto">{g.kategori} <span className="badge">{LABEL_JENIS_SD[g.jenis]}</span> <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{g.isi.length} item</span></span>
                        {p.boleh && siapDaerah && (
                          <button type="button" className="btn btn-sm btn-ghost" aria-label={`Tambah di ${g.kategori}`} onClick={() => bukaBaru(g.jenis, g.kategori)}>
                            <Plus {...IKON} /> Tambah
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {isi.map((s) => {
                    const h = p.harga.get(s.id)
                    return (
                      <tr key={s.id} aria-label={`${s.kode} ${s.nama}`} {...pilihan.baris(s.id, `${p.boleh ? 'baris-geser' : ''}${seret?.id === s.id ? ' is-diseret' : ''}${sorot === g.kategori ? ' is-sorot' : ''}`)}
                        draggable={p.boleh || undefined} {...lepas(g.jenis, g.kategori)}
                        // Di dalam isian harga, tarikan tetikus tetap memilih teks
                        onMouseDown={(e) => { e.currentTarget.draggable = p.boleh && !(e.target as HTMLElement).closest('input') }}
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', s.nama); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => setSeret(s)) }}
                        onDragEnd={() => { setSeret(null); setSorot(null) }}>
                        {pilihan.kotak(s.id)}<td>{p.boleh && <GripVertical {...IKON} className="pegangan" />}{s.kode}</td>
                        <td className="kiri" style={{ overflowWrap: 'anywhere' }}>{s.nama}
                          {rapikan.has(s.id) && <span className="mt-1 flex flex-wrap gap-1">{rapikan.get(s.id)!.map((a) => <span key={a} className="badge warn">{a}</span>)}</span>}</td>
                        <td>{satuanTampil(s.satuan)}</td>
                        <td className="kanan">
                          {p.boleh && siapDaerah ? (
                            <SelHarga key={`${s.id}|${p.daerah}|${p.tahun}|${h ?? ''}`} label={`Harga ${s.kode}`} awal={h === undefined ? '' : String(h)} onSimpan={(t) => void ubahHarga(s, t)} />
                          ) : h === undefined ? <span className="badge warn">Belum ada</span> : angkaRupiah(h)}
                        </td>
                        {p.tkdn && (
                          <td>{p.boleh ? <SelTkdn key={`${s.id}|${s.tkdn_persen ?? ''}`} label={`TKDN ${s.kode}`} awal={teksTkdn(s)} onSimpan={(t) => void ubahTkdn(s, t)} /> : teksTkdn(s) || <span className="belum-diisi">Belum diisi</span>}</td>
                        )}
                        {p.boleh && <td><button type="button" className="btn btn-icon btn-sm btn-ghost" aria-label={`Ubah ${s.kode} ${s.nama}`} onClick={() => setUbah({ sd: s })}><Pencil {...IKON} /></button></td>}
                      </tr>
                    )
                  })}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      {seret && (
        <div className="papan-lepas" role="group" aria-label="Pindahkan ke kategori">
          <p className="text-sm">Lepas <strong>{seret.nama}</strong> di kategori tujuan</p>
          <div className="flex flex-wrap gap-2">
            {pilihanKategori(seret.jenis, daftar).filter((k) => k !== kategoriTampil(seret)).map((k) => <span key={k} className={`tujuan-lepas${sorot === k ? ' is-sorot' : ''}`} {...lepas(seret.jenis, k)}>{k}</span>)}
          </div>
        </div>
      )}
      {ubah && (
        <DialogMaterial sd={ubah.sd} gabungAwal={ubah.gabung} resmi={resmi} semua={sebanding} ahsp={p.ahsp} harga={p.harga} ketHarga={`${p.daerah} ${p.tahun}`} pilihanKategori={pilihanKategori(ubah.sd.jenis, daftar)}
          onTutup={() => setUbah(null)} onSelesai={(pesan) => { setUbah(null); toast.tampilkan({ teks: pesan }); void p.segarkan() }} />
      )}
    </div>
  )
}

/** Harga dasar di tabel: tampil rupiah, disimpan saat keluar sel bila berubah. */
function SelHarga({ label, awal, onSimpan }: { label: string; awal: string; onSimpan: (teks: string) => void }) {
  const [v, setV] = useState(awal)
  return <InputRupiah tanpaRp aria-label={label} placeholder="Belum ada" value={v} onChange={(e) => setV(e.target.value)}
    onBlur={() => { if (v.trim() && v !== awal) onSimpan(v) }} />
}

const teksTkdn = (s: SumberDaya) => (s.tkdn_persen == null ? '' : String(Number(s.tkdn_persen)).replace('.', ','))

/** Persen TKDN di tabel: disimpan saat keluar sel; dikosongkan = belum diisi. */
function SelTkdn({ label, awal, onSimpan }: { label: string; awal: string; onSimpan: (persen: string | null) => void }) {
  const [v, setV] = useState(awal)
  const n = bacaPersenTkdn(v)
  return (
    <>
      <input className="input num" inputMode="decimal" autoComplete="off" aria-label={label} placeholder="Belum diisi" value={v} aria-invalid={n === undefined || undefined}
        onChange={(e) => setV(e.target.value)} onBlur={() => { if (n !== undefined && v.trim() !== awal) onSimpan(n) }} />
      {n === undefined && <span className="field-error block">Isi 0 sampai 100</span>}
    </>
  )
}
