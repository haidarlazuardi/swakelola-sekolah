// Backup volume lapangan (Pengawas) ala RumpakaSupervisor: daftar item per bangunan di kiri, lembar ukuran item yang dibuka
// di kanan. Hasil ukur jadi usulan volume CCO; item yang belum diukur memakai volume kontrak.
// Backup volume rencana (Perencana) ada di HalamanBackupRencana (kolom perhitungan berupa rumus).
import { useMemo, useState } from 'react'
import { arahkan } from '../../layout/arahkan'
import { tanya } from '../../layout/Tanya'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { satuanTampil } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { GalatMuat } from '../../layout/GalatMuat'
import { usePanduan } from '../../layout/panduan'
import { useLayarHp } from '../../layout/useLayarHp'
import { useSesi } from '../../auth/useSesi'
import { useRab } from '../ahsp-rab/api-rab'
import { daftarBangunan, isiBangunan, keLembar, susunTampilan } from '../ahsp-rab/lembar-core'
import { SEMUA, TabBangunan } from '../ahsp-rab/TabBangunan'
import { hitungRab } from '../ahsp-rab/ahsp-core'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { KartuNilai } from './KartuNilai'
import { usePengawasan } from '../pengawasan/api-pengawasan'
import { itemPelaksanaan, volumeItem, volumeKontrak } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { segmenPerItem, simpanBackup, useBackup } from './api-backup'
import { useCco } from './api-cco'
import { deviasiBackup, LABEL_STATUS_UKUR, ringkasCcoTabel, segmenDariRab, statusUkur, volumeBackup, type StatusUkur } from './backup-core'
import { FotoBukti } from './FotoBukti'
import { desimal, keDraf, keSegmen, LembarUkur, segmenBerisi, segmenSalah, type DrafSegmen } from './LembarUkur'

const KELAS_STATUS: Record<StatusUkur, string> = { sesuai: 'ok', beda: 'warn', belum: '' }
const sidik = (s: DrafSegmen[]) => JSON.stringify(s.filter(segmenBerisi).map(keSegmen))

