// Cetak Formulir Penilaian Kerusakan Bangunan: satu lembar A4 potret per lantai, susunannya sama dengan Excel form-a-analisa-kerusakan.
import { useParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { useFormKerusakan, type FormKerusakan } from '../perencanaan/api-form-kerusakan'
import { hitungForm, KELAS_FORM, KOMPONEN_FORM, persen, TEKS_KESELAMATAN, teksPeriksa } from '../perencanaan/form-kerusakan-core'
import { useRab } from '../ahsp-rab/api-rab'
import { useProyek } from '../proyek/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { GambarBerkas } from './GambarBerkas'
import { HalamanA4 } from './HalamanA4'
import { namaFileDokumen } from './nama-file'
import { JudulDok } from './TeksUbah'

const dua = (n: number) => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const LEBAR = [4, 15.5, 19.5, 10, 11.6, 6.3, 6.3, 6.3, 6.3, 6.3, 6.3, 9.5, 12.5, 24.5, 5.7, 5.7, 5.7, 5.7, 5.7, 5.7, 6.4, 7.2, 11.4, 12]
// Kolom pertama tiap kelompok (tahap 2, tahap 1, perhitungan, total, bobot) dibatasi garis tebal
const AWAL_KELOMPOK = [5, 13, 14, 21, 22]
const HURUF_KELAS = ['Tdk Rusak', 'Sangat Ringan', 'Ringan', 'Sedang', 'Berat', 'Sangat Berat', 'Komponen Tdk Sesuai / Tdk Ada']
const besar = (t: string) => t.replace(/\b[a-z]/g, (h) => h.toUpperCase())

export function HalamanCetakKerusakan() {
  const { id, formId } = useParams()
  const qP = useProyek(id)
  const qR = useRab(id)
  const qF = useFormKerusakan(id!)
  if (qP.isLoading || qR.isLoading || qF.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!qP.data || !qR.data || !qF.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const { proyek, pejabat } = qP.data
  const urutan = new Map(qR.data.menu.map((m) => [m.id, m.urutan]))
  const form = qF.data.filter((f) => !formId || f.id === formId).sort((a, b) => (urutan.get(a.menu_id) ?? 0) - (urutan.get(b.menu_id) ?? 0) || a.lantai - b.lantai)
  const satu = formId ? form[0] : undefined
  return (
    <HalamanA4 namaFile={namaFileDokumen('Penilaian Kerusakan', proyek.nama_sekolah, satu && `${satu.identitas.nama_bangunan ?? ''} Lantai ${satu.lantai}`.trim())}>
      {form.length ? form.map((f, n) => <div key={f.id} className={n ? 'dok-halaman-baru' : undefined}><Lembar f={f} banyakLantai={f.lantai > 1 || (f.identitas.jumlah_lantai ?? 1) > 1 || qF.data!.some((x) => x.menu_id === f.menu_id && x.id !== f.id)} proyek={proyek} pejabat={pejabat} /></div>) : <p>Belum ada analisis kerusakan yang diisi.</p>}
    </HalamanA4>
  )
}

function Lembar({ f, banyakLantai, proyek, pejabat }: { f: FormKerusakan; banyakLantai: boolean; proyek: Proyek; pejabat: PejabatProyek[] }) {
  const h = hitungForm(f.isian)
  const idn = f.identitas
  const baris: [string, string | undefined | null][] = [
    ['Nama Sekolah', proyek.nama_sekolah], ['NPSN', proyek.npsn], ['Nama Bangunan', [idn.nama_bangunan, banyakLantai && `Lantai ${f.lantai}`].filter(Boolean).join(', ')],
    ['NUP (No Urut Perolehan)', idn.nup], ['Alamat', proyek.alamat], ['Kabupaten/Kota', proyek.kabupaten], ['Koordinat', idn.koordinat], ['Luas Bangunan', idn.luas ? `${angka(idn.luas)} m²` : ''],
  ]
  const kanan: Record<string, [string, string]> = {
    'NUP (No Urut Perolehan)': ['Tanggal Survei', formatTanggal(f.tanggal_survei)], 'Kabupaten/Kota': ['Provinsi', proyek.provinsi ?? ''],
    'Luas Bangunan': ['Jumlah Lantai', idn.jumlah_lantai ? String(idn.jumlah_lantai) : ''],
  }
  const bahaya = h.keselamatan === 'membahayakan' || h.keselamatan === 'tidak-membahayakan' ? besar(TEKS_KESELAMATAN[h.keselamatan]) : 'Cek Kerusakan Komponen Lain'
  return (
    <div className="fk">
      <JudulDok kunci="judul-formulir" teks="FORMULIR PENILAIAN KERUSAKAN BANGUNAN" />
      <table className="fk-identitas" aria-label="Identitas bangunan">
        <colgroup><col style={{ width: '32mm' }} /><col style={{ width: '3mm' }} /><col /><col style={{ width: '24mm' }} /><col style={{ width: '3mm' }} /><col style={{ width: '46mm' }} /></colgroup>
        <tbody>{baris.map(([l, v]) => (
          <tr key={l}><td>{l}</td><td>:</td><td className="fk-isi" colSpan={kanan[l] ? 1 : 4}>{v || ''}</td>
            {kanan[l] && <><td>{kanan[l][0]}</td><td>:</td><td className="fk-isi">{kanan[l][1]}</td></>}</tr>
        ))}</tbody>
      </table>
      <table className="fk-tabel" aria-label="Penilaian kerusakan">
        <colgroup>{LEBAR.map((w, i) => <col key={i} className={AWAL_KELOMPOK.includes(i) ? 'fk-batas-kolom' : undefined} style={{ width: `${(w / LEBAR.reduce((a, b) => a + b, 0)) * 100}%` }} />)}</colgroup>
        <thead>
          <tr>
            <th rowSpan={4}>NO</th><th rowSpan={4}>SISTEM</th><th rowSpan={4}>KOMPONEN</th><th rowSpan={4}>SATUAN</th><th rowSpan={4}>VOLUME SELURUH KOMPONEN</th>
            <th colSpan={8}>TAHAP 2 - HITUNG VOLUME KERUSAKAN KOMPONEN BERDASARKAN KLASIFIKASI KERUSAKAN</th>
            <th rowSpan={4}>TAHAP 1 - PENGAMATAN VISUAL ADA / TDKNYA KERUSAKAN DAN INDIKASI DAMPAK KERUSAKAN TERHADAP KESELAMATAN PEMANFAATAN RUANGAN / BANGUNAN</th>
            <th colSpan={8}>PERHITUNGAN TINGKAT KERUSAKAN KOMPONEN</th><th rowSpan={4}>BOBOT KOMPONEN</th><th rowSpan={4}>TINGKAT KERUSAKAN KOMPONEN THD MASSA BANGUNAN / RUANGAN</th>
          </tr>
          <tr><th rowSpan={2} className="fk-kecil">{HURUF_KELAS[0]}</th><th colSpan={5}>Rusak, dengan Tingkat Kerusakan:</th><th rowSpan={2} className="fk-kecil">{HURUF_KELAS[6]}</th><th rowSpan={3}>Keterangan</th>
            {KELAS_FORM.map((x, n) => <th key={x.label} rowSpan={2}>{n + 1}</th>)}<th rowSpan={3}>TOTAL</th></tr>
          <tr className="fk-kelas">{HURUF_KELAS.slice(1, 6).map((x) => <th key={x} className="fk-kecil">{x}</th>)}</tr>
          <tr>{KELAS_FORM.map((x, n) => <th key={x.label}>{n + 1}</th>)}{KELAS_FORM.map((x) => <th key={x.label} className="fk-kecil" style={{ fontWeight: 400 }}>{dua(x.faktor)}</th>)}</tr>
          <tr className="fk-nomor">{LEBAR.map((_, n) => <th key={n}>{n === 12 ? '' : `(${n < 12 ? n + 1 : n})`}</th>)}</tr>
        </thead>
        <tbody>
          {h.komponen.map((k, r) => {
            const d = k.def
            const awal = r === 0 || h.komponen[r - 1].def.sistem !== d.sistem
            const banyak = KOMPONEN_FORM.filter((x) => x.sistem === d.sistem).length
            const pct = d.satuan === '%'
            const kosong = k.periksa === 'kosong' || k.periksa === 'volume-kosong'
            return (
              <tr key={d.kode} className={awal ? 'fk-awal' : undefined}>
                {awal && <><td rowSpan={banyak}>{['Struktur', 'Arsitektur', 'Utilitas'].indexOf(d.sistem) + 1}</td><td rowSpan={banyak}>{d.sistem.toUpperCase()}</td></>}
                <td className="kiri">{d.nama}</td><td>{d.satuan}</td>
                <td>{d.pilihan ? '' : pct ? '100%' : k.isian.volume ? angka(k.isian.volume) : ''}</td>
                {d.pilihan ? <td colSpan={8} className="fk-kalimat">{d.pilihan[k.isian.pilihan ?? -1] ?? ''}</td> : <>
                  {KELAS_FORM.map((x, n) => <td key={x.label}>{k.bagian[n] ? pct ? persen(k.bagian[n]) : angka(k.isian.kelas![n]) : ''}</td>)}
                  <td>{kosong ? 'Belum diisi' : teksPeriksa(k)}</td>
                </>}
                <td>{k.keselamatan ? TEKS_KESELAMATAN[k.keselamatan] : ''}</td>
                {d.pilihan ? <td colSpan={7} /> : KELAS_FORM.map((x, n) => <td key={x.label} className="fk-kecil">{k.bagian[n] && x.faktor ? dua(k.bagian[n] * x.faktor * (pct ? 100 : 1)) : '-'}</td>)}
                <td className="fk-hitung"><strong>{kosong ? '-' : persen(k.tingkat, 0, 0)}</strong></td><td>{persen(d.bobot / 100, 2)}</td><td className="fk-hitung">{kosong ? '-' : persen(k.sumbangan, 2)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot><tr><td colSpan={13} /><td className="fk-bahaya">{bahaya}</td>
          <td colSpan={9} style={{ textAlign: 'right' }}>TOTAL NILAI KERUSAKAN<br />MASSA BANGUNAN / RUANGAN =</td><td className="fk-hitung">{persen(h.total, 2)}</td></tr></tfoot>
      </table>
      <div className="fk-kesimpulan"><span className="fk-hitung">KESIMPULAN TINGKAT KERUSAKAN<br />MASSA BANGUNAN / RUANGAN =</span>
        <span>{h.kesimpulan ? besar(h.kesimpulan) : 'Belum Lengkap'}</span></div>
      <div className="fk-bawah">
        <div>
          <div className="fk-sketsa"><p>SKETSA DENAH BANGUNAN</p>{f.sketsa_path && <GambarBerkas path={f.sketsa_path} alt="Sketsa denah bangunan" />}</div>
          <div className="fk-kaki">
            <p>Note :<br />* : Dinas PU/Dinas yang menangani Bangunan Gedung</p>
            <div className="fk-batas"><p style={{ textAlign: 'center', fontWeight: 700, textDecoration: 'underline' }}>Tingkat Kerusakan</p>
              <dl><dt>Ringan</dt><dd>: ≤ 30%</dd><dt>Sedang</dt><dd>: &gt; 30% - 45%</dd><dt>Berat</dt><dd>: &gt; 45%</dd></dl></div>
          </div>
        </div>
        <div>
          <BlokTandaTangan tumpuk pejabat={pejabat} kolom={[
            { pengantar: 'TIM SURVEI :', judul: 'Petugas Survey', nama: idn.petugas || undefined },
            { pengantar: 'MENYETUJUI', judul: 'Dinas PU Kab/Kota/Provinsi/Yayasan Bagi Sekolah Swasta*' },
            { pengantar: 'MENGETAHUI', judul: 'Dinas Kebudayaan Pendidikan Kab/Kota/Provinsi' },
          ]} />
        </div>
      </div>
    </div>
  )
}
