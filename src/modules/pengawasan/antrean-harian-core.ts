// Laporan harian yang masih menunggu sinyal di HP digabung ke data server, supaya formulir dan riwayat menampilkan isian
// terakhir. Tanpa ini formulir tampak kosong lagi, dan simpan berikutnya menimpa laporan yang masih mengantre.
import type { DataPengawasan, HarianKirim, MingguKirim } from './api-pengawasan'

export function gabungAntrean(data: DataPengawasan, antrean: HarianKirim[], minggu: MingguKirim[] = []): DataPengawasan {
  if (minggu.length) {
    const kunci = (item: string, mulai: string) => `${item}|${mulai}`
    const ganti = new Set(minggu.flatMap((m) => m.isi.map((i) => kunci(i.rab_item_id, m.mulai))))
    data = { ...data, mingguan: [
      ...(data.mingguan ?? []).filter((v) => !ganti.has(kunci(v.rab_item_id, v.mulai))),
      ...minggu.flatMap((m) => m.isi.flatMap((i) => (i.volume === null ? [] : [{ ...i, volume: i.volume, proyek_id: m.proyek_id, mulai: m.mulai }]))),
    ] }
  }
  if (!antrean.length) return data
  const tanggal = new Set(antrean.map((a) => a.tanggal))
  const lama = new Set([...data.harian.filter((h) => tanggal.has(h.tanggal)).map((h) => h.id), ...antrean.map((a) => a.id)])
  const sisa = <T extends { laporan_id: string }>(xs: T[]) => xs.filter((x) => !lama.has(x.laporan_id))
  return {
    ...data,
    harian: [...data.harian.filter((h) => !lama.has(h.id)), ...antrean.map(({ tenaga: _t, alat: _a, material: _m, kegiatan: _k, ...h }) => ({
      ...h, dibuat_oleh: data.harian.find((x) => x.tanggal === h.tanggal)?.dibuat_oleh ?? null,
    }))],
    tenaga: [...sisa(data.tenaga), ...antrean.flatMap((a) => a.tenaga.map((t) => ({ laporan_id: a.id, ...t })))],
    alat: [...sisa(data.alat), ...antrean.flatMap((a) => a.alat.map((x, i) => ({ id: `${a.id}-alat-${i}`, laporan_id: a.id, ...x })))],
    material: [...sisa(data.material), ...antrean.flatMap((a) => a.material.map((x, i) => ({ id: `${a.id}-bahan-${i}`, laporan_id: a.id, ...x })))],
    kegiatan: [...sisa(data.kegiatan), ...antrean.flatMap((a) => a.kegiatan.map((k) => ({ laporan_id: a.id, ...k })))],
  }
}