export function HalamanBackup() {
  const proyekId = useParams().id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qC = useCco(proyekId)
  const qB = useBackup(proyekId)
  const harian = usePengawasan(proyekId).data?.harian
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'isi_harian') || tl
  const [draf, setDraf] = useState<Record<string, DrafSegmen[]>>({})
  const [cari, setCari] = useState('')
  const [sp, setSp] = useSearchParams()
  const [proses, setProses] = useState(false)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const hp = useLayarHp()
  const panduan = usePanduan()

  const server = useMemo(() => segmenPerItem(qB.data ?? [], 'realisasi'), [qB.data])
  const rencana = useMemo(() => segmenPerItem(qB.data ?? [], 'rencana'), [qB.data])
  const kontrak = useMemo(() => (qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : new Map<string, number>()), [qC.data])
  const tanggalLaporan = useMemo(() => new Set((harian ?? []).map((h) => h.tanggal)), [harian])
  const segmenServer = (id: string) => (server.get(id) ?? []).map(keDraf)
  const kotor = Object.keys(draf).filter((k) => sidik(draf[k]) !== sidik(segmenServer(k)))
  usePenjagaKeluar(kotor.length > 0, { simpan: () => simpan() })

  if (qP.isLoading || qR.isLoading || qB.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat backup volume" />
  if (!qP.data || !qR.data) return <GalatMuat teks="Backup volume tidak bisa dimuat." />

  // Pekerjaan baru dari CCO juga diukur di lapangan
  const items = itemPelaksanaan(qR.data, kontrak)
  const segmenItem = (id: string) => draf[id] ?? segmenServer(id)
  const itemPer = new Map(items.map((i) => [i.id, i]))
  const ukur = (i: { id: string }) => {
    const vk = volumeItem(itemPer.get(i.id)!, kontrak)
    const segs = segmenItem(i.id).filter(segmenBerisi).map(keSegmen)
    return { vk, hasil: volumeBackup(vk, segs), status: statusUkur(vk, segs) }
  }
  const lembar = keLembar({ ...qR.data, item: items })
  const bangunan = daftarBangunan(lembar)
  const diminta = items.find((i) => i.id === sp.get('item'))
  const semua = sp.get('tab') === SEMUA && bangunan.length > 0
  const dibuka = bangunan.find((b) => b.id === (diminta?.menu_id ?? sp.get('tab'))) ?? bangunan[0]
  const urut = bangunan.flatMap((b) => isiBangunan(lembar, b.id).filter((x) => x.jenis === 'item').map((x) => x.id))
  const diTab = (semua ? bangunan : dibuka ? [dibuka] : []).flatMap((x) => susunTampilan(isiBangunan(lembar, x.id), new Map()).flatMap(({ baris: b }) => (b.jenis === 'item' ? [{ ...b, bangunan: x.nama }] : [])))
  const harga = new Map(hitungRab(keBarisRab(items, qR.data.komponen)).baris.map((h) => [h.id, Number(h.hargaSatuan ?? 0n)]))
  const nilai = ringkasCcoTabel(items.map((i) => { const u = ukur(i); return { baru: false, kontrak: u.vk, cco: u.hasil.volume, harga: harga.get(i.id) ?? 0 } }))
  const kata = cari.trim().toLowerCase()
  const tampil = diTab.filter((b) => b.uraian.toLowerCase().includes(kata))
  // Laptop selalu membuka satu item; HP menampilkan daftarnya dulu
  const aktif = diminta ?? (hp ? undefined : items.find((i) => i.id === diTab[0]?.id))
  const berikut = aktif && urut[urut.indexOf(aktif.id) + 1]
  const belum = new Map<string, number>()
  for (const i of items) if (ukur(i).status === 'belum') belum.set(i.menu_id, (belum.get(i.menu_id) ?? 0) + 1)
  const buka = (id: string) => setSp({ item: id, ...(semua ? { tab: SEMUA } : {}) }, { replace: true })
  const keTab = (id: string | null) => { setCari(''); setSp(id ? { tab: id } : {}, { replace: true }) }

  async function simpan(): Promise<boolean> {
    const salah = kotor.find((k) => draf[k].some(segmenSalah))
    if (salah) {
      buka(salah)
      setPesan(null)
      arahkan(`Ukuran "${items.find((i) => i.id === salah)?.uraian ?? ''}" belum benar. Perbaiki isian ini dulu.`, '.panel-isi [aria-invalid="true"]')
      return false
    }
    if (!kotor.length) {
      setPesan(null)
      arahkan(items.length ? 'Belum ada ukuran yang diubah. Isi ukurannya di sini dulu.' : 'Belum ada pekerjaan yang bisa diukur. RAB diisi perencana dulu.', aktif ? '.panel-isi [data-sel]' : '.daftar-ukur button')
      return false
    }
    setProses(true); setPesan(null)
    // Hanya draf yang benar-benar terkirim (objek yang sama) yang dibuang; isian baru selama menyimpan tetap.
    const kirim = new Map(kotor.map((k) => [k, draf[k]]))
    const buang = (keys: string[]) => setDraf((cur) => Object.fromEntries(Object.entries(cur).filter(([k, v]) => !(keys.includes(k) && kirim.get(k) === v))))
    let ok = 0
    try {
      for (const itemId of kotor) {
        await simpanBackup(proyekId, itemId, 'realisasi', kirim.get(itemId)!.filter(segmenBerisi).map(keSegmen))
        ok++
      }
      await qc.invalidateQueries({ queryKey: ['backup', proyekId] })
      buang(kotor)
      setPesan({ ok: true, teks: `${ok} item tersimpan.` })
      panduan('backup-realisasi', proyekId)
      return true
    } catch (e) {
      await qc.invalidateQueries({ queryKey: ['backup', proyekId] })
      buang(kotor.slice(0, ok))
      setPesan({ ok: false, teks: e instanceof Error ? e.message : 'Gagal menyimpan' })
      return false
    } finally { setProses(false) }
  }

  const daftar = (
    <div className="space-y-2">
      <label className="sr-only" htmlFor="bk-cari">Cari item</label>
      <input id="bk-cari" type="search" className="input" placeholder="Cari item" value={cari} onChange={(e) => setCari(e.target.value)} />
      {tampil.length ? (
        <ul className="daftar-ukur" aria-label="Item pekerjaan">
          {tampil.map((b) => {
            const { vk, hasil, status } = ukur(b)
            return (
              <li key={b.id}>
                <button type="button" className={`baris-ukur${aktif?.id === b.id ? ' is-active' : ''}`} aria-current={aktif?.id === b.id || undefined} onClick={() => buka(b.id)}>
                  <span className="grow min-w-0">
                    <span className="block font-semibold">{b.uraian}</span>
                    {semua && <span className="sel-ket block">{b.bangunan}</span>}
                    <span className="sel-ket num block text-left">{hasil.dariSegmen ? desimal(hasil.volume) : '0'} dari {desimal(vk)} {satuanTampil(b.satuan)}</span>
                  </span>
                  <span className={`badge ${KELAS_STATUS[status]}`}>{LABEL_STATUS_UKUR[status]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{diTab.length ? 'Tidak ada item yang cocok.' : 'Belum ada pekerjaan di bangunan ini.'}</p>}
    </div>
  )
  const lembarUkur = aktif && (() => {
    const { vk, hasil } = ukur(aktif)
    const segs = segmenItem(aktif.id)
    const sat = satuanTampil(aktif.satuan)
    const dev = deviasiBackup(vk, hasil.volume)
    return (
      <div className="space-y-4 min-w-0">
        {hp && <button type="button" className="btn btn-ghost" onClick={() => keTab(semua ? SEMUA : aktif.menu_id)}><ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Semua item</button>}
        <div className="flex flex-wrap items-start gap-2">
          <div className="mr-auto min-w-0">
            <h2 className="font-semibold">{aktif.uraian}</h2>
            <p className="sel-ket">{bangunan.find((b) => b.id === aktif.menu_id)?.nama} · volume kontrak <span className="num">{desimal(vk)}</span> {sat}</p>
          </div>
          {boleh && (
            <button type="button" className="btn btn-sm" disabled={proses} onClick={async () => {
              if (segs.some(segmenBerisi) && !await tanya('Ganti ukuran yang sudah diisi dengan ukuran dari RAB?')) return
              setDraf({ ...draf, [aktif.id]: segmenDariRab(rencana.get(aktif.id) ?? [], vk).map(keDraf) })
            }}>Salin ukuran dari RAB</button>
          )}
        </div>
        <LembarUkur key={aktif.id} item={aktif} segmen={segs} boleh={boleh} proses={proses} hp={hp} onUbah={(s) => setDraf({ ...draf, [aktif.id]: s })} />
        {boleh && !hp && <p className="form-ket">Baris kosong di bawah selalu tersedia, sama seperti di Excel. Kolom yang tidak dipakai dibiarkan kosong.</p>}
        <dl className="grid grid-cols-3 gap-2">
          <div className="kotak-ukur"><dt>Kontrak</dt><dd className="num" data-testid="vol-kontrak">{desimal(vk)} {sat}</dd></div>
          <div className="kotak-ukur"><dt>Hasil ukur</dt><dd className="num" data-testid="vol-realisasi">{hasil.dariSegmen ? `${desimal(hasil.volume)} ${sat}` : 'Belum diukur'}</dd></div>
          <div className="kotak-ukur"><dt>Deviasi</dt><dd className="num" data-testid="deviasi">{!hasil.dariSegmen ? '–' : dev === 0 ? '0' : `${dev > 0 ? '+' : '−'}${desimal(Math.abs(dev))} ${sat}`}</dd></div>
        </dl>
        <FotoBukti key={`foto-${aktif.id}`} proyekId={proyekId} item={aktif} pengunggah={boleh ? pengguna?.id : undefined} tanggalLaporan={tanggalLaporan} cap={{ sekolah: qP.data!.proyek.nama_sekolah, pengawas: pengguna?.nama ?? '' }} />
      </div>
    )
  })()

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Backup volume</h1>
        <Link to={`/proyek/${proyekId}/cco`} className="btn btn-sm">Ke CCO</Link>
      </div>
      <p className="form-ket">Digunakan untuk: mencatat ukuran lapangan per segmen sebagai dasar volume CCO. Item yang belum diukur memakai volume kontrak.</p>
      <KartuNilai kunci="nilai-backup" judul="Nilai backup volume" label={['Nilai kontrak', 'Nilai hasil ukur']} nilai={nilai} />
      <div className="card panel">
        <TabBangunan adaSemua lembar={lembar} aktif={semua ? SEMUA : dibuka?.id ?? null} kurang={belum} ketKurang="item belum diukur" onPilih={keTab} />
        <div className="panel-isi">
          {hp ? lembarUkur ?? daftar : <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">{daftar}{lembarUkur}</div>}
        </div>
      </div>
      {(boleh || pesan) && (
        <div className="bar-simpan is-susun">
          <p className="text-sm mr-auto min-w-0 truncate"><strong>{aktif ? aktif.uraian : semua ? 'Semua bangunan' : dibuka?.nama}</strong>{kotor.length > 0 && <span className="num"> · {kotor.length} item belum disimpan</span>}</p>
          {pesan && <p className={pesan.ok ? 'badge ok' : 'field-error w-full'} role={pesan.ok ? 'status' : 'alert'}>{pesan.teks}</p>}
          {berikut && <button type="button" className="btn" onClick={() => { setCari(''); buka(berikut) }}>Item berikutnya</button>}
          {boleh && <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan backup'}</button>}
        </div>
      )}
    </section>
  )
}
