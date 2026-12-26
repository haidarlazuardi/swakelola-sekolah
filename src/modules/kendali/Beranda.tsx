// Beranda Team Leader: realisasi Perencana, Pengawas, dan Admin di semua proyek, dan yang perlu ditindaklanjuti.
// Kartu proyek, pencarian, dan arsip ada di Semua proyek. Peran lain belum punya Beranda sendiri.
import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { GalatMuat } from '../../layout/GalatMuat'
import type { Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { tahapRab } from '../ahsp-rab/status-rab-core'
import { DialogPeriksaCco } from '../cco/DialogPeriksaCco'
import { Batang, useRingkasanSemua } from '../dashboard/RingkasanProyek'
import { formatPersen, hariIniIso } from '../pengawasan/ringkas'
import { useDaftarProyek } from '../proyek/api'
import { langkahMulai } from '../proyek/langkah-core'
import { tanggalSelesai } from '../proyek/proyek-core'
import { urutkanProyek } from '../proyek/urutan-core'
import { useUrutanProyek } from '../proyek/useUrutanProyek'
import { useDataAdmin, useKeputusan } from './api-kendali'
import { butirAdmin, capaian, rataRata, susunTindakLanjut, tahapProyek, type Capaian, type TindakLanjut } from './beranda-core'

const TAMPIL = 6
const LENCANA = { mendesak: ['bad', 'Mendesak'], keputusan: ['warn', 'Keputusan'], laporan: ['warn', 'Laporan'] } as const
const pudar = { color: 'var(--text-secondary)' }

export function Beranda() {
  const { pengguna } = useSesi()
  return pengguna?.team_leader ? <BerandaTl /> : <Navigate to="/proyek" replace />
}

function BerandaTl() {
  const q = useDaftarProyek()
  const { urut } = useUrutanProyek()
  const proyek = urutkanProyek(q.data ?? [], urut).filter((p) => !p.diarsipkan_pada)
  const { ringkas, memuat } = useRingkasanSemua(proyek)
  const admin = useDataAdmin()
  const keputusan = useKeputusan(proyek, true)
  const hariIni = hariIniIso()

  const baris = proyek.map((p) => {
    const r = ringkas.get(p.id)
    return {
      p, ring: r?.ring, tanggalHarian: r?.tanggalHarian ?? [],
      perencana: r && capaian(langkahMulai(p.id, { ...r.rab, adaTanggal: !!p.tanggal_mulai && !!p.durasi_hari, tahap: tahapRab(p), jadwalTerkunci: p.status_jadwal === 'disahkan' }).map((l) => ({ label: l.judul, selesai: l.selesai }))),
      admin: admin.data && capaian(butirAdmin(admin.data, p.id, hariIni)),
      tahap: tahapProyek(p, r?.ring.progresFisik ?? 0, hariIni),
    }
  })
  const jumlah = (t: string) => baris.filter((b) => b.tahap === t).length
  const isi = <T,>(x: (T | undefined)[]) => x.filter((v): v is T => v !== undefined)
  const ring = isi(baris.map((b) => b.ring))
  const rencana = isi(baris.map((b) => b.perencana))
  const adm = isi(baris.map((b) => b.admin))
  const terlambat = baris.filter((b) => b.tahap === 'berjalan' && b.ring && b.ring.deviasi < -5).length
  const tuntas = (c: Capaian[]) => c.filter((x) => x.selesai === x.dari).length
  const sebagian = !memuat && ring.length < proyek.length ? `, ${proyek.length - ring.length} tidak bisa dimuat` : ''
  const tindak = susunTindakLanjut(baris.flatMap(({ p, ring: r, tanggalHarian }) => (r ? [{
    id: p.id, sekolah: p.nama_sekolah, mulai: p.tanggal_mulai, selesai: p.tanggal_mulai && p.durasi_hari ? tanggalSelesai(p.tanggal_mulai, p.durasi_hari) : null,
    progres: r.progresFisik, deviasi: r.deviasi, harianTerakhir: tanggalHarian.filter((t) => t <= hariIni).sort().pop() ?? null,
  }] : [])), keputusan.daftar ?? [], hariIni)

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Beranda</h1>
        <p className="text-sm" style={pudar}>Gambaran semua proyek per {formatTanggal(hariIni)}{!memuat && proyek.length > 0 && `: ${[[jumlah('berjalan'), 'berjalan'], [jumlah('belum'), 'belum mulai'], [jumlah('selesai'), 'selesai']].filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(', ')}`}</p>
      </div>
      {q.isLoading && <div className="card animate-pulse h-20" aria-label="Memuat beranda" />}
      {q.isError && !q.data && <GalatMuat teks={`Gagal memuat proyek: ${(q.error as Error).message}`} />}
      {q.data && !proyek.length && <div className="card space-y-3"><p className="text-sm">Belum ada proyek yang berjalan.</p><Link to="/proyek" className="btn">Buka Semua proyek</Link></div>}
      {proyek.length > 0 && <>
        <div className="grid gap-4 md:grid-cols-3">
          <KartuRealisasi judul="Realisasi Perencana" memuat={memuat} gagal={!ring.length} persen={rataRata(rencana.map((c) => c.persen))}
            ket={`${tuntas(rencana)} dari ${rencana.length} sekolah rencananya selesai${sebagian}`} />
          <KartuRealisasi judul="Realisasi Pengawas" memuat={memuat} gagal={!ring.length} persen={rataRata(ring.map((r) => r.progresFisik))} batas={rataRata(ring.map((r) => r.rencanaSekarang))}
            ket={`Rencana ${formatPersen(rataRata(ring.map((r) => r.rencanaSekarang)))}, ${terlambat ? `${terlambat} sekolah terlambat` : 'tidak ada yang terlambat'}${sebagian}`} />
          <KartuRealisasi judul="Realisasi Admin" memuat={admin.isPending} gagal={!admin.data} persen={rataRata(adm.map((c) => c.persen))}
            ket={`${tuntas(adm)} dari ${adm.length} sekolah administrasinya selesai`} />
        </div>
        <PerluTindakLanjut daftar={tindak} memuat={memuat || (!keputusan.daftar && !keputusan.gagal)} gagalKeputusan={keputusan.gagal} belumTermuat={memuat ? 0 : proyek.length - ring.length} />
        <section className="card panel" aria-label="Realisasi per sekolah">
          <div className="panel-kepala"><h2 className="font-semibold mr-auto">Realisasi per sekolah</h2><p className="form-ket">Garis tegak = rencana</p></div>
          <div className="realisasi-baris realisasi-kepala" aria-hidden="true"><span>Sekolah</span><span>Perencana</span><span>Pengawas</span><span>Admin</span><span>Selisih</span></div>
          <ul>
            {baris.map((b) => <BarisSekolah key={b.p.id} {...b} memuat={memuat} memuatAdmin={admin.isPending} />)}
          </ul>
        </section>
      </>}
    </section>
  )
}

