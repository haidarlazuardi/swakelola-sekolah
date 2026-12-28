// Dokumen perencanaan dari RAB: BOQ (daftar kuantitas tanpa harga), RPD (rencana penggunaan dana; penarikan dana per minggu), RKS.
import { GalatMuat } from '../../layout/GalatMuat'
import { useContext, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { angkaRupiah, formatRupiah, satuanTampil, formatTanggal } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { formatDes } from '../ahsp-rab/desimal'
import { LABEL_KATEGORI } from '../ahsp-rab/rab-tabel-core'
import { itemManagement, keBarisRab, nilaiPerMenu } from '../ahsp-rab/rab-data'
import type { NilaiTkdn } from '../ahsp-rab/tkdn-core'
import { usePengawasan } from '../pengawasan/api-pengawasan'
import { KurvaS } from '../pengawasan/KurvaS'
import { ringkasProgres } from '../pengawasan/ringkas'
import { masaPelaksanaan, rencanaDana, susunRpd, susunRks } from '../perencanaan/perencanaan-core'
import { useRpd } from '../perencanaan/api-rpd'
import { persenTkdn, tkdnRpd } from '../perencanaan/rpd-tkdn'
import { useKerusakan } from '../perencanaan/api-kerusakan'
import { adaTahap2, KELAS_RUSAK, klasifikasiKerusakan, rusakKomponen, sistemKomponen, tingkatKerusakan, type KomponenRusak } from '../perencanaan/kerusakan-core'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { usePetugas } from './usePetugas'
import { useProyek } from '../proyek/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4, KonteksBundel } from './HalamanA4'
import { KopSekolah } from './KopSekolah'
import { JudulDok } from './TeksUbah'
import { namaFileDokumen } from './nama-file'

const TTD = [{ judul: 'Ketua P2SP', peran: 'ketua_p2sp' as const }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' as const }]
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

interface D { proyek: Proyek; pejabat: PejabatProyek[]; rab: DataRab }

function Bingkai({ jenis, perluJadwal, orientasi, children }: { jenis: string; perluJadwal?: boolean; orientasi?: 'portrait' | 'landscape'; children: (d: D, x: { pg?: ReturnType<typeof usePengawasan>['data'] }) => ReactNode }) {
  const { id } = useParams()
  const qP = useProyek(id)
  const qR = useRab(id)
  const qG = usePengawasan(id!)
  if (qP.isLoading || qR.isLoading || (perluJadwal && qG.isLoading)) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!qP.data || !qR.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const d = { proyek: qP.data.proyek, pejabat: qP.data.pejabat, rab: qR.data }
  return <HalamanA4 namaFile={namaFileDokumen(jenis, d.proyek.nama_sekolah)} orientasi={orientasi}>{children(d, { pg: qG.data })}</HalamanA4>
}

function Judul({ d, judul }: { d: D; judul: string }) {
  return (
    <>
      <KopSekolah proyek={d.proyek} />
      <JudulDok teks={judul} />
      {d.proyek.status_rab === 'draf' && <p className="dok-draf">DRAF</p>}
    </>
  )
}

export function HalamanCetakBoq() {
  return (
    <Bingkai jenis="BOQ">
      {(d) => {
        const baris = keBarisRab(d.rab.item, d.rab.komponen)
        return (
          <div>
            <Judul d={d} judul="DAFTAR KUANTITAS PEKERJAAN (BILL OF QUANTITY)" />
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Uraian Pekerjaan</th><th>Volume</th><th>Sat</th><th>Keterangan</th></tr></thead>
              <tbody>
                {[...d.rab.menu].sort((a, b) => a.urutan - b.urutan).map((m) => [
                  <tr key={m.id} className="dok-grup"><td colSpan={5}>{LABEL_KATEGORI[m.kategori]} · {m.nama} ({m.jumlah} {m.satuan})</td></tr>,
                  ...baris.filter((b) => b.menu_id === m.id).map((b, n) => (
                    <tr key={b.id}><td className="dok-tengah">{n + 1}</td><td>{b.uraian}</td>
                      <td className="num">{formatDes(b.volume)}</td><td className="dok-tengah">{satuanTampil(b.satuan)}</td><td /></tr>
                  )),
                ])}
              </tbody>
            </table>
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

const PROGRAM: Record<string, string> = { SD: 'SEKOLAH DASAR', SLB: 'SEKOLAH LUAR BIASA', 'TK-PAUD': 'PENDIDIKAN ANAK USIA DINI', SMP: 'SEKOLAH MENENGAH PERTAMA', SMA: 'SEKOLAH MENENGAH ATAS' }
const des2 = (n: number | null) => (n == null ? '' : n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
/** Rencana Penggunaan Dana format klien (A fisik, B administrasi, C mebelair). */
export function HalamanCetakRpd() {
  const { id } = useParams()
  const q = useRpd(id!)
  const bundel = useContext(KonteksBundel)
  return (
    <Bingkai jenis="RPD">
      {(d) => {
        if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
        const { menu, item, komponen } = d.rab
        const r = susunRpd({ menu, nilai: nilaiPerMenu(item, komponen), pengaturan: q.data?.pengaturan ?? null, rpdMenu: q.data?.menu ?? [], itemManagement: itemManagement(menu, item, komponen) })
        const tkdn = d.rab.pengaturan?.tkdn_aktif ? tkdnRpd(r, item, komponen) : null
        const nKolom = tkdn ? 7 : 5
        const pr = d.proyek
        const selTkdn = (t: NilaiTkdn | undefined) => tkdn && <><td className="dok-tengah">{persenTkdn(t)}</td><td className="num">{t?.nilai == null ? '' : angkaRupiah(t.nilai)}</td></>
        const bagian = (judul: string, baris: typeof r.a, sub: string, nilai: number, t: NilaiTkdn | undefined) => [
          <tr key={judul} className="dok-grup"><td colSpan={nKolom + 1}>{judul}</td></tr>,
          ...baris.map((b) => (
            <tr key={judul + b.no}><td className="dok-tengah">{b.no}</td><td>{b.uraian}</td><td className="dok-tengah">{b.volume == null ? '' : des2(b.volume)}</td>
              <td className="dok-tengah">{satuanTampil(b.satuan)}</td><td className="dok-tengah">{b.hargaSatuan == null ? '' : des2(b.hargaSatuan)}</td><td className="num">{angkaRupiah(b.jumlah)}</td>{selTkdn(tkdn?.baris.get(b))}</tr>
          )),
          <tr key={sub} className="dok-total"><td colSpan={5} style={{ textAlign: 'right' }}>{sub}</td><td className="num">{angkaRupiah(nilai)}</td>{selTkdn(t)}</tr>,
        ]
        return (
          <div>
            {q.isError && <p className="no-print field-error" role="alert">Isian RPD tersimpan tidak bisa dimuat; pratinjau memakai persen bawaan.</p>}
            {!bundel && <p className="no-print mb-4"><Link className="btn btn-sm" to={`/proyek/${id}/rab?tab=rpd`}>Buka tab RPD di RAB</Link></p>}
            <JudulDok teks="RENCANA PENGGUNAAN DANA" />
            <JudulDok kunci="judul-program" teks={`PROGRAM REVITALISASI ${PROGRAM[pr.jenjang] ?? 'SATUAN PENDIDIKAN'}`} style={{ marginTop: 0 }} />
            {pr.status_rab === 'draf' && <p className="dok-draf">DRAF</p>}
            <table className="dok-identitas"><tbody>
              <tr><td>NAMA SATUAN PENDIDIKAN</td><td>:</td><td>{pr.nama_sekolah}</td></tr>
              <tr><td>ALAMAT</td><td>:</td><td>{[pr.provinsi && `Prov ${pr.provinsi}`, pr.kabupaten].filter(Boolean).join(' - ')}</td></tr>
              <tr><td>MASA PELAKSANAAN</td><td>:</td><td>{masaPelaksanaan(pr.durasi_hari)}</td></tr>
            </tbody></table>
            <table className="dok-tabel">
              <thead><tr><th>NO.</th><th>URAIAN PEKERJAAN</th><th>VOLUME</th><th>SATUAN</th><th>HARGA SATUAN (Rp)</th><th>JUMLAH HARGA (Rp)</th>{tkdn && <><th>TKDN (%)</th><th>JUMLAH TKDN (Rp)</th></>}</tr></thead>
              <tbody>
                <tr><td /><td><strong>REKAPITULASI TOTAL:</strong></td><td /><td /><td /><td />{tkdn && <><td /><td /></>}</tr>
                {bagian('A. BIAYA PEMBANGUNAN FISIK', r.a, 'SUB TOTAL A', r.subA, tkdn?.subA)}
                {bagian('B. BIAYA ADMINISTRASI', r.b, 'SUB TOTAL B', r.subB, tkdn?.subB)}
                {bagian('C. BIAYA MEBELAIR', r.c, 'SUB TOTAL C', r.subC, tkdn?.subC)}
                <tr className="dok-total"><td colSpan={5} style={{ textAlign: 'right' }}>TOTAL KESELURUHAN</td><td className="num">{angkaRupiah(r.total)}</td>{selTkdn(tkdn?.total)}</tr>
                <tr className="dok-total"><td colSpan={5} style={{ textAlign: 'right' }}>TOTAL KESELURUHAN DIBULATKAN</td><td className="num">{angkaRupiah(r.dibulatkan)}</td>{tkdn && <><td /><td /></>}</tr>
              </tbody>
            </table>
            <p><em>Terbilang: {terbilang(r.dibulatkan)}</em></p>
            <div className="dok-penutup"><BlokTandaTangan kolom={[{ judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} pejabat={d.pejabat} lokasi={pr.kabupaten ?? undefined} tanggal={pr.tanggal_mulai ?? undefined} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakRpdMingguan() {
  return (
    <Bingkai jenis="Rencana Penarikan Dana" perluJadwal>
      {(d, { pg }) => {
        if (!pg || !pg.jadwal.length) return <p>Isi jadwal pekerjaan per item dulu (halaman Kurva S) untuk menyusun rencana penarikan dana.</p>
        const ring = ringkasProgres(d.rab, { harian: [], kegiatan: [], jadwal: pg.jadwal }, d.proyek, '1900-01-01')
        const total = Number(ring.total)
        const baris = rencanaDana(ring.rencana, total, d.proyek.tanggal_mulai)
        const perBulan = new Map<string, number>()
        for (const b of baris) if (b.mulai) perBulan.set(b.mulai.slice(0, 7), (perBulan.get(b.mulai.slice(0, 7)) ?? 0) + b.nilai)
        return (
          <div>
            <Judul d={d} judul="RENCANA PENARIKAN DANA PER MINGGU" />
            <p>Nilai RAB {formatRupiah(total)} (<em>{terbilang(total)}</em>), dibagi per minggu mengikuti bobot rencana jadwal pelaksanaan.</p>
            <table className="dok-tabel">
              <thead><tr><th>Minggu</th><th>Periode</th><th>Bobot rencana</th><th>Rencana dana (Rp)</th><th>Kumulatif (Rp)</th><th>Kumulatif</th></tr></thead>
              <tbody>
                {baris.map((b) => (
                  <tr key={b.minggu}><td className="dok-tengah">{b.minggu}</td><td className="dok-tengah">{b.mulai ? `${formatTanggal(b.mulai)} – ${formatTanggal(b.selesai)}` : '—'}</td>
                    <td className="num">{b.bobot.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%</td><td className="num">{angkaRupiah(b.nilai)}</td>
                    <td className="num">{angkaRupiah(b.kumulatif)}</td><td className="num">{b.kumulatifPersen.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%</td></tr>
                ))}
                <tr className="dok-total"><td colSpan={3}>Jumlah</td><td className="num">{angkaRupiah(total)}</td><td colSpan={2} /></tr>
              </tbody>
            </table>
            <p className="dok-subjudul">Rekap per bulan</p>
            <table className="dok-tabel">
              <thead><tr><th>Bulan</th><th>Rencana dana (Rp)</th></tr></thead>
              <tbody>{[...perBulan].map(([b, n]) => { const [y, m] = b.split('-').map(Number); return <tr key={b}><td>{BULAN[m - 1]} {y}</td><td className="num">{angkaRupiah(n)}</td></tr> })}</tbody>
            </table>
            <KurvaS rencana={ring.rencana} realisasi={[]} mingguSekarang={0} cetak />
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakRks() {
  return (
    <Bingkai jenis="RKS">
      {(d) => {
        const bab = susunRks(d.proyek, [...d.rab.item].sort((a, b) => a.urutan - b.urutan))
        return (
          <div>
            <Judul d={d} judul="RENCANA KERJA DAN SYARAT-SYARAT (RKS)" />
            {bab.map((b, n) => (
              <div key={b.judul} style={{ breakInside: 'avoid' }}>
                <p className="dok-subjudul">{n + 1}. {b.judul}</p>
                {b.lingkup && b.lingkup.length > 0 && (
                  <p style={{ fontSize: '9.5pt' }}>Lingkup pekerjaan (sesuai RAB): {b.lingkup.join('; ')}.</p>
                )}
                <ol style={{ paddingLeft: '6mm', listStyle: 'decimal' }}>{b.poin.map((p) => <li key={p}>{p}</li>)}</ol>
              </div>
            ))}
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

function FotoRuang0({ proyekId, menuId, nama }: { proyekId: string; menuId: string; nama: string }) {
  const f = useFoto(proyekId)
  const foto = (f.data ?? []).filter((x) => x.menu_id === menuId && x.tahap === 'nol')
    .sort((a, b) => (a.arah ?? 9) - (b.arah ?? 9)).slice(0, 6)
  const url = useUrlTanda(foto.map((x) => x.path_thumb).filter((x): x is string => !!x))
  if (!foto.length) return <p>Belum ada foto kondisi (tahap 0%) untuk ruang ini.</p>
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2mm' }}>
      {foto.map((x) => {
        const src = x.path_thumb ? url.data?.get(x.path_thumb) : undefined
        return (
          <figure key={x.id} style={{ margin: 0 }}>
            {src ? <img src={src} alt={`${nama} · kondisi · arah ${x.arah ?? '-'}`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : <div style={{ aspectRatio: '4 / 3' }} />}
            <figcaption style={{ fontSize: '8pt', textAlign: 'center' }}>Arah {x.arah ?? '-'}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

const fk = (f: number) => f.toFixed(2).replace('.', ',')
function kelompokSistem(k: KomponenRusak[]) {
  const urut = ['Struktur', 'Arsitektur', 'Utilitas'] as const
  return urut.map((sistem) => ({ sistem, komponen: k.filter((c) => sistemKomponen(c.nama) === sistem) })).filter((g) => g.komponen.length)
}
const p2 = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })

/** Formulir kerusakan format lama (11 komponen, satu per bangunan). Formulir baru ada di CetakKerusakan.tsx. */
export function HalamanCetakKerusakanLama() {
  const { id } = useParams()
  const qK = useKerusakan(id!)
  const perencana = usePetugas(id!, 'perencana')
  return (
    <Bingkai jenis="Penilaian Kerusakan" orientasi="landscape">
      {(d) => {
        const ada = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan).flatMap((m) => {
          const k = qK.data?.find((x) => x.menu_id === m.id)
          return k ? [{ m, k }] : []
        })
        if (!ada.length) return <p>Belum ada analisis kerusakan yang diisi.</p>
        return (
          <div>
            <Judul d={d} judul="REKAPITULASI PENILAIAN KERUSAKAN BANGUNAN" />
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Ruang</th><th>Tanggal survei</th><th>Tingkat kerusakan</th><th>Klasifikasi</th></tr></thead>
              <tbody>{ada.map(({ m, k }, n) => { const p = tingkatKerusakan(k.komponen); return <tr key={m.id}><td className="dok-tengah">{n + 1}</td><td>{LABEL_KATEGORI[m.kategori]} · {m.nama}</td><td className="dok-tengah">{formatTanggal(k.tanggal_survei)}</td><td className="num">{p2(p)}%</td><td className="dok-tengah">{klasifikasiKerusakan(p)}</td></tr> })}</tbody>
            </table>
            <p className="text-xs">Klasifikasi: ≤30% rusak ringan, &gt;30–45% rusak sedang, &gt;45–65% rusak berat, &gt;65% rusak total.</p>
            {ada.map(({ m, k }) => {
              const p = tingkatKerusakan(k.komponen)
              const idn = k.identitas ?? {}
              const pr = d.proyek
              const grup = kelompokSistem(k.komponen)
              return (
                <div key={m.id} className="dok-halaman-baru">
                  <JudulDok kunci="judul-formulir" teks="FORMULIR PENILAIAN KERUSAKAN BANGUNAN" style={{ textAlign: 'left' }} />
                  <table className="dok-identitas" aria-label={`Identitas bangunan ${m.nama}`}>
                    <tbody>
                      {([['Nama sekolah', pr.nama_sekolah], ['NPSN', pr.npsn], ['Nama bangunan', `${LABEL_KATEGORI[m.kategori]} · ${m.nama}`], ['NUP (no. urut perolehan)', idn.nup || '-'],
                        ['Alamat', pr.alamat || '-'], ['Kabupaten/Kota', pr.kabupaten || '-'], ['Provinsi', pr.provinsi || '-'], ['Koordinat', idn.koordinat || '-'],
                        ['Luas bangunan', idn.luas ? `${p2(idn.luas)} m²` : '-'], ['Jumlah lantai', idn.jumlah_lantai ? String(idn.jumlah_lantai) : '-'], ['Tanggal survei', formatTanggal(k.tanggal_survei)]] as const)
                        .map(([l, v]) => <tr key={l}><td>{l}</td><td>: {v}</td></tr>)}
                    </tbody>
                  </table>
                  <p><strong>Kondisi eksisting:</strong> {k.kondisi_eksisting || '—'}</p>
                  <table className="dok-tabel dok-tabel-rapat" aria-label={`Penilaian kerusakan ${m.nama}`}>
                    <thead>
                      <tr><th rowSpan={3}>No</th><th rowSpan={3}>Sistem</th><th rowSpan={3}>Komponen</th><th rowSpan={3}>Satuan</th><th rowSpan={3}>Volume seluruh komponen</th>
                        <th colSpan={KELAS_RUSAK.length + 1}>Tahap 2 – hitung volume kerusakan komponen berdasarkan klasifikasi kerusakan</th>
                        <th rowSpan={3}>Tahap 1 – pengamatan visual ada/tidaknya kerusakan dan indikasi dampak terhadap keselamatan</th>
                        <th colSpan={KELAS_RUSAK.length + 1}>Perhitungan tingkat kerusakan komponen</th><th rowSpan={3}>Bobot komponen</th><th rowSpan={3}>Tingkat kerusakan komponen thd massa bangunan</th></tr>
                      <tr>{KELAS_RUSAK.map((x) => <th key={x.label}>{x.label}</th>)}<th rowSpan={2}>Keterangan</th>
                        {KELAS_RUSAK.map((_, j) => <th key={j}>{j + 1}</th>)}<th rowSpan={2}>Total</th></tr>
                      <tr>{KELAS_RUSAK.map((_, j) => <th key={j}>{j + 1}</th>)}{KELAS_RUSAK.map((x) => <th key={x.label}>{fk(x.faktor)}</th>)}</tr>
                    </thead>
                    <tbody>
                      {grup.flatMap((g, gi) => g.komponen.map((c, i) => {
                        const r = rusakKomponen(c)
                        const t2 = adaTahap2(c)
                        return (
                          <tr key={`${g.sistem}${i}`}>
                            {i === 0 && <><td className="dok-tengah" rowSpan={g.komponen.length}>{gi + 1}</td><td rowSpan={g.komponen.length}>{g.sistem}</td></>}
                            <td>{c.nama}</td><td className="dok-tengah">{c.satuan ?? ''}</td><td className="num">{c.volume ? p2(c.volume) : ''}</td>
                            {KELAS_RUSAK.map((x, j) => <td key={x.label} className="num">{c.kelas?.[j] ? p2(c.kelas[j]) : ''}</td>)}
                            <td>{c.keterangan}</td><td>{c.tahap1 ?? ''}</td>
                            {KELAS_RUSAK.map((x, j) => <td key={x.label} className="num">{t2 ? fk(((c.kelas?.[j] ?? 0) / c.volume!) * x.faktor) : ''}</td>)}
                            <td className="num">{p2(r)}%</td><td className="num">{p2(c.bobot)}%</td><td className="num">{p2((c.bobot * r) / 100)}%</td>
                          </tr>
                        )
                      }))}
                      <tr className="dok-total"><td colSpan={5 + KELAS_RUSAK.length * 2 + 4}>Tingkat kerusakan bangunan · {klasifikasiKerusakan(p)}</td><td className="num">{p2(p)}%</td></tr>
                    </tbody>
                  </table>
                  <p className="dok-subjudul">Foto kondisi</p>
                  <FotoRuang0 proyekId={d.proyek.id} menuId={m.id} nama={m.nama} />
                </div>
              )
            })}
            <div className="dok-penutup"><BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined}
              kolom={[
                { judul: 'Petugas Survei', ...perencana },
                { pengantar: 'Mengetahui,', judul: 'Kepala Sekolah', peran: 'kepala_sekolah' },
                { pengantar: 'Mengetahui,', judul: `Kepala Dinas Pendidikan ${d.proyek.kabupaten || 'Kabupaten/Kota'}` },
              ]} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}
