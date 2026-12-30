// "Server" di memori untuk tes simulasi alur: modul api dimock dengan fungsi di sini, data tersimpan di satu
// objek bersama antar langkah, dan hook baca memakai react-query asli supaya invalidasi memicu render ulang.
import type { RabItem, RabKomponen, RabMenu } from '../../src/lib/db-types'
import { isiPersenFisik } from '../../src/modules/ahsp-rab/persen-fisik-core'
import { useQuery } from '@tanstack/react-query'
import type { Jabatan } from '../../src/lib/db-types'
import { terapkanSelisih, type IsiRabDb, type UbahanDb } from '../../src/modules/ahsp-rab/lembar-core'

type Obj = Record<string, unknown>
export interface Sim {
  peran: Jabatan[]
  tl: boolean
  proyek: Obj & { id: string; nama_sekolah: string; status_rab: 'draf' | 'disahkan'; status_jadwal: 'draf' | 'disahkan'; tanggal_mulai: string | null; durasi_hari: number }
  pengaturan: Obj | null
  menu: Obj[]
  item: Obj[]
  pustaka: Obj[]
  sumberDaya: Obj[]
  harga: { sumber_daya_id: string; daerah: string; tahun: number; harga: number }[]
  ahsp: (Obj & { id: string; kode: string; pustaka_id: string; komponen: { sumber_daya_id: string; koefisien: string }[] })[]
  jadwal: { proyek_id: string; rab_item_id: string; minggu_mulai: number; minggu_selesai: number; minggu: number[] | null; porsi: number[] | null }[]
  revisi: Obj[]
  harian: Obj[]
  tenaga: Obj[]
  alat: Obj[]
  kegiatan: Obj[]; mingguan: Obj[]
  logistik: Obj[]
  backup: Obj[]
  log: { fn: string; arg: unknown }[]
}

let n = 0
const id = (p: string) => `${p}${++n}`

export function simBaru(o: Partial<Sim> = {}): Sim {
  return {
    peran: ['perencana'], tl: false,
    proyek: { id: 'p1', nama_sekolah: 'SDN Simulasi 1', status_rab: 'draf', status_jadwal: 'draf', tanggal_mulai: '2026-08-03', durasi_hari: 84, nilai_bantuan: 300_000_000 },
    pengaturan: { proyek_id: 'p1', daerah: 'Kota Bogor', tahun: 2026, pustaka_id: 'pJabar', ppn_aktif: false, ppn_persen: 11, tkdn_aktif: false },
    menu: [], item: [],
    pustaka: [
      { id: 'pJabar', kantor_id: 'k1', nama: 'SE Jawa Barat', jenis: 'acuan', dibuat_pada: '' },
      { id: 'pCustom', kantor_id: 'k1', nama: 'Custom', jenis: 'custom', dibuat_pada: '' },
    ],
    sumberDaya: [
      { id: 'sPekerja', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'L.01', nama: 'Pekerja', jenis: 'upah', satuan: 'OH' },
      { id: 'sTukang', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'L.02', nama: 'Tukang kayu', jenis: 'upah', satuan: 'OH' },
      { id: 'sGypsum', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'M.30', nama: 'Papan gypsum', jenis: 'bahan', satuan: 'lbr' },
    ],
    harga: [
      { sumber_daya_id: 'sPekerja', daerah: 'Kota Bogor', tahun: 2026, harga: 100_000 },
      { sumber_daya_id: 'sTukang', daerah: 'Kota Bogor', tahun: 2026, harga: 145_000 },
      { sumber_daya_id: 'sGypsum', daerah: 'Kota Bogor', tahun: 2026, harga: 95_000 },
    ],
    ahsp: [
      { id: 'aPlafon', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'A.4.4', uraian: 'Pasang plafon gypsum', satuan: 'm2',
        komponen: [{ sumber_daya_id: 'sPekerja', koefisien: '0.1' }, { sumber_daya_id: 'sTukang', koefisien: '0.2' }, { sumber_daya_id: 'sGypsum', koefisien: '0.35' }] },
    ],
    jadwal: [], revisi: [], harian: [], tenaga: [], alat: [], kegiatan: [], mingguan: [], logistik: [], backup: [], log: [],
    ...o,
  }
}

