// Isi mingguan ala RumpakaSupervisor, satu layar di laptop: tabel item di kiri; tenaga, cuaca, alat, dan foto di kanan.
// Total mingguan disimpan terpisah dari laporan harian (volume-minggu-core.ts). Item yang belum punya volume harian
// dibagikan ke hari kerja. Draf tersimpan di HP sampai terkirim; simpan saat tanpa sinyal masuk antrean.
import { lengkapDulu } from '../../layout/arahkan'
import { useEffect, useMemo, useState, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, ChevronLeft, ChevronRight } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { IsianTerkunci, KartuLipat } from '../../layout/KartuLipat'
import { Kotak } from '../../layout/Kotak'
import { useSesi } from '../../auth/useSesi'
import type { Proyek, SumberFoto } from '../../lib/db-types'
import { fokusGalat } from '../../lib/fokus-galat'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { hariKerja, liburNasional } from '../../lib/libur-nasional'
import { panahTab } from '../../lib/panah-tab'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { Dialog } from '../../layout/Dialog'
import { useLayarHp } from '../../layout/useLayarHp'
import { useToast } from '../../layout/Toast'
import { desDb, keTeksDb, parseDesKetik } from '../ahsp-rab/desimal'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { nomorItem } from '../ahsp-rab/rab-tabel-core'
import { useCco } from '../cco/api-cco'
import { useMaterialMutasi } from '../keuangan/api-keuangan'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { gabungAntrean } from './antrean-harian-core'
import {
  bacaAntreanHarian, bacaAntreanMinggu, simpanHarian, simpanVolumeMinggu, usePengawasan,
  type Cuaca, type DataPengawasan, type HarianKirim, type MingguKirim,
} from './api-pengawasan'
import { galatTanggal, hariKe } from './harian-core'
import { FormUnggah } from './FormUnggah'
import { dariBaru, keBaru, porsiMingguan } from './jadwal-core'
import { peringatanLebih, susunKirimMingguan, tanggalMinggu, volumeDariPersen } from './mingguan-core'
import { JENIS_TENAGA_HARIAN, jumlahMinggu, mingguKe, progresItem, rentangMinggu, type JenisTenagaHarian } from './progres-core'
import { RabBelumDikunci, rabBelumDikunci } from './RabBelumDikunci'
import { formatPersen, hariIniIso, itemPelaksanaan, num, ringkasProgres, volumeKontrak, type ItemProgres } from './ringkas'
import { AlatBahan, sebutTanggal, TenagaCuaca, type IsiSamping } from './SampingMinggu'
import { tandaTotal, totalMenang, ubahVolumeMinggu, volumeResmi } from './volume-minggu-core'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'

const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })
/** Untuk isian yang bisa diubah: tanpa titik ribuan (titik tunggal dibaca desimal oleh parseDesKetik). */
const angkaIsian = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4, useGrouping: false })
const bulat = (n: number) => Math.round(n * 1e4) / 1e4
const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 16 } as const

interface Draf extends IsiSamping {
  hariKerja: string[]
  volume: Record<string, string>
  persen: Record<string, boolean>
}
const kunciDraf = (proyekId: string, n: number | string) => `rs-draf-mingguan:${proyekId}:${n}`
function bacaDraf(proyekId: string, n: number | string): Draf | null {
  try {
    const s = localStorage.getItem(kunciDraf(proyekId, n))
    const d = s ? (JSON.parse(s) as Draf) : null
    return d && Array.isArray(d.hariKerja) && d.volume && d.persen && d.cuaca && d.tenaga && Array.isArray(d.alat) ? d : null
  } catch { return null }
}
const tulisDraf = (proyekId: string, n: number | string, d: Draf | null) => {
  try { if (d) localStorage.setItem(kunciDraf(proyekId, n), JSON.stringify(d)); else localStorage.removeItem(kunciDraf(proyekId, n)) } catch { /* penyimpanan penuh/diblokir */ }
}

/** Laporan harian di server → bentuk kiriman (untuk digabung dengan isian mingguan). */
function kirimDariLaporan(proyekId: string, data: DataPengawasan, laporanId: string): HarianKirim {
  const h = data.harian.find((x) => x.id === laporanId)!
  return {
    id: h.id, proyek_id: proyekId, tanggal: h.tanggal, cuaca_pagi: h.cuaca_pagi, cuaca_siang: h.cuaca_siang, cuaca_sore: h.cuaca_sore,
    cuaca_malam: h.cuaca_malam ?? null, catatan: h.catatan, kendala: h.kendala,
    jam_kerja_siang: h.jam_kerja_siang ?? '', jam_kerja_malam: h.jam_kerja_malam ?? '', rencana_besok: h.rencana_besok ?? '',
    tenaga: JENIS_TENAGA_HARIAN.map((j) => ({ jenis: j, jumlah: data.tenaga.find((t) => t.laporan_id === h.id && t.jenis === j)?.jumlah ?? 0 })),
    alat: data.alat.filter((a) => a.laporan_id === h.id).map((a) => ({ nama: a.nama, jumlah: a.jumlah })),
    material: data.material.filter((m) => m.laporan_id === h.id).map((m) => ({ nama: m.nama, satuan: m.satuan, volume: String(num(m.volume)), keterangan: m.keterangan })),
    kegiatan: data.kegiatan.filter((k) => k.laporan_id === h.id).map((k) => ({ rab_item_id: k.rab_item_id, volume: keTeksDb(desDb(k.volume) ?? 0n) })),
  }
}

