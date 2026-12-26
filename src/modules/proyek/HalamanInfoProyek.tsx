// Data sekolah: identitas, alamat, kontrak, pejabat, kop surat (logo, instansi, kontak), dan tim. Tanda tangan pejabat basah.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import type { Proyek } from '../../lib/db-types'
import { PanelPenugasan } from '../tim/PanelPenugasan'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { GambarBerkas } from '../dokumen/GambarBerkas'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { DataSekolah, jumlahLengkap } from './DataSekolah'
import { tanya } from '../../layout/Tanya'
import { ambilProyek, arsipkanProyek, keProyekInput, simpanProyek, useProyek } from './api'
import { gantiLogo, simpanKop } from './api-berkas'
import { cekBerkasGambar, gabungKartu, type KartuData, type ProyekInput } from './proyek-core'

const TERIMA = 'image/png,image/jpeg,image/webp'

/** Input berkas gambar dengan validasi di HP sebelum unggah; galat tampil di bawah field. */
function PilihGambar({ id, label, onPilih }: { id: string; label: string; onPilih: (f: File) => Promise<void> }) {
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  return (
    <div className="space-y-1">
      <p className="label" id={`${id}-label`}>{label}</p>
      <label className="btn cursor-pointer focus-within:ring-2" aria-disabled={proses || undefined}>
      {proses ? 'Mengunggah…' : 'Pilih gambar'}
      <input
        id={id} type="file" accept={TERIMA} className="sr-only" disabled={proses} aria-labelledby={`${id}-label`}
        aria-describedby={galat ? `${id}-galat` : undefined}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const g = cekBerkasGambar(f)
          setGalat(g)
          if (g) return
          setProses(true)
          try { await onPilih(f) } catch (er) { setGalat(er instanceof Error ? er.message : 'Gagal mengunggah') } finally { setProses(false) }
        }}
      />
      </label>
      <p className="sr-only" role="status">{proses ? 'Mengunggah…' : ''}</p>
      {galat && <p id={`${id}-galat`} className="field-error">{galat}</p>}
    </div>
  )
}

