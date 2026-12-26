// Kurva S rencana ala Rumpaka: perencana menyusun (usulan otomatis + klik minggu / isi persen) lalu mengesahkan;
// setelah sah, perubahan lewat revisi jadwal yang diajukan pengawas dan diputus Team Leader.
import { lengkapDulu } from '../../layout/arahkan'
import { useEffect, useMemo, useRef, useState } from 'react'
import { tanya } from '../../layout/Tanya'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Redo2, Undo2 } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { useSesi } from '../../auth/useSesi'
import type { Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { useSimpanOtomatis } from '../../lib/useSimpanOtomatis'
import { useLapanganMulai, useRab, type DataRab } from '../ahsp-rab/api-rab'
import { kelompokItem } from '../ahsp-rab/kelompok-core'
import { PitaKunci } from '../ahsp-rab/PitaKunci'
import { useCco } from '../cco/api-cco'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useAnggotaKantor } from '../tim/api'
import { useJabatan } from '../tim/useJabatan'
import { ajukanRevisiJadwal, ambilJadwal, bukaKunciJadwal, sahkanJadwal, setujuiRevisiJadwal, simpanJadwalSemua, tarikRevisiJadwal, tolakRevisiJadwal } from './api-jadwal'
import { usePengawasan, type DataPengawasan, type JadwalBaru, type JadwalRevisi } from './api-pengawasan'
import { BatangJadwal } from './BatangJadwal'
import { gabungJadwal, kelompokTahap } from './batang-core'
import { GridJadwal } from './GridJadwal'
import { dariBaru, itemTanpaJadwal, keBaru, perubahanRevisi, sidikJadwal } from './jadwal-core'
import { orangHariItem, usulanJadwal, type HasilUsulan, type ItemUsulan } from './usulan-jadwal-core'
import { DialogCatatan } from '../../layout/DialogCatatan'
import { jalurKritis } from './jalur-kritis-core'
import { KurvaS } from './KurvaS'
import { PanelJalurKritis } from './PanelJalurKritis'
import { kurvaRencana } from './progres-core'
import { formatPersen, hariIniIso, itemPelaksanaan, ringkasProgres, volumeKontrak, type Ringkasan } from './ringkas'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'

export function HalamanJadwal() {
  const { id } = useParams()
  const proyekId = id!
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const qC = useCco(proyekId)
  // Data dari cache (mis. disimpan di HP) yang sedang dimuat ulang belum boleh dipakai: usulan otomatis dan simpan
  // otomatis di atas jadwal lama bisa menimpa jadwal yang sudah diatur orang lain.
  const basi = (q: { isFetching?: boolean; isFetchedAfterMount?: boolean }) => !!q.isFetching && !q.isFetchedAfterMount
  if (qP.isLoading || qR.isLoading || qG.isLoading || qC.isLoading || basi(qG) || basi(qP)) return <div className="card animate-pulse h-40" aria-label="Memuat kurva S" />
  if (!qP.data || !qR.data || !qG.data) return <GalatMuat teks="Kurva S tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const kontrak = qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined
  const r = ringkasProgres(qR.data, qG.data, proyek, hariIniIso(), kontrak)
  // Pekerjaan baru dari CCO ikut dijadwalkan
  const rab = { ...qR.data, item: itemPelaksanaan(qR.data, kontrak) }
  return <IsiJadwal key={proyek.status_jadwal ?? 'draf'} proyek={proyek} rab={rab} pg={qG.data} r={r} />
}

