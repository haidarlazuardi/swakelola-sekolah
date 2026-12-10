import type { Jabatan } from '../../lib/db-types'

export type Aksi = 'ubah_proyek' | 'atur_penugasan' | 'kelola_rab' | 'isi_harian' | 'unggah_foto' | 'kelola_keuangan'

const AKSI_JABATAN: Record<Jabatan, readonly Aksi[]> = {
  perencana: ['kelola_rab'],
  pengawas: ['isi_harian', 'unggah_foto'],
  admin: ['kelola_keuangan'],
}
const AKSI_TEAM_LEADER: readonly Aksi[] = ['ubah_proyek', 'atur_penugasan', 'unggah_foto']

/** Hak di klien; RLS di database tetap penentu akhir. Beberapa jabatan = gabungan hak. */
export function bisa(o: { teamLeader: boolean; jabatan: Jabatan[] }, aksi: Aksi): boolean {
  if (o.teamLeader && AKSI_TEAM_LEADER.includes(aksi)) return true
  return o.jabatan.some((j) => AKSI_JABATAN[j].includes(aksi))
}

export const LABEL_JABATAN: Record<Jabatan, string> = {
  perencana: 'Perencana',
  pengawas: 'Pengawas',
  admin: 'Admin',
}
