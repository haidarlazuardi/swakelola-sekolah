import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { usePengawasan } from '../pengawasan/api-pengawasan'
import { PilihDariGaleri, teksFoto, UbinFoto } from '../pengawasan/PilihDariGaleri'
import { aksiAda } from '../../layout/MenuAksi'
import { arahkan, lengkapDulu } from '../../layout/arahkan'
import { tanya } from '../../layout/Tanya'
import { PilihBaris } from '../../layout/PilihBaris'
import { ringkasHasil, satuPerSatu } from '../../layout/pilih-baris-core'
import { useState } from 'react'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { GalatMuat } from '../../layout/GalatMuat'
import { useLayarHp } from '../../layout/useLayarHp'
import { InputRupiah } from '../../layout/InputRupiah'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { angkaRupiah, satuanTampil, formatRupiah, formatTanggal, parseRupiah } from '../../lib/format'
import { hitungRab } from '../ahsp-rab/ahsp-core'
import { useRab } from '../ahsp-rab/api-rab'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { daftarBangunan, isiBangunan, keLembar, susunTampilan, type Lembar } from '../ahsp-rab/lembar-core'
import { SEMUA, TabBangunan } from '../ahsp-rab/TabBangunan'
import { hurufMenu } from '../ahsp-rab/rab-tabel-core'
import { KartuNilai } from './KartuNilai'
import { Dialog } from '../../layout/Dialog'
import { PilihSatuan } from '../ahsp-rab/PilihSatuan'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hariIniIso, itemPelaksanaan, ringkasProgres, volumeItem, volumeKontrak } from '../pengawasan/ringkas'
import { DialogPeriksaCco } from './DialogPeriksaCco'
import { hapusCco, simpanCco, useCco, type Cco, type CcoItem, type CcoSimpan } from './api-cco'
import { cekPagu, nilaiCco, nomorCco } from './cco-core'
import { segmenPerItem, useBackup } from './api-backup'
import { LABEL_STATUS_CCO, ringkasCcoTabel, statusCco, volumeBackup, type StatusCco } from './backup-core'
import { Plus, Trash2 } from 'lucide-react'
import { bacaAngka } from '../../lib/angka-ketik'

let k = 0

