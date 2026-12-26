// Formulir laporan harian ala RumpakaSupervisor: tanggal dengan tombol sebelum/berikutnya, kartu 1–3 (tenaga +/−, bahan
// diterima dari Logistik, peralatan), 4 jam kerja & cuaca 4 waktu, 5 instruksi pengawas & rencana besok, tabel realisasi
// volume/persen hari ini per item RAB, dokumentasi foto, lalu Simpan / Simpan & kirim WA.
// Tanggal baru terisi otomatis dari laporan sebelumnya; isian yang belum terkirim disimpan sebagai draf di HP.
import { arahkan } from '../../layout/arahkan'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { tanya } from '../../layout/Tanya'
import { Link } from 'react-router-dom'
import { GrupForm } from '../../layout/GrupForm'
import { useLayarHp } from '../../layout/useLayarHp'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { panahTab } from '../../lib/panah-tab'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import type { MaterialMutasi } from '../keuangan/api-keuangan'
import { hapusHarian, LABEL_CUACA, simpanHarian, type Cuaca, type DataPengawasan, type HarianKirim } from './api-pengawasan'
import { FotoTanggal } from './FotoTanggal'
import {
  barisRealisasi, bobotVolume, itemTerakhir, laporanSebelum, teksIsian, teksWaHarian, type ItemHarian,
} from './harian-form-core'
import { JENIS_TENAGA_HARIAN, LABEL_TENAGA_HARIAN, type JenisTenagaHarian } from './progres-core'
import { RealisasiVolume } from './RealisasiVolume'
import { galatTanggal } from './harian-core'
import { formatPersen, hariIniIso, num } from './ringkas'

