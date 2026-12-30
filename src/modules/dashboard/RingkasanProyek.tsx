// Widget dashboard per proyek: realisasi pekerjaan, realisasi dokumen, cashflow.
import { useQueries, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Proyek } from '../../lib/db-types'
import { formatRupiah } from '../../lib/format'
import { ambilSemua } from '../../lib/ambil-semua'
import { antrePelan } from '../../lib/antre-pelan'
import { supabase } from '../../lib/supabase'
import { ambilRab } from '../ahsp-rab/api-rab'
import { daftarTanpaAnalisa } from '../ahsp-rab/lembar-core'
import { tahapRab, tanpaVolume } from '../ahsp-rab/status-rab-core'
import { ambilCco } from '../cco/api-cco'
import { ambilPajak, ambilTransaksi } from '../keuangan/api-keuangan'
import { ambilPengawasan } from '../pengawasan/api-pengawasan'
import { rabBelumDikunci } from '../pengawasan/RabBelumDikunci'
import { hitungTarget } from '../pengawasan/target-core'
import { volumeResmi } from '../pengawasan/volume-minggu-core'
import { formatPersen, hariIniIso, ringkasProgres, volumeKontrak } from '../pengawasan/ringkas'
import { arusKas, peringatanProyek, progresPerMenu, statusDokumen } from './dashboard-core'
import { tanggalSelesai } from '../proyek/proyek-core'

async function ambilRingkasan(p: Proyek) {
  const [rab, pg, transaksi, pajak, cco, foto] = await Promise.all([
    ambilRab(p.id), ambilPengawasan(p.id), ambilTransaksi(p.id), ambilPajak(p.id), ambilCco(p.id),
    ambilSemua<{ tahap: string; diambil_pada: string | null }>((a, z) => supabase.from('foto').select('tahap, diambil_pada').eq('proyek_id', p.id).order('id').range(a, z)),
  ])
  const belumDikunci = rabBelumDikunci({ statusRab: p.status_rab, harian: pg.harian.length, mc0: !!pg.mc0, cco: cco.cco.length })
  const hitungan = ringkasProgres(rab, pg, p, hariIniIso(), volumeKontrak(cco.cco, cco.item))
  // Rencana RAB draf masih bisa berubah dan laporannya belum bisa diisi: jangan dihitung terlambat
  const ring = belumDikunci ? { ...hitungan, mingguSekarang: 0, rencanaSekarang: 0, deviasi: 0 } : hitungan
  const dok = statusDokumen({
    statusRab: p.status_rab, adaJadwal: pg.jadwal.length > 0, adaMc0: !!pg.mc0, jumlahHarian: pg.harian.length,
    adaDanaMasuk: transaksi.some((t) => t.jenis === 'masuk'), fotoTahap: [...new Set(foto.map((f) => f.tahap))],
    progresFisik: ring.progresFisik, ccoUsulan: cco.cco.filter((c) => c.status === 'usulan').length,
  })
  const hariIni = hariIniIso()
  const peringatan = [...(tahapRab(p) === 'dicek' ? ['RAB menunggu dicek'] : []), ...peringatanProyek({
    hariIni, mulai: p.tanggal_mulai, selesai: p.tanggal_mulai && p.durasi_hari ? tanggalSelesai(p.tanggal_mulai, p.durasi_hari) : null,
    deviasi: ring.deviasi, progres: ring.progresFisik, belumDikunci,
    harianTerakhir: pg.harian.map((h) => h.tanggal).filter((t) => t <= hariIni).sort().pop() ?? null,
    fotoTerakhir: foto.map((f) => String(f.diambil_pada ?? '').slice(0, 10)).filter((t) => t && t <= hariIni).sort().pop() ?? null,
  })]
  const isiRab = { jumlahItem: rab.item.length, tanpaAnalisa: daftarTanpaAnalisa(rab.menu, rab.item).length, tanpaVolume: tanpaVolume(rab.item) }
  const target = belumDikunci ? null : hitungTarget({ item: ring.item, jadwal: pg.jadwal, volume: volumeResmi(pg), mulai: p.tanggal_mulai, tanggal: hariIni })
  return { ring, belumDikunci, target, hariIni, menu: [...rab.menu].sort((a, b) => a.urutan - b.urutan).map((m) => ({ id: m.id, nama: m.nama })), dok, rab: isiRab, kas: arusKas(transaksi, pajak), peringatan, perMenu: progresPerMenu(rab.menu, ring.item), tanggalHarian: pg.harian.map((h) => h.tanggal) }
}

/** Satu ringkasan = belasan permintaan; dibatasi supaya halaman depan dengan puluhan sekolah tidak menyumbat koneksi HP. */
const giliran = antrePelan(4)
const opsiRingkasan = (p: Proyek) => ({ queryKey: ['ringkasan', p.id], queryFn: () => giliran(() => ambilRingkasan(p)), staleTime: 60_000, refetchOnWindowFocus: false })
export const useRingkasanProyek = (p: Proyek) => useQuery(opsiRingkasan(p))

