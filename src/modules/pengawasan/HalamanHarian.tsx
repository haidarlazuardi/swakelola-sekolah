import { useEffect, useRef, useState } from 'react'
import { tanya } from '../../layout/Tanya'
import { Printer } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { GalatMuat } from '../../layout/GalatMuat'
import { useLayarHp } from '../../layout/useLayarHp'
import { bacaPanduan } from '../../layout/panduan'
import { useToast } from '../../layout/Toast'
import { useSesi } from '../../auth/useSesi'
import { formatTanggal } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { kelompokItem } from '../ahsp-rab/kelompok-core'
import { nomorItem } from '../ahsp-rab/rab-tabel-core'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { bacaAntreanHarian, bacaAntreanMinggu, bacaGagalHarian, hapusGagalHarian, kirimAntreanHarian, usePengawasan } from './api-pengawasan'
import { mingguKe } from './progres-core'
import { hariIniIso, ringkasProgres, volumeKontrak } from './ringkas'
import { useCco } from '../cco/api-cco'
import { tanggalPakai } from './galeri-grup-core'
import { useFoto } from './api-foto'
import { DaftarMinggu } from './DaftarMinggu'
import { semingguDari, statusHari } from './harian-core'
import { IsiBanyakTanggal } from './HalamanIsiMingguan'
import { PitaMinggu } from './PitaMinggu'
import { RabBelumDikunci, rabBelumDikunci } from './RabBelumDikunci'
import { lengkapHari, RiwayatHarian } from './RiwayatHarian'
import { useMaterialMutasi } from '../keuangan/api-keuangan'
import { FormHarian, type HasilHarian } from './FormHarian'
import { gabungAntrean } from './antrean-harian-core'
import type { ItemHarian } from './harian-form-core'
import { hitungTarget } from './target-core'
import { TargetMinggu } from './TargetKerja'
import { volumeResmi } from './volume-minggu-core'

const jumlahAntrean = () => bacaAntreanHarian().length + bacaAntreanMinggu().length
/** Jumlah laporan harian yang menunggu sinyal; ikut berubah saat antrean berubah. */
export function useAntreanHarian(): number {
  const [n, setN] = useState(jumlahAntrean)
  useEffect(() => {
    const segar = () => setN(jumlahAntrean())
    const kirim = () => void kirimAntreanHarian().then(segar)
    window.addEventListener('antrean-harian', segar)
    window.addEventListener('online', kirim)
    kirim()
    return () => {
      window.removeEventListener('antrean-harian', segar)
      window.removeEventListener('online', kirim)
    }
  }, [])
  return n
}