const CUACA: Cuaca[] = ['cerah', 'berawan', 'hujan', 'hujan_lebat']
const WAKTU = [['cuaca_pagi', 'Pagi'], ['cuaca_siang', 'Siang'], ['cuaca_sore', 'Sore'], ['cuaca_malam', 'Malam']] as const
type KunciCuaca = (typeof WAKTU)[number][0]
const PRESET: [string, Record<KunciCuaca, Cuaca>][] = [
  ['Cerah seharian', { cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', cuaca_malam: 'cerah' }],
  ['Hujan siang', { cuaca_pagi: 'cerah', cuaca_siang: 'hujan', cuaca_sore: 'berawan', cuaca_malam: 'cerah' }],
  ['Hujan sore', { cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'hujan', cuaca_malam: 'berawan' }],
]
const CHIP_INSTRUKSI: [string, string][] = [
  ['+ Sesuai shop drawing', 'Lanjutkan pekerjaan sesuai shop drawing & jaga mutu.'],
  ['+ Wajib APD & K3', 'Wajib gunakan APD lengkap & jaga K3 area kerja.'],
  ['+ Cek mutu & kebersihan', 'Material terpasang wajib diperiksa ukuran & kebersihan area.'],
]
const CHIP_BESOK: [string, string][] = [
  ['+ Lanjut target besok', 'Lanjut pekerjaan hari ini sesuai target mingguan.'],
  ['+ Finishing & perapihan', 'Finishing, pengecatan & perapihan area kerja.'],
  ['+ Pemasangan & tes', 'Pemasangan komponen struktur & pengetesan fungsi.'],
]
const JAM_SIANG = '08.00 s/d 16.00'

type Inti = Required<Omit<HarianKirim, 'alat' | 'material' | 'kegiatan'>>
interface Isi {
  f: Inti
  status: 'penuh' | 'sebagian'
  vol: Record<string, string>
  alat: { nama: string; jumlah: string }[]
  material: HarianKirim['material']
}

const tenagaDari = (data: DataPengawasan, laporanId: string | null) =>
  JENIS_TENAGA_HARIAN.map((j) => ({ jenis: j, jumlah: laporanId ? data.tenaga.find((t) => t.laporan_id === laporanId && t.jenis === j)?.jumlah ?? 0 : 0 }))
const alatDari = (data: DataPengawasan, laporanId: string) => data.alat.filter((a) => a.laporan_id === laporanId).map((a) => ({ nama: a.nama, jumlah: String(a.jumlah) }))

/** Isi awal satu tanggal: laporan yang ada, salinan dari tanggal lain, isi otomatis dari laporan sebelumnya, atau kosong. */
function isiTanggal(proyekId: string, tanggal: string, data: DataPengawasan, salinDari?: string): { isi: Isi; otomatis: string | null } {
  const ada = data.harian.find((h) => h.tanggal === tanggal)
  if (ada) {
    return {
      otomatis: null,
      isi: {
        f: {
          id: ada.id, proyek_id: proyekId, tanggal, cuaca_pagi: ada.cuaca_pagi, cuaca_siang: ada.cuaca_siang, cuaca_sore: ada.cuaca_sore,
          cuaca_malam: ada.cuaca_malam ?? null, catatan: ada.catatan, kendala: ada.kendala, jam_kerja_siang: ada.jam_kerja_siang ?? '',
          jam_kerja_malam: ada.jam_kerja_malam ?? '', rencana_besok: ada.rencana_besok ?? '', tenaga: tenagaDari(data, ada.id),
        },
        status: ada.kendala.trim() ? 'sebagian' : 'penuh',
        vol: Object.fromEntries(data.kegiatan.filter((k) => k.laporan_id === ada.id).map((k) => [k.rab_item_id, teksIsian(num(k.volume))])),
        alat: alatDari(data, ada.id),
        material: data.material.filter((m) => m.laporan_id === ada.id).map((m) => ({ nama: m.nama, satuan: m.satuan, volume: String(num(m.volume)), keterangan: m.keterangan })),
      },
    }
  }
  const sumber = (salinDari ? data.harian.find((h) => h.tanggal === salinDari) : undefined) ?? laporanSebelum(data.harian, tanggal)
  const f: Inti = {
    id: crypto.randomUUID(), proyek_id: proyekId, tanggal, cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', cuaca_malam: 'cerah',
    catatan: '', kendala: '', jam_kerja_siang: JAM_SIANG, jam_kerja_malam: '', rencana_besok: '', tenaga: tenagaDari(data, null),
  }
  if (!sumber) return { otomatis: null, isi: { f, status: 'penuh', vol: {}, alat: [], material: [] } }
  return {
    otomatis: sumber.tanggal,
    isi: {
      f: {
        ...f, cuaca_pagi: sumber.cuaca_pagi, cuaca_siang: sumber.cuaca_siang, cuaca_sore: sumber.cuaca_sore, cuaca_malam: sumber.cuaca_malam ?? null,
        jam_kerja_siang: sumber.jam_kerja_siang || JAM_SIANG, jam_kerja_malam: sumber.jam_kerja_malam ?? '', tenaga: tenagaDari(data, sumber.id),
      },
      status: 'penuh', vol: {}, alat: alatDari(data, sumber.id), material: [],
    },
  }
}

const angka = (t: string) => {
  const s = t.trim().replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? s : null
}
const kunciDraf = (proyekId: string, tanggal: string) => `rs-draf-harian2:${proyekId}:${tanggal}`
function bacaDraf(proyekId: string, tanggal: string): Isi | null {
  try {
    const s = localStorage.getItem(kunciDraf(proyekId, tanggal))
    const d = s ? (JSON.parse(s) as Isi) : null
    return d && d.f && d.vol && Array.isArray(d.alat) && Array.isArray(d.material) ? d : null
  } catch { return null }
}
const potret = (x: Isi) => JSON.stringify([x.f, x.status, Object.entries(x.vol).filter(([, v]) => v.trim()).sort(), x.alat, x.material])
const tambahKalimat = (lama: string, baru: string) => (lama.trim() ? `${lama.replace(/\s+$/, '')} ${baru}` : baru)
const geserTanggal = (t: string, hari: number) => {
  const [y, m, d] = t.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + hari)).toISOString().slice(0, 10)
}