function IsiJadwal({ proyek, rab, pg, r }: { proyek: Proyek; rab: DataRab; pg: DataPengawasan; r: Ringkasan }) {
  const proyekId = proyek.id
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const anggota = useAnggotaKantor().data ?? []
  const tl = !!pengguna?.team_leader
  const perencana = bisa({ teamLeader: tl, jabatan }, 'kelola_rab') || tl
  const pengawas = jabatan.includes('pengawas')
  const draf = (proyek.status_jadwal ?? 'draf') === 'draf'
  const bisaUbah = draf && perencana
  // Kunci kurva S mengikuti aturan kunci RAB: perencana boleh membuka sampai pekerjaan lapangan mulai
  const lapanganMulai = useLapanganMulai(proyekId, !draf).data ?? true
  const server = useMemo(() => pg.jadwal.map(keBaru), [pg.jadwal])
  const nMinggu = Math.max(r.nMinggu, ...server.flatMap((j) => j.minggu))
  const [kerja, setKerja] = useState<JadwalBaru[]>(server)
  /** Jadwal selama batang ditarik; belum disimpan. */
  const [seret, setSeret] = useState<JadwalBaru[] | null>(null)
  const [lampau, setLampau] = useState<JadwalBaru[][]>([])
  const [depan, setDepan] = useState<JadwalBaru[][]>([])
  const [revisi, setRevisi] = useState<JadwalBaru[] | null>(null)
  const [alasan, setAlasan] = useState('')
  const pindah = useNavigate()
  const [mode, setMode] = useState<'batang' | 'klik' | 'angka'>('batang')
  // Usulan yang sedang dilihat (belum mengubah jadwal) dan usulan yang baru saja dipakai (keterangan dasarnya)
  const [pratinjau, setPratinjau] = useState<HasilUsulan | null>(null)
  const [terpakai, setTerpakai] = useState<HasilUsulan | null>(null)
  const [grafik, setGrafik] = useState(true)
  const [tandaiKritis, setTandaiKritis] = useState(true)
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [tolak, setTolak] = useState<JadwalRevisi | null>(null)
  const segarkan = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] }),
    qc.invalidateQueries({ queryKey: ['proyek', proyekId] }),
    qc.invalidateQueries({ queryKey: ['keputusan'] }),
  ])

  const bisaEdit = (bisaUbah && !pratinjau) || !!revisi
  const pasang = (v: JadwalBaru[]) => { if (revisi) setRevisi(v); else setKerja(v) }
  /** Semua perubahan jadwal lewat sini supaya bisa diurungkan. */
  const catat = (v: JadwalBaru[]) => {
    setLampau((x) => [...x.slice(-49), revisi ?? kerja])
    setDepan([])
    setTerpakai(null)
    pasang(v)
  }
  const urungkan = () => {
    const v = lampau.at(-1)
    if (!v) return
    setLampau(lampau.slice(0, -1)); setDepan([...depan, revisi ?? kerja]); setTerpakai(null); pasang(v)
  }
  const ulangi = () => {
    const v = depan.at(-1)
    if (!v) return
    setDepan(depan.slice(0, -1)); setLampau([...lampau, revisi ?? kerja]); setTerpakai(null); pasang(v)
  }
  const aturRevisi = (v: JadwalBaru[] | null) => { setRevisi(v); setLampau([]); setDepan([]) }
  const pintasan = useRef({ urungkan, ulangi, bisaEdit })
  pintasan.current = { urungkan, ulangi, bisaEdit }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (!pintasan.current.bisaEdit || !(e.ctrlKey || e.metaKey) || (t.matches?.('input:not([type=radio]):not([type=checkbox]), textarea, select'))) return
      const k = e.key.toLowerCase()
      if (k !== 'z' && k !== 'y') return
      e.preventDefault()
      if (k === 'y' || e.shiftKey) pintasan.current.ulangi(); else pintasan.current.urungkan()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  // Versi server yang terakhir kita ketahui; bila server berbeda saat akan menyimpan, berarti ada penyusun lain.
  const dasar = useRef(sidikJadwal(server))
  const otomatis = useSimpanOtomatis({
    nilai: kerja,
    valid: bisaUbah,
    label: 'Kurva S rencana',
    pulihkan: (v) => catat(v),
    simpan: async (v) => {
      if (sidikJadwal(await ambilJadwal(proyekId)) !== dasar.current) {
        throw new Error('Kurva S baru saja diubah orang lain. Muat ulang halaman untuk melihat versi terbaru; perubahan Anda belum disimpan.')
      }
      await simpanJadwalSemua(proyekId, v)
      dasar.current = sidikJadwal(v)
      await qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
    },
  })

  const itemUsulan = useMemo<ItemUsulan[]>(() => {
    const menuPer = new Map(rab.menu.map((m) => [m.id, m]))
    const per = new Map(r.item.map((i) => [i.id, i]))
    const orangHari = orangHariItem(r.item, rab.komponen)
    return rab.item.map((i) => ({
      id: i.id, menuId: i.menu_id, menuUrutan: menuPer.get(i.menu_id)?.urutan ?? 0, urutan: i.urutan,
      uraian: i.uraian, kelompok: kelompokItem(i), kategori: menuPer.get(i.menu_id)?.kategori ?? 'rehabilitasi',
      nilai: Number(per.get(i.id)?.jumlah ?? 0n), orangHari: orangHari.get(i.id) ?? null,
    }))
  }, [rab, r.item])
  const usulan = () => usulanJadwal(itemUsulan, r.nMinggu)

  // Buka pertama tanpa jadwal: langsung tampilkan usulan otomatis (tersimpan otomatis seperti perubahan biasa)
  useEffect(() => {
    if (bisaUbah && server.length === 0 && kerja.length === 0 && rab.item.length > 0) { const u = usulan(); setKerja(u.jadwal); setTerpakai(u) }
    // Peran pengguna bisa baru termuat setelah halaman tampil, jadi diperiksa lagi saat hak ubahnya diketahui
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bisaUbah])

  const kelompok = useMemo(() => kelompokTahap(itemUsulan), [itemUsulan])
  const tampil = seret ?? revisi ?? (bisaUbah ? pratinjau?.jadwal ?? kerja : server)
  const jalur = useMemo(() => jalurKritis(itemUsulan, tampil), [itemUsulan, tampil])
  const modeGrid: 'klik' | 'angka' | 'baca' = bisaEdit && mode !== 'batang' ? mode : 'baca'
  const ganti = (j: JadwalBaru) => {
    catat([...(revisi ?? kerja).filter((x) => x.rab_item_id !== j.rab_item_id), j])
  }
  const hapus = (itemId: string) => {
    catat((revisi ?? kerja).filter((x) => x.rab_item_id !== itemId))
  }
  const tanpa = itemTanpaJadwal(rab.item.map((i) => i.id), tampil)
  const rencana = kurvaRencana(r.item, tampil.map(dariBaru), nMinggu)
  const usulanRevisi = (pg.revisi ?? []).filter((x) => x.status === 'usulan').sort((a, b) => a.nomor - b.nomor)

  // Alasan penolakan tampil sampai pengawas mengajukan revisi berikutnya
  const revisiAkhir = [...(pg.revisi ?? [])].sort((a, b) => a.nomor - b.nomor).pop()
  const ditolak = revisiAkhir?.status === 'ditolak' && revisiAkhir.catatan ? revisiAkhir : null

  async function jalankan(f: () => Promise<void>) {
    setGalat(null)
    setProses(true)
    try { await f(); await segarkan(); return true } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan'); return false } finally { setProses(false) }
  }
  const kosong = itemTanpaJadwal(rab.item.map((i) => i.id), kerja)
  const pakaiUsulan = (u: HasilUsulan, hanyaKosong = false) => {
    catat(hanyaKosong ? [...kerja, ...u.jadwal.filter((j) => kosong.includes(j.rab_item_id))] : u.jadwal)
    setTerpakai(hanyaKosong ? null : u)
    setPratinjau(null)
  }
  const sahkan = async () => {
    if (!lengkapDulu(
      [proyek.status_rab !== 'disahkan', 'RAB harus dikunci dulu, baru kurva S bisa dikunci.', null, { aksi: { label: 'Buka RAB', jalankan: () => void pindah(`/proyek/${proyekId}/rab`) } }],
      [tanpa.length > 0, `${tanpa.length} item belum dijadwalkan. Tentukan dulu minggu kerjanya.`, '[data-kosong]'],
    )) return
    if (!(await otomatis.simpanSekarang())) {
      setGalat('Perubahan terakhir belum tersimpan. Periksa sinyal, tunggu tersimpan, lalu kunci lagi.')
      return
    }
    if (!await tanya('Kunci kurva S rencana? Sebelum pekerjaan lapangan mulai, perencana masih bisa membuka kuncinya. Sesudahnya perubahan hanya lewat revisi yang diajukan pengawas dan disetujui Team Leader.')) return
    await jalankan(() => sahkanJadwal(proyekId))
  }
  const kirimRevisi = async () => {
    if (!lengkapDulu([!alasan.trim(), 'Isi alasan revisi', '#rv-alasan'])) return
    const ok = await jalankan(() => ajukanRevisiJadwal(proyekId, alasan, revisi ?? []))
    if (ok) { aturRevisi(null); setAlasan('') }
  }
  const alasanSahkan = proyek.status_rab !== 'disahkan' ? 'RAB belum dikunci' : tanpa.length ? `${tanpa.length} item belum dijadwalkan` : null
  const status = !draf ? (usulanRevisi.length ? 'Revisi diajukan' : 'Terkunci') : 'Draf'

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Kurva S rencana</h1>
        <span className={`badge ${status === 'Draf' ? 'warn' : status === 'Terkunci' ? 'ok' : ''}`}>{status}</span>
        <Link to={`/proyek/${proyekId}/cetak/kurva-s`} className="btn btn-sm btn-ghost">Cetak kurva S</Link>
      </div>
      {!proyek.tanggal_mulai && <MintaTanggalMulai proyekId={proyekId} supaya="minggunya bisa dihitung" denganDurasi />}
      {galat && <p className="field-error" role="alert">{galat}</p>}

      {!draf && (
        <PitaKunci jenis="jadwal" lapanganMulai={lapanganMulai} bolehBuka={tl || (perencana && !lapanganMulai)}
          onBukaKunci={async () => { if (await tanya('Buka kunci kurva S? Status kembali ke Draf dan perencana bisa mengubah jadwal langsung.')) void jalankan(() => bukaKunciJadwal(proyekId)) }} />
      )}

      {!tl && usulanRevisi.filter((v) => v.dibuat_oleh === pengguna?.id).map((v) => <KartuRevisi key={v.id} v={v} pengaju="Anda" proses={proses}
        ubah={perubahanRevisi(server, v.isi).map((u) => ({ ...u, uraian: rab.item.find((i) => i.id === u.rab_item_id)?.uraian ?? 'Item terhapus' }))}
        onTarik={async () => { if (await tanya(`Tarik usulan revisi jadwal #${v.nomor}?`)) void jalankan(() => tarikRevisiJadwal(v.id)) }} />)}

      {tl && usulanRevisi.map((v) => <KartuRevisi key={v.id} v={v} pengaju={anggota.find((a) => a.id === v.dibuat_oleh)?.nama ?? 'Pengawas'} proses={proses}
        ubah={perubahanRevisi(server, v.isi).map((u) => ({ ...u, uraian: rab.item.find((i) => i.id === u.rab_item_id)?.uraian ?? 'Item terhapus' }))}
        onSetujui={async () => { if (await tanya(`Setujui revisi jadwal #${v.nomor}? Jadwal sekarang diganti isi revisi.`)) void jalankan(() => setujuiRevisiJadwal(v.id)) }}
        onTolak={() => setTolak(v)} />)}

      {tolak && <DialogCatatan judul={`Tolak revisi jadwal #${tolak.nomor}`} label="Alasan menolak" ket="Jadwal tidak berubah. Pengawas melihat alasan ini dan bisa mengajukan revisi baru." ya="Tolak" onTutup={() => setTolak(null)}
        onKirim={async (t) => { try { await tolakRevisiJadwal(tolak.id, t); setTolak(null); await segarkan(); return null } catch (e) { return e instanceof Error ? e.message : 'Gagal menolak' } }} />}
      {pengawas && ditolak && (
        <div className="pita-status is-perhatian" role="status">
          <div className="grow min-w-0"><p className="font-semibold">Revisi jadwal #{ditolak.nomor} ditolak Team Leader</p><p className="text-sm whitespace-pre-line" style={{ overflowWrap: 'anywhere' }}>{ditolak.catatan}</p></div>
        </div>
      )}

      {bisaUbah && pratinjau && (
        <section className="grup-form space-y-2" aria-label="Usulan otomatis">
          <h2 className="font-semibold">Usulan otomatis</h2>
          <p className="text-sm">Grafik dan tabel di bawah menampilkan usulan. Jadwal Anda belum berubah sampai usulan dipakai.</p>
          <DasarUsulan u={pratinjau} nMinggu={r.nMinggu} />
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" className="btn" onClick={() => setPratinjau(null)}>Batal</button>
            {kosong.length > 0 && kosong.length < rab.item.length && (
              <button type="button" className="btn" onClick={() => pakaiUsulan(pratinjau, true)}>Isi {kosong.length} item yang kosong saja</button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => pakaiUsulan(pratinjau)}>Pakai usulan</button>
          </div>
        </section>
      )}
      {bisaUbah && !pratinjau && terpakai && (
        <div className="list-row text-sm" role="status"><DasarUsulan u={terpakai} nMinggu={r.nMinggu} /></div>
      )}

      <div className="card space-y-2">
        <button type="button" className="btn btn-sm btn-ghost" aria-expanded={grafik} onClick={() => setGrafik(!grafik)}>
          {grafik ? <ChevronDown aria-hidden="true" size={15} strokeWidth={1.75} /> : <ChevronRight aria-hidden="true" size={15} strokeWidth={1.75} />} Grafik kurva S
        </button>
        {grafik && <KurvaS rencana={rencana} realisasi={r.realisasi.slice(0, nMinggu)} mingguSekarang={r.mingguSekarang} />}
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Progres fisik {formatPersen(r.progresFisik)} · rencana minggu ke-{r.mingguSekarang} {formatPersen(r.mingguSekarang > 0 ? rencana[r.mingguSekarang - 1] ?? 0 : 0)}</p>
      </div>

      <PanelJalurKritis jalur={jalur} menu={rab.menu} aktif={tandaiKritis} onAktif={setTandaiKritis} />

      {rab.item.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label={bisaEdit ? 'Cara mengisi' : 'Tampilan jadwal'} className="flex gap-2">
            {(bisaEdit ? [['batang', 'Per tahap'], ['klik', 'Klik minggu'], ['angka', 'Edit angka']] as const : [['batang', 'Per tahap'], ['klik', 'Per item']] as const).map(([k, t]) => (
              <label key={k} className={`seg-btn cursor-pointer${mode === k || (!bisaEdit && k === 'klik' && mode === 'angka') ? ' is-active' : ''}`}>
                <input type="radio" name="mode-jadwal" className="sr-only" checked={mode === k || (!bisaEdit && k === 'klik' && mode === 'angka')} onChange={() => setMode(k)} />{t}
              </label>
            ))}
          </div>
          <span className="grow" />
          {bisaEdit && (
            <>
              <button type="button" className="btn btn-sm" title="Ctrl+Z" disabled={!lampau.length} onClick={urungkan}><Undo2 aria-hidden="true" size={15} strokeWidth={1.75} /> Urungkan</button>
              <button type="button" className="btn btn-sm" title="Ctrl+Y" disabled={!depan.length} onClick={ulangi}><Redo2 aria-hidden="true" size={15} strokeWidth={1.75} /> Ulangi</button>
            </>
          )}
          {bisaUbah && !pratinjau && <button type="button" className="btn btn-sm" onClick={() => setPratinjau(usulan())}>Usulan otomatis</button>}
        </div>
      )}
      <p className="form-ket">
        {bisaEdit && mode === 'batang'
          ? 'Digunakan untuk: mengatur minggu kerja per tahap. Tarik batang untuk menggeser semua item di dalamnya, tarik ujungnya untuk mengubah lama kerja, dan buka tahap untuk mengatur item satu per satu.'
          : modeGrid === 'baca'
          ? 'Digunakan untuk: melihat minggu kerja tiap item dan rencana kumulatif yang menjadi acuan progres.'
          : mode === 'klik'
            ? 'Digunakan untuk: menentukan minggu kerja tiap item. Klik sel untuk menyalakan atau mematikan minggu, lalu pilih pola porsinya: rata, naik, atau menurun. Angka di sel = bobot item di minggu itu (persen dari total proyek).'
            : 'Digunakan untuk: mengatur porsi tiap minggu. Angka di sel sama dengan mode Klik minggu: bobot item di minggu itu (persen dari total proyek); jumlah tiap baris harus sama dengan bobot item. Isi 0 untuk mematikan minggu.'}
      </p>

      {mode === 'batang' ? (
        <BatangJadwal item={r.item} menu={rab.menu} kelompok={kelompok} jadwal={tampil} nMinggu={nMinggu} baca={!bisaEdit} longgar={tandaiKritis ? jalur.longgar : undefined}
          onSeret={(js) => setSeret(js && gabungJadwal(revisi ?? kerja, js))} onUbah={(js) => catat(gabungJadwal(revisi ?? kerja, js))} />
      ) : <GridJadwal item={r.item} menu={rab.menu} jadwal={tampil} nMinggu={nMinggu} mode={modeGrid} longgar={tandaiKritis ? jalur.longgar : undefined} onUbah={ganti} onHapus={hapus} />}

      {bisaUbah && !pratinjau && (
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {otomatis.status === 'galat' && <p className="field-error mr-auto">{otomatis.pesan}</p>}
          {alasanSahkan && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{alasanSahkan}</p>}
          <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void sahkan()}>Kunci kurva S</button>
        </div>
      )}

      {!draf && pengawas && !revisi && (
        <div className="flex justify-end">
          <button type="button" className="btn" onClick={() => { aturRevisi(server); setMode('batang') }}>Ajukan revisi jadwal</button>
        </div>
      )}
      {revisi && (
        <section className="grup-form space-y-2" aria-label="Usulan revisi jadwal">
          <h2 className="font-semibold">Usulan revisi jadwal</h2>
          <p className="form-ket">Digunakan untuk: mengusulkan perubahan jadwal setelah kurva S dikunci. Ubah sel di tabel, tulis alasannya, lalu kirim ke Team Leader untuk disetujui.</p>
          <div>
            <label className="label" htmlFor="rv-alasan">Alasan revisi</label>
            <textarea id="rv-alasan" className="input" rows={2} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn" onClick={async () => { if (await tanya('Buang usulan revisi ini?')) { aturRevisi(null); setAlasan('') } }}>Batal</button>
            <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void kirimRevisi()}>Kirim ke Team Leader</button>
          </div>
        </section>
      )}
    </section>
  )
}

