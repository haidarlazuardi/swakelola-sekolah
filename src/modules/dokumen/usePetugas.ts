import { useProyek } from '../proyek/api'
import { useAnggotaKantor, usePenugasan } from '../tim/api'
import { petugasTtd, type Petugas } from './atur-core'

/** Perencana/pengawas proyek untuk tanda tangan: isian Pejabat sekolah, kalau kosong nama akun yang ditugaskan. */
export function usePetugas(proyekId: string, peran: 'perencana' | 'pengawas'): Petugas {
  const p = useProyek(proyekId)
  const t = usePenugasan(proyekId)
  const a = useAnggotaKantor()
  const id = (t.data ?? []).find((x) => x.jabatan === peran)?.pengguna_id
  return petugasTtd(p.data?.pejabat ?? [], peran, (a.data ?? []).find((x) => x.id === id)?.nama)
}
