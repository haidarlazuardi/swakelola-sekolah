// Urutan kerja perencana dari proyek baru sampai kurva S dikunci, dengan keadaan tiap langkahnya.
import type { TahapRab } from '../ahsp-rab/status-rab-core'

export interface KeadaanMulai {
  adaTanggal: boolean
  tahap: TahapRab
  jadwalTerkunci: boolean
  jumlahItem: number
  tanpaAnalisa: number
  tanpaVolume: number
}
export interface Langkah { id: 'data' | 'rab' | 'volume' | 'dicek' | 'kurva'; judul: string; ket: string; tombol: string; ke: string; selesai: boolean }

export function langkahMulai(proyekId: string, k: KeadaanMulai): Langkah[] {
  const d = `/proyek/${proyekId}`
  const terkirim = k.tahap !== 'draf'
  const rabAda = k.jumlahItem > 0
  return [
    { id: 'data', judul: 'Data sekolah', tombol: 'Isi data sekolah', ke: `${d}/info`, selesai: k.adaTanggal, ket: k.adaTanggal ? 'Tanggal mulai sudah diisi' : 'Tanggal mulai dan selesai belum diisi' },
    { id: 'rab', judul: 'RAB', tombol: rabAda ? 'Lengkapi RAB' : 'Susun RAB', ke: `${d}/rab`, selesai: terkirim || (rabAda && k.tanpaAnalisa === 0),
      ket: !rabAda ? 'Belum ada pekerjaan' : k.tanpaAnalisa ? `${k.tanpaAnalisa} pekerjaan belum ada analisa` : `${k.jumlahItem} pekerjaan` },
    { id: 'volume', judul: 'Backup volume', tombol: 'Isi volume', ke: `${d}/rab/backup`, selesai: rabAda && k.tanpaVolume === 0,
      ket: !rabAda ? 'Diisi setelah ada pekerjaan di RAB' : k.tanpaVolume ? `${k.tanpaVolume} dari ${k.jumlahItem} pekerjaan volumenya masih 0` : 'Semua volume terisi' },
    { id: 'dicek', judul: 'Minta dicek dan kunci RAB', tombol: 'Buka RAB', ke: `${d}/rab`, selesai: k.tahap === 'terkunci', ket: k.tahap === 'terkunci' ? 'RAB sudah dikunci' : terkirim ? 'Sedang dicek pengawas' : 'Dikirim ke pengawas dari halaman RAB' },
    { id: 'kurva', judul: 'Kurva S', tombol: 'Susun kurva S', ke: `${d}/jadwal`, selesai: k.jadwalTerkunci, ket: k.jadwalTerkunci ? 'Kurva S sudah dikunci' : 'Disusun lalu dikunci setelah RAB terkunci' },
  ]
}