/** Data server ditimpa laporan dan total mingguan yang masih menunggu sinyal di HP. */
const denganAntrean = (pg: DataPengawasan, proyekId: string) =>
  gabungAntrean(pg, bacaAntreanHarian().filter((a) => a.proyek_id === proyekId), bacaAntreanMinggu().filter((a) => a.proyek_id === proyekId))

export function HalamanIsiMingguan() {
  const { id, n } = useParams()
  const proyekId = id!
  const minggu = Number(n)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const qC = useCco(proyekId)
  if (qP.isLoading || qR.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat isi mingguan" />
  if (!qP.data || !qR.data || !qG.data) return <GalatMuat teks="Data minggu ini tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const kembali = <Link to={`/proyek/${proyekId}/harian?mode=mingguan`} className="btn btn-sm">Kembali ke laporan</Link>
  if (!proyek.tanggal_mulai) return <div className="space-y-3">{kembali}<MintaTanggalMulai proyekId={proyekId} supaya="minggunya bisa dihitung" /></div>
  if (!Number.isInteger(minggu) || minggu < 1) return <div className="space-y-3">{kembali}<p className="list-row text-sm" role="alert">Nomor minggu tidak dikenal.</p></div>
  const kontrak = qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined
  const pg = denganAntrean(qG.data, proyekId)
  if (rabBelumDikunci({ statusRab: proyek.status_rab, harian: pg.harian.length, mc0: !!pg.mc0, cco: qC.data?.cco.length ?? 0 })) return <div className="space-y-3">{kembali}<RabBelumDikunci proyekId={proyekId} /></div>
  return <IsiMinggu key={minggu} proyek={proyek} rab={qR.data} pg={pg} minggu={minggu} tanggal={tanggalMinggu(proyek.tanggal_mulai, minggu)} kontrak={kontrak} />
}

const geserTanggal = (t: string, n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const MAKS_HARI = 31

/** Laporan harian banyak tanggal sekaligus: isian yang sama dengan mingguan, untuk rentang tanggal bebas. */
export function IsiBanyakTanggal({ proyekId, sampai: hariIni }: { proyekId: string; sampai: string }) {
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const qC = useCco(proyekId)
  const mulai = qP.data?.proyek.tanggal_mulai ?? null
  const [dari, setDari] = useState(() => { const t = geserTanggal(hariIni, -6); return mulai && t < mulai && mulai <= hariIni ? mulai : t })
  const [sampai, setSampai] = useState(hariIni)
  if (!qP.data || !qR.data?.komponen || !qG.data) return <GalatMuat teks="Data proyek belum bisa dimuat." />
  const sah = [dari, sampai].every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t))
  const n = sah ? Math.round((Date.parse(sampai) - Date.parse(dari)) / 86_400_000) + 1 : 0
  const galat = !sah ? 'Pilih tanggal awal dan akhir' : n < 1 ? 'Tanggal akhir harus sesudah tanggal awal' : n > MAKS_HARI ? `Paling banyak ${MAKS_HARI} hari sekali isi` : sampai > hariIni ? 'Tanggal akhir belum tiba'
    : mulai && dari < mulai ? `Tanggal awal sebelum proyek mulai (${formatTanggal(mulai)})` : null
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <p className="form-ket">Digunakan untuk: mengisi beberapa tanggal sekaligus. Volume dibagi rata ke hari kerja yang dipilih, lalu masuk ke laporan harian masing-masing.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div><label className="label" htmlFor="bt-dari">Dari tanggal</label><input id="bt-dari" type="date" className="input" value={dari} min={mulai ?? undefined} max={sampai} aria-invalid={!!galat || undefined} onChange={(e) => setDari(e.target.value)} /></div>
          <div><label className="label" htmlFor="bt-sampai">Sampai tanggal</label><input id="bt-sampai" type="date" className="input" value={sampai} max={hariIni} aria-invalid={!!galat || undefined} onChange={(e) => setSampai(e.target.value)} /></div>
        </div>
        {galat && <p className="field-error" role="alert">{galat}</p>}
      </div>
      {!galat && (
        <IsiMinggu key={`${dari}:${sampai}`} proyek={qP.data.proyek} rab={qR.data} pg={denganAntrean(qG.data, proyekId)} minggu={null} tanggal={Array.from({ length: n }, (_, i) => geserTanggal(dari, i))}
          kontrak={qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined} />
      )}
    </div>
  )
}

type TabMinggu = 'progres' | 'tenaga' | 'alat' | 'foto'