export const S: { sim: Sim } = { sim: simBaru() }
const catat = (fn: string, arg: unknown) => { S.sim.log.push({ fn, arg }); return Promise.resolve() }
const salin = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

// ---------- RAB ----------
function dataRab() {
  const s = S.sim
  const sd = new Map(s.sumberDaya.map((x) => [x.id as string, x]))
  const komponen = s.item.flatMap((i) => {
    const a = s.ahsp.find((x) => x.id === i.ahsp_id)
    if (!a) return []
    return a.komponen.map((k) => {
      const d = sd.get(k.sumber_daya_id)!
      return { proyek_id: 'p1', rab_item_id: i.id, sumber_daya_id: d.id, kode: d.kode, nama: d.nama, jenis: d.jenis, satuan: d.satuan, koefisien: k.koefisien,
        harga: s.harga.find((h) => h.sumber_daya_id === d.id)?.harga ?? null, tkdn_persen: d.tkdn_persen ?? null, sumber: s.proyek.status_rab === 'disahkan' ? 'beku' : 'pustaka' }
    })
  })
  const item = s.item.map((i) => ({ ...i, overhead_persen: s.ahsp.find((a) => a.id === i.ahsp_id)?.overhead_persen ?? 0 })) as unknown as RabItem[]
  const { nama_sekolah, status_rab, nilai_bantuan, tahun_anggaran, rab_diajukan_pada, rab_catatan } = s.proyek
  return salin({ proyek: { id: 'p1', nama_sekolah, status_rab, nilai_bantuan, tahun_anggaran, rab_diajukan_pada, rab_catatan }, pengaturan: s.pengaturan, menu: s.menu, item: status_rab === 'draf' ? isiPersenFisik(s.menu as unknown as RabMenu[], item, komponen as unknown as RabKomponen[]) : item, komponen })
}
const rabTerbuka = () => { if (S.sim.proyek.status_rab !== 'draf' || S.sim.proyek.rab_diajukan_pada) throw new Error('Tidak tersimpan: RAB terkunci atau Anda tidak berhak') }
export const apiRab = {
  useRab: (p: string) => useQuery({ queryKey: ['rab', p], queryFn: async () => dataRab() }),
  ambilRab: async () => dataRab(),
  simpanPengaturan: async (_p: string, daerah: string, tahun: number, pustaka_id: string | null) => { rabTerbuka(); S.sim.pengaturan = { ...S.sim.pengaturan, proyek_id: 'p1', daerah, tahun, pustaka_id } },
  simpanPpn: async (_p: string, aktif: boolean, persen: string) => { rabTerbuka(); S.sim.pengaturan = { ...S.sim.pengaturan!, ppn_aktif: aktif, ppn_persen: Number(persen) } },
  simpanTkdnAktif: async (_p: string, aktif: boolean) => { S.sim.pengaturan = { ...S.sim.pengaturan!, tkdn_aktif: aktif } },
  simpanLembarRab: async (_p: string, u: UbahanDb) => {
    rabTerbuka()
    await catat('simpanLembarRab', u)
    const isi = terapkanSelisih(salin({ menu: S.sim.menu, item: S.sim.item }) as unknown as IsiRabDb, u)
    S.sim.menu = isi.menu as unknown as Obj[]
    S.sim.item = isi.item as unknown as Obj[]
  },
  sinkronNilaiKontrak: async (_p: string, nilai: number) => { await catat('sinkronNilaiKontrak', nilai); S.sim.proyek.nilai_bantuan = nilai },
  ajukanRab: async (_p: string, nilai: number) => { rabTerbuka(); await catat('ajukanRab', nilai); Object.assign(S.sim.proyek, { rab_diajukan_pada: '2026-12-23T03:00:00Z', rab_catatan: null, nilai_bantuan: nilai }) },
  tarikRab: async () => { await catat('tarikRab', null); S.sim.proyek.rab_diajukan_pada = null },
  kembalikanRab: async (_p: string, catatan: string) => { await catat('kembalikanRab', catatan); Object.assign(S.sim.proyek, { rab_diajukan_pada: null, rab_catatan: catatan }) },
  sahkanRab: async (_p: string, nilai: number) => {
    if (S.sim.proyek.status_rab !== 'draf' || !S.sim.proyek.rab_diajukan_pada) throw new Error('RAB belum diminta dicek')
    await catat('sahkanRab', nilai)
    Object.assign(S.sim.proyek, { status_rab: 'disahkan', rab_diajukan_pada: null, nilai_bantuan: nilai })
  },
  useLapanganMulai: (p: string, aktif: boolean) => useQuery({ queryKey: ['lapangan_mulai', p], queryFn: async () => S.sim.harian.length > 0, enabled: aktif }),
  bukaKembaliRab: async () => {
    if (S.sim.harian.length && !S.sim.tl) throw new Error('Pekerjaan lapangan sudah mulai')
    await catat('bukaKembaliRab', null)
    Object.assign(S.sim.proyek, { status_rab: 'draf', status_jadwal: 'draf' })
  },
  imporRab: async () => undefined,
}