function Stepper({ id, label, nilai, onUbah }: { id: string; label: string; nilai: number; onUbah: (n: number) => void }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="stepper flex items-center gap-1">
        <button type="button" className="btn" aria-label={`Kurangi ${label}`} onClick={() => onUbah(Math.max(0, nilai - 1))}>−</button>
        <input id={id} className="input num text-center" inputMode="numeric" value={String(nilai)}
          onChange={(e) => onUbah(Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0)} />
        <button type="button" className="btn" aria-label={`Tambah ${label}`} onClick={() => onUbah(nilai + 1)}>+</button>
      </div>
    </div>
  )
}

function Chip({ teks, onClick }: { teks: string; onClick: () => void }) {
  return <button type="button" className="btn btn-sm btn-ghost" onClick={onClick}>{teks}</button>
}

const TANPA_ANTREAN: ReadonlySet<string> = new Set()
type TabHarian = 'progres' | 'detail' | 'foto' | 'riwayat'

export type HasilHarian = 'terkirim' | 'antre' | 'dihapus'

export function FormHarian({ proyekId, namaProyek, mulaiProyek = null, tanggal, salinDari, keFoto = false, data, item, menu, logistik = [], pengunggah, riwayat, menungguSinyal = TANPA_ANTREAN, onGantiTanggal, onSelesai }: {
  proyekId: string
  namaProyek: string
  /** Tanggal mulai proyek; laporan sebelum tanggal ini ditolak. */
  mulaiProyek?: string | null
  tanggal: string
  salinDari?: string
  /** Buka langsung di bagian Foto (dari pemberitahuan setelah laporan tersimpan). */
  keFoto?: boolean
  data: DataPengawasan
  /** Item RAB dengan volume kontrak (setelah CCO) dan bobot. */
  item: ItemHarian[]
  menu: { id: string; nama: string; urutan: number }[]
  /** Mutasi Logistik proyek; yang masuk di tanggal laporan ditampilkan hanya-baca. */
  logistik?: MaterialMutasi[]
  /** Id pengguna, supaya foto bisa langsung ditambah dari formulir. */
  pengunggah?: string
  /** Isi tab Riwayat di HP; di laptop riwayat ada di samping formulir. */
  riwayat?: ReactNode
  /** Tanggal yang laporannya masih di antrean HP. */
  menungguSinyal?: ReadonlySet<string>
  /** Dipanggil saat tanggal dipindah di dalam formulir. */
  onGantiTanggal?: (tanggal: string) => void
  onSelesai: (hasil: HasilHarian, tanggal: string) => void
}) {
  const mulai = useMemo(() => {
    const draf = salinDari ? null : bacaDraf(proyekId, tanggal)
    const dasar = isiTanggal(proyekId, tanggal, data, salinDari)
    return { isi: draf ?? dasar.isi, otomatis: draf ? null : dasar.otomatis, dasar: potret(dasar.isi), draf: !!draf }
  // Hanya saat form dibuka; perubahan data sesudahnya tidak menimpa isian yang sedang diketik.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [isi, setIsi] = useState<Isi>(mulai.isi)
  const [dasar, setDasar] = useState(mulai.dasar)
  const [otomatis, setOtomatis] = useState<string | null>(mulai.otomatis)
  const [dipulihkan, setDipulihkan] = useState(mulai.draf)
  const hp = useLayarHp()
  const [tab, setTab] = useState<TabHarian>(keFoto ? 'foto' : 'progres')
  const bagianFoto = useRef<HTMLDivElement>(null)
  useEffect(() => { if (keFoto) bagianFoto.current?.scrollIntoView?.({ block: 'center' }) }, [keFoto])
  const lihat = (t: TabHarian) => !hp || tab === t
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const { f, status, vol, alat, material } = isi
  const setF = (u: Partial<Inti>) => setIsi((x) => ({ ...x, f: { ...x.f, ...u } }))
  const setVol = (id: string, v: string) => setIsi((x) => ({ ...x, vol: { ...x.vol, [id]: v } }))
  const setAlat = (a: Isi['alat']) => setIsi((x) => ({ ...x, alat: a }))

  // Draf di HP + jaga tutup tab selama ada isian yang belum terkirim.
  const kotor = potret(isi) !== dasar
  usePenjagaKeluar(!proses && kotor, { pindah: false })
  const isiJson = JSON.stringify(isi)
  useEffect(() => {
    try {
      if (kotor) localStorage.setItem(kunciDraf(proyekId, f.tanggal), isiJson)
      else localStorage.removeItem(kunciDraf(proyekId, f.tanggal))
    } catch { /* penyimpanan HP penuh/tidak tersedia: tetap dijaga dari tutup tab */ }
  }, [kotor, isiJson, proyekId, f.tanggal])
  const hapusDraf = (t = f.tanggal) => { try { localStorage.removeItem(kunciDraf(proyekId, t)) } catch { /* abaikan */ } }

  const tersimpan = data.harian.some((h) => h.id === f.id)
  const menunggu = menungguSinyal.has(f.tanggal)
  const hariIni = hariIniIso()
  /** Tanggal yang diketik tapi tidak boleh dipakai; isian tetap milik tanggal terakhir yang sah. */
  const [ketikTanggal, setKetikTanggal] = useState<string | null>(null)
  // Laporan lama yang sudah tersimpan tetap bisa diperbaiki walau tanggalnya di luar batas
  const salahTanggal = ketikTanggal !== null ? galatTanggal(ketikTanggal, { hariIni, mulai: mulaiProyek })
    : tersimpan ? null : galatTanggal(f.tanggal, { hariIni, mulai: mulaiProyek })
  const pilihTanggal = (t: string) => {
    if (data.harian.some((h) => h.tanggal === t) || !galatTanggal(t, { hariIni, mulai: mulaiProyek })) { setKetikTanggal(null); gantiTanggal(t) }
    else setKetikTanggal(t)
  }
  const menuUrut = [...menu].sort((a, b) => a.urutan - b.urutan)
  const rows = useMemo(() => barisRealisasi(item, data.harian, data.kegiatan, f.id, f.tanggal), [item, data.harian, data.kegiatan, f.id, f.tanggal])
  const vNum = (id: string) => Number(angka(vol[id] ?? '') ?? 0)
  const terakhir = useMemo(() => itemTerakhir(data.harian, data.kegiatan, f.id, f.tanggal), [data.harian, data.kegiatan, f.id, f.tanggal])
  const terisi = rows.filter((r) => vNum(r.id) > 0)
  const bobotHariIni = rows.reduce((s, r) => s + bobotVolume(r, vNum(r.id)), 0)
  const bobotTotal = rows.reduce((s, r) => s + bobotVolume(r, r.sdKemarin + vNum(r.id)), 0)
  // Foto paling sering untuk pekerjaan yang diisi hari ini atau yang terakhir dikerjakan
  const itemFoto = rows.filter((r) => vNum(r.id) > 0 || terakhir.has(r.id))
  const tanggalLaporan = useMemo(() => new Set(data.harian.map((h) => h.tanggal)), [data.harian])
  const masuk = logistik.filter((m) => m.jenis === 'masuk' && m.tanggal === f.tanggal)
  const sebelum = laporanSebelum(data.harian, f.tanggal)

  /** Pindah tanggal: draf tanggal lama tetap di HP; tanggal baru memuat drafnya, laporannya, atau isi otomatis. */
  function gantiTanggal(t: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return
    const draf = bacaDraf(proyekId, t)
    const b = isiTanggal(proyekId, t, data)
    setIsi(draf ?? b.isi); setDasar(potret(b.isi)); setOtomatis(draf ? null : b.otomatis); setDipulihkan(!!draf)
    setGalat(null)
    onGantiTanggal?.(t)
  }
  function kosongkan() {
    setIsi((x) => ({
      ...x, status: 'penuh', vol: {}, alat: [],
      f: { ...x.f, tenaga: x.f.tenaga.map((t) => ({ ...t, jumlah: 0 })), cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', cuaca_malam: 'cerah', jam_kerja_siang: JAM_SIANG, jam_kerja_malam: '' },
    }))
    setOtomatis(null)
  }
  async function buangDraf() {
    if (!await tanya(`Buang draf laporan ${formatTanggal(f.tanggal)}? Isian yang belum terkirim hilang dan tidak bisa dikembalikan.`)) return
    const b = isiTanggal(proyekId, f.tanggal, data)
    hapusDraf(); setIsi(b.isi); setDasar(potret(b.isi)); setOtomatis(b.otomatis); setDipulihkan(false)
  }

  async function simpan(wa: boolean) {
    setGalat(null)
    if (salahTanggal) return arahkan(salahTanggal, '#hr-tanggal')
    if (status === 'sebagian' && !f.kendala.trim()) { setTab('detail'); return arahkan('Tulis alasan hambatan hari ini', '#hr-kendala') }
    const salah = Object.entries(vol).filter(([, v]) => v.trim() && angka(v) === null)
    if (salah.length) {
      setTab('progres')
      return arahkan(`Volume ${item.find((i) => i.id === salah[0][0])?.uraian ?? ''} tidak terbaca`, salah.map(([id]) => `[data-volume="${id}"]`))
    }
    const kegiatan = item.flatMap((i) => (vol[i.id]?.trim() && Number(angka(vol[i.id])) > 0 ? [{ rab_item_id: i.id, volume: angka(vol[i.id])! }] : []))
    const al = alat.filter((a) => a.nama || a.jumlah)
    const alatKurang = alat.flatMap((a, i) => (!a.nama && !a.jumlah ? [] : [...(a.nama.trim() ? [] : [`#hr-a-${i}`]), ...(/^\d+$/.test(a.jumlah) && Number(a.jumlah) > 0 ? [] : [`#hr-aj-${i}`])]))
    if (alatKurang.length) { setTab('detail'); return arahkan('Setiap alat perlu nama dan jumlah', alatKurang) }
    // Jendela WhatsApp dibuka langsung saat diklik (Safari iPhone memblokir jendela yang dibuka setelah menunggu).
    const w = wa ? window.open('', '_blank') : null
    setProses(true)
    try {
      const kirim: HarianKirim = {
        ...f, kendala: status === 'sebagian' ? f.kendala.trim() : '', catatan: f.catatan.trim(), rencana_besok: f.rencana_besok.trim(),
        jam_kerja_siang: f.jam_kerja_siang.trim(), jam_kerja_malam: f.jam_kerja_malam.trim(),
        kegiatan, material, alat: al.map((a) => ({ nama: a.nama.trim(), jumlah: Number(a.jumlah) })),
      }
      const hasil = await simpanHarian(kirim)
      hapusDraf()
      if (wa) {
        const teks = teksWaHarian({
          namaProyek, tanggal: f.tanggal,
          cuaca: { pagi: f.cuaca_pagi && LABEL_CUACA[f.cuaca_pagi], siang: f.cuaca_siang && LABEL_CUACA[f.cuaca_siang], sore: f.cuaca_sore && LABEL_CUACA[f.cuaca_sore], malam: f.cuaca_malam && LABEL_CUACA[f.cuaca_malam] },
          tenaga: f.tenaga.map((t) => ({ label: LABEL_TENAGA_HARIAN[t.jenis], jumlah: t.jumlah })),
          pekerjaan: kegiatan.map((k) => { const i = item.find((x) => x.id === k.rab_item_id)!; return { uraian: i.uraian, volume: teksIsian(num(k.volume)), satuan: i.satuan } }),
          alat: kirim.alat, instruksi: kirim.catatan, rencanaBesok: kirim.rencana_besok ?? '', kendala: kirim.kendala,
        })
        const url = `https://wa.me/?text=${encodeURIComponent(teks)}`
        if (w) w.location.href = url
        else window.location.href = url
      }
      onSelesai(hasil, f.tanggal)
    } catch (e) {
      w?.close()
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan laporan')
    } finally {
      setProses(false)
    }
  }
  async function hapus() {
    if (!await tanya(`Hapus laporan harian ${formatTanggal(f.tanggal)} beserta tenaga, alat, dan volume pekerjaannya? Tidak bisa dikembalikan.`)) return
    setProses(true)
    try { await hapusHarian(f.id); hapusDraf(); onSelesai('dihapus', f.tanggal) }
    catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menghapus laporan') }
    finally { setProses(false) }
  }

  const ubahTenaga = (j: JenisTenagaHarian, n: number) => setF({ tenaga: f.tenaga.map((t) => (t.jenis === j ? { ...t, jumlah: n } : t)) })
  const totalOrang = f.tenaga.reduce((s, t) => s + t.jumlah, 0)

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className={hp ? 'sr-only' : undefined}>
          <h2 className="font-semibold">Formulir laporan harian</h2>
          <p className="form-ket">Pilih tanggal laporan. Tanggal baru terisi otomatis dari laporan sebelumnya; isian yang belum terkirim tersimpan sebagai draf di HP.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="hr-tanggal">Tanggal laporan</label>
            <div className="flex items-center gap-1">
              <button type="button" className="btn btn-sm btn-icon" aria-label="Tanggal sebelumnya" disabled={!!mulaiProyek && f.tanggal <= mulaiProyek} onClick={() => pilihTanggal(geserTanggal(f.tanggal, -1))}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <input id="hr-tanggal" type="date" className="input" value={ketikTanggal ?? f.tanggal} min={mulaiProyek ?? undefined} max={hariIni}
                aria-invalid={!!salahTanggal || undefined} aria-describedby={salahTanggal ? 'hr-tanggal-galat' : undefined} onChange={(e) => pilihTanggal(e.target.value)} />
              <button type="button" className="btn btn-sm btn-icon" aria-label="Tanggal berikutnya" disabled={f.tanggal >= hariIni} onClick={() => pilihTanggal(geserTanggal(f.tanggal, 1))}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
            </div>
          </div>
          {salahTanggal && <p id="hr-tanggal-galat" className="field-error w-full" role="alert">{salahTanggal}{mulaiProyek && salahTanggal.includes('sebelum') ? ` (${formatTanggal(mulaiProyek)})` : ''}</p>}
          {menunggu ? <span className="badge warn">Tersimpan di HP, menunggu sinyal</span> : tersimpan ? <span className="badge ok">Laporan tersimpan</span> : <span className="badge">Laporan baru</span>}
        </div>
        {otomatis && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
            <span className="badge info">Terisi otomatis dari laporan {formatTanggal(otomatis)}. Periksa lagi sebelum menyimpan.</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={kosongkan}>Kosongkan form</button>
          </div>
        )}
        {dipulihkan && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
            <span className="badge info">Draf yang belum terkirim dipulihkan.</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={buangDraf}>Buang draf</button>
          </div>
        )}
      </div>

      {hp && (
        <div role="tablist" onKeyDown={panahTab} aria-label="Bagian laporan harian" className="grid grid-cols-4 gap-1">
          {([['progres', 'Progres'], ['detail', 'Detail'], ['foto', 'Foto'], ['riwayat', 'Riwayat']] as const).map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} style={{ height: 40 }} onClick={() => setTab(k)}>{t}</button>
          ))}
        </div>
      )}

      {lihat('detail') && <>
      {/* Tiga kolom hanya di layar sangat lebar; di laptop kartu terlalu sempit (teks dan isian berdesakan) */}
      <div className="grid gap-4 grid-cols-[minmax(0,1fr)] md:grid-cols-2 2xl:grid-cols-3 items-start">
        <GrupForm judul="1. Tenaga kerja" kegunaan={`mencatat jumlah orang per keahlian yang bekerja hari ini (total ${totalOrang} orang).`}>
          <div className="grid gap-2 grid-cols-1 min-[360px]:grid-cols-2 2xl:grid-cols-1">
            {f.tenaga.map((t) => <Stepper key={t.jenis} id={`hr-t-${t.jenis}`} label={LABEL_TENAGA_HARIAN[t.jenis]} nilai={t.jumlah} onUbah={(n) => ubahTenaga(t.jenis, n)} />)}
          </div>
        </GrupForm>

        <GrupForm judul="2. Bahan diterima" kegunaan="melihat bahan yang masuk di tanggal ini menurut catatan Logistik (hanya-baca).">
          {masuk.length || material.length ? (
            <ul className="text-sm space-y-1">
              {masuk.map((m) => <li key={m.id} className="list-row">{m.nama} · <span className="num">{Number(m.volume).toLocaleString('id-ID')}</span> {satuanTampil(m.satuan)}{m.nomor_bpb && <> · BPB {m.nomor_bpb}</>}</li>)}
              {material.map((m, i) => <li key={`m${i}`} className="list-row">{m.nama} · <span className="num">{teksIsian(num(m.volume))}</span> {satuanTampil(m.satuan)} <span style={{ color: 'var(--text-secondary)' }}>(dicatat di laporan)</span></li>)}
            </ul>
          ) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada bahan masuk tanggal ini.</p>}
          <Link to={`/proyek/${proyekId}/logistik`} className="btn btn-sm">Catat bahan masuk di Logistik</Link>
        </GrupForm>

        <GrupForm judul="3. Peralatan digunakan" kegunaan="mencatat alat yang dipakai hari ini.">
          {alat.map((a, i) => (
            <div key={i} className="grid gap-2 grid-cols-[1fr_5rem_auto] lg:grid-cols-[1fr_auto] items-end">
              <div className="lg:col-span-2">
                <label className="label" htmlFor={`hr-a-${i}`}>Nama alat</label>
                <input id={`hr-a-${i}`} className="input" value={a.nama} onChange={(e) => setAlat(alat.map((x, j) => (j === i ? { ...x, nama: e.target.value } : x)))} />
              </div>
              <div>
                <label className="label" htmlFor={`hr-aj-${i}`}>Jumlah alat</label>
                <input id={`hr-aj-${i}`} className="input num" inputMode="numeric" value={a.jumlah} onChange={(e) => setAlat(alat.map((x, j) => (j === i ? { ...x, jumlah: e.target.value.replace(/\D/g, '') } : x)))} />
              </div>
              <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label={`Hapus alat ${a.nama || i + 1}`} onClick={() => setAlat(alat.filter((_, j) => j !== i))}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm" onClick={() => setAlat([...alat, { nama: '', jumlah: '1' }])}>Tambah alat</button>
            {sebelum && data.alat.some((x) => x.laporan_id === sebelum.id) && (
              <button type="button" className="btn btn-sm btn-ghost" aria-label="Isi alat dari laporan sebelumnya" onClick={() => setAlat(alatDari(data, sebelum.id))}>Isi dari kemarin</button>
            )}
          </div>
        </GrupForm>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <GrupForm judul="4. Jam kerja & cuaca" kegunaan="mencatat jam kerja, cuaca pagi–malam, dan apakah hari ini bisa dipakai bekerja penuh.">
          <div className="grid gap-2 sm:grid-cols-2">
            <div><label className="label" htmlFor="hr-jam-siang">Jam kerja siang</label>
              <input id="hr-jam-siang" className="input" maxLength={40} value={f.jam_kerja_siang} onChange={(e) => setF({ jam_kerja_siang: e.target.value })} /></div>
            <div><label className="label" htmlFor="hr-jam-malam">Jam kerja malam</label>
              <input id="hr-jam-malam" className="input" maxLength={40} placeholder="Opsional / lembur" value={f.jam_kerja_malam} onChange={(e) => setF({ jam_kerja_malam: e.target.value })} /></div>
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Pilihan cepat cuaca">
            {PRESET.map(([t, c]) => <button key={t} type="button" className="btn btn-sm" onClick={() => setF(c)}>{t}</button>)}
          </div>
          <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-2">
            {WAKTU.map(([k, l]) => (
              <div key={k}>
                <label className="label" htmlFor={`hr-${k}`}>Cuaca {l.toLowerCase()}</label>
                <select id={`hr-${k}`} className="input" value={f[k] ?? ''} onChange={(e) => setF({ [k]: (e.target.value || null) as Cuaca | null })}>
                  <option value="">—</option>
                  {CUACA.map((c) => <option key={c} value={c}>{LABEL_CUACA[c]}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div>
            <label className="label" htmlFor="hr-status">Status hari kerja</label>
            <select id="hr-status" className="input" value={status} onChange={(e) => setIsi((x) => ({ ...x, status: e.target.value as Isi['status'] }))}>
              <option value="penuh">Hari sepenuhnya dapat dipergunakan untuk bekerja</option>
              <option value="sebagian">Hari sebagian tidak dapat dipergunakan (ada hambatan)</option>
            </select>
          </div>
          {status === 'sebagian' && (
            <div><label className="label" htmlFor="hr-kendala">Alasan hambatan</label>
              <input id="hr-kendala" className="input" placeholder="Misal: hujan lebat pukul 14.00–16.00" value={f.kendala} onChange={(e) => setF({ kendala: e.target.value })} /></div>
          )}
        </GrupForm>

        <GrupForm judul="5. Instruksi pengawas & catatan lapangan" kegunaan="menulis instruksi konsultan pengawas/direksi dan rencana kerja besok untuk laporan.">
          <div>
            <label className="label" htmlFor="hr-catatan">Instruksi pengawas / direksi</label>
            <textarea id="hr-catatan" className="input" rows={3} value={f.catatan} onChange={(e) => setF({ catatan: e.target.value })}
              placeholder="Contoh: pastikan pemasangan sesuai shop drawing dan gunakan APD lengkap." />
            <div className="flex flex-wrap gap-1 mt-1">{CHIP_INSTRUKSI.map(([t, k]) => <Chip key={t} teks={t} onClick={() => setF({ catatan: tambahKalimat(f.catatan, k) })} />)}</div>
          </div>
          <div>
            <label className="label" htmlFor="hr-besok">Rencana kerja besok</label>
            <input id="hr-besok" className="input" maxLength={1000} value={f.rencana_besok} onChange={(e) => setF({ rencana_besok: e.target.value })}
              placeholder="Contoh: lanjut pemasangan rangka dan pengecatan dasar" />
            <div className="flex flex-wrap gap-1 mt-1">{CHIP_BESOK.map(([t, k]) => <Chip key={t} teks={t} onClick={() => setF({ rencana_besok: tambahKalimat(f.rencana_besok, k) })} />)}</div>
          </div>
        </GrupForm>
      </div>
      </>}

      {lihat('progres') && (
        <GrupForm judul="Realisasi volume pekerjaan hari ini" kegunaan="mengisi volume terpasang hari ini per item RAB (atau persen dari volume kontrak); progres dan kurva S dihitung dari sini.">
          <RealisasiVolume rows={rows} menu={menuUrut} vol={vol} volumeAngka={vNum} onVolume={setVol} terakhir={terakhir} hp={hp} />
        </GrupForm>
      )}

      {lihat('foto') && (
        <div ref={bagianFoto}>
        <GrupForm judul="Dokumentasi foto" kegunaan="menambah foto untuk tanggal ini; foto dicetak di lembar dokumentasi laporan.">
          <FotoTanggal proyekId={proyekId} tanggal={f.tanggal} pengunggah={pengunggah} tanggalLaporan={tanggalLaporan} item={itemFoto} />
        </GrupForm>
        </div>
      )}

      {hp && tab === 'riwayat' && riwayat}

      {hp && tab === 'detail' && tersimpan && !menunggu && <button type="button" className="btn btn-ghost btn-danger" disabled={proses} onClick={() => void hapus()}>Hapus laporan</button>}
      <div className="bar-simpan justify-end">
        <p className="mr-auto text-sm num text-left">{!hp && <><strong>{terisi.length}</strong> item terisi · </>}Hari ini <strong>{formatPersen(bobotHariIni)}</strong>{!hp && <> · Total <strong>{formatPersen(bobotTotal)}</strong></>}</p>
        {galat && <p className="field-error w-full" role="alert">{galat}</p>}
        {!hp && tersimpan && !menunggu && <button type="button" className="btn btn-ghost btn-danger" disabled={proses} onClick={() => void hapus()}>Hapus laporan</button>}
        <button type="button" className="btn" disabled={proses} onClick={() => void simpan(true)}>{hp ? 'Simpan & WA' : 'Simpan & kirim WA'}</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan(false)}>{proses ? 'Menyimpan…' : hp ? 'Simpan' : 'Simpan laporan'}</button>
      </div>
    </div>
  )
}
