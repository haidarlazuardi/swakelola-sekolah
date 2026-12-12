// Widget dashboard per proyek: realisasi pekerjaan, realisasi dokumen, cashflow.
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { Proyek } from '../../lib/db-types'
import { formatRupiah } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { ambilRab } from '../ahsp-rab/api-rab'
import { ambilCco } from '../cco/api-cco'
import { ambilKeuangan } from '../keuangan/api-keuangan'
import { ambilPengawasan } from '../pengawasan/api-pengawasan'
import { formatPersen, hariIniIso, ringkasProgres } from '../pengawasan/ringkas'
import { arusKas, statusDokumen } from './dashboard-core'

async function ambilRingkasan(p: Proyek) {
  const [rab, pg, keu, cco, foto] = await Promise.all([
    ambilRab(p.id), ambilPengawasan(p.id), ambilKeuangan(p.id), ambilCco(p.id),
    supabase.from('foto').select('tahap').eq('proyek_id', p.id).then((r) => (r.data ?? []) as { tahap: string }[]),
  ])
  const ring = ringkasProgres(rab, pg, p, hariIniIso())
  const dok = statusDokumen({
    statusRab: p.status_rab, adaJadwal: pg.jadwal.length > 0, adaMc0: !!pg.mc0, jumlahHarian: pg.harian.length,
    adaDanaMasuk: keu.transaksi.some((t) => t.jenis === 'masuk'), fotoTahap: [...new Set(foto.map((f) => f.tahap))],
    progresFisik: ring.progresFisik, ccoUsulan: cco.cco.filter((c) => c.status === 'usulan').length,
  })
  return { ring, dok, kas: arusKas(keu.transaksi) }
}

const opsiRingkasan = (p: Proyek) => ({ queryKey: ['ringkasan', p.id], queryFn: () => ambilRingkasan(p), staleTime: 60_000 })
export const useRingkasanProyek = (p: Proyek) => useQuery(opsiRingkasan(p))

function Batang({ persen, warna }: { persen: number; warna: string }) {
  return (
    <div style={{ height: 6, background: 'var(--bg-hover)', borderRadius: 3 }} aria-hidden="true">
      <div style={{ width: `${Math.max(0, Math.min(100, persen))}%`, height: 6, borderRadius: 3, background: warna }} />
    </div>
  )
}

export function KartuRingkasanProyek({ proyek }: { proyek: Proyek }) {
  const q = useRingkasanProyek(proyek)
  return (
    <Link to={`/proyek/${proyek.id}`} className="list-row block space-y-2">
      <div className="flex items-start gap-2">
        <span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{proyek.nama_sekolah}</span>
        <span className="badge info ml-auto">{proyek.jenjang}</span>
      </div>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        NPSN {proyek.npsn}{proyek.kabupaten ? ` · ${proyek.kabupaten}` : ''} · <span className="num">{formatRupiah(Number(proyek.nilai_bantuan))}</span>
      </p>
      {!q.data ? <div className="animate-pulse h-16" aria-label="Memuat ringkasan" /> : (
        <div className="space-y-2 text-xs">
          <div>
            <div className="flex"><span>Realisasi pekerjaan</span>
              <span className="ml-auto num">{formatPersen(q.data.ring.progresFisik)}
                {q.data.ring.mingguSekarang > 0 && <span className={`badge ${q.data.ring.deviasi < -5 ? 'bad' : q.data.ring.deviasi < 0 ? 'warn' : 'ok'} ml-1`}>{q.data.ring.deviasi > 0 ? '+' : ''}{formatPersen(q.data.ring.deviasi)}</span>}
              </span></div>
            <Batang persen={q.data.ring.progresFisik} warna="var(--accent-primary)" />
          </div>
          <div>
            <div className="flex"><span>Realisasi dokumen</span><span className="ml-auto num">{q.data.dok.persen}%</span></div>
            <Batang persen={q.data.dok.persen} warna="var(--accent-line)" />
          </div>
          <div className="flex flex-wrap gap-x-3">
            <span>Masuk <span className="num">{formatRupiah(q.data.kas.masuk)}</span></span>
            <span>Keluar <span className="num">{formatRupiah(q.data.kas.keluar)}</span></span>
            <span>Saldo <span className="num font-semibold">{formatRupiah(q.data.kas.saldo)}</span></span>
          </div>
        </div>
      )}
    </Link>
  )
}

/** Angka total semua proyek di atas daftar. */
export function TotalSemuaProyek({ proyek }: { proyek: Proyek[] }) {
  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
      <Angka label="Jumlah proyek" nilai={String(proyek.length)} />
      <Angka label="Total nilai bantuan" nilai={formatRupiah(proyek.reduce((s, p) => s + Number(p.nilai_bantuan), 0))} />
      <TotalDariRingkasan proyek={proyek} />
    </div>
  )
}

function TotalDariRingkasan({ proyek }: { proyek: Proyek[] }) {
  const hasil = useQueries({ queries: proyek.map(opsiRingkasan) }).map((q) => q.data)
  const siap = hasil.filter((h): h is NonNullable<typeof h> => !!h)
  const masuk = siap.reduce((s, h) => s + h.kas.masuk, 0)
  const keluar = siap.reduce((s, h) => s + h.kas.keluar, 0)
  const rata = siap.length ? Math.round((siap.reduce((s, h) => s + h.ring.progresFisik, 0) / siap.length) * 100) / 100 : 0
  return (
    <>
      <Angka label="Dana masuk / terpakai" nilai={`${formatRupiah(masuk)} / ${formatRupiah(keluar)}`} />
      <Angka label="Rata-rata progres fisik" nilai={formatPersen(rata)} />
    </>
  )
}

function Angka({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="card space-y-1">
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      <p className="font-semibold num text-sm">{nilai}</p>
    </div>
  )
}
