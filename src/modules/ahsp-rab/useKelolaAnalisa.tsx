// Tambah dan ubah analisa langsung dari daftar "Dipakai di RAB". Analisa custom diubah di tempat; analisa resmi tidak
// pernah diubah dari proyek: hasil ubahannya jadi analisa custom baru yang menggantikannya di RAB ini saja.
import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { tanya } from '../../layout/Tanya'
import { useToast } from '../../layout/Toast'
import { useJabatan } from '../tim/useJabatan'
import type { AhspLengkap } from './api-pustaka'
import { simpanLembarRab, type DataRab } from './api-rab'
import { JendelaAnalisa } from './JendelaAnalisa'
import { daftarTanpaAnalisa, isianAnalisa, type IsianHarga } from './lembar-core'
import { hakRab, tahapRab } from './status-rab-core'
import { useAnalisaProyek } from './useAnalisaProyek'

type Buka = 'baru' | { analisa: AhspLengkap; itemIds: string[] }

export function useKelolaAnalisa(proyekId: string, data: DataRab | undefined, onTersimpan: (ahspId: string) => void): {
  boleh: boolean
  /** Kenapa perencana belum bisa mengubah; null = bisa, atau memang bukan tugasnya. */
  alasan: string | null
  tambah: () => void
  /** Analisa resmi dikonfirmasi dulu karena ubahannya jadi analisa custom. */
  ubah: (a: AhspLengkap, itemIds: string[]) => void
  lapisan: ReactNode
} {
  const qc = useQueryClient()
  const toast = useToast()
  const jabatan = useJabatan(proyekId)
  const teamLeader = !!useSesi().pengguna?.team_leader
  const atur = data?.pengaturan ?? null
  const acuan = atur?.pustaka_id ?? null
  const { ahsp, semua, sumber } = useAnalisaProyek(acuan)
  const [buka, setBuka] = useState<Buka | null>(null)
  const [galat, setGalat] = useState<string | null>(null)

  const tahap = data ? tahapRab(data.proyek) : 'draf'
  const perencana = teamLeader || jabatan.includes('perencana')
  const boleh = !!atur && hakRab({ tahap, jabatan, teamLeader, lapanganMulai: true }).ubah
  const alasan = !perencana || tahap === 'draf' ? null
    : tahap === 'dicek' ? 'RAB sedang menunggu dicek, jadi analisanya belum bisa diubah.' : 'RAB terkunci, jadi analisanya tidak bisa diubah.'

  const kirim = async (item: ({ id: string } & Partial<IsianHarga>)[]) => {
    if (item.length) await simpanLembarRab(proyekId, { menu: [], item, hapus_item: [], hapus_menu: [] })
  }
  // RAB proyek lain yang masih draf ikut berubah bila analisa custom diubah
  const segarkan = () => qc.invalidateQueries({ queryKey: ['rab'] })
  const coba = async (f: () => Promise<void>, awalan: string) => {
    setGalat(null)
    try { await f(); return true }
    catch (e) { setGalat(`${awalan}: ${e instanceof Error ? e.message : 'gagal menyimpan'}`); return false }
    finally { await segarkan() }
  }

  /** Pasang analisa ke pekerjaan RAB; bisa diurungkan ke isi sebelumnya. */
  const pasang = async (a: AhspLengkap, itemIds: string[], teks: string) => {
    const lama = data!.item.filter((i) => itemIds.includes(i.id))
      .map((i) => ({ id: i.id, ahsp_id: i.ahsp_id, satuan: i.satuan, harga_manual: i.harga_manual, tkdn_persen: i.tkdn_persen ?? null, persen_fisik: i.persen_fisik ?? null }))
    if (!await coba(() => kirim(lama.map((i) => ({ id: i.id, ...isianAnalisa(a) }))), `${a.kode} tersimpan di Analisa custom, tetapi belum terpasang di RAB`)) return
    onTersimpan(a.id)
    toast.tampilkan({ teks, durasi: 6000, aksi: { label: 'Urungkan', jalankan: () => void coba(() => kirim(lama), 'Tidak bisa diurungkan') } })
  }

  const selesaiBaru = (a: AhspLengkap, pekerjaanId: string | null) => {
    setBuka(null)
    if (pekerjaanId) return void pasang(a, [pekerjaanId], `${a.kode} dipakai di RAB`)
    toast.tampilkan({ teks: `${a.kode} tersimpan di Analisa custom, belum dipakai di RAB`, durasi: 6000, aksi: { label: 'Buka', ke: `/proyek/${proyekId}/analisa/${a.pustaka_id}` } })
  }
  const selesaiUbah = async (a: AhspLengkap, sebelum: AhspLengkap, itemIds: string[]) => {
    setBuka(null)
    if (a.id !== sebelum.id) return pasang(a, itemIds, `${itemIds.length} pekerjaan sekarang memakai ${a.kode}`)
    // Satuan pekerjaan mengikuti analisanya
    const satuan = a.satuan === sebelum.satuan ? [] : itemIds.map((id) => ({ id, satuan: a.satuan }))
    if (await coba(() => kirim(satuan), 'Analisa tersimpan, tetapi satuan di RAB belum berubah')) toast.tampilkan({ teks: `${a.kode} tersimpan` })
  }

  const ubah = async (analisa: AhspLengkap, itemIds: string[]) => {
    if (sumber(analisa) !== 'custom' && !await tanya(
      `Jadikan ${analisa.kode} analisa custom? Analisa resminya tetap. Hasil ubahan disimpan sebagai analisa custom dan dipakai di ${itemIds.length} pekerjaan pada RAB ini.`,
      { ya: 'Jadikan custom' })) return
    setGalat(null)
    setBuka({ analisa, itemIds })
  }

  const jendela = () => {
    if (!buka || !boleh) return null
    const umum = {
      daerah: atur!.daerah, tahun: atur!.tahun, pustakaAcuan: acuan, onTutup: () => setBuka(null),
      kodeCustom: semua.filter((a) => sumber(a) === 'custom').map((a) => a.kode),
    }
    if (buka === 'baru') {
      const ruang = new Map(data!.menu.map((m) => [m.id, m.nama]))
      return <JendelaAnalisa {...umum} uraianAwal="" contoh={ahsp} onSimpan={selesaiBaru}
        pekerjaan={daftarTanpaAnalisa(data!.menu, data!.item).map((i) => ({ id: i.id, uraian: i.uraian, ruang: ruang.get(i.menu_id) ?? '' }))} />
    }
    const { analisa, itemIds } = buka
    const custom = sumber(analisa) === 'custom'
    return <JendelaAnalisa {...umum} uraianAwal={analisa.uraian} awal={custom ? analisa : undefined} salinDari={custom ? undefined : analisa}
      labelSimpan={custom ? 'Simpan analisa' : undefined} onSimpan={(a) => void selesaiUbah(a, analisa, itemIds)}
      catatan={custom ? 'Analisa custom dipakai bersama. Perubahannya ikut ke RAB proyek lain yang memakainya dan belum dikunci.'
        : `Analisa resminya tidak berubah. Hasil ubahan disimpan sebagai analisa custom dan dipakai di ${itemIds.length} pekerjaan pada RAB ini.`} />
  }

  return {
    boleh, alasan,
    tambah: () => { setGalat(null); setBuka('baru') },
    ubah: (a, itemIds) => void ubah(a, itemIds),
    lapisan: <>{galat && <p className="field-error p-3" role="alert">{galat}</p>}{jendela()}</>,
  }
}
