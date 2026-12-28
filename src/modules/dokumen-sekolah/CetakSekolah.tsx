// Dokumen administrasi pihak sekolah, cetak A4 (PDF) + Excel: Kuitansi BOSP, Laporan Pendahuluan, Laporan Kemajuan, BAST.
import { lengkapDulu } from '../../layout/arahkan'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import { angkaRupiah } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { useCco } from '../cco/api-cco'
import { usePengawas } from '../dokumen/CetakLanjutan'
import { HalamanA4 } from '../dokumen/HalamanA4'
import { judulProgram, KopSurat } from '../dokumen/KopSekolah'
import { JudulDok } from '../dokumen/TeksUbah'
import { namaFileDokumen } from '../dokumen/nama-file'
import { unduhBuffer } from '../ahsp-rab/excel-io'
import { useKeuangan } from '../keuangan/api-keuangan'
import { nilaiKontrakAkhir, rincianTotal } from '../keuangan/anggaran-core'
import { denganNomor } from '../keuangan/kuitansi-core'
import { akhirBulan } from '../keuangan/tutup-core'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { usePengawasan } from '../pengawasan/api-pengawasan'
import { hariIniIso, rekapPerMenu, ringkasProgres, volumeKontrak } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { useDokumenSekolah, type JenisDokSekolah } from './api-dokumen-sekolah'
import { bastKeExcel, kemajuanKeExcel, kuitansiKeExcel, pendahuluanKeExcel } from './excel-sekolah'
import { muatGambarJpeg } from './gambar-excel'
import { ccoTerakhir, danaMasukPertama } from './sekolah-core'
import { susunBast, susunKemajuan, susunKuitansi, susunPendahuluan, type DataKuitansi } from './susun'
import type { Foto } from '../../lib/db-types'

const Memuat = () => <div className="card animate-pulse h-40" aria-label="Memuat" />
const xlsx = (nama: string) => nama.replace(/\.pdf$/, '.xlsx')

function TombolExcel({ buat, siap = true, kosong }: { buat: () => Promise<{ buf: ArrayBuffer; nama: string }>; siap?: boolean; /** Alasan belum ada isinya; tombol tetap bisa diklik dan menunjuk ke `#excel-kosong`. */ kosong?: string | false }) {
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  return (
    <div className="no-print flex flex-wrap items-center justify-end gap-2 mb-2">
      {galat && <span className="field-error" role="alert">{galat}</span>}
      <button type="button" className="btn btn-sm" disabled={proses || !siap} onClick={async () => {
        if (!lengkapDulu([!!kosong, kosong || '', '#excel-kosong'])) return
        setProses(true); setGalat(null)
        try { const { buf, nama } = await buat(); unduhBuffer(buf, nama) } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal membuat Excel') } finally { setProses(false) }
      }}>{proses ? 'Menyiapkan Excel…' : 'Unduh Excel'}</button>
    </div>
  )
}