// ---------- Pustaka ----------
export const apiPustaka = {
  usePustaka: () => useQuery({ queryKey: ['pustaka'], queryFn: async () => salin(S.sim.pustaka) }),
  useSumberDaya: () => useQuery({ queryKey: ['sumber_daya'], queryFn: async () => salin(S.sim.sumberDaya) }),
  useHargaDasar: () => useQuery({ queryKey: ['harga_dasar', 'x'], queryFn: async () => salin(S.sim.harga) }),
  useDaerahTahun: () => useQuery({ queryKey: ['harga_dasar', 'daerah'], queryFn: async () => [{ daerah: 'Kota Bogor', tahun: 2026 }] }),
  useAhsp: () => useQuery({ queryKey: ['ahsp'], queryFn: async () => salin(S.sim.ahsp) }),
  simpanHargaDasar: async (sumber_daya_id: string, daerah: string, tahun: number, harga: bigint) => { S.sim.harga.push({ sumber_daya_id, daerah, tahun, harga: Number(harga) }) },
  daftarAhsp: async () => salin(S.sim.ahsp),
  daftarSumberDaya: async () => salin(S.sim.sumberDaya),
  useBolehKelolaPustaka: () => true,
  ubahSumberDaya: async (sid: string, u: Obj) => { Object.assign(S.sim.sumberDaya.find((s) => s.id === sid)!, u) },
  hapusSumberDaya: async (sid: string) => { S.sim.sumberDaya = S.sim.sumberDaya.filter((s) => s.id !== sid) },
  gabungSumberDaya: async (asal: string, tujuan: string) => {
    for (const a of S.sim.ahsp) for (const k of a.komponen as Obj[]) if (k.sumber_daya_id === asal) k.sumber_daya_id = tujuan
    S.sim.sumberDaya = S.sim.sumberDaya.filter((s) => s.id !== asal)
  },
  imporSumberDaya: async (data: { kode: string; nama: string; jenis: string; satuan: string; harga: bigint }[], daerah: string, tahun: number, pustakaId: string) => {
    for (const d of data) {
      const sid = id('s')
      S.sim.sumberDaya.push({ id: sid, kantor_id: 'k1', pustaka_id: pustakaId, kode: d.kode, nama: d.nama, jenis: d.jenis, satuan: d.satuan })
      S.sim.harga.push({ sumber_daya_id: sid, daerah, tahun, harga: Number(d.harga) })
    }
  },
  simpanAhsp: async (a: { kode: string; uraian: string; satuan: string; overhead_persen?: number; komponen: (({ sumber_daya_id: string } | { kode_sumber_daya: string }) & { koefisien: string })[] }, pustakaId: string) => {
    await catat('simpanAhsp', a)
    // Seperti impor_ahsp: analisa berkode sama diperbarui dengan id yang tetap
    const lama = S.sim.ahsp.find((x) => x.pustaka_id === pustakaId && x.kode === a.kode)
    S.sim.ahsp = S.sim.ahsp.filter((x: { pustaka_id: string; kode: string }) => !(x.pustaka_id === pustakaId && x.kode === a.kode))
    S.sim.ahsp.push({ id: lama?.id ?? id('a'), kantor_id: 'k1', pustaka_id: pustakaId, kode: a.kode, uraian: a.uraian, satuan: a.satuan, overhead_persen: a.overhead_persen ?? 0,
      komponen: a.komponen.map((k) => ({
        sumber_daya_id: 'sumber_daya_id' in k ? k.sumber_daya_id : (S.sim.sumberDaya.find((s) => s.pustaka_id === pustakaId && s.kode === k.kode_sumber_daya)!.id as string),
        koefisien: k.koefisien,
      })) })
  },
}