/** Dasar hitungan usulan, supaya perencana bisa menilai apakah jumlah tenaganya masuk akal. */
function DasarUsulan({ u, nMinggu }: { u: HasilUsulan; nMinggu: number }) {
  const puncak = Math.max(...u.orangPerMinggu)
  return (
    <div className="space-y-1 text-sm">
      <p>Usulan otomatis dihitung dari kebutuhan tenaga (koefisien upah × volume) dan urutan kerja tiap bangunan, termasuk jeda beton mengeras dan plesteran kering.</p>
      {u.orangHari > 0 && (
        <p>Kebutuhan sekitar {Math.ceil(u.orangHari).toLocaleString('id-ID')} orang-hari, paling ramai di minggu ke-{u.orangPerMinggu.indexOf(puncak) + 1} dengan rata-rata {Math.ceil(puncak).toLocaleString('id-ID')} orang per hari.</p>
      )}
      {u.ditaksir > 0 && <p>{u.ditaksir} item tidak punya koefisien upah, jadi tenaganya ditaksir dari harga.</p>}
      {u.mingguWajar !== null && (
        <p style={{ color: 'var(--warning)' }}>Durasi {nMinggu} minggu terlalu rapat untuk pekerjaan ini. Urutan kerja yang wajar butuh sekitar {u.mingguWajar} minggu, jadi jeda pengeringan dipersingkat dan jumlah tenaga dinaikkan.</p>
      )}
    </div>
  )
}

