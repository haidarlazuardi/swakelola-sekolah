// Isi mingguan ala RumpakaSupervisor: pengawas mengisi volume seminggu sekali; aplikasi membaginya ke laporan
// harian tiap hari kerja. Draf tersimpan di HP sampai terkirim; simpan saat tanpa sinyal masuk antrean.
import { lengkapDulu } from '../../layout/arahkan'
import { useEffect, useMemo, useState, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { useSesi } from '../../auth/useSesi'
import type { Proyek } from '../../lib/db-types'
import { fokusGalat } from '../../lib/fokus-galat'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { panahTab } from '../../lib/panah-tab'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { Dialog } from '../../layout/Dialog'
import { useLayarHp } from '../../layout/useLayarHp'
import { useToast } from '../../layout/Toast'
import { desDb, keTeksDb, parseDesKetik } from '../ahsp-rab/desimal'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { useCco } from '../cco/api-cco'
import { useMaterialMutasi } from '../keuangan/api-keuangan'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import {
  bacaAntreanHarian, LABEL_CUACA, simpanHarian, usePengawasan,
  type Cuaca, type DataPengawasan, type HarianKirim,
} from './api-pengawasan'
import { galatTanggal } from './harian-core'
import { DaftarMinggu } from './DaftarMinggu'
import { FormUnggah } from './FormUnggah'
import { dariBaru, keBaru, porsiMingguan } from './jadwal-core'
import { peringatanLebih, ringkasItemMinggu, susunKirimMingguan, tanggalMinggu, volumeDariPersen } from './mingguan-core'
import { JENIS_TENAGA_HARIAN, jumlahMinggu, LABEL_TENAGA_HARIAN, mingguKe, type JenisTenagaHarian } from './progres-core'
import { formatPersen, hariIniIso, num, ringkasProgres, volumeKontrak, type ItemProgres } from './ringkas'
import type { SumberFoto } from '../../lib/db-types'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'

const CUACA: Cuaca[] = ['cerah', 'berawan', 'hujan', 'hujan_lebat']
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const hari = (iso: string) => HARI[new Date(`${iso}T00:00:00Z`).getUTCDay()]
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })
/** Untuk isian yang bisa diubah: tanpa titik ribuan (titik tunggal dibaca desimal oleh parseDesKetik). */
const angkaIsian = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4, useGrouping: false })
const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 16 } as const

