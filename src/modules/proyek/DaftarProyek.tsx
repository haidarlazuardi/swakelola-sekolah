// Daftar proyek ala RumpakaSupervisor "Daftar Proyek Pengawasan": satu kartu besar berisi judul, pekerjaan yang menunggu,
// pencarian & kartu proyek, lalu angka portofolio.
import { useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah } from '../../lib/format'
import { useRingkasanSemua } from '../dashboard/RingkasanProyek'
import { useTimSemua } from '../kendali/api-kendali'
import { KendaliBeranda } from '../kendali/KendaliBeranda'
import { KartuStorage } from '../pengawasan/KartuStorage'
import { namaPendekSekolah } from './proyek-core'
import { GrafikBatang } from '../../lib/GrafikBatang'
import { formatPersen, hariIniIso } from '../pengawasan/ringkas'
import { arsipkanProyek, useDaftarProyek } from './api'
import { KisiProyek } from './KisiProyek'
import { SekolahSaya } from './SekolahSaya'
import { urutkanProyek } from './urutan-core'
import { useUrutanProyek } from './useUrutanProyek'
import { usePenugasanSaya } from '../tim/useJabatan'
import { bolehBuatProyek } from '../tim/akses-core'

function Angka({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="card space-y-1.5">
      <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{judul}</p>
      {children}
    </div>
  )
}

const Menunggu = () => <p className="text-sm" role="status" style={{ color: 'var(--text-secondary)' }}>Memuat…</p>