function KartuRealisasi({ judul, memuat, gagal, persen, batas, ket }: { judul: string; memuat: boolean; gagal: boolean; persen: number; batas?: number; ket: string }) {
  return (
    <section className="card space-y-2" aria-label={judul}>
      <h2 className="text-xs font-medium" style={pudar}>{judul}</h2>
      {memuat ? <p className="text-sm" role="status" style={pudar}>Memuat…</p> : gagal ? <p className="text-sm" role="status">Tidak bisa dimuat</p> : <>
        <p className="num text-left font-semibold angka-sedang">{formatPersen(persen)}</p>
        <Batang persen={persen} warna="var(--accent-primary)" batas={batas} />
        <p className="form-ket">{ket}</p>
      </>}
    </section>
  )
}

function PerluTindakLanjut({ daftar, memuat, gagalKeputusan, belumTermuat }: { daftar: TindakLanjut[]; memuat: boolean; gagalKeputusan: boolean; belumTermuat: number }) {
  const [semua, setSemua] = useState(false)
  const [cco, setCco] = useState<{ id: string; proyekId: string } | null>(null)
  return (
    <section className="card panel" aria-label="Perlu ditindaklanjuti">
      <div className="panel-kepala"><h2 className="font-semibold mr-auto">Perlu ditindaklanjuti</h2>
        {!memuat && daftar.length > 0 && <span className={`badge ${daftar.some((d) => d.jenis === 'mendesak') ? 'bad' : 'warn'}`}>{daftar.length} hal</span>}</div>
      {gagalKeputusan && <div className="panel-isi"><GalatMuat teks="Keputusan yang menunggu tidak bisa dimuat." /></div>}
      {memuat ? <p className="panel-isi text-sm" role="status" style={pudar}>Memuat…</p>
        : daftar.length === 0 && !gagalKeputusan && belumTermuat === 0 ? <p className="panel-isi text-sm" role="status" style={pudar}>Tidak ada yang perlu ditindaklanjuti.</p> : (
        <ul>
          {(semua ? daftar : daftar.slice(0, TAMPIL)).map((d) => {
            const [warna, label] = LENCANA[d.jenis]
            const k = d.keputusan
            const nama = `${k ? 'Periksa' : 'Buka'} ${d.sekolah}: ${d.teks}`
            return (
              <li key={d.kunci} className="tindak-baris">
                <span className={`badge ${warna}`}>{label}</span>
                <div className="tindak-isi"><p className="font-semibold text-sm">{d.sekolah}</p><p className="text-sm" style={pudar}>{d.teks}</p></div>
                {k?.ccoId ? <button type="button" className="btn btn-sm" aria-label={nama} onClick={() => setCco({ id: k.ccoId!, proyekId: k.proyekId })}>Periksa</button>
                  : <Link to={`/proyek/${d.proyekId}${k ? (k.jenis === 'rab' ? '/rab' : '/jadwal') : ''}`} className="btn btn-sm" aria-label={nama}>{k ? 'Periksa' : 'Buka'}</Link>}
              </li>
            )
          })}
        </ul>
      )}
      {belumTermuat > 0 && <p className="panel-isi text-sm" role="status">{belumTermuat} sekolah tidak bisa dimuat, jadi belum diperiksa.</p>}
      {!memuat && daftar.length > TAMPIL && <div className="panel-kaki"><button type="button" className="btn btn-sm" aria-expanded={semua} onClick={() => setSemua(!semua)}>{semua ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${daftar.length})`}</button></div>}
      {cco && <DialogPeriksaCco proyekId={cco.proyekId} ccoId={cco.id} onTutup={() => setCco(null)} />}
    </section>
  )
}

function Sel({ label, persen, batas, teks, kurang }: { label: string; persen?: number; batas?: number; teks: string; kurang?: string[] }) {
  return (
    <div className="realisasi-sel" title={kurang?.length ? `Belum: ${kurang.join(', ')}` : undefined}>
      <span className="realisasi-label">{label}</span>
      <div className="flex-1 min-w-0">{persen !== undefined && <Batang persen={persen} warna="var(--accent-primary)" batas={batas} />}</div>
      <span className="num text-xs font-semibold">{teks}</span>
    </div>
  )
}

function BarisSekolah({ p, ring, perencana, admin, tahap, memuat, memuatAdmin }: {
  p: Proyek; ring?: { progresFisik: number; rencanaSekarang: number; deviasi: number; mingguSekarang: number }
  perencana?: Capaian; admin?: Capaian; tahap: string; memuat: boolean; memuatAdmin: boolean
}) {
  const kosong = (m: boolean) => (m ? 'Memuat…' : 'Gagal')
  const dari = (c: Capaian | undefined, m: boolean) => (c ? `${c.selesai} dari ${c.dari}` : kosong(m))
  const d = ring?.deviasi ?? 0
  return (
    <li className="realisasi-baris">
      <Link to={`/proyek/${p.id}`} className="font-semibold text-sm realisasi-nama">{p.nama_sekolah}</Link>
      <Sel label="Perencana" persen={perencana?.persen} teks={dari(perencana, memuat)} kurang={perencana?.kurang} />
      <Sel label="Pengawas" persen={ring?.progresFisik} batas={ring && tahap === 'berjalan' && ring.mingguSekarang > 0 ? ring.rencanaSekarang : 0} teks={ring ? formatPersen(ring.progresFisik) : kosong(memuat)} />
      <Sel label="Admin" persen={admin?.persen} teks={dari(admin, memuatAdmin)} kurang={admin?.kurang} />
      <span className="realisasi-selisih">{!ring ? null : tahap === 'selesai' ? <span className="badge ok">Selesai</span>
        : tahap === 'belum' || !ring.mingguSekarang ? <span className="badge">Belum mulai</span>
        : <span className={`badge ${d < -5 ? 'bad' : d < 0 ? 'warn' : 'ok'}`}>{d > 0 ? '+' : ''}{formatPersen(d)}</span>}</span>
    </li>
  )
}
