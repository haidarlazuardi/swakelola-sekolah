// Status RAB: Draf → Menunggu dicek → Terkunci, dan syarat mengirimnya. Aturan yang sama ditegakkan di database
// (ajukan_rab, sahkan_rab, buka_kembali_rab).
import type { Jabatan, StatusRab } from '../../lib/db-types'

export type TahapRab = 'draf' | 'dicek' | 'terkunci'
export const LABEL_TAHAP: Record<TahapRab, string> = { draf: 'Draf', dicek: 'Menunggu dicek', terkunci: 'Terkunci' }
export const BADGE_TAHAP: Record<TahapRab, string> = { draf: 'warn', dicek: 'info', terkunci: 'ok' }

export const tahapRab = (p: { status_rab: StatusRab; rab_diajukan_pada?: string | null }): TahapRab =>
  p.status_rab !== 'draf' ? 'terkunci' : p.rab_diajukan_pada ? 'dicek' : 'draf'

/** Alasan RAB belum bisa diminta dicek atau dikunci; null = sudah siap. Harga satuan selalu dari analisa. */
export function belumSiapDicek(o: { jumlahItem: number; tanpaAnalisa: number; hargaLengkap: boolean }): string | null {
  if (!o.jumlahItem) return 'RAB masih kosong'
  if (o.tanpaAnalisa) return `${o.tanpaAnalisa} pekerjaan belum punya analisa`
  return o.hargaLengkap ? null : 'Masih ada harga dasar yang belum diisi'
}

/** Banyaknya pekerjaan yang volumenya masih 0. Tidak menahan pengiriman, tapi selalu disebut sebelum RAB dikirim atau dikunci. */
export const tanpaVolume = (item: { volume: number | string }[]): number => item.filter((i) => Number(i.volume) === 0).length

export interface HakRab { ubah: boolean; minta: boolean; tarik: boolean; kembalikan: boolean; kunci: boolean; buka: boolean }

export function hakRab(o: { tahap: TahapRab; jabatan: Jabatan[]; teamLeader: boolean; lapanganMulai: boolean }): HakRab {
  const perencana = o.teamLeader || o.jabatan.includes('perencana')
  const pengawas = o.teamLeader || o.jabatan.includes('pengawas')
  return {
    ubah: perencana && o.tahap === 'draf',
    minta: perencana && o.tahap === 'draf',
    tarik: perencana && o.tahap === 'dicek',
    kembalikan: pengawas && o.tahap === 'dicek',
    kunci: (perencana || pengawas) && o.tahap === 'dicek',
    buka: o.tahap === 'terkunci' && (o.teamLeader || (perencana && !o.lapanganMulai)),
  }
}
