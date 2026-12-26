// Isi lembar RAB di layar + penyimpanannya. Perubahan langsung tampil, lalu selisihnya dikirim berurutan ke database.
// Bila gagal (mis. sinyal putus) ketikan tetap di layar dan bisa dicoba simpan lagi.
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RabItem, RabMenu } from '../../lib/db-types'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { simpanLembarRab, type DataRab } from './api-rab'
import { adaSelisih, keIsiDb, keLembar, selisihDb, terapkanSelisih, type IsiRabDb, type Ubahan, type UbahanDb } from './lembar-core'
import { isiPersenFisik } from './persen-fisik-core'

const MAKS_URUNG = 50

export function useLembarRab(data: DataRab, muatUlang: () => Promise<DataRab>) {
  // Hasil muat ulang bisa sampai ke sini lebih dulu daripada `data` milik halaman; pakai yang ini sampai `data` menyusul,
  // supaya baris yang baru tersimpan tidak sempat hilang sekejap (dan kursor tidak lepas).
  const [segar, setSegar] = useState<{ isi: DataRab; sebelum: DataRab } | null>(null)
  const dataKini = segar && data === segar.sebelum ? segar.isi : data
  const server = useMemo<IsiRabDb>(() => ({ menu: dataKini.menu, item: dataKini.item }), [dataKini.menu, dataKini.item])
  const dataRef = useRef(data)
  useLayoutEffect(() => { dataRef.current = data })
  const [lokal, setLokal] = useState<IsiRabDb | null>(null)
  const [urungan, setUrungan] = useState<UbahanDb[]>([])
  const [menyimpan, setMenyimpan] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  /** Isi terbaru di layar dan isi yang sudah pasti tersimpan. */
  const kini = useRef<IsiRabDb | null>(null)
  const tersimpan = useRef<IsiRabDb | null>(null)
  /** Penyimpanan yang sedang berjalan. */
  const jalan = useRef<Promise<void> | null>(null)

  const kuras = useCallback(async () => {
    if (jalan.current || !kini.current || !tersimpan.current) return
    let selesai = () => {}
    jalan.current = new Promise<void>((r) => { selesai = r })
    setMenyimpan(true)
    setGalat(null)
    try {
      for (;;) {
        const tujuan: IsiRabDb = kini.current!
        const u = selisihDb(tersimpan.current!, tujuan)
        if (adaSelisih(u)) {
          await simpanLembarRab(data.proyek.id, u)
          tersimpan.current = tujuan
        }
        if (kini.current !== tujuan) continue
        const isi = await muatUlang()
        if (kini.current !== tujuan) continue
        setSegar({ isi, sebelum: dataRef.current })
        kini.current = null
        tersimpan.current = null
        setLokal(null)
        break
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    } finally {
      jalan.current = null
      setMenyimpan(false)
      selesai()
    }
  }, [data.proyek.id, muatUlang])

  const pasang = useCallback((baru: IsiRabDb) => {
    if (!kini.current) tersimpan.current = server
    kini.current = baru
    setLokal(baru)
    void kuras()
  }, [server, kuras])

  const terapkan = useCallback((u: Ubahan) => {
    const lama = kini.current ?? server
    const baru = keIsiDb(u.lembar, lama)
    if (!adaSelisih(selisihDb(lama, baru))) return
    setUrungan((x) => [...x, selisihDb(baru, lama)].slice(-MAKS_URUNG))
    pasang(baru)
  }, [server, pasang])

  const urungkan = useCallback(() => {
    const u = urungan.at(-1)
    if (!u) return
    setUrungan((x) => x.slice(0, -1))
    pasang(terapkanSelisih(kini.current ?? server, u))
  }, [urungan, server, pasang])

  /** Setelah gagal: isi server dimuat dulu, karena penyimpanan yang gagal terbalas bisa saja sudah masuk. */
  const cobaLagi = useCallback(async () => {
    if (jalan.current) return
    try {
      const d = await muatUlang()
      if (kini.current) tersimpan.current = { menu: d.menu, item: d.item }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal memuat RAB')
      return
    }
    await kuras()
  }, [muatUlang, kuras])

  const buang = useCallback(() => {
    kini.current = null
    tersimpan.current = null
    setLokal(null)
    setUrungan([])
    setGalat(null)
    void muatUlang().catch(() => undefined)
  }, [muatUlang])

  /** Tunggu penyimpanan yang berjalan; bila gagal, coba sekali lagi. */
  const simpanDulu = async () => {
    await jalan.current
    if (kini.current) await cobaLagi()
    return !kini.current
  }
  usePenjagaKeluar(lokal !== null, { simpan: simpanDulu })
  const isi = lokal ?? server
  const lembar = useMemo(() => keLembar(isi), [isi])
  const tampil = useMemo<DataRab>(() => {
    if (!lokal) return dataKini
    const menu = new Map(dataKini.menu.map((m) => [m.id, m]))
    const item = new Map(dataKini.item.map((i) => [i.id, i]))
    const dasar = { proyek_id: dataKini.proyek.id, dibuat_oleh: null }
    const menuTampil = lokal.menu.map((m): RabMenu => ({ ...dasar, ...menu.get(m.id), ...m }))
    return {
      ...dataKini,
      menu: menuTampil,
      item: isiPersenFisik(menuTampil, lokal.item.map((i): RabItem => ({ ...dasar, kelompok: '', ...item.get(i.id), ...i })), dataKini.komponen),
    }
  }, [lokal, dataKini])
  /** Item yang analisanya baru diganti: harganya baru diketahui setelah tersimpan. */
  const menungguHarga = useMemo(() => {
    const s = new Map(dataKini.item.map((i) => [i.id, i.ahsp_id]))
    return new Set(tampil.item.filter((i) => i.ahsp_id && s.get(i.id) !== i.ahsp_id).map((i) => i.id))
  }, [tampil.item, dataKini.item])

  return { lembar, tampil, menungguHarga, terapkan, urungkan, bisaUrung: urungan.length > 0, menyimpan, kotor: lokal !== null, galat, cobaLagi, simpanDulu, buang }
}
export type LembarRabHidup = ReturnType<typeof useLembarRab>