function PanelKop({ proyek, bisaUbah, segarkan }: { proyek: Proyek; bisaUbah: boolean; segarkan: () => Promise<void> }) {
  const [k, setK] = useState({ kop_instansi: proyek.kop_instansi ?? '', telepon: proyek.telepon ?? '', email: proyek.email ?? '' })
  const [galat, setGalat] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const l = useLipat('data-sekolah-kop')
  const berubah = k.kop_instansi !== (proyek.kop_instansi ?? '') || k.telepon !== (proyek.telepon ?? '') || k.email !== (proyek.email ?? '')
  const simpan = async () => {
    setGalat(null); setPesan(null); setProses(true)
    try { await simpanKop(proyek.id, k); await segarkan(); setPesan('Kop tersimpan.') } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan') } finally { setProses(false) }
  }
  return (
    <section className={l.kelas} aria-label="Kop surat">
      <div className="panel-kepala">
        <JudulLipat judul="Kop surat" l={l} />
        {berubah && l.lipat && <span className="badge warn">Belum disimpan</span>}
        <Link to={`/proyek/${proyek.id}/cetak/papan-nama`} className="btn btn-sm ml-auto">Cetak papan nama</Link>
      </div>
      <div id={l.idIsi} hidden={l.lipat}>
        <div className="panel-isi space-y-3">
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Dipakai di surat sekolah (mis. surat dana masuk) dan sebagai logo di kepala laporan.</p>
          <div className="flex flex-wrap items-start gap-4">
            <div className="space-y-2" style={{ minWidth: 220 }}>
              <div className="flex items-center justify-center" style={{ width: 96, height: 96, border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-control)' }}>
                {proyek.logo_path ? <GambarBerkas path={proyek.logo_path} alt={`Logo ${proyek.nama_sekolah}`} className="max-w-full max-h-full" />
                  : <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Belum ada logo</span>}
              </div>
              {bisaUbah && (
                <>
                  <PilihGambar id="logo" label="Logo sekolah" onPilih={async (f) => { await gantiLogo(proyek.id, f, proyek.logo_path); await segarkan() }} />
                  {proyek.logo_path && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={async () => { await gantiLogo(proyek.id, null, proyek.logo_path); await segarkan() }}>Hapus logo</button>
                  )}
                </>
              )}
            </div>
            <div className="grid gap-3 flex-1" style={{ minWidth: 260 }}>
              <div>
                <label className="label" htmlFor="kop-instansi">Instansi (satu baris per baris kop)</label>
                <textarea id="kop-instansi" className="input" rows={2} disabled={!bisaUbah} value={k.kop_instansi}
                  placeholder={'PEMERINTAH KOTA BOGOR\nDINAS PENDIDIKAN'} onChange={(e) => setK({ ...k, kop_instansi: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="kop-telepon">Telepon</label>
                  <input id="kop-telepon" className="input" inputMode="tel" disabled={!bisaUbah} value={k.telepon} onChange={(e) => setK({ ...k, telepon: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="kop-email">Email</label>
                  <input id="kop-email" className="input" type="email" disabled={!bisaUbah} value={k.email} onChange={(e) => setK({ ...k, email: e.target.value })} />
                </div>
              </div>
              {bisaUbah && (
                <div className="flex items-center gap-2">
                  <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan kop'}</button>
                  {pesan && <span className="text-xs" role="status">{pesan}</span>}
                </div>
              )}
              {galat && <p className="field-error" role="alert">{galat}</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function PanelArsip({ proyek, segarkan }: { proyek: Proyek; segarkan: () => Promise<void> }) {
  const navigate = useNavigate()
  const [galat, setGalat] = useState<string | null>(null)
  const arsip = !!proyek.diarsipkan_pada
  const ubah = async () => {
    if (!arsip && !await tanya(`Arsipkan ${proyek.nama_sekolah}? Proyek hilang dari daftar dan hitungan portofolio. Semua isinya tetap tersimpan dan bisa dikembalikan kapan saja.`)) return
    setGalat(null)
    try { await arsipkanProyek(proyek.id, !arsip); await segarkan(); if (!arsip) navigate('/proyek') } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan') }
  }
  return (
    <section className="card space-y-2" aria-label="Arsip proyek">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold">{arsip ? 'Proyek ini diarsipkan' : 'Arsipkan proyek'}</h2>
          <p className="form-ket">{arsip ? 'Tidak tampil di daftar proyek. Isinya masih lengkap.' : 'Untuk proyek yang sudah selesai atau batal. Data tidak dihapus dan bisa dikembalikan dari daftar proyek.'}</p>
        </div>
        <button type="button" className="btn" onClick={() => void ubah()}>{arsip ? 'Kembalikan ke daftar' : 'Arsipkan'}</button>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
    </section>
  )
}

export function HalamanInfoProyek() {
  const { id } = useParams()
  const { pengguna } = useSesi()
  const qc = useQueryClient()
  const q = useProyek(id)
  const jabatan = useJabatan(id ?? '')
  const hak = { teamLeader: !!pengguna?.team_leader, jabatan }
  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat proyek" />
  if (q.isError || !q.data) {
    return <p className="list-row text-sm" role="alert">{(q.error as Error | null)?.message ?? 'Proyek tidak ditemukan.'}</p>
  }
  const { proyek, pejabat } = q.data
  const ubah = bisa(hak, 'ubah_proyek')
  const segarkan = async () => { await qc.invalidateQueries({ queryKey: ['proyek'] }) }
  const data = keProyekInput(proyek, pejabat)
  const lengkap = jumlahLengkap(data)
  // simpan_proyek menulis semua kolom dan semua pejabat: ambil data terbaru dulu, lalu timpa yang diubah saja
  const simpan = async (kartu: KartuData, isian: ProyekInput, awal: ProyekInput) => {
    const t = await ambilProyek(proyek.id)
    await simpanProyek(gabungKartu(keProyekInput(t.proyek, t.pejabat), kartu, isian, awal), proyek.id)
    await segarkan()
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Data sekolah</h1>
        <span className={`badge ${lengkap === 4 ? 'ok' : 'warn'}`}>{lengkap} dari 4 lengkap</span>
        <Link to={`/proyek/${proyek.id}`} className="btn btn-sm ml-auto">Kembali ke dashboard</Link>
      </div>
      <DataSekolah data={data} bisaUbah={ubah} onSimpan={simpan} />
      <PanelKop proyek={proyek} bisaUbah={ubah} segarkan={segarkan} />
      <PanelPenugasan proyekId={proyek.id} bisaUbah={bisa(hak, 'atur_penugasan')} />
      {hak.teamLeader && <PanelArsip proyek={proyek} segarkan={segarkan} />}
    </section>
  )
}