/** Laporan harian ala RumpakaSupervisor: pita minggu, form di kiri, riwayat di kanan. ?mode=mingguan = daftar minggu. */
export function HalamanHarian() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const toast = useToast()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const qF = useFoto(proyekId)
  const antre = useAntreanHarian()
  // Laporan dari antrean baru sampai ke server: muat ulang supaya formulir dan riwayat memakai versi server
  const antreLalu = useRef(antre)
  useEffect(() => {
    if (antre < antreLalu.current) void qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
    antreLalu.current = antre
  }, [antre, proyekId, qc])
  const gagal = bacaGagalHarian().filter((g) => g.laporan.proyek_id === proyekId)
  const [, segarGagal] = useState(0)
  // Formulir selalu tampil (ala Rumpaka); kunci berubah saat dibuka ulang supaya isinya dimuat dari data terbaru.
  const [form, setForm] = useState<{ tanggal: string; salinDari?: string; keFoto?: boolean; n: number }>(() => ({ tanggal: hariIniIso(), n: 0 }))
  const hp = useLayarHp()
  const [banyak, setBanyak] = useState(false)
  // Tanggal yang sedang dibuka di formulir (bisa berpindah lewat tombol sebelum/berikutnya di dalam formulir).
  const [aktif, setAktif] = useState(form.tanggal)
  useEffect(() => setAktif(form.tanggal), [form.tanggal, form.n])
  const [sp, setSp] = useSearchParams()
  const mingguan = sp.get('mode') === 'mingguan'
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'isi_harian') || !!pengguna?.team_leader
  const logistik = useMaterialMutasi(proyekId).data ?? []
  const qC = useCco(proyekId)
  // Tombol + di dock membuka form hari ini; tanggal di dashboard membuka laporan tanggal itu
  const minta = sp.get('isi') === 'hari-ini' ? hariIniIso() : sp.get('tanggal')
  useEffect(() => {
    if (!minta || !/^\d{4}-\d{2}-\d{2}$/.test(minta)) return
    setBanyak(false)
    setForm((f) => ({ tanggal: minta, n: f.n + 1 }))
    setSp({}, { replace: true })
  }, [minta, setSp])

  if (qP.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat laporan harian" />
  if (!qP.data || !qG.data) return <GalatMuat teks="Laporan harian tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const antrean = bacaAntreanHarian().filter((a) => a.proyek_id === proyekId)
  const data = gabungAntrean(qG.data, antrean, bacaAntreanMinggu().filter((a) => a.proyek_id === proyekId))
  const hariIni = hariIniIso()
  const segarkan = () => qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
  const urut = [...data.harian].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const fotoPerTanggal = new Map<string, number>()
  for (const f of qF.data ?? []) for (const t of tanggalPakai(f)) fotoPerTanggal.set(t, (fotoPerTanggal.get(t) ?? 0) + 1)
  const buka = (tanggal: string, salinDari?: string) => { setBanyak(false); setAktif(tanggal); setForm((f) => ({ tanggal, salinDari, n: f.n + 1 })) }
  const ring = qR.data?.komponen ? ringkasProgres(qR.data, data, proyek, hariIni, qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined) : null
  const semuaItem = qR.data ? [...qR.data.item, ...(qR.data.itemCco ?? [])] : []
  const nomor = qR.data?.menu ? nomorItem(qR.data.menu, semuaItem) : new Map<string, string>()
  const kelompok = new Map(semuaItem.map((i) => [i.id, kelompokItem(i)]))
  const itemHarian: ItemHarian[] = ring
    ? ring.item.map((i) => ({ id: i.id, menu_id: i.menu_id, uraian: i.uraian, satuan: i.satuan, volume: i.volume, bobot: i.bobot, nomor: nomor.get(i.id), kelompok: kelompok.get(i.id) }))
    : (qR.data?.item ?? []).map((i) => ({ id: i.id, menu_id: i.menu_id, uraian: i.uraian, satuan: i.satuan, volume: Number(i.volume) || 0, bobot: 0 }))
  async function selesai(hasil: HasilHarian, tanggal: string) {
    await segarkan()
    setForm((f) => ({ tanggal, n: f.n + 1 }))
    if (hasil !== 'terkirim') {
      toast.tampilkan({ teks: hasil === 'antre' ? 'Tersimpan di HP. Terkirim otomatis begitu ada sinyal.' : `Laporan ${formatTanggal(tanggal)} dihapus.`, durasi: 6000 })
      return
    }
    // Setelah laporan tersimpan biasanya tinggal fotonya: bagian Foto dibuka di laporan yang sama
    const lanjutFoto = bacaPanduan() && !fotoPerTanggal.get(tanggal)
    toast.tampilkan(lanjutFoto
      ? { teks: 'Laporan harian tersimpan. Foto hari ini belum ada.', aksi: { label: 'Tambah foto', jalankan: () => setForm((f) => ({ tanggal, keFoto: true, n: f.n + 1 })) }, durasi: 6000 }
      : { teks: 'Laporan harian tersimpan.' })
  }

  async function buangGagal(id: string, tanggal: string) {
    if (!await tanya(`Buang laporan ${formatTanggal(tanggal)} yang gagal terkirim? Isinya hanya ada di perangkat ini dan tidak bisa dikembalikan.`)) return
    hapusGagalHarian(id)
    segarGagal((n) => n + 1)
  }

  const rekapHari = (h: (typeof urut)[number]) => ({
    orang: data.tenaga.filter((t) => t.laporan_id === h.id).reduce((s, t) => s + t.jumlah, 0),
    keg: data.kegiatan.filter((k) => k.laporan_id === h.id).length,
    foto: fotoPerTanggal.get(h.tanggal) ?? 0,
  })
  const riwayat = <RiwayatHarian proyekId={proyekId} mulai={proyek.tanggal_mulai} urut={urut} rekap={rekapHari} aktif={aktif} hariIni={hariIni} boleh={boleh} onBuka={buka} />
  // Sama dengan penjagaan di database: laporan pertama menunggu RAB dikunci
  const belumDikunci = rabBelumDikunci({ statusRab: qR.data?.proyek?.status_rab, harian: data.harian.length, mc0: !!data.mc0, cco: qC.data?.cco.length ?? 0 })
  const minggu = proyek.tanggal_mulai && aktif >= proyek.tanggal_mulai ? mingguKe(proyek.tanggal_mulai, aktif) : null
  const rencana = minggu === null ? null : ring?.rencana[minggu - 1] ?? null
  const realisasi = minggu === null || aktif > hariIni ? null : ring?.realisasi[minggu - 1] ?? null
  const target = ring ? hitungTarget({ item: itemHarian, jadwal: data.jadwal, volume: volumeResmi(data), mulai: proyek.tanggal_mulai, tanggal: aktif }) : null
  const cetak = <Link to={`/proyek/${proyekId}/laporan`} className="btn btn-sm btn-ghost"><Printer size={16} strokeWidth={1.75} aria-hidden="true" /> Cetak laporan</Link>
  const pita = (
    <PitaMinggu aktif={aktif} hp={hp} minggu={minggu} rencana={boleh && !hp ? null : rencana} realisasi={realisasi} onPilih={buka}
      deviasi={boleh && rencana !== null && realisasi !== null ? realisasi - rencana : null}
      hari={statusHari(semingguDari(aktif, proyek.tanggal_mulai), { hariIni, mulai: proyek.tanggal_mulai, kelengkapan: new Map(data.harian.map((h) => [h.tanggal, lengkapHari(h, rekapHari(h))])) })} />
  )

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className={hp ? 'sr-only' : 'text-lg font-semibold'}>{mingguan ? 'Laporan mingguan' : 'Laporan harian'}</h1>
        <nav className="flex gap-1 mr-auto" aria-label="Harian atau mingguan">
          {([[false, 'Harian', `/proyek/${proyekId}/harian`], [true, 'Mingguan', `/proyek/${proyekId}/harian?mode=mingguan`]] as const).map(([m, t, ke]) => (
            <Link key={t} to={ke} className={`seg-btn${mingguan === m ? ' is-active' : ''}`} aria-current={mingguan === m ? 'page' : undefined}>{t}</Link>
          ))}
        </nav>
        {hp && cetak}
        {antre > 0 && <span className="badge warn" role="status">{antre} laporan menunggu sinyal</span>}
        {!mingguan && boleh && !belumDikunci && (
          <div className={`flex gap-1${hp ? ' w-full is-rata' : ''}`} role="group" aria-label="Cara mengisi">
            {([[false, 'Satu tanggal'], [true, 'Banyak tanggal']] as const).map(([b, t]) => (
              <button key={t} type="button" aria-pressed={banyak === b} className={`seg-btn${banyak === b ? ' is-active' : ''}`} onClick={() => setBanyak(b)}>{t}</button>
            ))}
          </div>
        )}
        {!hp && cetak}
      </div>
      {gagal.map((g) => (
        <div key={g.laporan.id} className="list-row flex flex-wrap items-center gap-2 text-sm" role="alert">
          <span className="badge bad">Gagal terkirim</span>
          <span className="mr-auto">Laporan {formatTanggal(g.laporan.tanggal)} dari antrean ditolak: {g.pesan}</span>
          <button type="button" className="btn btn-sm" onClick={() => buangGagal(g.laporan.id, g.laporan.tanggal)}>Buang</button>
        </div>
      ))}

      {belumDikunci ? (
        <RabBelumDikunci proyekId={proyekId} />
      ) : mingguan ? <DaftarMinggu proyekId={proyekId} boleh={boleh} /> : banyak && boleh ? <IsiBanyakTanggal proyekId={proyekId} sampai={hariIni} /> : (
        <>
          {pita}
          {target && <TargetMinggu key={hp ? 'hp' : 'lebar'} target={target} hp={hp} />}
          <div className="grid gap-4 grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_17rem] items-start kisi-harian">
            {boleh ? (
              <FormHarian key={`${form.tanggal}-${form.salinDari ?? ''}-${form.n}`} proyekId={proyekId} namaProyek={proyek.nama_sekolah} mulaiProyek={proyek.tanggal_mulai}
                tanggal={form.tanggal} minggu={minggu} progres={boleh && rencana !== null && realisasi !== null ? { rencana, realisasi } : null} salinDari={form.salinDari} keFoto={form.keFoto} data={data} logistik={logistik} item={itemHarian}
                menu={(qR.data?.menu ?? []).map((m) => ({ id: m.id, nama: m.nama, urutan: m.urutan }))} pengunggah={pengguna?.id} namaPengawas={pengguna?.nama ?? ''} riwayat={riwayat} menungguSinyal={new Set(antrean.map((a) => a.tanggal))}
                onGantiTanggal={setAktif} onSelesai={(h, t) => void selesai(h, t)} />
            ) : <p className="card text-sm" style={{ color: 'var(--text-secondary)' }}>Laporan harian diisi Pengawas. Anda bisa melihat dan mencetaknya dari riwayat.</p>}
            {(!hp || !boleh) && riwayat}
          </div>
        </>
      )}
    </section>
  )
}