function IsiMinggu({ proyek, rab, pg, minggu, tanggal: tanggalAwal, kontrak }: {
  proyek: Proyek; rab: DataRab; pg: DataPengawasan
  /** null = rentang tanggal bebas (menu Banyak tanggal). */
  minggu: number | null
  tanggal: string[]
  kontrak?: Map<string, number>
}) {
  const proyekId = proyek.id
  const navigasi = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  // Hanya pengawas (dan Team Leader) yang mengisi; peran lain melihat saja (RLS menolak simpan mereka)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'isi_harian') || !!pengguna?.team_leader
  const logistik = useMaterialMutasi(proyekId).data ?? []
  // Dibuka ulang (key) saat rentangnya berganti, jadi daftar tanggal pertama tetap berlaku
  const [tanggal] = useState(tanggalAwal)
  const akhir = tanggal[tanggal.length - 1]
  const nMinggu = Math.max(jumlahMinggu(proyek.durasi_hari ?? 120), minggu ?? 1)
  const kunci = minggu ?? `${tanggal[0]}:${akhir}`
  const kata = minggu ? 'minggu ini' : 'rentang ini'
  const judulVolume = minggu ? 'Total minggu ini' : 'Volume rentang ini'
  const hariIni = hariIniIso()
  /** Hari yang belum punya laporan hanya bisa dipilih bila sudah tiba dan tidak sebelum proyek mulai. */
  const bisaHari = (t: string) => ada.has(t) || !galatTanggal(t, { hariIni, mulai: proyek.tanggal_mulai })
  const belumTiba = !tanggal.some((t) => t <= hariIni)
  const hp = useLayarHp()
  const r = ringkasProgres(rab, pg, proyek, akhir, kontrak)
  const nomor = useMemo(() => nomorItem(rab.menu, itemPelaksanaan(rab, kontrak)), [rab, kontrak])

  const ada = useMemo(() => new Map(pg.harian.filter((h) => tanggal.includes(h.tanggal)).map((h) => [h.tanggal, kirimDariLaporan(proyekId, pg, h.id)])), [pg, proyekId, tanggal])
  /** Volume harian tiap item di rentang ini, dan volume resmi sampai sebelum rentang ini. */
  const { harianItem, sdLalu } = useMemo(() => {
    const harianItem = new Map<string, Map<string, number>>()
    for (const h of ada.values()) for (const k of h.kegiatan) harianItem.set(k.rab_item_id, (harianItem.get(k.rab_item_id) ?? new Map<string, number>()).set(h.tanggal, num(k.volume)))
    const sdLalu = new Map<string, number>()
    for (const v of volumeResmi(pg, geserTanggal(tanggal[0], -1))) sdLalu.set(v.rab_item_id, (sdLalu.get(v.rab_item_id) ?? 0) + v.volume)
    return { harianItem, sdLalu }
  }, [ada, pg, tanggal])
  const tersimpan = (id: string) => (minggu ? pg.mingguan?.find((v) => v.rab_item_id === id && v.mulai === tanggal[0]) : undefined)
  const jumlahHarian = (id: string) => bulat([...(harianItem.get(id)?.values() ?? [])].reduce((s, v) => s + v, 0))

  const [awal, setAwal] = useState<Draf>(() => {
    const denganLaporan = tanggal.filter((t) => ada.has(t))
    const sebelum = [...pg.harian].filter((h) => h.tanggal < tanggal[0]).sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]
    let tenagaLalu = Object.fromEntries(JENIS_TENAGA_HARIAN.map((j) => [j, String(sebelum ? pg.tenaga.find((t) => t.laporan_id === sebelum.id && t.jenis === j)?.jumlah ?? 0 : 0)])) as Record<JenisTenagaHarian, string>
    const tenaga: Draf['tenaga'] = {}
    const cuaca: Draf['cuaca'] = {}
    for (const t of tanggal) {
      const l = ada.get(t)
      if (l) tenagaLalu = Object.fromEntries(JENIS_TENAGA_HARIAN.map((j) => [j, String(l.tenaga.find((x) => x.jenis === j)?.jumlah ?? 0)])) as Record<JenisTenagaHarian, string>
      tenaga[t] = { ...tenagaLalu }
      cuaca[t] = l ? l.cuaca_siang ?? l.cuaca_pagi ?? null : 'cerah'
    }
    const volume: Draf['volume'] = {}
    for (const i of r.item) {
      const s = tersimpan(i.id)
      if (s && !s.dibagi) volume[i.id] = angkaIsian(num(s.volume))
      else if (jumlahHarian(i.id) > 0) volume[i.id] = angkaIsian(jumlahHarian(i.id))
    }
    const lapAlat = [...ada.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).find((l) => l.alat.length)
      ?? (sebelum ? kirimDariLaporan(proyekId, pg, sebelum.id) : undefined)
    // Tanggal kerja awal: yang sudah punya laporan dan hari ini; kalau belum ada, semua hari kerja (tanpa Minggu dan libur nasional) yang sudah tiba
    const tiba = tanggal.filter((t) => hariKerja(t) && t <= hariIni)
    return {
      hariKerja: minggu && denganLaporan.length ? tanggal.filter((t) => ada.has(t) || (t === hariIni && hariKerja(t))) : tiba,
      volume, persen: {}, cuaca, tenaga,
      alat: (lapAlat?.alat ?? []).map((a) => ({ nama: a.nama, jumlah: String(a.jumlah) })),
    }
  })
  const [pulih] = useState(() => (boleh ? bacaDraf(proyekId, kunci) : null))
  const [draf, setDraf] = useState<Draf>(() => pulih ?? awal)
  const ubahDraf = (u: Partial<Draf>) => setDraf((d) => ({ ...d, ...u }))
  // Item yang sudah berisi ditaruh di atas; dihitung saat dibuka dan setelah simpan supaya baris tidak melompat saat diketik
  const berisi = (d: Draf) => new Set(Object.entries(d.volume).filter(([, v]) => v.trim()).map(([k]) => k))
  const [diisi, setDiisi] = useState<ReadonlySet<string>>(() => berisi(pulih ?? awal))
  const [tab, setTab] = useState<TabMinggu>('progres')
  const [lainBuka, setLainBuka] = useState(!boleh)
  const [pindahKe, setPindahKe] = useState<number | null>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const isi = useRef<HTMLElement>(null)
  const [foto, setFoto] = useState<{ files: File[]; sumber: SumberFoto } | null>(null)
  const kotor = boleh && JSON.stringify(draf) !== JSON.stringify(awal)
  usePenjagaKeluar(kotor, { pindah: false })
  useEffect(() => { if (boleh) tulisDraf(proyekId, kunci, kotor ? draf : null) }, [boleh, draf, kotor, proyekId, kunci])

  const kerja = tanggal.filter((t) => draf.hariKerja.includes(t) && bisaHari(t))
  const mingguRentang = minggu ? [minggu] : proyek.tanggal_mulai ? [...new Set(tanggal.filter((t) => t >= proyek.tanggal_mulai!).map((t) => mingguKe(proyek.tanggal_mulai!, t)))] : []
  const dijadwal = new Set(pg.jadwal.filter((j) => { const p = porsiMingguan(dariBaru(keBaru(j))); return mingguRentang.some((m) => p.has(m)) }).map((j) => j.rab_item_id))

  /** Semua angka satu item dari isian sekarang. v = volume yang terbaca (null = salah ketik). */
  const hitung = (i: ItemProgres) => {
    const teks = draf.volume[i.id] ?? '', persen = !!draf.persen[i.id], kosong = !teks.trim()
    const d = kosong || persen ? null : parseDesKetik(teks)
    const v = kosong ? '0' : persen ? volumeDariPersen(teks, i.volume) || null : d === null || d < 0n ? null : keTeksDb(d)
    const harian = harianItem.get(i.id) ?? new Map<string, number>()
    const ubah = minggu ? ubahVolumeMinggu({ total: kosong || v === null ? null : v, harian, tersimpan: tersimpan(i.id), kerja }) : null
    // Total mingguan dikosongkan = kembali mengikuti laporan harian
    const total = v === null ? 0 : kosong && ubah && ubah.harian === null ? jumlahHarian(i.id) : Number(v)
    const lalu = bulat(sdLalu.get(i.id) ?? 0)
    const kumulatif = bulat(lalu + total)
    const berubah = teks.trim() !== (awal.volume[i.id] ?? '').trim() || persen !== !!awal.persen[i.id]
    return { teks, persen, kosong, v, ubah, total, lalu, kumulatif, berubah, tanda: ubah && v !== null ? tandaTotal(total, harian, ubah) : null }
  }
  const angkaPer = new Map(r.item.map((i) => [i.id, hitung(i)]))
  const h = (i: ItemProgres) => angkaPer.get(i.id)!
  const salah = r.item.filter((i) => h(i).v === null).map((i) => i.id)
  const beda = r.item.filter((i) => h(i).tanda?.jenis === 'beda')
  const persenProyek = (f: (i: ItemProgres) => number) => r.item.reduce((s, i) => s + (i.bobot * progresItem(i.volume, f(i))) / 100, 0)
  const sdIni = persenProyek((i) => h(i).kumulatif)
  const nTerisi = r.item.filter((i) => h(i).total > 0).length
  const samakan = () => setDraf((d) => ({ ...d, volume: { ...d.volume, ...Object.fromEntries(beda.map((i) => [i.id, angkaIsian(jumlahHarian(i.id))])) }, persen: { ...d.persen, ...Object.fromEntries(beda.map((i) => [i.id, false])) } }))

  function susunKirim(): { harian: HarianKirim[]; mingguan: MingguKirim | null } {
    const kerjaBerubah = JSON.stringify([...draf.hariKerja].sort()) !== JSON.stringify([...awal.hariKerja].sort())
    const ubahItem = new Map<string, string>()
    const gantiHarian = new Map<string, Map<string, string>>()
    const isiMinggu: MingguKirim['isi'] = []
    for (const i of r.item) {
      const x = h(i)
      if (!x.berubah && !(kerjaBerubah && !x.kosong)) continue
      if (!x.ubah) { ubahItem.set(i.id, x.v ?? '0'); continue }
      if (x.ubah.harian) gantiHarian.set(i.id, x.ubah.harian)
      const s = x.ubah.simpan
      if (s !== undefined) isiMinggu.push({ rab_item_id: i.id, tanggal: s?.tanggal ?? tanggal[0], volume: s ? keTeksDb(desDb(s.volume) ?? 0n) : null, dibagi: s?.dibagi ?? false })
    }
    const cuaca = new Map<string, Cuaca | null>()
    const tenaga = new Map<string, { jenis: JenisTenagaHarian; jumlah: number }[]>()
    for (const t of kerja) {
      if (!ada.has(t) || draf.cuaca[t] !== awal.cuaca[t]) cuaca.set(t, draf.cuaca[t] ?? null)
      if (!ada.has(t) || JSON.stringify(draf.tenaga[t]) !== JSON.stringify(awal.tenaga[t])) {
        tenaga.set(t, JENIS_TENAGA_HARIAN.map((j) => ({ jenis: j, jumlah: Math.max(0, Math.floor(Number(draf.tenaga[t]?.[j] ?? 0)) || 0) })))
      }
    }
    const alat = JSON.stringify(draf.alat) === JSON.stringify(awal.alat) ? null
      : draf.alat.map((a) => ({ nama: a.nama, jumlah: Math.max(1, Math.floor(Number(a.jumlah)) || 1) }))
    return {
      harian: susunKirimMingguan({ proyekId, tanggalMinggu: tanggal, tanggalKerja: kerja, ada, ubahItem, gantiHarian, cuaca, tenaga, alat, buatId: () => crypto.randomUUID() }),
      mingguan: isiMinggu.length ? { proyek_id: proyekId, mulai: tanggal[0], isi: isiMinggu } : null,
    }
  }

  async function simpan(): Promise<boolean> {
    if (salah.length) {
      flushSync(() => { setGalat('Ada volume yang tidak terbaca. Periksa isian bertanda merah.'); setTab('progres'); setLainBuka(true) })
      fokusGalat(isi.current)
      return false
    }
    setGalat(null)
    setProses(true)
    try {
      const kirim = susunKirim()
      let antre = 0
      for (const x of kirim.harian) if ((await simpanHarian(x)) === 'antre') antre++
      if (kirim.mingguan && (await simpanVolumeMinggu(kirim.mingguan)) === 'antre') antre++
      tulisDraf(proyekId, kunci, null)
      setAwal(draf)
      setDiisi(berisi(draf))
      const nama = minggu ? `Minggu ke-${minggu}` : `Laporan ${formatTanggal(tanggal[0])} sampai ${formatTanggal(akhir)}`
      toast.tampilkan({ teks: antre ? `${nama} disimpan di HP, dikirim saat ada sinyal` : `${nama} tersimpan`, durasi: antre ? 6000 : undefined })
      await qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
      return true
    } catch (e) {
      setGalat(e instanceof Error ? e.message : `Gagal menyimpan ${kata}`)
      return false
    } finally {
      setProses(false)
    }
  }
  const pindah = (ke: number) => { if (kotor) setPindahKe(ke); else navigasi(`/proyek/${proyekId}/harian/minggu/${ke}`) }

  const ruangItem = (i: ItemProgres) => rab.menu.find((m) => m.id === i.menu_id)?.nama
  // Pekerjaan yang sama bisa ada di beberapa ruang: sebut ruangnya supaya tidak tertukar
  const sebutItem = (i: ItemProgres) => { const ruang = ruangItem(i); return ruang && r.item.some((x) => x.id !== i.id && x.uraian === i.uraian) ? `${i.uraian}, ${ruang}` : i.uraian }
  const ketik = (id: string, nilai: string, dalamPersen: boolean) => setDraf((d) => ({ ...d, volume: { ...d.volume, [id]: nilai }, persen: { ...d.persen, [id]: dalamPersen } }))
  /** Volume dan persen saling mengisi; yang diketik terakhir yang disimpan. */
  const isian = (i: ItemProgres) => {
    const x = h(i), n = Number(x.v ?? 0), terisi = !x.kosong && x.v !== null
    return {
      volume: { inputMode: 'decimal' as const, 'aria-label': `${judulVolume} ${sebutItem(i)}`, 'aria-invalid': (x.v === null && !x.persen) || undefined, placeholder: '0',
        value: x.persen ? (terisi ? angkaIsian(n) : '') : x.teks, onChange: (e: { target: { value: string } }) => ketik(i.id, e.target.value, false) },
      persen: { inputMode: 'decimal' as const, 'aria-label': `Persen ${kata} ${sebutItem(i)}`, 'aria-invalid': (x.v === null && x.persen) || undefined,
        value: x.persen ? x.teks : terisi && n > 0 && i.volume > 0 ? angkaIsian(Math.round((n / i.volume) * 1e4) / 100) : '', onChange: (e: { target: { value: string } }) => ketik(i.id, e.target.value, !!e.target.value.trim()) },
    }
  }
  const catatan = (i: ItemProgres) => {
    const x = h(i), lama = jumlahHarian(i.id)
    if (x.v === null) return <span className="field-error block">Angka tidak terbaca</span>
    if (x.tanda?.jenis === 'beda') return <span className="tanda-beda">Harian {angka(x.tanda.harian)} · beda {x.tanda.selisih > 0 ? '+' : '−'}{angka(Math.abs(x.tanda.selisih))}</span>
    if (x.tanda?.jenis === 'sama') return <span className="sel-ket block">Sama dengan harian</span>
    if (x.tanda?.jenis === 'dibagi') return <span className="sel-ket block">Dibagi ke {kerja.length} hari kerja</span>
    if (!minggu && x.berubah && lama > 0) return <span className="tanda-beda">Mengganti volume harian yang sudah ada ({angka(lama)})</span>
    if (!minggu && !x.kosong && kerja.some((t) => totalMenang(pg.mingguan, i.id, t))) return <span className="tanda-beda">Progres memakai total mingguan, bukan volume harian</span>
    return null
  }
  const lebih = (i: ItemProgres) => { const p = peringatanLebih(h(i).kumulatif, i.volume); return p && <span className="block text-xs" role="status" style={{ color: 'var(--warning)' }}>{p}</span> }

  const kartu = (i: ItemProgres) => {
    const x = h(i), f = isian(i), ruang = ruangItem(i)
    return (
      <section key={i.id} className={`kartu-item space-y-2 p-3${x.tanda?.jenis === 'beda' ? ' is-beda' : x.total > 0 ? ' is-isi' : ''}`} aria-label={sebutItem(i)}>
        <div>
          <p className="sel-ket"><span className="num">{nomor.get(i.id)}</span> · {satuanTampil(i.satuan)}{ruang && ` · ${ruang}`}</p>
          <p className="font-semibold">{i.uraian}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`mg-v-${i.id}`}>{judulVolume}</label><input id={`mg-v-${i.id}`} className="input num" {...f.volume} /></div>
          <div><label className="label" htmlFor={`mg-p-${i.id}`}>Persen</label><input id={`mg-p-${i.id}`} className="input num" {...f.persen} /></div>
        </div>
        {catatan(i)}
        <p className="sel-ket num text-left">Kontrak {angka(i.volume)} · s.d. lalu {angka(x.lalu)} · sisa {angka(bulat(i.volume - x.kumulatif))}</p>
        {lebih(i)}
      </section>
    )
  }
  const tabel = (label: string, isi: ItemProgres[], denganRuang: boolean) => (
    <div className="lembar-gulir">
      <table className="tabel tabel-rupiah tabel-isian w-full text-sm" aria-label={label} style={{ tableLayout: 'fixed', minWidth: 640 }}>
        <colgroup><col style={{ width: 58 }} /><col /><col style={{ width: 66 }} /><col style={{ width: 66 }} /><col style={{ width: 128 }} /><col style={{ width: 72 }} /><col style={{ width: 86 }} /></colgroup>
        <thead><tr><th scope="col">No</th><th scope="col" className="kiri">Uraian item pekerjaan</th><th scope="col">Kontrak</th><th scope="col">s.d. lalu</th><th scope="col">{judulVolume}</th><th scope="col">%</th><th scope="col">Kumulatif</th></tr></thead>
        <tbody>
          {isi.map((i) => {
            const x = h(i), f = isian(i), ruang = ruangItem(i)
            return (
              <tr key={i.id} className={x.tanda?.jenis === 'beda' ? 'is-beda' : undefined}>
                <td>{nomor.get(i.id)}</td>
                <td className="kiri"><span className="block">{i.uraian}</span><span className="sel-ket block">{satuanTampil(i.satuan)}{denganRuang && ruang ? ` · ${ruang}` : ''}</span>{lebih(i)}</td>
                <td>{angka(i.volume)}</td>
                <td>{angka(x.lalu)}</td>
                <td className="p-1"><input className="input text-center" {...f.volume} />{catatan(i)}</td>
                <td className="p-1"><input className="input text-center" {...f.persen} /></td>
                <td>{angka(x.kumulatif)}<span className="sel-ket block">sisa {angka(bulat(i.volume - x.kumulatif))}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
  const daftar = (label: string, isi: ItemProgres[], denganRuang = true) => (hp ? isi.map(kartu) : tabel(label, isi, denganRuang))
  const selesai = (i: ItemProgres) => h(i).lalu >= i.volume - 1e-9 && h(i).kosong
  const sudah = r.item.filter((i) => diisi.has(i.id))
  const terjadwal = r.item.filter((i) => dijadwal.has(i.id) && !diisi.has(i.id) && !selesai(i))
  const lain = r.item.filter((i) => !diisi.has(i.id) && !dijadwal.has(i.id) && !selesai(i))
  const menu = [...rab.menu].sort((a, b) => a.urutan - b.urutan)
  const masuk = logistik.filter((m) => m.jenis === 'masuk' && tanggal.includes(m.tanggal))
  const nItemHari = (t: string) => ada.get(t)?.kegiatan.filter((k) => num(k.volume) > 0).length ?? 0
  const ketHari = (t: string) => {
    if (ada.has(t)) return nItemHari(t) ? `${nItemHari(t)} item` : 'Tanpa volume'
    if (liburNasional(t)) return 'Libur nasional'
    if (hariKe(t) === 0) return 'Libur'
    if (proyek.tanggal_mulai && t < proyek.tanggal_mulai) return 'Belum mulai'
    return t > hariIni ? 'Belum tiba' : 'Belum lapor'
  }
  const hariSemua = tanggal.filter((t) => ada.has(t) || (hariKerja(t) && bisaHari(t)))

  const pilihTanggal = (
    <KartuLipat kunci="mingguan-tanggal" sebut="Tanggal kerja" judul="Tanggal kerja" kanan={<span className="text-sm" style={{ color: 'var(--text-secondary)' }}>({kerja.length} dipilih)</span>}
      alat={<button type="button" className="btn btn-sm" onClick={() => ubahDraf({ hariKerja: hariSemua })}>Semua hari kerja</button>}>
      <div className="chip-tanggal" role="group" aria-label="Hari kerja">
        {tanggal.map((t) => {
          const on = kerja.includes(t)
          return (
            <button key={t} type="button" className={`seg-btn${on ? ' is-active' : ''}`} aria-pressed={on} disabled={!bisaHari(t)} aria-label={`${sebutTanggal(t)}, ${formatTanggal(t)}: ${ketHari(t)}`}
              onClick={() => ubahDraf({ hariKerja: on ? draf.hariKerja.filter((x) => x !== t) : [...draf.hariKerja, t].sort() })}>
              <span className="font-semibold num">{sebutTanggal(t)}</span><span className="chip-ket">{ketHari(t)}</span>
            </button>
          )
        })}
      </div>
      {!kerja.length && !belumTiba && <p className="field-error">Pilih minimal satu tanggal kerja supaya volumenya bisa disimpan</p>}
    </KartuLipat>
  )

  const progres = (
    <section className={hp ? 'min-w-0' : 'card min-w-0'} aria-label="Item pekerjaan"><fieldset disabled={!boleh} className="min-w-0 border-0 p-0 m-0 space-y-3">
      {sudah.length > 0 && <><h3 className="font-semibold">Sudah diisi {kata} ({sudah.length})</h3>{daftar(`Sudah diisi ${kata}`, sudah)}</>}
      <h3 className="font-semibold">Dijadwalkan, belum diisi ({terjadwal.length})</h3>
      {terjadwal.length ? daftar('Dijadwalkan, belum diisi', terjadwal) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tidak ada lagi item yang dijadwalkan {kata}.</p>}
      {lain.length > 0 && <button type="button" className="btn btn-sm" aria-expanded={lainBuka} onClick={() => setLainBuka(!lainBuka)}>Item lain ({lain.length})</button>}
      {lainBuka && menu.map((m) => {
        const isi = lain.filter((i) => i.menu_id === m.id)
        return isi.length ? <div key={m.id} className="space-y-2"><h4 className="text-sm font-semibold">{m.nama}</h4>{daftar(m.nama, isi, false)}</div> : null
      })}
      <p className="catatan-garis">{minggu
        ? <>Yang dipakai untuk progres, kurva S, dan cetak mingguan: <strong>total minggu ini</strong>. Volume yang sudah diisi di laporan harian tidak diubah.</>
        : 'Volume dibagi rata ke tanggal kerja yang dipilih, lalu masuk ke laporan harian masing-masing.'}</p>
      {beda.length > 0 && <button type="button" className="btn btn-sm" onClick={samakan}>Samakan dengan harian ({beda.length} item)</button>}
    </fieldset></section>
  )

  const dokumentasi = (
    <Kotak kunci="mingguan-foto" judul="Foto" ikon={Camera}>
      {!boleh ? <p className="form-ket">Foto diunggah Pengawas di Galeri.</p> : foto && pengguna ? (
        <FormUnggah proyekId={proyekId} penggunaId={pengguna.id} files={foto.files} sumber={foto.sumber} cap={{ sekolah: proyek.nama_sekolah, pengawas: pengguna.nama }} menu={rab.menu}
          item={r.item.map((i) => ({ id: i.id, menu_id: i.menu_id, uraian: i.uraian }))}
          onSelesai={() => { setFoto(null); void qc.invalidateQueries({ queryKey: ['foto', proyekId] }) }} onBatal={() => setFoto(null)} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {([['kamera', 'Ambil foto'], ['galeri', 'Pilih dari galeri']] as const).map(([s, t]) => (
              <label key={s} className="btn cursor-pointer focus-within:ring-2">
                {t}
                <input type="file" accept="image/*" multiple className="sr-only" {...(s === 'kamera' ? { capture: 'environment' } : {})}
                  onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) setFoto({ files, sumber: s }) }} />
              </label>
            ))}
          </div>
          <p className="form-ket">Tanggal foto dibaca dari kamera atau berkasnya.</p>
        </>
      )}
    </Kotak>
  )
  const tenaga = <TenagaCuaca isi={draf} tanggal={tanggal} kerja={kerja} onUbah={ubahDraf} />
  const alat = <AlatBahan isi={draf} masuk={masuk} kata={kata} onUbah={ubahDraf} />

  return (
    <section ref={isi} className="space-y-3 min-w-0">
      {minggu && (
        <div className="card kepala-minggu">
          <Link to={`/proyek/${proyekId}/harian?mode=mingguan`} className="btn btn-icon btn-ghost" aria-label="Kembali ke daftar minggu"><ChevronLeft {...IKON} /></Link>
          <div className="mr-auto min-w-0">
            <h1 className="text-lg font-semibold">Isi mingguan</h1>
            {!hp && <p className="form-ket">Pilih tanggal kerja, isi progres, tenaga, alat, dan foto. Sekali simpan.</p>}
          </div>
          <div className="pilih-minggu">
            <button type="button" className="btn btn-icon" aria-label="Minggu sebelumnya" disabled={minggu <= 1} onClick={() => pindah(minggu - 1)}><ChevronLeft {...IKON} /></button>
            <select className="input" aria-label="Pilih minggu" value={minggu} onChange={(e) => pindah(Number(e.target.value))}>
              {Array.from({ length: nMinggu }, (_, k) => k + 1).map((m) => {
                const x = rentangMinggu(proyek.tanggal_mulai!, m)
                return <option key={m} value={m}>Minggu ke-{m} ({formatTanggal(x.mulai)} – {formatTanggal(x.selesai)})</option>
              })}
            </select>
            <button type="button" className="btn btn-icon" aria-label="Minggu berikutnya" disabled={minggu >= nMinggu} onClick={() => pindah(minggu + 1)}><ChevronRight {...IKON} /></button>
          </div>
        </div>
      )}
      {!boleh && <p className="list-row text-sm" role="status">Isi mingguan diisi Pengawas. Anda melihat saja.</p>}
      {pulih && <p className="list-row text-sm" role="status">Draf yang belum terkirim dipulihkan.</p>}
      {boleh && belumTiba && <p className="list-row text-sm" role="status">Minggu ini belum tiba, jadi laporannya belum bisa diisi.</p>}

      <ul className="chip-ringkas" aria-label={`Ringkasan ${kata}`}>
        {!hp && <li>Laporan harian <strong>{ada.size}</strong></li>}
        {!hp && <li>Volume diisi <strong>{nTerisi} item</strong></li>}
        <li>{minggu ? 'Minggu ini' : 'Rentang ini'} <strong>{formatPersen(sdIni - persenProyek((i) => h(i).lalu))}</strong></li>
        <li>Kumulatif <strong>{formatPersen(sdIni)}</strong>{minggu && ` (rencana ${formatPersen(r.rencana[minggu - 1] ?? 100)})`}</li>
        {beda.length > 0 && <li className="is-beda"><strong>{beda.length} item</strong> beda dari harian</li>}
      </ul>

      <IsianTerkunci value={!boleh}>
        {pilihTanggal}
        {hp ? (
          <>
            <div role="tablist" onKeyDown={panahTab} aria-label="Bagian isi mingguan" className="grid grid-cols-4 gap-1">
              {([['progres', 'Progres'], ['tenaga', 'Tenaga'], ['alat', 'Alat'], ['foto', 'Foto']] as const).map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} onClick={() => setTab(k)}>{t}</button>
              ))}
            </div>
            <div className="space-y-3">{tab === 'progres' ? progres : tab === 'tenaga' ? tenaga : tab === 'alat' ? alat : dokumentasi}</div>
          </>
        ) : (
          <div className="isi-samping">
            {progres}
            <div className="space-y-3 min-w-0">{tenaga}{alat}{dokumentasi}</div>
          </div>
        )}
      </IsianTerkunci>

      {boleh && <div className="bar-simpan">
        <span className="text-sm mr-auto"><strong className="num">{nTerisi}</strong> item terisi{beda.length > 0 && !hp && <> · {beda.length} beda dari harian</>} · <span role="status">{proses ? 'Menyimpan…' : kotor ? 'belum disimpan, draf aman' : 'tidak ada perubahan'}</span></span>
        {galat && <p className="field-error w-full" role="alert">{galat}</p>}
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => {
          if (!kotor) setTab('progres')
          if (lengkapDulu([!kerja.length && belumTiba, 'Tanggalnya belum tiba, jadi belum ada hari kerja yang bisa diisi.', '[role="group"][aria-label="Hari kerja"]'],
            [!kerja.length, 'Pilih dulu minimal satu hari kerja', '[role="group"][aria-label="Hari kerja"] button:not([disabled])', { salahSatu: true }],
            [!kotor, `Belum ada yang diubah. Isi volume pekerjaan ${kata}.`, `[aria-label^="${judulVolume} "]`, { salahSatu: true }])) void simpan()
        }}>{minggu ? `Simpan minggu ke-${minggu}` : `Simpan ${kerja.length} hari`}</button>
      </div>}

      {pindahKe !== null && (
        <Dialog judul="Pindah minggu" lebar="max-w-md" onTutup={() => setPindahKe(null)}>
          <p className="text-sm">Isian minggu ke-{minggu} belum disimpan. Pindah tanpa simpan akan membuang isian ini.</p>
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" className="btn" onClick={() => setPindahKe(null)}>Batal</button>
            <button type="button" className="btn" onClick={() => { const ke = pindahKe; setPindahKe(null); tulisDraf(proyekId, kunci, null); setDraf(awal); navigasi(`/proyek/${proyekId}/harian/minggu/${ke}`) }}>Pindah tanpa simpan</button>
            <button type="button" className="btn btn-primary" disabled={proses}
              onClick={() => void (async () => { const ke = pindahKe; setPindahKe(null); if (await simpan()) navigasi(`/proyek/${proyekId}/harian/minggu/${ke}`) })()}>Simpan & pindah</button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