export function HalamanCco() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qC = useCco(proyekId)
  const qB = useBackup(proyekId)
  const qF = useFoto(proyekId)
  const harian = usePengawasan(proyekId).data?.harian
  /** Id CCO atau 'baru' yang dibuka; null = daftar saja; undefined = belum dipilih, ditentukan sendiri. */
  const [buka, setBuka] = useState<string | null | undefined>(undefined)
  const [periksa, setPeriksa] = useState<string | null>(null)
  const [versi, setVersi] = useState(0)
  const [tab, setTab] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'isi_harian') || tl

  if (qP.isLoading || qR.isLoading || qC.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat CCO" />
  if (!qP.data || !qR.data || !qC.data) return <GalatMuat teks="CCO tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const ring = ringkasProgres(qR.data, { harian: [], kegiatan: [], jadwal: [] }, proyek, hariIniIso())
  const segarkan = () => Promise.all([qc.invalidateQueries({ queryKey: ['cco', proyekId] }), qc.invalidateQueries({ queryKey: ['foto', proyekId] }), qc.invalidateQueries({ queryKey: ['keputusan'] })])
  /** true bila berhasil; form hanya ditutup saat berhasil supaya isian tidak hilang. */
  const jalankan = async (f: () => Promise<unknown>) => {
    setGalat(null)
    try { await f(); await segarkan(); return true } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal'); return false }
  }
  const kontrak = volumeKontrak(qC.data.cco, qC.data.item)
  // Pekerjaan baru dari CCO sebelumnya bisa diubah lagi lewat CCO berikutnya
  const itemKontrak = itemPelaksanaan(qR.data, kontrak)
  const hargaItem = new Map(hitungRab(keBarisRab(itemKontrak, qR.data.komponen)).baris.map((h) => [h.id, Number(h.hargaSatuan ?? 0n)]))
  const backup = segmenPerItem(qB.data ?? [], 'realisasi')
  const aktif = qC.data.cco.some((c) => c.status === 'disetujui')
  // Nilai kontrak berjalan = RAB + selisih semua CCO yang sudah disetujui (selain yang sedang diubah)
  const bersihDisetujui = (kecuali?: string) => qC.data!.cco.filter((c) => c.status === 'disetujui' && c.id !== kecuali)
    .reduce((s, c) => s + nilaiCco(qC.data!.item.filter((x) => x.cco_id === c.id)).bersih, 0)

  // Pengawas langsung bekerja di tabelnya: lanjutkan draf terakhir, atau mulai CCO baru bila tidak ada yang menunggu
  const menunggu = qC.data.cco.filter((c) => c.status !== 'disetujui')
  const bawaan = !boleh ? null : (jabatan.includes('pengawas') ? menunggu.filter((c) => c.status === 'draf').pop()?.id : null) ?? (!menunggu.length && (!qC.data.cco.length || jabatan?.includes('pengawas')) ? 'baru' : null)
  const kunciBuka = buka === undefined ? bawaan : buka
  const ubah = !boleh ? null : kunciBuka === 'baru' ? 'baru' as const : menunggu.find((c) => c.id === kunciBuka) ?? null
  const lain = qC.data.cco.filter((c) => ubah === null || ubah === 'baru' || c.id !== ubah.id)
  const ccoPer = new Map(qC.data.cco.map((c) => [c.id, c]))
  const nilaiPer = (id: string) => nilaiCco(qC.data!.item.filter((x) => x.cco_id === id))
  /** Draf dan usulan masih bisa diubah; yang disetujui terkunci. */
  const terbuka = (c: Cco) => c.status !== 'disetujui'
  const bisaHapus = (c: Cco) => terbuka(c) && boleh
  const fotoPer = (id: string) => (qF.data ?? []).filter((f) => f.pakai?.some((k) => k.cco_id === id)).map((f) => f.id)
  const hapus = async (c: Cco) => { if (await tanya(c.status === 'draf' ? 'Hapus draf CCO ini?' : 'Hapus usulan CCO ini?')) void jalankan(() => hapusCco(c.id)) }
  const hapusBanyak = async (ids: string[]) => {
    const bisa = ids.filter((id) => bisaHapus(ccoPer.get(id)!))
    const lewat = ids.length - bisa.length
    if (!await tanya(`Hapus ${bisa.length} CCO?${lewat ? ` ${lewat} CCO yang sudah disetujui dilewati.` : ''}`)) return
    const h = await satuPerSatu(bisa, hapusCco)
    await segarkan()
    setGalat(h.gagal.length ? ringkasHasil(h, 'CCO') : null)
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">CCO / adendum</h1>
        {boleh && !ubah && <button type="button" className="btn btn-primary" onClick={() => setBuka('baru')}>CCO baru</button>}
      </div>
      <p className="form-ket">Digunakan untuk: mengubah volume yang berbeda dari kontrak. Kontrak baru berubah setelah disetujui Team Leader.</p>
      {aktif && <p><span className="badge ok">Volume &amp; bobot CCO aktif</span></p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {ubah && (
        <FormCco key={`${ubah === 'baru' ? 'baru' : ubah.id}-${versi}`} proyekId={proyekId} fotoAwal={ubah === 'baru' ? [] : fotoPer(ubah.id)} fotoSiap={!!qF.data}
          tanggalLaporan={new Set((harian ?? []).map((h) => h.tanggal))} awal={ubah === 'baru' ? null : ubah} nomorBaru={nomorCco(qC.data.cco)}
          item={ubah === 'baru' ? [] : qC.data.item.filter((x) => x.cco_id === ubah.id)} lembar={keLembar(qR.data)} tab={tab} onTab={setTab} pesan={pesan}
          rab={[...itemKontrak].sort((a, b) => a.urutan - b.urutan).map((i) => {
            const vk = volumeItem(i, kontrak)
            const segs = backup.get(i.id) ?? []
            return { id: i.id, menu_id: i.menu_id, uraian: i.uraian, satuan: i.satuan, volume: vk, asli: Number(i.volume), harga: hargaItem.get(i.id) ?? 0, backup: segs.length ? volumeBackup(vk, segs).volume : null }
          })}
          totalRab={Number(ring.total) + bersihDisetujui(ubah === 'baru' ? undefined : ubah.id)} nilaiBantuan={proyek.nilai_bantuan}
          onTutup={lain.length || ubah !== 'baru' ? () => { setPesan(null); setBuka(null) } : undefined}
          onSimpan={async (c, it) => {
            let id: string | null = null
            setPesan(null)
            if (!await jalankan(async () => { id = await simpanCco(c, it) })) return null
            // Draf tetap terbuka supaya bisa dilanjutkan; yang diajukan kembali ke daftar
            setBuka(c.status === 'draf' ? id : null)
            setPesan(c.status === 'draf' ? 'Draf tersimpan.' : null)
            setVersi((v) => v + 1)
            return id
          }} />
      )}
      {qC.data.cco.length === 0 && !ubah && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada CCO.</p>}
      {lain.length > 0 && (
      <PilihBaris urut={lain.map((c) => c.id)} sebutan="CCO" label={(id) => `${ccoPer.get(id)!.nomor || 'CCO'} ${formatTanggal(ccoPer.get(id)!.tanggal)}`}
        aksi={(id) => {
          const c = ccoPer.get(id)!
          const usulan = c.status === 'usulan'
          return aksiAda(!ubah && terbuka(c) && boleh && { label: c.status === 'draf' ? 'Lanjutkan' : 'Ubah', jalankan: () => setBuka(c.id) }, { label: 'Cetak', jalankan: () => navigate(`/proyek/${proyekId}/cetak/cco/${id}`) },
            usulan && tl && { label: 'Periksa', jalankan: () => setPeriksa(c.id) }, bisaHapus(c) && { label: 'Hapus', bahaya: true, jalankan: () => hapus(c) })
        }}
        aksiBanyak={(ids) => aksiAda(boleh && { label: 'Hapus', bahaya: true, mati: !ids.some((id) => bisaHapus(ccoPer.get(id)!)) && 'CCO yang disetujui tidak bisa dihapus', jalankan: () => void hapusBanyak(ids) })}
        salin={{ kepala: ['Status', 'Nomor', 'Tanggal', 'Alasan', 'Tambah (Rp)', 'Kurang (Rp)'], baris: (id) => { const c = ccoPer.get(id)!; const n = nilaiPer(id); return [LABEL_DOK[c.status], c.nomor, formatTanggal(c.tanggal), c.alasan, n.tambah, n.kurang] } }}>
      {(t) => (<>
      <div className="flex justify-end">{t.tombol(true)}</div>
      {lain.map((c) => {
        const n = nilaiPer(c.id)
        const nFoto = fotoPer(c.id).length
        return (
          <div key={c.id} {...t.baris(c.id, 'list-row flex flex-wrap items-center gap-2')}>
            {t.centangan(c.id)}
            <span className={`badge ${c.status === 'disetujui' ? 'ok' : c.status === 'usulan' ? 'warn' : ''}`}>{LABEL_DOK[c.status]}</span>
            <span className="mr-auto">{c.nomor || 'CCO'} · {formatTanggal(c.tanggal)} · {c.alasan || 'Alasan belum diisi'}{nFoto > 0 && <> · <span className="num">{nFoto}</span> foto</>}{c.catatan && <span className="form-ket block">Dikembalikan: {c.catatan}</span>}</span>
            <span className="num text-sm">+{formatRupiah(n.tambah)} / −{formatRupiah(n.kurang)}</span>
            <Link to={`/proyek/${proyekId}/cetak/cco/${c.id}`} className="btn btn-sm btn-ghost">Cetak</Link>
            {!ubah && terbuka(c) && boleh && <button type="button" className="btn btn-sm" onClick={() => setBuka(c.id)}>{c.status === 'draf' ? 'Lanjutkan' : 'Ubah'}</button>}
            {c.status === 'usulan' && tl && <button type="button" className="btn btn-sm" onClick={() => setPeriksa(c.id)}>Periksa</button>}
            {bisaHapus(c) && <button type="button" className="btn btn-sm btn-ghost btn-danger" onClick={() => hapus(c)}>Hapus</button>}
          </div>
        )
      })}
      </>)}
      </PilihBaris>
      )}
      {periksa && <DialogPeriksaCco proyekId={proyekId} ccoId={periksa} onTutup={() => setPeriksa(null)} />}
    </section>
  )
}

const LABEL_DOK: Record<Cco['status'], string> = { draf: 'Draf', usulan: 'Usulan', disetujui: 'Disetujui' }
type BarisBaru = { kunci: number; uraian: string; satuan: string; volume: string; harga: string; menuId: string }
interface ItemTabel { id: string; menu_id: string; uraian: string; satuan: string; volume: number; asli: number; harga: number; backup: number | null }
const teksVol = (n: number) => String(Math.round(n * 1e4) / 1e4).replace('.', ',')
/** NaN bila kosong/tidak terbaca (dibedakan lewat salahVol). */
const keVol = (t: string) => bacaAngka(t).nilai ?? NaN
const salahVol = (t: string) => !Number.isFinite(keVol(t)) || keVol(t) < 0
const KELAS_STATUS: Record<StatusCco, string> = { tetap: '', tambah: 'ok', kurang: 'warn', dihapus: 'bad', baru: 'ok' }

/** Form CCO: langsung tabel semua item seperti RAB, yang diketik hanya volume yang berubah. Nomor dan tanggal terisi
 * sendiri; alasan baru ditanya saat diajukan. */
function FormCco({ proyekId, fotoAwal, fotoSiap, tanggalLaporan, awal, nomorBaru, item, lembar, tab, onTab, rab, totalRab, nilaiBantuan, pesan, onTutup, onSimpan }: {
  proyekId: string
  fotoAwal: string[]
  /** Galeri sudah terbaca, jadi foto bisa dipilih. */
  fotoSiap: boolean
  tanggalLaporan: ReadonlySet<string>
  awal: Cco | null
  nomorBaru: string
  item: CcoItem[]
  lembar: Lembar
  tab: string | null
  onTab: (id: string | null) => void
  rab: ItemTabel[]
  totalRab: number
  nilaiBantuan: number
  pesan: string | null
  /** Kosong = tidak ada daftar CCO untuk kembali. */
  onTutup?: () => void
  onSimpan: (c: CcoSimpan, item: Omit<CcoItem, 'id' | 'cco_id' | 'proyek_id'>[]) => Promise<string | null>
}) {
  const [nomor, setNomor] = useState(awal?.nomor ?? nomorBaru)
  const [tanggal, setTanggal] = useState(awal?.tanggal ?? hariIniIso())
  const [alasan, setAlasan] = useState(awal?.alasan ?? '')
  const [vol, setVol] = useState<Record<string, string>>(() => Object.fromEntries(rab.map((r) => {
    const ada = item.find((x) => x.rab_item_id === r.id)
    return [r.id, teksVol(ada ? ada.volume_menjadi : r.volume)]
  })))
  const [baru, setBaru] = useState<BarisBaru[]>(() => item.filter((x) => !x.rab_item_id).map((x) => ({
    kunci: ++k, uraian: x.uraian, satuan: x.satuan, volume: teksVol(x.volume_menjadi), harga: String(x.harga_satuan), menuId: x.menu_id ?? '' })))
  const [berubahSaja, setBerubahSaja] = useState(false)
  /** Item yang sudah diketik tetap tampil walau angkanya sempat sama dengan kontrak. */
  const [disentuh, setDisentuh] = useState<ReadonlySet<string>>(new Set())
  const [proses, setProses] = useState(false)
  const [ajukan, setAjukan] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const hp = useLayarHp()
  const [galat, setGalat] = useState<string | null>(null)
  // null = belum diubah di form ini, mengikuti yang tersimpan
  const [fotoUbah, setFoto] = useState<string[] | null>(null)
  const foto = fotoUbah ?? fotoAwal
  const isian = JSON.stringify([nomor, tanggal, alasan, fotoUbah, vol, baru.map(({ kunci: _, ...b }) => b)])
  const [isianAwal] = useState(isian)
  const kotor = isian !== isianAwal
  // Usulan yang sudah diajukan tetap usulan; selain itu disimpan sebagai draf
  usePenjagaKeluar(kotor, { simpan: () => simpan(awal?.status === 'usulan' ? 'usulan' : 'draf') })

  const bangunan = daftarBangunan(lembar)
  const semua = tab === SEMUA && bangunan.length > 0
  const dibuka = bangunan.find((b) => b.id === tab) ?? bangunan[0]
  // Pekerjaan baru yang bangunannya sudah tidak ada ikut bangunan pertama
  const bangunanBaru = (b: BarisBaru) => (bangunan.some((x) => x.id === b.menuId) ? b.menuId : bangunan[0]?.id ?? '')

  const volCco = (r: ItemTabel) => { const v = keVol(vol[r.id] ?? ''); return Number.isFinite(v) && v >= 0 ? v : r.volume }
  const hargaBaru = (b: BarisBaru) => parseRupiah(b.harga) ?? Math.round(keVol(b.harga) || 0)
  const ring = ringkasCcoTabel([
    ...rab.map((r) => ({ baru: false, kontrak: r.volume, cco: volCco(r), harga: r.harga, asli: r.asli })),
    ...baru.map((b) => ({ baru: true, kontrak: 0, cco: keVol(b.volume) || 0, harga: hargaBaru(b) })),
  ])
  const pagu = cekPagu(totalRab, ring.bersih, nilaiBantuan)
  const setBarisBaru = (kunci: number, o: Partial<BarisBaru>) => setBaru(baru.map((b) => (b.kunci === kunci ? { ...b, ...o } : b)))
  const berubah = (r: ItemTabel) => salahVol(vol[r.id] ?? '') || Math.abs(volCco(r) - r.volume) > 1e-9
  const isiBaru = baru.filter((b) => b.uraian.trim() || b.satuan.trim() || b.volume.trim() || b.harga.trim())

  /** Isian pertama yang belum benar beserta letaknya; draf boleh belum lengkap. */
  function periksa(draf: boolean): [pesan: string, tujuan: string] | null {
    const salah = rab.find((r) => salahVol(vol[r.id] ?? ''))
    if (salah) { if (!semua) onTab(salah.menu_id); return [`Volume CCO "${salah.uraian}" belum benar`, `#cco-v-${salah.id}`] }
    const kurang = isiBaru.find((b) => !b.uraian.trim() || (draf ? b.volume.trim() && salahVol(b.volume) : !b.satuan.trim() || salahVol(b.volume)))
    if (kurang) {
      if (!semua) onTab(bangunanBaru(kurang))
      const isian = (nama: string) => `[aria-label="${nama} pekerjaan baru ${baru.indexOf(kurang) + 1}"]`
      if (!kurang.uraian.trim()) return ['Tulis uraian pekerjaan baru', isian('Uraian')]
      return !draf && !kurang.satuan.trim() ? [`Pilih satuan "${kurang.uraian.trim()}"`, isian('Satuan')] : [`Isi volume "${kurang.uraian.trim()}"`, isian('Volume')]
    }
    if (draf || rab.some(berubah) || isiBaru.length) return null
    setBerubahSaja(false)
    return ['Belum ada volume yang berubah. Ubah volume di sini dulu.', '[id^="cco-v-"]']
  }
  async function simpan(status: 'draf' | 'usulan'): Promise<boolean> {
    const salah = periksa(status === 'draf')
    setGalat(null)
    if (salah) { setAjukan(false); arahkan(...salah); return false }
    if (status === 'usulan' && !ajukan && (!tanggal || !alasan.trim())) setAjukan(true)
    if (!lengkapDulu([status === 'usulan' && !alasan.trim(), 'Tulis alasan perubahan', '#cco-alasan'], [!tanggal, 'Isi tanggal CCO', '#cco-tanggal'])) return false
    setProses(true)
    const id = await onSimpan({ id: awal?.id, proyek_id: proyekId, nomor: nomor.trim(), tanggal, alasan: alasan.trim(), status, ...(fotoUbah ? { foto: fotoUbah } : {}) }, [
      ...rab.filter((r) => Math.abs(volCco(r) - r.volume) > 1e-9).map((r) => ({ rab_item_id: r.id, uraian: r.uraian, satuan: r.satuan, volume_semula: r.volume, volume_menjadi: volCco(r), harga_satuan: r.harga })),
      ...isiBaru.map((b) => ({ rab_item_id: null, uraian: b.uraian.trim(), satuan: b.satuan.trim(), volume_semula: 0, volume_menjadi: keVol(b.volume) || 0, harga_satuan: hargaBaru(b), menu_id: bangunanBaru(b) || null })),
    ])
    setProses(false)
    setAjukan(false)
    return id !== null
  }
  const bukaAjukan = () => { const s = periksa(false); setGalat(null); if (s) arahkan(...s); else setAjukan(true) }

  // Susunan dan nomor sama dengan RAB; pekerjaan dari CCO sebelumnya menyusul di bawahnya
  const perId = new Map(rab.map((r) => [r.id, r]))
  type Baris = { id: string; no: string; judul: string; tingkat: number } | { id: string; no: string; r: ItemTabel }
  const barisBangunan = (id: string): Baris[] => {
    const barisRab = susunTampilan(isiBangunan(lembar, id), new Map()).slice(1)
    const diRab = new Set(barisRab.map((x) => x.baris.id))
    return [
    ...barisRab.flatMap(({ baris: b, nomor: no }): Baris[] => {
      if (b.jenis !== 'item') return [{ id: b.id, no, judul: b.nama, tingkat: b.jenis === 'judul' ? b.tingkat : 1 }]
      const r = perId.get(b.id)
      return r ? [{ id: b.id, no, r }] : []
    }),
    ...rab.filter((r) => r.menu_id === id && !diRab.has(r.id)).map((r): Baris => ({ id: r.id, no: '', r })),
    ]
  }
  // Di "Semua bangunan" tiap bangunan diawali barisnya sendiri (tingkat 0)
  const tampil = (semua ? bangunan.flatMap((b, i): Baris[] => [{ id: b.id, no: hurufMenu(i), judul: b.nama, tingkat: 0 }, ...barisBangunan(b.id)]) : dibuka ? barisBangunan(dibuka.id) : []).filter((x) => !berubahSaja || ('r' in x && (disentuh.has(x.id) || berubah(x.r))))
  const baruTampil = baru.map((b, i) => ({ b, i })).filter(({ b }) => semua || bangunanBaru(b) === dibuka?.id)
  const jumlahPer = new Map<string, number>()
  for (const id of [...rab.filter(berubah).map((r) => r.menu_id), ...isiBaru.map(bangunanBaru)]) jumlahPer.set(id, (jumlahPer.get(id) ?? 0) + 1)
  const jumlahBerubah = [...jumlahPer.values()].reduce((s, n) => s + n, 0)
  const bedaUkur = rab.filter((r) => r.backup !== null)
  const ambilBackup = () => {
    setVol({ ...vol, ...Object.fromEntries(bedaUkur.map((r) => [r.id, teksVol(r.backup!)])) })
    setInfo(bedaUkur.some((r) => Math.abs(r.backup! - r.volume) > 1e-9) ? null : 'Semua hasil ukur di Backup volume sama dengan kontrak.')
  }
  const hapusBaru = async (b: BarisBaru, i: number) => {
    if ((b.uraian.trim() || b.volume.trim() || b.harga.trim()) && !await tanya(`Hapus "${b.uraian.trim() || `pekerjaan baru ${i + 1}`}" dari usulan?`)) return
    setBaru(baru.filter((x) => x.kunci !== b.kunci))
  }
  const hitung = (r: ItemTabel) => {
    const v = volCco(r)
    return { st: statusCco({ baru: false, kontrak: r.volume, cco: v }), jk: Math.round(r.volume * r.harga), jc: Math.round(v * r.harga) }
  }
  const bobot = (jk: number) => (ring.nilaiKontrak ? `${((jk / ring.nilaiKontrak) * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%` : '–')
  const beda = (jk: number, jc: number) => (jc === jk ? '' : `${jc > jk ? '+' : '−'}${angkaRupiah(Math.abs(jc - jk))}`)
  const isianVol = (r: ItemTabel) => {
    const salah = salahVol(vol[r.id] ?? '')
    return (
      <>
        <input id={`cco-v-${r.id}`} aria-label={`Volume CCO ${r.uraian}`} className={`input ${hp ? 'num' : 'text-center'}`} inputMode="decimal" value={vol[r.id] ?? ''}
          aria-invalid={salah || undefined} aria-describedby={salah ? `cco-g-${r.id}` : undefined}
          onChange={(e) => { setVol({ ...vol, [r.id]: e.target.value }); if (!disentuh.has(r.id)) setDisentuh(new Set(disentuh).add(r.id)) }} />
        {salah && <p id={`cco-g-${r.id}`} className="field-error">Angka tidak terbaca</p>}
      </>
    )
  }
  const isianBaru = (b: BarisBaru, i: number) => ({
    uraian: <>
      <input aria-label={`Uraian pekerjaan baru ${i + 1}`} className="input" placeholder="Uraian pekerjaan" value={b.uraian} onChange={(e) => setBarisBaru(b.kunci, { uraian: e.target.value })} />
      {semua && <select aria-label={`Bangunan pekerjaan baru ${i + 1}`} className="input mt-1" value={bangunanBaru(b)} onChange={(e) => setBarisBaru(b.kunci, { menuId: e.target.value })}>{bangunan.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select>}
    </>,
    satuan: <PilihSatuan jenis="pekerjaan" aria-label={`Satuan pekerjaan baru ${i + 1}`} value={b.satuan} onChange={(v) => setBarisBaru(b.kunci, { satuan: v })} />,
    volume: <input aria-label={`Volume pekerjaan baru ${i + 1}`} className={`input ${hp ? 'num' : 'text-center'}`} inputMode="decimal" value={b.volume} onChange={(e) => setBarisBaru(b.kunci, { volume: e.target.value })} />,
    harga: <InputRupiah tanpaRp aria-label={`Harga satuan pekerjaan baru ${i + 1}`} value={b.harga} onChange={(e) => setBarisBaru(b.kunci, { harga: e.target.value })} />,
    hapus: <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label={`Hapus pekerjaan baru ${i + 1}`} onClick={() => void hapusBaru(b, i)}><Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /></button>,
    jumlah: Math.round((keVol(b.volume) || 0) * hargaBaru(b)),
  })
  const bersih = `${ring.bersih > 0 ? '+' : ring.bersih < 0 ? '−' : ''}${formatRupiah(Math.abs(ring.bersih))}`
  const adaUkur = bedaUkur.length > 0
  return (
    <div className="space-y-4">
      {awal?.status === 'draf' && awal.catatan && (
        <div className="pita-status is-perhatian" role="status">
          <div className="grow min-w-0"><p className="font-semibold">CCO dikembalikan Team Leader</p><p className="text-sm whitespace-pre-line" style={{ overflowWrap: 'anywhere' }}>{awal.catatan}</p></div>
        </div>
      )}
      <KartuNilai judul="Ringkasan CCO" label={['Nilai kontrak', 'Nilai setelah CCO']} nilai={ring}>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`badge ${ring.jenis === 'cco' ? 'ok' : 'warn'}`}>{ring.jenis === 'cco' ? 'CCO (nilai kontrak tetap)' : 'Adendum (nilai kontrak berubah)'}</span>
          {ring.persen !== 0 && <span className="num" style={{ color: 'var(--text-secondary)' }}>{ring.persen > 0 ? '+' : ''}{ring.persen.toLocaleString('id-ID')}%</span>}
          {ring.lebih10 && <span className="badge bad">Perubahan kumulatif {ring.persenKumulatif.toLocaleString('id-ID')}% dari kontrak awal (lebih dari 10%)</span>}
          {pagu.melebihi && <span className="badge bad">Nilai baru {formatRupiah(pagu.baru)} melebihi nilai kontrak {formatRupiah(nilaiBantuan)}</span>}
        </p>
      </KartuNilai>
      <div className="card panel">
        <TabBangunan adaSemua lembar={lembar} aktif={semua ? SEMUA : dibuka?.id ?? null} kurang={jumlahPer} ketKurang="item berubah" onPilih={onTab} />
        <div className="bilah-alat">
          <div className="flex gap-1 mr-auto" role="group" aria-label="Saring item">
            {([[false, 'Semua'], [true, 'Yang berubah saja']] as const).map(([v, t]) => (
              <button key={t} type="button" aria-pressed={berubahSaja === v} className={`seg-btn${berubahSaja === v ? ' is-active' : ''}`} style={hp ? { height: 40 } : undefined} onClick={() => setBerubahSaja(v)}>{t}</button>
            ))}
          </div>
          {adaUkur && <button type="button" className="btn btn-sm" onClick={ambilBackup}>Ambil dari Backup volume</button>}
          <button type="button" className="btn btn-sm" onClick={() => lengkapDulu([!dibuka, 'RAB belum punya bangunan. Perencana mengisinya dulu di RAB.', null]) && setBaru([...baru, { kunci: ++k, uraian: '', satuan: '', volume: '', harga: '', menuId: dibuka?.id ?? '' }])}><Plus size={14} strokeWidth={1.75} aria-hidden="true" /> Pekerjaan baru</button>
          {rab.some(berubah) && <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setVol(Object.fromEntries(rab.map((r) => [r.id, teksVol(r.volume)]))); setDisentuh(new Set()) }}>Kembalikan ke kontrak</button>}
        </div>
        {info && <p className="px-4 pt-3 text-sm" role="status">{info}</p>}
        {!tampil.length && !baruTampil.length ? (
          <p className="panel-isi text-sm">{berubahSaja ? `Belum ada yang berubah di ${semua ? 'semua bangunan' : dibuka?.nama ?? 'bangunan ini'}.` : 'Belum ada pekerjaan di bangunan ini.'}</p>
        ) : hp ? (
          <ul className="space-y-2 p-3" aria-label="Item CCO">
            {tampil.map((x) => { if (!('r' in x)) return <li key={x.id} className={x.tingkat ? 'sel-ket pt-1' : 'pt-2 font-semibold'}>{x.judul}</li>; const { r } = x; const { st, jk, jc } = hitung(r); return (
              <li key={r.id} className={`kartu-item space-y-2 p-3${st === 'tetap' ? '' : ' is-isi'}`}>
                <div className="flex items-start gap-2"><p className="font-semibold text-sm grow min-w-0">{r.uraian}</p>{st !== 'tetap' && <span className={`badge ${KELAS_STATUS[st]}`}>{LABEL_STATUS_CCO[st]}</span>}</div>
                <div className="grid grid-cols-2 items-end gap-3">
                  <p className="sel-ket">Kontrak <span className="num">{teksVol(r.volume)}</span> {satuanTampil(r.satuan)}{r.backup !== null && <span className="block">Hasil ukur <span className="num">{teksVol(r.backup)}</span></span>}</p>
                  <div><label className="label" htmlFor={`cco-v-${r.id}`}>Volume CCO</label>{isianVol(r)}</div>
                </div>
                {jk !== jc && <p className="text-sm">Selisih (Rp) <strong className="num">{beda(jk, jc)}</strong></p>}
              </li>
            ) })}
            {baruTampil.map(({ b, i }) => { const x = isianBaru(b, i); return (
              <li key={b.kunci} className="kartu-item is-isi space-y-2 p-3">
                <div className="flex items-center gap-2"><span className="badge ok mr-auto">Baru</span>{x.hapus}</div>
                <div><span className="label" aria-hidden="true">Uraian</span>{x.uraian}</div>
                <div className="grid grid-cols-2 gap-2"><div><span className="label" aria-hidden="true">Satuan</span>{x.satuan}</div><div><span className="label" aria-hidden="true">Volume</span>{x.volume}</div></div>
                <div><span className="label" aria-hidden="true">Harga satuan (Rp)</span>{x.harga}</div>
                <p className="text-sm">Jumlah (Rp) <strong className="num">+{angkaRupiah(x.jumlah)}</strong></p>
              </li>
            ) })}
          </ul>
        ) : (
          <div className="lembar-gulir">
            <table className="tabel tabel-rupiah tabel-isian w-full text-sm" aria-label="Item CCO" style={{ tableLayout: 'fixed', minWidth: adaUkur ? 1060 : 980 }}>
              <colgroup><col style={{ width: 44 }} /><col /><col style={{ width: 80 }} /><col style={{ width: 72 }} />{adaUkur && <col style={{ width: 72 }} />}<col style={{ width: 72 }} /><col style={{ width: 92 }} /><col style={{ width: 112 }} /><col style={{ width: 116 }} /><col style={{ width: 126 }} /><col style={{ width: 88 }} /></colgroup>
              <thead><tr>
                <th scope="col">No</th><th scope="col" className="kiri">Uraian item</th><th scope="col">Sat</th><th scope="col">Volume kontrak</th>{adaUkur && <th scope="col">Hasil ukur</th>}<th scope="col">Bobot</th><th scope="col">Volume CCO</th>
                <th scope="col">Harga satuan (Rp)</th><th scope="col" className="kanan">Tambah / kurang (Rp)</th><th scope="col" className="kanan">Jumlah CCO (Rp)</th><th scope="col">Status</th>
              </tr></thead>
              <tbody>
                {tampil.map((x) => { if (!('r' in x)) return (
                  <tr key={x.id} className={x.tingkat ? 'baris-judul' : 'baris-ruang'} data-tingkat={x.tingkat}><td>{x.no}</td><th scope="row" colSpan={adaUkur ? 10 : 9} className="kiri">{x.judul}</th></tr>
                ); const { r } = x; const { st, jk, jc } = hitung(r); return (
                  <tr key={r.id}>
                    <td>{x.no}</td><td className="kiri">{r.uraian}</td><td>{satuanTampil(r.satuan)}</td><td>{teksVol(r.volume)}</td>{adaUkur && <td>{r.backup === null ? '–' : teksVol(r.backup)}</td>}
                    <td>{bobot(jk)}</td><td className="p-1">{isianVol(r)}</td>
                    <td>{angkaRupiah(r.harga)}</td><td className="kanan">{beda(jk, jc)}</td><td className="kanan">{angkaRupiah(jc)}</td>
                    <td><span className={`badge ${KELAS_STATUS[st]}`}>{LABEL_STATUS_CCO[st]}</span></td>
                  </tr>
                ) })}
                {baruTampil.map(({ b, i }) => { const x = isianBaru(b, i); return (
                  <tr key={b.kunci}>
                    <td>{x.hapus}</td><td className="p-1">{x.uraian}</td><td className="p-1">{x.satuan}</td><td>0</td>{adaUkur && <td>–</td>}<td>–</td><td className="p-1">{x.volume}</td><td className="p-1">{x.harga}</td>
                    <td className="kanan">+{angkaRupiah(x.jumlah)}</td><td className="kanan">{angkaRupiah(x.jumlah)}</td><td><span className="badge ok">Baru</span></td>
                  </tr>
                ) })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <FotoCco proyekId={proyekId} ids={foto} siap={fotoSiap} tanggalLaporan={tanggalLaporan} onUbah={setFoto} />
      <div className="bar-simpan is-susun">
        <p className="text-sm mr-auto"><strong>{nomor || 'CCO'}</strong> · <span className="num">{jumlahBerubah}</span> item berubah · <strong className="num">{bersih}</strong></p>
        {galat && !ajukan && <p className="field-error w-full" role="alert">{galat}</p>}
        {pesan && !kotor && !galat && <p className="badge ok" role="status">{pesan}</p>}
        {onTutup && <button type="button" className="btn btn-ghost" onClick={async () => { if (!kotor || await tanya('Tutup tanpa menyimpan perubahan?')) onTutup() }}>Tutup</button>}
        {awal?.status !== 'usulan' && <button type="button" className="btn" disabled={proses} onClick={() => void simpan('draf')}>Simpan draf</button>}
        <button type="button" className="btn btn-primary" disabled={proses} onClick={bukaAjukan}>Ajukan ke Team Leader</button>
      </div>
      {ajukan && (
        <Dialog judul="Ajukan ke Team Leader" lebar="max-w-md" onTutup={() => { setAjukan(false); setGalat(null) }}>
          <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void simpan('usulan') }}>
            <div><label className="label" htmlFor="cco-alasan">Alasan perubahan</label><input id="cco-alasan" className="input" autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} />
              {galat && <p className="field-error" role="alert">{galat}</p>}</div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="cco-nomor">Nomor</label><input id="cco-nomor" className="input" value={nomor} onChange={(e) => setNomor(e.target.value)} /></div>
              <div><label className="label" htmlFor="cco-tanggal">Tanggal</label><input id="cco-tanggal" type="date" className="input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></div>
            </div>
            <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Mengirim…' : 'Ajukan'}</button></div>
          </form>
        </Dialog>
      )}
    </div>
  )
}