interface Draf {
  hariKerja: string[]
  volume: Record<string, string>
  persen: Record<string, boolean>
  cuaca: Record<string, Cuaca | null>
  tenaga: Record<string, Record<JenisTenagaHarian, string>>
  alat: { nama: string; jumlah: string }[]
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
  return <IsiMinggu key={minggu} proyek={proyek} rab={qR.data} pg={qG.data} minggu={minggu} tanggal={tanggalMinggu(proyek.tanggal_mulai, minggu)} kontrak={kontrak} />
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
        <IsiMinggu key={`${dari}:${sampai}`} proyek={qP.data.proyek} rab={qR.data} pg={qG.data} minggu={null} tanggal={Array.from({ length: n }, (_, i) => geserTanggal(dari, i))}
          kontrak={qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined} />
      )}
    </div>
  )
}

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
  /** Hari yang belum punya laporan hanya bisa dipilih bila sudah tiba dan tidak sebelum proyek mulai. */
  const bisaHari = (t: string) => ada.has(t) || !galatTanggal(t, { hariIni: hariIniIso(), mulai: proyek.tanggal_mulai })
  const belumTiba = !tanggal.some((t) => t <= hariIniIso())
  const hp = useLayarHp()
  const r = ringkasProgres(rab, pg, proyek, akhir, kontrak)

  // Laporan yang sudah ada di minggu ini (server, ditimpa antrean HP yang belum terkirim)
  const ada = useMemo(() => {
    const m = new Map<string, HarianKirim>()
    for (const h of pg.harian) if (tanggal.includes(h.tanggal)) m.set(h.tanggal, kirimDariLaporan(proyekId, pg, h.id))
    for (const a of bacaAntreanHarian()) if (a.proyek_id === proyekId && tanggal.includes(a.tanggal)) m.set(a.tanggal, a)
    return m
  }, [pg, proyekId, tanggal])
  const tanggalLap = useMemo(() => new Map(pg.harian.map((h) => [h.id, h.tanggal])), [pg.harian])
  // Kegiatan per tanggal: server, kecuali tanggal yang masih punya laporan di antrean HP (antrean = versi terbaru)
  const kegiatan = useMemo(() => {
    const antre = bacaAntreanHarian().filter((a) => a.proyek_id === proyekId)
    const tglAntre = new Set(antre.map((a) => a.tanggal))
    return [
      ...pg.kegiatan.map((k) => ({ rab_item_id: k.rab_item_id, volume: num(k.volume), tanggal: tanggalLap.get(k.laporan_id) ?? '' })).filter((k) => !tglAntre.has(k.tanggal)),
      ...antre.flatMap((a) => a.kegiatan.map((k) => ({ rab_item_id: k.rab_item_id, volume: num(k.volume), tanggal: a.tanggal }))),
    ]
  }, [pg.kegiatan, tanggalLap, proyekId])

  const [awal, setAwal] = useState<Draf>(() => {
    const hariKerja = tanggal.filter((t) => ada.has(t))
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
      const v = ringkasItemMinggu({ itemId: i.id, kontrak: 0, kegiatan, tanggalMinggu: tanggal }).mingguIni
      if (v > 0) volume[i.id] = angkaIsian(v)
    }
    const lapAlat = [...ada.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).find((l) => l.alat.length)
      ?? (sebelum ? kirimDariLaporan(proyekId, pg, sebelum.id) : undefined)
    // Hari kerja awal: yang sudah punya laporan dan hari ini; kalau belum ada, Senin–Jumat (rentang bebas: Senin–Sabtu) yang sudah tiba
    const hariIni = hariIniIso()
    const libur = minggu ? ['Min', 'Sab'] : ['Min']
    const biasa = tanggal.filter((t) => !libur.includes(hari(t)))
    const tiba = biasa.filter((t) => t <= hariIni)
    const denganHariIni = tanggal.filter((t) => hariKerja.includes(t) || (t === hariIni && hari(t) !== 'Min'))
    return {
      hariKerja: minggu && hariKerja.length ? denganHariIni : tiba,
      volume, persen: {}, cuaca, tenaga,
      alat: (lapAlat?.alat ?? []).map((a) => ({ nama: a.nama, jumlah: String(a.jumlah) })),
    }
  })
  const [pulih] = useState(() => (boleh ? bacaDraf(proyekId, kunci) : null))
  const [draf, setDraf] = useState<Draf>(() => pulih ?? awal)
  // Item yang sudah berisi ditaruh di atas; dihitung saat dibuka dan setelah simpan supaya baris tidak melompat saat diketik
  const berisi = (d: Draf) => new Set(Object.entries(d.volume).filter(([, v]) => v.trim()).map(([k]) => k))
  const [diisi, setDiisi] = useState<ReadonlySet<string>>(() => berisi(pulih ?? awal))
  const [tab, setTab] = useState<'progres' | 'tenaga' | 'alat' | 'foto'>('progres')
  const [lainBuka, setLainBuka] = useState(!boleh)
  const [dibuka, setDibuka] = useState<Set<string>>(new Set())
  const [pindahKe, setPindahKe] = useState<number | null>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const isi = useRef<HTMLElement>(null)
  const [alatBaru, setAlatBaru] = useState('')
  const [foto, setFoto] = useState<{ files: File[]; sumber: SumberFoto } | null>(null)
  const kotor = boleh && JSON.stringify(draf) !== JSON.stringify(awal)
  usePenjagaKeluar(kotor, { pindah: false })
  useEffect(() => { if (boleh) tulisDraf(proyekId, kunci, kotor ? draf : null) }, [boleh, draf, kotor, proyekId, kunci])

  const kontrakItem = (i: ItemProgres) => i.volume
  const mingguRentang = minggu ? [minggu] : proyek.tanggal_mulai ? [...new Set(tanggal.filter((t) => t >= proyek.tanggal_mulai!).map((t) => mingguKe(proyek.tanggal_mulai!, t)))] : []
  const dijadwal = new Set(pg.jadwal.filter((j) => { const p = porsiMingguan(dariBaru(keBaru(j))); return mingguRentang.some((m) => p.has(m)) }).map((j) => j.rab_item_id))
  const ubahVolume = (id: string, teks: string) => setDraf((d) => ({ ...d, volume: { ...d.volume, [id]: teks } }))
  const volumeKirim = (i: ItemProgres): string | null => {
    const t = (draf.volume[i.id] ?? '').trim()
    if (!t) return '0'
    if (draf.persen[i.id]) { const v = volumeDariPersen(t, kontrakItem(i)); return v || null }
    const d = parseDesKetik(t)
    return d === null || d < 0n ? null : keTeksDb(d)
  }
  const salah = r.item.filter((i) => volumeKirim(i) === null).map((i) => i.id)

  function susunKirim(): HarianKirim[] {
    const kerjaBerubah = JSON.stringify([...draf.hariKerja].sort()) !== JSON.stringify([...awal.hariKerja].sort())
    const ubahItem = new Map<string, string>()
    for (const i of r.item) {
      const baru = (draf.volume[i.id] ?? '').trim()
      const lama = (awal.volume[i.id] ?? '').trim()
      if (baru !== lama || !!draf.persen[i.id] !== !!awal.persen[i.id] || (kerjaBerubah && baru)) ubahItem.set(i.id, volumeKirim(i) ?? '0')
    }
    const kerja = tanggal.filter((t) => draf.hariKerja.includes(t) && bisaHari(t))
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
    return susunKirimMingguan({ proyekId, tanggalMinggu: tanggal, tanggalKerja: kerja, ada, ubahItem, cuaca, tenaga, alat, buatId: () => crypto.randomUUID() })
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
      for (const h of kirim) if ((await simpanHarian(h)) === 'antre') antre++
      tulisDraf(proyekId, kunci, null)
      setAwal(draf)
      setDiisi(berisi(draf))
      const nama = minggu ? `Minggu ke-${minggu}` : `Laporan ${formatTanggal(tanggal[0])} sampai ${formatTanggal(akhir)}`
      toast.tampilkan({ teks: antre ? `${nama} disimpan di HP, dikirim saat ada sinyal (${antre} hari)` : `${nama} tersimpan`, durasi: antre ? 6000 : undefined })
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

  const kartu = (i: ItemProgres) => {
    const ruang = rab.menu.find((m) => m.id === i.menu_id)?.nama
    // Pekerjaan yang sama bisa ada di beberapa ruang: sebut ruangnya supaya tidak tertukar
    const sebut = ruang && r.item.some((x) => x.id !== i.id && x.uraian === i.uraian) ? `${i.uraian}, ${ruang}` : i.uraian
    const s = ringkasItemMinggu({ itemId: i.id, kontrak: kontrakItem(i), kegiatan, tanggalMinggu: tanggal })
    const v = volumeKirim(i)
    const kumulatif = s.sdLalu + (v === null ? 0 : Number(v))
    const peringatan = peringatanLebih(Math.round(kumulatif * 1e4) / 1e4, kontrakItem(i))
    const teks = draf.volume[i.id] ?? ''
    const persen = !!draf.persen[i.id]
    const centang = !!teks.trim() || dibuka.has(i.id)
    return (
      <section key={i.id} className="grup-form space-y-2" aria-label={sebut}>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" className="mt-1" checked={centang} aria-label={`Dikerjakan ${kata}: ${sebut}`}
            onChange={(e) => {
              const s2 = new Set(dibuka)
              if (e.target.checked) s2.add(i.id); else { s2.delete(i.id); ubahVolume(i.id, '') }
              setDibuka(s2)
            }} />
          <span className="font-semibold">{ruang && <span className="block form-ket font-normal">{ruang}</span>}{i.uraian} <span className="font-normal" style={{ color: 'var(--text-secondary)' }}>({satuanTampil(i.satuan)})</span></span>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <span className="label">Volume {kata}</span>
            <input className="input num w-32" inputMode="decimal" aria-label={`Volume ${kata} ${sebut}`} value={teks} aria-invalid={v === null}
              onChange={(e) => { ubahVolume(i.id, e.target.value); if (e.target.value.trim()) setDibuka((x) => new Set(x).add(i.id)) }} placeholder="0" />
          </div>
          <div role="group" aria-label={`Satuan isian ${sebut}`} className="flex gap-1">
            <button type="button" className={`seg-btn${!persen ? ' is-active' : ''}`} aria-pressed={!persen} aria-label={`${sebut} dalam ${satuanTampil(i.satuan)}`}
              onClick={() => setDraf((d) => ({ ...d, persen: { ...d.persen, [i.id]: false } }))}>{satuanTampil(i.satuan)}</button>
            <button type="button" className={`seg-btn${persen ? ' is-active' : ''}`} aria-pressed={persen} aria-label={`${sebut} dalam persen`}
              onClick={() => setDraf((d) => ({ ...d, persen: { ...d.persen, [i.id]: true } }))}>%</button>
          </div>
          {persen && v !== null && v !== '0' && <span className="text-sm num" style={{ color: 'var(--text-secondary)' }}>= {angka(Number(v))} {satuanTampil(i.satuan)}</span>}
        </div>
        {v === null && <p className="field-error">Angka tidak terbaca</p>}
        <p className="text-xs num" style={{ color: 'var(--text-secondary)' }}>
          Kontrak {angka(kontrakItem(i))} · s/d lalu {angka(s.sdLalu)} · Kumulatif {angka(Math.round(kumulatif * 1e4) / 1e4)} · Sisa {angka(Math.round((kontrakItem(i) - kumulatif) * 1e4) / 1e4)}
        </p>
        {peringatan && <p className="text-sm" role="status" style={{ color: 'var(--warning)' }}>{peringatan}</p>}
      </section>
    )
  }
  /** Laptop: volume dan persen berdampingan; yang diketik terakhir yang disimpan. */
  const tabel = (label: string, isi: ItemProgres[], denganRuang: boolean) => (
    <div className="lembar-gulir">
      <table className="tabel tabel-rupiah tabel-isian w-full text-sm" aria-label={label} style={{ tableLayout: 'fixed', minWidth: 640 }}>
        <colgroup><col /><col style={{ width: 52 }} /><col style={{ width: 84 }} /><col style={{ width: 100 }} /><col style={{ width: 84 }} /><col style={{ width: 84 }} /><col style={{ width: 84 }} /></colgroup>
        <thead><tr><th scope="col" className="kiri">Uraian item pekerjaan</th><th scope="col">Sat</th><th scope="col">Sebelumnya</th><th scope="col">Volume {kata}</th><th scope="col">% {kata}</th><th scope="col">Total</th><th scope="col">Sisa</th></tr></thead>
        <tbody>
          {isi.map((i) => {
            const ruang = rab.menu.find((m) => m.id === i.menu_id)?.nama
            const sebut = ruang && r.item.some((x) => x.id !== i.id && x.uraian === i.uraian) ? `${i.uraian}, ${ruang}` : i.uraian
            const s = ringkasItemMinggu({ itemId: i.id, kontrak: kontrakItem(i), kegiatan, tanggalMinggu: tanggal })
            const v = volumeKirim(i)
            const kumulatif = Math.round((s.sdLalu + (v === null ? 0 : Number(v))) * 1e4) / 1e4
            const teks = draf.volume[i.id] ?? '', persen = !!draf.persen[i.id]
            const k = kontrakItem(i)
            const ada = v !== null && Number(v) > 0
            const ketik = (nilai: string, dalamPersen: boolean) => setDraf((d) => ({ ...d, volume: { ...d.volume, [i.id]: nilai }, persen: { ...d.persen, [i.id]: dalamPersen } }))
            return (
              <tr key={i.id}>
                <td className="kiri">
                  <span className="block">{i.uraian}</span>
                  <span className="sel-ket block">{denganRuang && ruang ? `${ruang} · ` : ''}Kontrak {angka(k)}</span>
                  {v === null && <span className="field-error block">Angka tidak terbaca</span>}
                  {peringatanLebih(kumulatif, k) && <span className="block text-xs" role="status" style={{ color: 'var(--warning)' }}>{peringatanLebih(kumulatif, k)}</span>}
                </td>
                <td>{satuanTampil(i.satuan)}</td>
                <td>{angka(s.sdLalu)}</td>
                <td className="p-1"><input className="input text-center" inputMode="decimal" aria-label={`Volume ${kata} ${sebut}`} aria-invalid={(v === null && !persen) || undefined}
                  value={persen ? (ada ? angkaIsian(Number(v)) : '') : teks} onChange={(e) => ketik(e.target.value, false)} /></td>
                <td className="p-1"><input className="input text-center" inputMode="decimal" aria-label={`Persen ${kata} ${sebut}`} aria-invalid={(v === null && persen) || undefined}
                  value={persen ? teks : ada && k > 0 ? angkaIsian(Math.round((Number(v) / k) * 1e4) / 100) : ''} onChange={(e) => ketik(e.target.value, !!e.target.value.trim())} /></td>
                <td>{angka(kumulatif)}</td>
                <td>{angka(Math.round((k - kumulatif) * 1e4) / 1e4)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
  const daftar = (label: string, isi: ItemProgres[], denganRuang = true) => (hp ? isi.map(kartu) : tabel(label, isi, denganRuang))
  const selesai = (i: ItemProgres) => ringkasItemMinggu({ itemId: i.id, kontrak: kontrakItem(i), kegiatan, tanggalMinggu: tanggal }).sdLalu >= kontrakItem(i) - 1e-9 && !(draf.volume[i.id] ?? '').trim()
  const sudah = r.item.filter((i) => diisi.has(i.id))
  const terjadwal = r.item.filter((i) => dijadwal.has(i.id) && !diisi.has(i.id) && !selesai(i))
  const lain = r.item.filter((i) => !diisi.has(i.id) && !dijadwal.has(i.id) && !selesai(i))
  const nTerisi = r.item.filter((i) => Number(volumeKirim(i) ?? 0) > 0).length
  const menu = [...rab.menu].sort((a, b) => a.urutan - b.urutan)
  const kerja = tanggal.filter((t) => draf.hariKerja.includes(t) && bisaHari(t))
  const masuk = logistik.filter((m) => m.jenis === 'masuk' && tanggal.includes(m.tanggal))

  const utama = (
    <section ref={isi} className="space-y-4 min-w-0">
      {minggu && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/proyek/${proyekId}/harian?mode=mingguan`} className="btn btn-sm btn-ghost" aria-label="Kembali ke laporan"><ChevronLeft {...IKON} /></Link>
            <h1 className="text-lg font-semibold mr-auto">Isi mingguan</h1>
          </div>
          <div className="card flex items-center gap-2">
            <button type="button" className="btn btn-icon" aria-label="Minggu sebelumnya" disabled={minggu <= 1} onClick={() => pindah(minggu - 1)}><ChevronLeft {...IKON} /></button>
            <div className="grow text-center">
              <h2 className="font-semibold">Minggu ke-{minggu} · rencana {formatPersen(r.rencana[minggu - 1] ?? 100)}</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(tanggal[0])} – {formatTanggal(akhir)}</p>
            </div>
            <button type="button" className="btn btn-icon" aria-label="Minggu berikutnya" disabled={minggu >= nMinggu} onClick={() => pindah(minggu + 1)}><ChevronRight {...IKON} /></button>
          </div>
        </>
      )}
      {!boleh && <p className="list-row text-sm" role="status">Isi mingguan diisi Pengawas. Anda melihat saja.</p>}
      {pulih && <p className="list-row text-sm" role="status">Draf yang belum terkirim dipulihkan.</p>}
      {boleh && belumTiba && <p className="list-row text-sm" role="status">Minggu ini belum tiba, jadi laporannya belum bisa diisi.</p>}

      <div role="tablist" onKeyDown={panahTab} aria-label="Bagian isi mingguan" className="flex flex-wrap gap-2">
        {([['progres', 'Progres'], ['tenaga', 'Tenaga & cuaca'], ['alat', 'Alat & bahan'], ['foto', 'Foto']] as const).map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>

      <fieldset disabled={!boleh} className="min-w-0 border-0 p-0 m-0">
      {tab === 'progres' && (
        <div className="space-y-3">
          <p className="form-ket">Digunakan untuk: mencatat pekerjaan {kata}. Volume dibagi rata ke hari kerja yang dipilih; kumulatif, sisa, dan kurva S dihitung sendiri.</p>
          <div className="space-y-1">
            <span className="label">Hari kerja</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Hari kerja">
              {tanggal.map((t) => {
                const on = draf.hariKerja.includes(t) && bisaHari(t)
                return (
                  <button key={t} type="button" className={`seg-btn${on ? ' is-active' : ''}`} aria-pressed={on} disabled={!bisaHari(t)} aria-label={`${hari(t)} ${formatTanggal(t)}`}
                    onClick={() => setDraf((d) => ({ ...d, hariKerja: on ? d.hariKerja.filter((x) => x !== t) : [...d.hariKerja, t].sort() }))}>
                    {hari(t)} {Number(t.slice(8))}
                  </button>
                )
              })}
            </div>
            {!kerja.length && !belumTiba && <p className="field-error">Pilih minimal satu hari kerja supaya volume bisa dibagi</p>}
          </div>
          {sudah.length > 0 && <><h3 className="font-semibold">Sudah diisi {kata} ({sudah.length})</h3>{daftar(`Sudah diisi ${kata}`, sudah)}</>}
          <h3 className="font-semibold">Dijadwalkan, belum diisi ({terjadwal.length})</h3>
          {terjadwal.length ? daftar('Dijadwalkan, belum diisi', terjadwal) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tidak ada lagi item yang dijadwalkan {kata}.</p>}
          {lain.length > 0 && (
            <button type="button" className="btn btn-sm" aria-expanded={lainBuka} onClick={() => setLainBuka(!lainBuka)}>Item lain ({lain.length})</button>
          )}
          {lainBuka && menu.map((m) => {
            const isi = lain.filter((i) => i.menu_id === m.id)
            return isi.length ? <div key={m.id} className="space-y-2"><h4 className="text-sm font-semibold">{m.nama}</h4>{daftar(m.nama, isi, false)}</div> : null
          })}
        </div>
      )}

      {tab === 'tenaga' && (
        <div className="space-y-3">
          <p className="form-ket">Digunakan untuk: mencatat cuaca dan jumlah tenaga tiap hari kerja. Angka awal disalin dari hari kerja sebelumnya.</p>
          {!kerja.length && <p className="text-sm">Pilih hari kerja di tab Progres dulu.</p>}
          {kerja.map((t) => (
            <section key={t} className="grup-form space-y-2" aria-label={`${hari(t)} ${formatTanggal(t)}`}>
              <h3 className="font-semibold">{hari(t)}, {formatTanggal(t)}</h3>
              <div role="radiogroup" aria-label={`Cuaca ${formatTanggal(t)}`} className="flex flex-wrap gap-2">
                {CUACA.map((c) => (
                  <label key={c} className={`seg-btn cursor-pointer${draf.cuaca[t] === c ? ' is-active' : ''}`}>
                    <input type="radio" name={`cuaca-${t}`} className="sr-only" checked={draf.cuaca[t] === c}
                      onChange={() => setDraf((d) => ({ ...d, cuaca: { ...d.cuaca, [t]: c } }))} />{LABEL_CUACA[c]}
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {JENIS_TENAGA_HARIAN.map((j) => (
                  <div key={j}>
                    <label className="label" htmlFor={`tg-${t}-${j}`}>{LABEL_TENAGA_HARIAN[j]}</label>
                    <input id={`tg-${t}-${j}`} className="input num" inputMode="numeric" value={draf.tenaga[t]?.[j] ?? '0'}
                      onChange={(e) => setDraf((d) => ({ ...d, tenaga: { ...d.tenaga, [t]: { ...(d.tenaga[t] ?? {}), [j]: e.target.value.replace(/\D/g, '') } as Record<JenisTenagaHarian, string> } }))} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'alat' && (
        <div className="space-y-3">
          <section className="grup-form space-y-2">
            <h3 className="font-semibold">Alat dipakai {kata}</h3>
            <p className="form-ket">Digunakan untuk: mencatat alat kerja di lapangan. Diisikan ke semua hari kerja yang dipilih.</p>
            <div className="flex flex-wrap gap-2">
              {draf.alat.map((a, k) => (
                <span key={`${a.nama}-${k}`} className="badge inline-flex items-center gap-1">
                  <span>{a.nama}</span>
                  <input className="input num w-14" inputMode="numeric" aria-label={`Jumlah ${a.nama}`} value={a.jumlah}
                    onChange={(e) => setDraf((d) => ({ ...d, alat: d.alat.map((x, y) => (y === k ? { ...x, jumlah: e.target.value.replace(/\D/g, '') } : x)) }))} />
                  <button type="button" className="btn btn-icon btn-sm btn-ghost" aria-label={`Hapus alat ${a.nama}`}
                    onClick={() => setDraf((d) => ({ ...d, alat: d.alat.filter((_, y) => y !== k) }))}><X {...IKON} size={14} /></button>
                </span>
              ))}
              {!draf.alat.length && <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada alat.</span>}
            </div>
            <div className="flex items-end gap-2">
              <div className="grow"><label className="label" htmlFor="mg-alat">Tambah alat</label>
                <input id="mg-alat" className="input" value={alatBaru} onChange={(e) => setAlatBaru(e.target.value)} placeholder="Contoh: Molen" /></div>
              <button type="button" className="btn"
                onClick={() => { if (!lengkapDulu([!alatBaru.trim(), 'Tulis nama alatnya dulu', '#mg-alat'])) return; setDraf((d) => ({ ...d, alat: [...d.alat, { nama: alatBaru.trim(), jumlah: '1' }] })); setAlatBaru('') }}>Tambah</button>
            </div>
          </section>
          <section className="grup-form space-y-2">
            <h3 className="font-semibold">Bahan masuk {kata} (dari Logistik)</h3>
            <p className="form-ket">Digunakan untuk: melihat bahan yang dicatat admin di Logistik. Hanya-baca; ubah di halaman Logistik.</p>
            {masuk.length ? (
              <ul className="space-y-1 text-sm">
                {masuk.map((m) => <li key={m.id} className="list-row">{m.nama} · <span className="num">{angka(num(m.volume))}</span> {m.satuan} · {formatTanggal(m.tanggal)}</li>)}
              </ul>
            ) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada bahan masuk {kata}.</p>}
          </section>
        </div>
      )}

      {tab === 'foto' && (
        <div className="space-y-3">
          <p className="form-ket">Digunakan untuk: mengunggah foto pekerjaan {kata}. Tanggal foto dibaca dari kamera atau berkasnya.</p>
          {!boleh ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Foto diunggah Pengawas di Galeri.</p> : foto && pengguna ? (
            <FormUnggah proyekId={proyekId} penggunaId={pengguna.id} files={foto.files} sumber={foto.sumber} menu={rab.menu}
              item={r.item.map((i) => ({ id: i.id, menu_id: i.menu_id, uraian: i.uraian }))}
              onSelesai={() => { setFoto(null); void qc.invalidateQueries({ queryKey: ['foto', proyekId] }) }} onBatal={() => setFoto(null)} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {([['kamera', 'Ambil foto'], ['galeri', 'Pilih dari galeri']] as const).map(([s, t]) => (
                <label key={s} className="btn cursor-pointer focus-within:ring-2">
                  {t}
                  <input type="file" accept="image/*" multiple className="sr-only" {...(s === 'kamera' ? { capture: 'environment' } : {})}
                    onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) setFoto({ files, sumber: s }) }} />
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      </fieldset>

      {boleh && <div className="bar-simpan">
        <span className="text-sm mr-auto" ><strong className="num">{nTerisi}</strong> item terisi · <span role="status">{proses ? 'Menyimpan…' : kotor ? 'belum disimpan, draf aman' : 'tidak ada perubahan'}</span></span>
        {galat && <p className="field-error w-full" role="alert">{galat}</p>}
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => {
          if (!kerja.length || !kotor) setTab('progres')
          if (lengkapDulu([!kerja.length && belumTiba, 'Tanggalnya belum tiba, jadi belum ada hari kerja yang bisa diisi.', '[role="group"][aria-label="Hari kerja"]'],
            [!kerja.length, 'Pilih dulu minimal satu hari kerja', '[role="group"][aria-label="Hari kerja"] button:not([disabled])', { salahSatu: true }],
            [!kotor, 'Belum ada yang diisi. Centang pekerjaan yang dikerjakan, lalu isi volumenya.', '[aria-label^="Dikerjakan "]', { salahSatu: true }])) void simpan()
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
  if (!minggu || hp) return utama
  return (
    <div className="grid gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
      {utama}
      <aside className="card space-y-2 panel-riwayat" aria-label="Pilih minggu"><h2 className="font-semibold">Pilih minggu</h2><DaftarMinggu proyekId={proyekId} boleh={boleh} aktif={minggu} sempit /></aside>
    </div>
  )
}