// ---------- Pengawasan & jadwal ----------
function dataPengawasan() {
  const s = S.sim
  return salin({ harian: s.harian, tenaga: s.tenaga, alat: s.alat, material: [], kegiatan: s.kegiatan, mingguan: s.mingguan, jadwal: s.jadwal, revisi: s.revisi, mc0: null, mc0Item: [] })
}
export const apiPengawasan = {
  usePengawasan: (p: string) => useQuery({ queryKey: ['pengawasan', p], queryFn: async () => dataPengawasan() }),
  bacaAntreanHarian: () => [],
  simpanHarian: async (h: { id: string; tanggal: string; tenaga: { jenis: string; jumlah: number }[]; alat: { nama: string; jumlah: number }[]; kegiatan: { rab_item_id: string; volume: string }[] } & Obj) => {
    await catat('simpanHarian', h)
    const s = S.sim
    const { tenaga, alat, kegiatan, material: _m, ...lap } = h
    s.harian = [...s.harian.filter((x) => x.id !== h.id && x.tanggal !== h.tanggal), { ...lap, dibuat_oleh: 'u1' }]
    s.tenaga = [...s.tenaga.filter((x) => x.laporan_id !== h.id), ...tenaga.map((t) => ({ laporan_id: h.id, ...t }))]
    s.alat = [...s.alat.filter((x) => x.laporan_id !== h.id), ...alat.map((a) => ({ id: id('al'), laporan_id: h.id, ...a }))]
    s.kegiatan = [...s.kegiatan.filter((x) => x.laporan_id !== h.id), ...kegiatan.map((k) => ({ laporan_id: h.id, rab_item_id: k.rab_item_id, volume: Number(k.volume) }))]
    return 'terkirim' as const
  },
  bacaAntreanMinggu: () => [],
  simpanVolumeMinggu: async (p: { proyek_id: string; mulai: string; isi: { rab_item_id: string; tanggal: string; volume: string | null; dibagi: boolean }[] }) => {
    await catat('simpanVolumeMinggu', p)
    const lain = S.sim.mingguan.filter((x) => x.mulai !== p.mulai || !p.isi.some((i) => i.rab_item_id === x.rab_item_id))
    S.sim.mingguan = [...lain, ...p.isi.filter((i) => i.volume !== null).map((i) => ({ ...i, proyek_id: p.proyek_id, mulai: p.mulai, volume: Number(i.volume) }))]
    return 'terkirim' as const
  },
}
const jadwalTerbuka = () => { if (S.sim.proyek.status_jadwal !== 'draf') throw new Error('Tidak tersimpan: kurva S sudah disahkan') }
const keBaris = (j: { rab_item_id: string; minggu: number[]; porsi: number[] | null }) =>
  ({ proyek_id: 'p1', rab_item_id: j.rab_item_id, minggu_mulai: Math.min(...j.minggu), minggu_selesai: Math.max(...j.minggu), minggu: j.minggu, porsi: j.porsi })