const teksMinggu = (j: JadwalBaru | null) => (j ? [...j.minggu].sort((a, b) => a - b).map((m) => `M${m}`).join(', ') + (j.porsi ? ' (porsi diatur)' : '') : 'tanpa jadwal')

function KartuRevisi({ v, pengaju, proses, ubah, onSetujui, onTolak, onTarik }: {
  v: JadwalRevisi; pengaju: string; proses: boolean
  ubah: { rab_item_id: string; uraian: string; lama: JadwalBaru | null; baru: JadwalBaru | null }[]
  /** Team Leader memutus; pengaju hanya bisa menarik usulannya. */
  onSetujui?: () => void; onTolak?: () => void; onTarik?: () => void
}) {
  return (
    <section className="grup-form space-y-2" aria-label={`Revisi jadwal #${v.nomor}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold mr-auto">Revisi jadwal #{v.nomor}</h2>
        <span className="badge warn">Menunggu keputusan</span>
      </div>
      <p className="text-sm">Alasan: {v.alasan}</p>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Diajukan {pengaju} · {formatTanggal(v.dibuat_pada.slice(0, 10))} · {ubah.length} item berubah</p>
      {ubah.length ? (
        <ul className="text-sm space-y-0.5" aria-label="Perubahan jadwal">
          {ubah.map((u) => <li key={u.rab_item_id}>{u.uraian}: {teksMinggu(u.lama)} → {teksMinggu(u.baru)}</li>)}
        </ul>
      ) : <p className="text-sm">Isi revisi sama dengan jadwal sekarang.</p>}
      <div className="flex gap-2 justify-end">
        {onTarik && <button type="button" className="btn" disabled={proses} onClick={onTarik}>Tarik usulan</button>}
        {onTolak && <button type="button" className="btn" disabled={proses} onClick={onTolak}>Tolak</button>}
        {onSetujui && <button type="button" className="btn btn-primary" disabled={proses} onClick={onSetujui}>Setujui</button>}
      </div>
    </section>
  )
}