/** Foto lampiran CCO, dipilih dari galeri; tersimpan bersama CCO-nya dan ikut tercetak di berita acara. */
function FotoCco({ proyekId, ids, siap, tanggalLaporan, onUbah }: { proyekId: string; ids: string[]; siap: boolean; tanggalLaporan: ReadonlySet<string>; onUbah: (ids: string[]) => void }) {
  const [pilih, setPilih] = useState(false)
  const foto = (useFoto(proyekId).data ?? []).filter((f) => ids.includes(f.id))
  const url = useUrlTanda(foto.map((f) => f.path_thumb)).data
  return (
    <section className="card space-y-2" aria-label="Foto CCO">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold mr-auto">Foto lapangan <span className="badge num">{foto.length} foto</span></h2>
        <button type="button" className="btn btn-sm" disabled={!siap} onClick={() => setPilih(true)}>Dari galeri</button>
      </div>
      {foto.length ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {foto.map((f) => <li key={f.id}><UbinFoto src={url?.get(f.path_thumb)} alt={teksFoto(f)} />
            <button type="button" className="btn btn-sm btn-ghost w-full" aria-label={`Lepas foto ${teksFoto(f)} dari CCO`} onClick={() => onUbah(ids.filter((x) => x !== f.id))}>Lepas</button></li>)}
        </ul>
      ) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada foto. Foto yang dipilih ikut tercetak di berita acara CCO.</p>}
      {pilih && <PilihDariGaleri proyekId={proyekId} judul="Foto untuk CCO" tanggalLaporan={tanggalLaporan} kecuali={(f) => ids.includes(f.id)}
        onPakai={async (baru) => onUbah([...ids, ...baru])} onTutup={() => setPilih(false)} />}
    </section>
  )
}
