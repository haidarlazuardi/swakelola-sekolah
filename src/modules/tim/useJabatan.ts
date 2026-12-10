import { useSesi } from '../../auth/useSesi'
import type { Jabatan } from '../../lib/db-types'
import { usePenugasan } from './api'

/** Jabatan pengguna yang sedang login di proyek tertentu. */
export function useJabatan(proyekId: string): Jabatan[] {
  const { pengguna } = useSesi()
  const q = usePenugasan(proyekId)
  if (!pengguna || !q.data) return []
  return q.data.filter((t) => t.pengguna_id === pengguna.id).map((t) => t.jabatan)
}