export function DaftarProyek() {
  const { pengguna } = useSesi()
  const q = useDaftarProyek()
  const tl = !!pengguna?.team_leader
  const urutan = useUrutanProyek()
  const terurut = urutkanProyek(q.data ?? [], urutan.urut)
  const semua = terurut.filter((p) => !p.diarsipkan_pada)
  const arsip = (q.data ?? []).filter((p) => p.diarsipkan_pada)
  const { ringkas, memuat } = useRingkasanSemua(semua)
  const qc = useQueryClient()
  const [galatArsip, setGalatArsip] = useState<string | null>(null)
  const kembalikan = async (id: string) => {
    setGalatArsip(null)
    try { await arsipkanProyek(id, false); await qc.invalidateQueries({ queryKey: ['proyek'] }) } catch (e) { setGalatArsip(e instanceof Error ? e.message : 'Gagal mengembalikan') }
  }
  const penugasan = usePenugasanSaya()
  const bolehBuat = bolehBuatProyek(tl, penugasan, pengguna?.jabatan_utama)
  const diawasi = tl ? [] : semua.filter((p) => penugasan.get(p.id)?.includes('pengawas'))
  const [cari, setCari] = useState('')
  const [saring, setSaring] = useState('semua')
  const lipat = { keputusan: useLipat('beranda-keputusan'), uang: useLipat('beranda-uang'), masalah: useLipat('beranda-masalah') }
  const lipatGrafik = useLipat('beranda-grafik'), kartuRingkas = useLipat('beranda-kartu')
  const bagian = [...(tl ? Object.values(lipat) : []), lipatGrafik, kartuRingkas]
  const serbaRingkas = bagian.every((l) => l.lipat)
  const daftar = useRef<HTMLDivElement>(null)

  const tim = useTimSemua(semua, tl)
  const persiapan = (id: string) => ((ringkas.get(id)?.ring.progresFisik ?? 0) >= 100 ? [] : tim?.get(id)?.tanda ?? [])
  const tanda = new Map(semua.map((p) => [p.id, [...persiapan(p.id), ...(ringkas.get(p.id)?.peringatan ?? [])]]))

  const siap = [...ringkas.values()]
  const rata = siap.length ? Math.round((siap.reduce((s, h) => s + h.ring.progresFisik, 0) / siap.length) * 100) / 100 : 0
  const perhatian = [...tanda.values()].filter((x) => x.length > 0).length
  const kata = cari.trim().toLowerCase()
  const tampil = semua.filter((p) => {
    if (kata && ![p.nama_sekolah, p.npsn, p.kabupaten ?? ''].some((x) => x.toLowerCase().includes(kata))) return false
    if (saring === 'perhatian') return tanda.get(p.id)!.length > 0
    if (saring !== 'semua') return p.jenjang === saring
    return true
  })
  const jenjang = [...new Set(semua.map((p) => p.jenjang))]

  return (
    <section className="card space-y-4 sm:p-6">
      <div className="flex flex-wrap items-start gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold">Daftar proyek revitalisasi</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Klik kartu proyek untuk membuka ruang kerja{bolehBuat ? ', atau tambah proyek baru' : ''}.</p>
        </div>
        {semua.length > 0 && <button type="button" className="btn" onClick={() => bagian.forEach((l) => l.atur(!serbaRingkas))}>{serbaRingkas ? 'Buka semua' : 'Ringkas semua'}</button>}
        {bolehBuat && <Link to="/proyek/baru" className="btn btn-primary"><Plus aria-hidden="true" /> Proyek baru</Link>}
      </div>

      {tl && semua.length > 0 && (
        <KendaliBeranda proyek={semua} tim={tim} tanda={tanda} memuat={memuat || !tim} lipat={lipat}
          onSemua={() => { setSaring('perhatian'); setCari(''); daftar.current?.scrollIntoView({ block: 'start' }) }} />
      )}

      {diawasi.length > 0 && <SekolahSaya proyek={diawasi} ringkas={ringkas} hariIni={hariIniIso()} memuat={memuat} />}

      {semua.length > 0 && (
        <div ref={daftar} className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <input aria-label="Cari proyek" className="input" placeholder="Cari nama sekolah, NPSN, atau kabupaten" value={cari} onChange={(e) => setCari(e.target.value)} />
          <select aria-label="Saring proyek" className="input" value={saring} onChange={(e) => setSaring(e.target.value)}>
            <option value="semua">Semua proyek</option>
            <option value="perhatian">Perlu perhatian</option>
            {jenjang.map((j) => <option key={j} value={j}>Jenjang {j}</option>)}
          </select>
        </div>
      )}

      {q.isLoading && <div className="card animate-pulse h-20" aria-label="Memuat daftar proyek" />}
      {q.isError && (
        <GalatMuat teks={`Gagal memuat proyek: ${(q.error as Error).message}`} />
      )}
      {q.data && semua.length === 0 && (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {arsip.length ? 'Semua proyek sudah diarsipkan.' : tl ? 'Belum ada proyek. Buat proyek pertama untuk mulai.' : 'Belum ada proyek yang ditugaskan kepada Anda.'}{!tl && <> <Link to="/tim" className="underline">Lihat tugas peran Anda</Link></>}
        </p>
      )}
      {saring === 'perhatian' && memuat
        ? <p className="text-sm" role="status" style={{ color: 'var(--text-secondary)' }}>Memuat ringkasan proyek…</p>
        : semua.length > 0 && tampil.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tidak ada proyek yang cocok.</p>}
      <KisiProyek proyek={tampil} urutSemua={terurut.map((p) => p.id)} urutan={urutan} penugasan={penugasan} persiapan={persiapan} ringkas={kartuRingkas.lipat} onRingkas={kartuRingkas.atur} />
      {semua.length > 0 && (
        <div className="kisi-uang">
          <Angka judul="Total paket proyek"><p className="num font-semibold text-left angka-sedang">{semua.length} proyek</p></Angka>
          <Angka judul="Total nilai kontrak"><p className="num font-semibold text-left angka-sedang">{formatRupiah(semua.reduce((s, p) => s + Number(p.nilai_bantuan), 0))}</p></Angka>
          <Angka judul="Rata-rata realisasi fisik">{memuat ? <Menunggu />
            : siap.length === 0 ? <p className="text-sm">Tidak bisa dimuat</p>
            : <><p className="num font-semibold text-left angka-sedang" style={{ color: 'var(--accent-primary)' }}>{formatPersen(rata)}</p>{siap.length < semua.length && <p className="form-ket">dari {siap.length} proyek yang berhasil dimuat</p>}</>}</Angka>
          <Angka judul="Status portofolio">
            {memuat ? <Menunggu /> : <span className={`badge ${perhatian || siap.length < semua.length ? 'warn' : 'ok'}`}>{perhatian ? `${perhatian} perlu perhatian` : siap.length < semua.length ? `${semua.length - siap.length} tidak bisa dimuat` : 'Semua terpantau'}</span>}
          </Angka>
        </div>
      )}
      {!memuat && siap.length > 0 && (() => {
        const ada = semua.filter((p) => ringkas.has(p.id))
        return (
          <div className={lipatGrafik.kelas}>
            <div className="panel-kepala"><JudulLipat judul="Realisasi pekerjaan per proyek" l={lipatGrafik} /></div>
            <div id={lipatGrafik.idIsi} hidden={lipatGrafik.lipat} className="panel-isi">
            {!lipatGrafik.lipat && <GrafikBatang judul="Realisasi pekerjaan per proyek" maks={100} kategori={ada.map((p) => p.nama_sekolah)} labelSumbu={namaPendekSekolah} format={formatPersen}
              ke={(i) => `/proyek/${ada[i].id}`}
              seri={[
                { nama: 'Rencana', nilai: ada.map((p) => ringkas.get(p.id)!.ring.rencanaSekarang ?? 0), warna: 'utama', garis: true },
                { nama: 'Realisasi', nilai: ada.map((p) => ringkas.get(p.id)!.ring.progresFisik), warna: 'banding' },
              ]} />}
            </div>
          </div>
        )
      })()}
      <KartuStorage />
      {arsip.length > 0 && (
        <details className="card">
          <summary className="font-semibold cursor-pointer">Arsip ({arsip.length})</summary>
          <ul className="space-y-2 pt-3">
            {arsip.map((p) => (
              <li key={p.id} className="list-row flex flex-wrap items-center gap-2">
                <Link to={`/proyek/${p.id}`} className="mr-auto min-w-0 underline">{p.nama_sekolah}</Link>
                {tl && <button type="button" className="btn btn-sm" aria-label={`Kembalikan ${p.nama_sekolah}`} onClick={() => void kembalikan(p.id)}>Kembalikan</button>}
              </li>
            ))}
          </ul>
          {galatArsip && <p className="field-error" role="alert">{galatArsip}</p>}
        </details>
      )}
    </section>
  )
}