// ---------- Kuitansi BOSP ----------
function LembarKuitansi({ k }: { k: DataKuitansi }) {
  return (
    <div className="kuitansi">
      <table className="dok-identitas kuitansi-kode"><tbody>
        <tr><td>No. Buku</td><td>:</td><td>{k.nomorBuku}</td></tr>
        <tr><td>Kode Rekening</td><td>:</td><td>{k.kodeRekening}</td></tr>
        <tr><td>Kode Kegiatan</td><td>:</td><td>{k.kodeKegiatan}</td></tr>
      </tbody></table>
      <p className="dok-judul kuitansi-judul">{k.judul}</p>
      <table className="kuitansi-isian"><tbody>
        <tr><td><em>Sudah Terima dari</em></td><td>:</td><td>{k.dari}</td></tr>
        <tr><td><em>Banyaknya Uang</em></td><td>:</td><td><div className="kuitansi-kotak"><strong><em>{k.terbilang}</em></strong></div></td></tr>
        <tr><td><em>Untuk Pembayaran</em></td><td>:</td><td>{k.untuk}</td></tr>
        <tr><td><em>Terbilang Rp</em></td><td>:</td><td><div className="kuitansi-kotak kuitansi-angka"><strong><em>{angkaRupiah(k.nominal)}</em></strong></div></td></tr>
      </tbody></table>
      <div className="kuitansi-ttd">
        <div><p>&nbsp;</p><p><strong>Lunas Dibayar</strong></p><p>{k.dari}</p><div className="ttd-ruang" />
          <p className="ttd-nama">{k.bendahara.nama || '(..............................)'}</p>{k.bendahara.nip && <p>NIP. {k.bendahara.nip}</p>}</div>
        <div><p>{k.tempatTanggal}</p><p><strong>Yang Menerima</strong></p><p>{k.penerima || '……………………'}</p><div className="ttd-ruang" />
          <p className="ttd-nama">{k.wakil.nama || '(..............................)'}</p>{k.wakil.jabatan && <p>{k.wakil.jabatan}</p>}</div>
      </div>
      <div className="kuitansi-mengetahui">
        <p>Mengetahui,</p><p>{k.mengetahui}</p><div className="ttd-ruang" />
        <p className="ttd-nama">{k.kepala.nama || '(..............................)'}</p>{k.kepala.nip && <p>NIP. {k.kepala.nip}</p>}
      </div>
    </div>
  )
}

