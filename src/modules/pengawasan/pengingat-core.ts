// Pengingat sore: laporan hari ini belum diisi, mulai pukul 15.00 WIB di hari kerja. Murni, tanpa React.
import { hariKerja } from '../../lib/libur-nasional'
import { jamWib, tanggalWib } from './cap-foto-core'

export const JAM_INGAT = 15
export const kunciNanti = (proyekId: string, kini: number) => `rs-ingat-${proyekId}-${tanggalWib(kini)}`

export function perluIngat(o: { kini: number; mulai: string | null; selesai: string | null; tanggalLaporan: string[]; belumDikunci: boolean; progres: number; ditunda: boolean }): boolean {
  const hari = tanggalWib(o.kini)
  return !o.ditunda && !o.belumDikunci && o.progres < 100 && jamWib(o.kini) >= JAM_INGAT && hariKerja(hari)
    && !!o.mulai && hari >= o.mulai && (!o.selesai || hari <= o.selesai) && !o.tanggalLaporan.includes(hari)
}