export const apiJadwal = {
  simpanJadwalSemua: async (_p: string, js: { rab_item_id: string; minggu: number[]; porsi: number[] | null }[]) => {
    jadwalTerbuka()
    await catat('simpanJadwalSemua', js)
    S.sim.jadwal = js.map(keBaris)
  },
  sahkanJadwal: async () => {
    if (S.sim.proyek.status_rab !== 'disahkan') throw new Error('RAB belum dikunci')
    const tanpa = S.sim.item.filter((i) => !S.sim.jadwal.some((j) => j.rab_item_id === i.id)).length
    if (tanpa) throw new Error(`${tanpa} item RAB belum dijadwalkan`)
    S.sim.proyek.status_jadwal = 'disahkan'
  },
  bukaKunciJadwal: async () => { S.sim.proyek.status_jadwal = 'draf' },
  ajukanRevisiJadwal: async (_p: string, alasan: string, isi: { rab_item_id: string; minggu: number[]; porsi: number[] | null }[]) => {
    if (S.sim.proyek.status_jadwal !== 'disahkan') throw new Error('Revisi tidak terkirim')
    await catat('ajukanRevisiJadwal', { alasan, isi })
    S.sim.revisi.push({ id: id('r'), proyek_id: 'p1', nomor: S.sim.revisi.length + 1, alasan, isi, sebelum: null, status: 'usulan', dibuat_oleh: 'uPengawas', dibuat_pada: '2026-08-20T02:00:00Z', diputus_oleh: null, diputus_pada: null })
  },
  setujuiRevisiJadwal: async (rid: string) => {
    if (!S.sim.tl) throw new Error('Hanya Team Leader yang bisa menyetujui revisi jadwal')
    const r = S.sim.revisi.find((x) => x.id === rid)!
    r.sebelum = S.sim.jadwal.map((j) => ({ rab_item_id: j.rab_item_id, minggu: j.minggu, porsi: j.porsi }))
    S.sim.jadwal = (r.isi as { rab_item_id: string; minggu: number[]; porsi: number[] | null }[]).map(keBaris)
    r.status = 'disetujui'
  },
  tolakRevisiJadwal: async (rid: string) => { S.sim.revisi.find((x) => x.id === rid)!.status = 'ditolak' },
  tarikRevisiJadwal: async (rid: string) => { S.sim.revisi.find((x) => x.id === rid)!.status = 'ditarik' },
  ambilJadwal: async () => S.sim.jadwal.map((j) => ({ rab_item_id: j.rab_item_id, minggu: j.minggu ?? [], porsi: j.porsi })),
}

// ---------- Lain-lain ----------
export const apiProyek = {
  useProyek: (p: string) => useQuery({ queryKey: ['proyek', p], queryFn: async () => ({ proyek: salin(S.sim.proyek), pejabat: [] }) }),
}
/** simpan_backup: segmen diganti, volume item RAB mengikuti jumlahnya. */
export const apiBackup = {
  useBackup: (p: string) => useQuery({ queryKey: ['backup', p], queryFn: async () => salin(S.sim.backup) }),
  simpanBackup: async (_p: string, itemId: string, jenis: string, segmen: Obj[]) => {
    rabTerbuka()
    await catat('simpanBackup', segmen)
    S.sim.backup = [...S.sim.backup.filter((x) => x.rab_item_id !== itemId), ...segmen.map((x, n) => ({ ...x, id: `${itemId}-${n}`, rab_item_id: itemId, jenis, urutan: n + 1 }))]
    if (segmen.length) S.sim.item.find((i) => i.id === itemId)!.volume = String(segmen.reduce((j, x) => j + Number(x.qty) * Number(x.koef ?? 1), 0))
  },
}
export const apiLain = {
  useCco: () => ({ isLoading: false, data: { cco: [], item: [] } }),
  useBackup: () => ({ isLoading: false, data: [] }),
  useMaterialMutasi: () => ({ data: salin(S.sim.logistik) }),
  useJabatan: () => S.sim.peran,
  useSesi: () => ({ pengguna: { id: S.sim.tl ? 'uTl' : 'u1', team_leader: S.sim.tl }, status: 'masuk' }),
  useAnggotaKantor: () => ({ data: [{ id: 'uPengawas', nama: 'Budi Pengawas' }] }),
}