export function HalamanCetakKuitansi() {
  const { id, trxId } = useParams()
  const p = useProyek(id)
  const k = useKeuangan(id!)
  if (p.isLoading || k.isLoading) return <Memuat />
  if (!p.data || !k.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const t = denganNomor(k.data.transaksi).find((x) => x.id === trxId && x.jenis === 'keluar')
  if (!t) return <GalatMuat teks="Transaksi pengeluaran tidak ditemukan." />
  const d = susunKuitansi({ proyek: p.data.proyek, pejabat: p.data.pejabat, nomorBuku: t.nomor_bukti, trx: t })
  const nama = namaFileDokumen('Kuitansi', p.data.proyek.nama_sekolah, d.nomorBuku)
  return (
    <HalamanA4 polos namaFile={nama}>
      <TombolExcel buat={async () => ({ buf: await kuitansiKeExcel([d]), nama: xlsx(nama) })} />
      <LembarKuitansi k={d} />
    </HalamanA4>
  )
}

/** Semua kuitansi satu bulan dalam sekali cetak, satu kuitansi per halaman. */
export function HalamanCetakSemuaKuitansi() {
  const { id, bulan } = useParams()
  const p = useProyek(id)
  const k = useKeuangan(id!)
  if (p.isLoading || k.isLoading) return <Memuat />
  if (!p.data || !k.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const { proyek, pejabat } = p.data
  const daftar = denganNomor(k.data.transaksi).filter((t) => t.jenis === 'keluar' && t.tanggal >= `${bulan}-01` && t.tanggal <= akhirBulan(bulan!))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.nomor_bukti.localeCompare(b.nomor_bukti, 'id', { numeric: true }))
    .map((t) => ({ id: t.id, d: susunKuitansi({ proyek, pejabat, nomorBuku: t.nomor_bukti, trx: t }) }))
  const nama = namaFileDokumen('Semua Kuitansi', proyek.nama_sekolah, bulan)
  return (
    <HalamanA4 polos namaFile={nama}>
      <TombolExcel kosong={!daftar.length && 'Tidak ada pengeluaran di bulan ini, jadi belum ada kuitansi untuk diunduh.'} buat={async () => ({ buf: await kuitansiKeExcel(daftar.map((x) => x.d)), nama: xlsx(nama) })} />
      {daftar.length === 0 && <p id="excel-kosong">Tidak ada pengeluaran di bulan ini.</p>}
      {daftar.map((x, i) => <div key={x.id} style={i ? { breakBefore: 'page' } : undefined}><LembarKuitansi k={x.d} /></div>)}
    </HalamanA4>
  )
}

// ---------- Data bersama laporan sekolah ----------
function useDataSekolah() {
  const { id } = useParams()
  const p = useProyek(id)
  const r = useRab(id!)
  const g = usePengawasan(id!)
  const k = useKeuangan(id!)
  const c = useCco(id!)
  const f = useFoto(id!)
  const dok = useDokumenSekolah(id!)
  const pengawas = usePengawas(id!)
  const memuat = [p, r, g, k, c, f, dok].some((q) => q.isLoading)
  const ada = p.data && r.data && g.data && k.data && c.data && dok.data
  return { memuat, d: ada ? { proyek: p.data!.proyek, pejabat: p.data!.pejabat, rab: r.data!, pg: g.data!, k: k.data!, cco: c.data!, foto: f.data ?? [], dok: dok.data!, pengawas } : null }
}
type DataSekolah = NonNullable<ReturnType<typeof useDataSekolah>['d']>

function Bingkai({ children }: { children: (d: DataSekolah) => ReactNode }) {
  const { memuat, d } = useDataSekolah()
  if (memuat) return <Memuat />
  if (!d) return <GalatMuat teks="Data tidak bisa dimuat." />
  return <>{children(d)}</>
}

/** Hanya CCO yang sudah ada pada tanggal dokumen, supaya cetak ulang tidak berubah karena CCO sesudahnya. */
const ccoSampai = (d: DataSekolah, tanggal: string) => d.cco.cco.filter((c) => c.tanggal <= tanggal)
const dokDari = (d: DataSekolah, j: JenisDokSekolah) => { const x = d.dok.get(j); return x ? { nomor: x.nomor, tanggal: x.tanggal } : undefined }
const fotoMenu = (foto: Foto[], menuId: string, tahap: Foto['tahap']) =>
  foto.filter((x) => x.menu_id === menuId && x.tahap === tahap).sort((a, b) => (a.arah ?? 9) - (b.arah ?? 9) || String(a.diambil_pada).localeCompare(String(b.diambil_pada)))

// ---------- Laporan Pendahuluan (versi sekolah) ----------
export function HalamanCetakPendahuluanSekolah() {
  return <Bingkai>{(d) => <Pendahuluan d={d} />}</Bingkai>
}

function Pendahuluan({ d }: { d: DataSekolah }) {
  const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
  const kontrak = nilaiKontrakAkhir(d.rab, { cco: [], item: [] })
  const isi = susunPendahuluan({ proyek: d.proyek, pejabat: d.pejabat, menu, nilai: kontrak.perMenu, rincian: rincianTotal(kontrak), total: kontrak.total, danaMasuk: danaMasukPertama(d.k.transaksi), pengawas: d.pengawas.nama })
  const foto = menu.flatMap((m) => fotoMenu(d.foto, m.id, 'nol').slice(0, 6).map((f) => ({ menu: m.nama, f })))
  const url = useUrlTanda(foto.map((x) => x.f.path_thumb).filter(Boolean))
  const nama = namaFileDokumen('Laporan Pendahuluan Sekolah', d.proyek.nama_sekolah)
  let no = 0
  return (
    <HalamanA4 namaFile={nama}>
      <TombolExcel buat={async () => {
        const g = await Promise.all(foto.map((x) => muatGambarJpeg(url.data?.get(x.f.path_thumb))))
        return { buf: await pendahuluanKeExcel(isi, d.proyek, foto.map((x, i) => ({ menu: x.menu, arah: x.f.arah, gambar: g[i] }))), nama: xlsx(nama) }
      }} siap={foto.length === 0 || !!url.data} />
      {judulProgram(d.proyek).map((j) => <p key={j} className="dok-judul" style={{ margin: 0 }}>{j}</p>)}
      <JudulDok teks="LAPORAN PENDAHULUAN (0%)" />
      <table className="dok-identitas"><tbody>{isi.identitas.map(([l, v]) => <tr key={l}><td>{l}</td><td>:</td><td>{v}</td></tr>)}</tbody></table>
      <p className="dok-subjudul">1. Bantuan yang diterima sekolah adalah</p>
      <table className="dok-tabel">
        <thead><tr><th>No</th><th>Bantuan yang Diterima</th><th>Jumlah</th><th>Satuan</th><th>Nilai (Rp)</th><th>Keterangan</th></tr></thead>
        <tbody>
          {isi.bantuan.kelompok.map((k) => [
            <tr key={k.kategori}><td /><td colSpan={5}><strong>{k.label}</strong></td></tr>,
            ...k.baris.map((b, i) => <tr key={b.id}><td className="dok-tengah">{i + 1}</td><td>{b.nama}</td><td className="dok-tengah">{b.jumlah}</td><td className="dok-tengah">{b.satuan}</td><td className="num">{angkaRupiah(b.nilai)}</td><td /></tr>),
          ])}
          {isi.bantuan.rincian.map((x) => <tr key={x.label}><td colSpan={4}>{x.label}</td><td className="num">{angkaRupiah(x.nilai)}</td><td /></tr>)}
          <tr className="dok-total"><td colSpan={4}>{isi.bantuan.rincian.length ? 'Nilai bantuan' : 'Jumlah'}</td><td className="num">{angkaRupiah(isi.bantuan.total)}</td><td /></tr>
        </tbody>
      </table>
      <table className="dok-identitas" style={{ marginTop: '3mm' }}><tbody>
        {isi.isian.map(([l, v], i) => <tr key={l}><td>{i + 2}. {l}</td><td>:</td><td>{v}</td></tr>)}
      </tbody></table>
      <table className="dok-tabel dok-penutup" style={{ marginTop: '4mm' }}>
        <thead><tr><th>Nama</th><th>Jabatan</th><th style={{ width: '40%' }}>Tanda tangan</th></tr></thead>
        <tbody>{isi.ttd.map((t) => <tr key={t.jabatan} style={{ height: '16mm' }}><td>{t.nama || '……………………'}</td><td>{t.jabatan}</td><td /></tr>)}</tbody>
      </table>
      <div className="dok-halaman-baru" />
      <JudulDok kunci="judul-foto" teks="DOKUMENTASI LAPORAN PENDAHULUAN" />
      <p className="dok-tengah">{d.proyek.nama_sekolah}</p>
      {foto.length === 0 ? <p>Belum ada foto bertanda 0% per ruang di galeri proyek.</p> : (
        <table className="dok-tabel">
          <thead><tr><th>No</th><th>Ketersediaan</th><th>Catatan</th><th style={{ width: '45%' }}>Foto Dokumentasi</th></tr></thead>
          <tbody>{foto.map((x) => {
            const src = url.data?.get(x.f.path_thumb)
            return <tr key={x.f.id}><td className="dok-tengah">{++no}</td><td>{x.menu}</td><td>Foto arah {x.f.arah ?? '-'}</td>
              <td>{src ? <img src={src} alt={`${x.menu} arah ${x.f.arah ?? '-'}`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : '—'}</td></tr>
          })}</tbody>
        </table>
      )}
    </HalamanA4>
  )
}

// ---------- Laporan Kemajuan (pernyataan KS) ----------
export function HalamanCetakKemajuanSekolah() {
  return <Bingkai>{(d) => <Kemajuan d={d} />}</Bingkai>
}

function Kemajuan({ d }: { d: DataSekolah }) {
  const dok = dokDari(d, 'kemajuan')
  const tanggal = dok?.tanggal ?? hariIniIso()
  const ring = ringkasProgres(d.rab, d.pg, d.proyek, tanggal, volumeKontrak(ccoSampai(d, tanggal), d.cco.item))
  const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
  const isi = susunKemajuan({ proyek: d.proyek, pejabat: d.pejabat, menu, dok, persen: ring.progresFisik })
  // Per ruang: pasangan foto 0% dan ≥50% menurut arah 1–6
  const pasangan = menu.flatMap((m) => {
    const nol = fotoMenu(d.foto, m.id, 'nol')
    const lima = fotoMenu(d.foto, m.id, 'lima_puluh')
    return [1, 2, 3, 4, 5, 6].map((a) => ({ menu: m.nama, arah: a, nol: nol.find((x) => x.arah === a), akhir: lima.find((x) => x.arah === a) }))
      .filter((x) => x.nol || x.akhir)
  })
  const url = useUrlTanda(pasangan.flatMap((x) => [x.nol?.path_thumb, x.akhir?.path_thumb]).filter((x): x is string => !!x))
  const src = (f?: Foto) => (f ? url.data?.get(f.path_thumb) : undefined)
  const nama = namaFileDokumen('Laporan Kemajuan Sekolah', d.proyek.nama_sekolah, dok?.tanggal ?? undefined)
  return (
    <HalamanA4 namaFile={nama}>
      <TombolExcel buat={async () => {
        const g = await Promise.all(pasangan.map(async (x) => ({ menu: `${x.menu} · arah ${x.arah}`, nol: await muatGambarJpeg(src(x.nol)), akhir: await muatGambarJpeg(src(x.akhir)) })))
        return { buf: await kemajuanKeExcel(isi, d.proyek, g), nama: xlsx(nama) }
      }} siap={pasangan.length === 0 || !!url.data} />
      <KopSurat proyek={d.proyek} />
      <JudulDok teks="LAPORAN KEMAJUAN PENYELESAIAN PEKERJAAN" style={{ marginBottom: 0 }} />
      <p className="dok-tengah">NOMOR {isi.nomor}</p>
      <p>{isi.pembuka}</p>
      <table className="dok-identitas"><tbody>{isi.identitas.map(([l, v]) => <tr key={l}><td>{l}</td><td>:</td><td>{v}</td></tr>)}</tbody></table>
      <p>Dengan ini menyatakan sebagai berikut:</p>
      <ol>{isi.pernyataan.map((x) => <li key={x} style={{ textAlign: 'justify', marginBottom: '2mm' }}>{x}</li>)}</ol>
      <p>{isi.penutup}</p>
      <div className="dok-penutup kuitansi-mengetahui" style={{ marginLeft: '50%' }}>
        <p>{isi.tempatTanggal}</p><p>{isi.jabatanTtd}</p><div className="ttd-ruang" />
        <p className="ttd-nama">{isi.kepala.nama || '(..............................)'}</p><p>NIP. {isi.kepala.nip || '……………………'}</p>
      </div>
      <div className="dok-halaman-baru" />
      <JudulDok kunci="judul-foto" teks="FOTO-FOTO KEMAJUAN PEKERJAAN" />
      {pasangan.length === 0 ? <p>Belum ada foto bertanda 0% dan 50% per ruang di galeri.</p> : (
        <table className="dok-tabel">
          <thead><tr><th>Ruang</th><th>Foto kondisi 0%</th><th>Foto progres ≥50%</th></tr></thead>
          <tbody>{pasangan.map((x) => (
            <tr key={`${x.menu}-${x.arah}`}><td>{x.menu}<br />Arah {x.arah}</td>
              {[x.nol, x.akhir].map((f, i) => <td key={i} style={{ width: '40%' }}>{src(f) ? <img src={src(f)} alt={`${x.menu} arah ${x.arah} ${i ? '50%' : '0%'}`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : '—'}</td>)}
            </tr>
          ))}</tbody>
        </table>
      )}
    </HalamanA4>
  )
}

// ---------- BAST hasil pekerjaan ----------
export function HalamanCetakBast() {
  const { pihak } = useParams()
  if (pihak !== 'p2sp' && pihak !== 'dinas') return <GalatMuat teks="Jenis BAST tidak dikenal." />
  return <Bingkai>{(d) => <Bast d={d} pihak={pihak} />}</Bingkai>
}

function Bast({ d, pihak }: { d: DataSekolah; pihak: 'p2sp' | 'dinas' }) {
  const dok = dokDari(d, pihak === 'p2sp' ? 'bast_p2sp' : 'bast_dinas')
  const tanggal = dok?.tanggal ?? hariIniIso()
  const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
  const ring = ringkasProgres(d.rab, d.pg, d.proyek, tanggal, volumeKontrak(ccoSampai(d, tanggal), d.cco.item))
  const progresMenu = new Map(rekapPerMenu(menu, ring.item, ring.item).map((x) => [x.menu.id, x.progresIni]))
  const cco = ccoTerakhir(ccoSampai(d, tanggal))
  const kontrak = nilaiKontrakAkhir(d.rab, { cco: ccoSampai(d, tanggal), item: d.cco.item })
  const isi = susunBast({ proyek: d.proyek, pejabat: d.pejabat, menu, pihak, dok, progresMenu,
    progres: ring.progresFisik, nilaiAkhir: kontrak, rincian: rincianTotal(kontrak), cco: cco ? { nomor: cco.nomor, tanggal: cco.tanggal } : null })
  const nama = namaFileDokumen(pihak === 'p2sp' ? 'BAST P2SP ke Kepala Sekolah' : 'BAST Sekolah ke PPK', d.proyek.nama_sekolah, dok?.tanggal ?? undefined)
  return (
    <HalamanA4 namaFile={nama}>
      <TombolExcel buat={async () => ({ buf: await bastKeExcel(isi), nama: xlsx(nama) })} />
      <KopSurat proyek={d.proyek} />
      <JudulDok teks={isi.judul} style={{ marginBottom: 0 }} />
      <p className="dok-tengah">Nomor: {isi.nomor}</p>
      {ring.progresFisik < 100 && <p className="dok-draf">BELUM 100%</p>}
      <p>{isi.pembuka}</p>
      {([['1.', isi.pihak1, 'PIHAK PERTAMA'], ['2.', isi.pihak2, 'PIHAK KEDUA']] as const).map(([no, p, peran]) => (
        <div key={peran} style={{ marginBottom: '2mm' }}>
          <table className="dok-identitas"><tbody>
            <tr><td>{no} Nama</td><td>:</td><td>{p.nama || '……………………'}</td></tr>
            {p.nip && <tr><td>NIP</td><td>:</td><td>{p.nip}</td></tr>}
            <tr><td>Jabatan</td><td>:</td><td>{p.jabatan}</td></tr>
            {p.alamat && <tr><td>Alamat</td><td>:</td><td>{p.alamat}</td></tr>}
          </tbody></table>
          <p>Selanjutnya disebut <strong>{peran}</strong>.</p>
        </div>
      ))}
      <p style={{ textAlign: 'justify' }}>{isi.dasar}</p>
      <table className="dok-tabel">
        <thead><tr><th>No</th><th>Uraian pekerjaan</th><th>Progres fisik</th><th>Nilai akhir (Rp)</th><th>Kondisi</th></tr></thead>
        <tbody>
          {isi.baris.map((b, i) => <tr key={b.uraian}><td className="dok-tengah">{i + 1}</td><td>{b.uraian}</td>
            <td className="num">{b.progres == null ? '' : `${b.progres.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`}</td><td className="num">{angkaRupiah(b.nilai)}</td><td className="dok-tengah">{b.kondisi}</td></tr>)}
          {isi.rincian.map((x) => <tr key={x.label}><td colSpan={3}>{x.label}</td><td className="num">{angkaRupiah(x.nilai)}</td><td /></tr>)}
          <tr className="dok-total"><td colSpan={3}>{isi.rincian.length ? 'Nilai akhir' : 'Jumlah'}</td><td className="num">{angkaRupiah(isi.total)}</td><td /></tr>
        </tbody>
      </table>
      <p className="dok-terbilang">Terbilang: <em>{isi.terbilang}</em></p>
      {isi.penutup.map((x) => <p key={x} style={{ textAlign: 'justify' }}>{x}</p>)}
      <div className="dok-penutup kuitansi-ttd">
        <div><p>&nbsp;</p><p><strong>PIHAK PERTAMA</strong></p><div className="ttd-ruang" /><p className="ttd-nama">{isi.pihak1.nama || '(..............................)'}</p>{isi.pihak1.nip && <p>NIP. {isi.pihak1.nip}</p>}</div>
        <div><p>{isi.tempatTanggal}</p><p><strong>PIHAK KEDUA</strong></p><div className="ttd-ruang" /><p className="ttd-nama">{isi.pihak2.nama || '(..............................)'}</p>{isi.pihak2.nip && <p>NIP. {isi.pihak2.nip}</p>}</div>
      </div>
    </HalamanA4>
  )
}