export function Batang({ persen, warna, batas = 0 }: { persen: number; warna: string; /** Garis tegak penanda rencana. */ batas?: number }) {
  return (
    <div style={{ position: 'relative', height: 6, background: 'var(--bg-hover)', borderRadius: 3 }} aria-hidden="true">
      <div style={{ width: `${Math.max(0, Math.min(100, persen))}%`, height: 6, borderRadius: 3, background: warna }} />
      {batas > 0 && <div style={{ position: 'absolute', top: -4, bottom: -4, left: `calc(${Math.min(100, batas)}% - 1px)`, width: 2, background: 'var(--text-primary)' }} />}
    </div>
  )
}

export function KartuRingkasanProyek({ proyek, tanda = [], centang, ringkas = false, uang = true }: {
  proyek: Proyek
  /** Tanda tambahan yang tidak bergantung pada ringkasan. */
  tanda?: string[]
  /** Kotak centang saat memilih banyak; selama itu kartunya bukan tautan. */
  centang?: ReactNode
  /** Uang masuk, keluar, dan saldo; tidak ditampilkan untuk yang tugasnya hanya mengawasi. */
  uang?: boolean
  /** Hanya nama, realisasi pekerjaan, dan jumlah catatan. */
  ringkas?: boolean
}) {
  const q = useRingkasanProyek(proyek)
  const catatan = [...tanda, ...(q.data?.peringatan ?? [])]
  const realisasi = q.data && (
    <span className="ml-auto num">{formatPersen(q.data.ring.progresFisik)}
      {q.data.ring.mingguSekarang > 0 && <span className={`badge ${q.data.ring.deviasi < -5 ? 'bad' : q.data.ring.deviasi < 0 ? 'warn' : 'ok'} ml-1`}>{q.data.ring.deviasi > 0 ? '+' : ''}{formatPersen(q.data.ring.deviasi)}</span>}
    </span>
  )
  const isi = (
    <>
      <div className="flex items-start gap-2">
        {centang}
        <span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{proyek.nama_sekolah}</span>
        <span className="badge info ml-auto">{proyek.jenjang}</span>
      </div>
      {ringkas ? (
        <div className="space-y-1 text-xs">
          <div className="flex items-center gap-2">
            {catatan.length > 0 && <span className="badge warn" title={catatan.join(', ')}>{catatan.length} catatan</span>}
            {realisasi || <span className="ml-auto" role="status" style={{ color: 'var(--text-secondary)' }}>{q.isError ? 'Tidak bisa dimuat' : 'Memuat…'}</span>}
          </div>
          <Batang persen={q.data?.ring.progresFisik ?? 0} warna="var(--accent-primary)" />
        </div>
      ) : <>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        NPSN {proyek.npsn}{proyek.kabupaten ? ` · ${proyek.kabupaten}` : ''} · <span className="num">{formatRupiah(Number(proyek.nilai_bantuan))}</span>
      </p>
      {tanda.length > 0 && <ul className="flex flex-wrap gap-1" aria-label="Belum disiapkan">{tanda.map((x) => <li key={x}><span className="badge warn">{x}</span></li>)}</ul>}
      {q.isError && !q.data ? <p className="text-xs" role="status" style={{ color: 'var(--text-secondary)' }}>Ringkasan tidak bisa dimuat. Periksa internet, lalu muat ulang halaman.</p> : !q.data ? <div className="animate-pulse h-16" aria-label="Memuat ringkasan" /> : (
        <div className="space-y-2 text-xs">
          <div>
            <div className="flex"><span>Realisasi pekerjaan</span>
              {realisasi}</div>
            <Batang persen={q.data.ring.progresFisik} warna="var(--accent-primary)" />
          </div>
          <div>
            <div className="flex"><span>Realisasi dokumen</span><span className="ml-auto num">{q.data.dok.persen}%</span></div>
            <Batang persen={q.data.dok.persen} warna="var(--accent-line)" />
          </div>
          {q.data.peringatan.length > 0 && (
            <ul className="flex flex-wrap gap-1" aria-label="Perlu perhatian">
              {q.data.peringatan.map((x) => <li key={x}><span className="badge warn">{x}</span></li>)}
            </ul>
          )}
          {uang && <div className="flex flex-wrap gap-x-3">
            <span>Masuk <span className="num">{formatRupiah(q.data.kas.masuk)}</span></span>
            <span>Keluar <span className="num">{formatRupiah(q.data.kas.keluar)}</span></span>
            <span>Saldo <span className="num font-semibold">{formatRupiah(q.data.kas.saldo)}</span></span>
          </div>}
        </div>
      )}
      </>}
    </>
  )
  // Yang diseret kartunya, bukan alamat tautannya
  return centang ? <div className="list-row space-y-2">{isi}</div>
    : <Link to={`/proyek/${proyek.id}`} draggable={false} className="list-row block space-y-2">{isi}</Link>
}

/** Ringkasan semua proyek (dipakai kartu angka & saringan daftar proyek). */
export function useRingkasanSemua(proyek: Proyek[]) {
  const hasil = useQueries({ queries: proyek.map(opsiRingkasan) })
  return {
    ringkas: new Map(proyek.flatMap((p, i) => (hasil[i]?.data ? [[p.id, hasil[i].data!] as const] : []))),
    /** Masih ada yang dimuat: angka gabungan belum boleh ditampilkan. */
    memuat: hasil.some((h) => h.isPending),
  }
}
