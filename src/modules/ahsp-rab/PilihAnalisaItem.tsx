// Pilih analisa untuk satu pekerjaan dari luar tabel RAB (Backup volume): pilihannya sama dengan sel Harga Satuan,
// dan hasilnya langsung tersimpan ke RAB. Hanya baris itu yang dikirim.
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { RabItem } from '../../lib/db-types'
import { Popover } from '../../layout/Popover'
import { useToast } from '../../layout/Toast'
import type { AhspLengkap } from './api-pustaka'
import { simpanLembarRab, type DataRab } from './api-rab'
import { JendelaAnalisa } from './JendelaAnalisa'
import { isianAnalisa, isianLumpsum, isianPersen, type IsianHarga } from './lembar-core'
import { PilihAnalisa } from './PilihAnalisa'
import { useAnalisaProyek } from './useAnalisaProyek'

export function PilihAnalisaItem({ data, item, jangkar, adaHitungan, onProses, onGalat, onTutup }: {
  data: DataRab & { pengaturan: NonNullable<DataRab['pengaturan']> }
  item: RabItem
  jangkar: HTMLElement
  /** Volumenya sudah dihitung, jadi harga lumpsum tidak mengisinya dengan 1. */
  adaHitungan: boolean
  onProses: (jalan: boolean) => void
  onGalat: (teks: string) => void
  /** `terpilih`: analisanya sudah tersimpan, bukan batal. */
  onTutup: (terpilih: boolean) => void
}) {
  const qc = useQueryClient()
  const toast = useToast()
  const { daerah, tahun, pustaka_id: acuan, tkdn_aktif } = data.pengaturan
  const { ahsp, sumber, memuat, gagal } = useAnalisaProyek(acuan ?? null)
  const [baru, setBaru] = useState<string | null>(null)
  const proyekId = data.proyek.id
  const kategori = data.menu.find((m) => m.id === item.menu_id)?.kategori

  const kirim = async (isi: Partial<IsianHarga>) => {
    await simpanLembarRab(proyekId, { menu: [], item: [{ id: item.id, ...isi }], hapus_item: [], hapus_menu: [] })
    await qc.invalidateQueries({ queryKey: ['rab', proyekId] })
  }
  const coba = async (f: () => Promise<void>) => {
    onProses(true)
    try { await f(); return true }
    catch (e) { onGalat(e instanceof Error ? e.message : 'Gagal menyimpan analisa'); return false }
    finally { onProses(false) }
  }
  const pakai = async (isi: IsianHarga, nama: string) => {
    if (!await coba(() => kirim(isi))) return onTutup(false)
    const urungkan = () => void coba(async () => {
      // Volume 1 dari harga lumpsum hanya dikembalikan bila belum diisi yang lain
      const kini = qc.getQueryData<DataRab>(['rab', proyekId])?.item.find((i) => i.id === item.id)
      const volume = isi.volume !== undefined && Number(kini?.volume) === Number(isi.volume) ? { volume: String(item.volume) } : {}
      await kirim({ ahsp_id: item.ahsp_id, satuan: item.satuan, harga_manual: item.harga_manual, tkdn_persen: item.tkdn_persen ?? null, persen_fisik: item.persen_fisik ?? null, ...volume })
    })
    toast.tampilkan({ teks: `${item.uraian} memakai ${nama}`, aksi: { label: 'Urungkan', jalankan: urungkan }, durasi: 6000 })
    onTutup(true)
  }
  const pakaiAnalisa = (a: AhspLengkap) => pakai(isianAnalisa(a), a.uraian)

  if (memuat || gagal) {
    return (
      <Popover jangkar={jangkar} label="Pilih analisa" rata="kanan" onTutup={() => onTutup(false)}>
        <p className="p-3 text-sm" role={gagal ? 'alert' : 'status'}>{gagal ? 'Daftar analisa tidak bisa dimuat. Periksa sinyal lalu coba lagi.' : 'Memuat analisa'}</p>
      </Popover>
    )
  }
  if (baru !== null) {
    return <JendelaAnalisa uraianAwal={baru} daerah={daerah} tahun={tahun} pustakaAcuan={acuan ?? null} contoh={ahsp}
      kodeCustom={ahsp.filter((a) => sumber(a) === 'custom').map((a) => a.kode)} onSimpan={(a) => void pakaiAnalisa(a)} onTutup={() => onTutup(false)} />
  }
  return (
    <PilihAnalisa jangkar={jangkar} uraian={item.uraian} kategori={kategori} satuan={item.satuan} persen={item.persen_fisik} onPersen={(x) => void pakai(isianPersen(x), 'persen dari biaya fisik')} ahsp={ahsp} sumber={sumber} daerah={daerah} tahun={tahun} tkdn={!!tkdn_aktif}
      onPilih={(a) => void pakaiAnalisa(a)} onBuatBaru={setBaru} onTutup={() => onTutup(false)}
      onHargaLs={(harga, persen, satuan) => void pakai(isianLumpsum(item, harga, { tkdn: tkdn_aktif ? persen : undefined, adaHitungan, satuan }), satuan ? 'harga mebeler' : 'harga lumpsum')} />
  )
}
