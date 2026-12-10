import type { Proyek } from '../../lib/db-types'

export function judulProgram(p: Pick<Proyek, 'jenjang' | 'tahun_anggaran'>): string[] {
  switch (p.jenjang) {
    case 'SD':
      return [`PROGRAM REVITALISASI SATUAN PENDIDIKAN SEKOLAH DASAR TAHUN ${p.tahun_anggaran}`]
    case 'SLB':
      return [
        `PROGRAM REVITALISASI SATUAN PENDIDIKAN TAHUN ${p.tahun_anggaran}`,
        'DIREKTORAT PENDIDIKAN KHUSUS DAN PENDIDIKAN LAYANAN KHUSUS',
      ]
    case 'TK-PAUD':
      return [`PROGRAM REVITALISASI SATUAN PENDIDIKAN PAUD TAHUN ${p.tahun_anggaran}`]
  }
}

export function KopSekolah({ proyek }: { proyek: Proyek }) {
  return (
    <header className="kop">
      {judulProgram(proyek).map((b) => <p key={b} className="kop-judul">{b}</p>)}
      <table className="kop-info">
        <tbody>
          <tr><td>Nama Sekolah</td><td>:</td><td>{proyek.nama_sekolah}</td></tr>
          <tr><td>NPSN</td><td>:</td><td>{proyek.npsn}</td></tr>
          <tr><td>Kabupaten/Kota</td><td>:</td><td>{proyek.kabupaten ?? '……'}</td></tr>
          <tr><td>Provinsi</td><td>:</td><td>{proyek.provinsi ?? '……'}</td></tr>
        </tbody>
      </table>
    </header>
  )
}
