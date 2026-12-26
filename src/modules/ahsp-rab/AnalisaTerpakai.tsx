// Analisa yang dipakai di RAB satu proyek, dengan harga satuan yang sama persis dengan di RAB. Selama RAB
// masih draf, perencana bisa menambah dan mengubah analisa langsung dari sini (useKelolaAnalisa).
import { Fragment, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, Plus } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { aksiAda } from '../../layout/MenuAksi'
import { usePilihBaris } from '../../layout/PilihBaris'
import type { Pustaka } from '../../lib/db-types'
import { angkaRupiah, satuanTampil } from '../../lib/format'
import { analisaTerpakai } from './analisa-core'
import type { AhspLengkap } from './api-pustaka'
import { useRab } from './api-rab'
import { daftarTanpaAnalisa } from './lembar-core'
import { TabelAnalisa } from './TabelAnalisa'
import { useKelolaAnalisa } from './useKelolaAnalisa'

export function AnalisaTerpakai({ proyekId, ahsp, pustaka }: { proyekId: string; ahsp: AhspLengkap[] | undefined; pustaka: Pustaka[] }) {
  const q = useRab(proyekId)
  const [buka, setBuka] = useState<string | null>(null)
  // Urut sesuai kemunculan di RAB (ruang dulu, lalu barisnya)
  const isi = useMemo(() => {
    if (!q.data) return []
    const { menu, item, komponen } = q.data
    const ruang = new Map(menu.map((m) => [m.id, m]))
    const urut = [...item].sort((a, b) => (ruang.get(a.menu_id)?.urutan ?? 0) - (ruang.get(b.menu_id)?.urutan ?? 0) || a.urutan - b.urutan)
    const ke = new Map(urut.map((i, n) => [i.id, n]))
    return analisaTerpakai(item, komponen)
      .map((t) => {
        const nomor = t.itemIds.map((id) => ke.get(id)!).sort((a, b) => a - b)
        return { ...t, nomor: nomor[0], pekerjaan: nomor.map((n) => ({ id: urut[n].id, uraian: urut[n].uraian, ruang: ruang.get(urut[n].menu_id)?.nama ?? '' })) }
      })
      .sort((a, b) => a.nomor - b.nomor)
  }, [q.data])
  const kelola = useKelolaAnalisa(proyekId, q.data, setBuka)
  const navigate = useNavigate()
  const per = useMemo(() => new Map(ahsp?.map((a) => [a.id, a])), [ahsp])
  const custom = new Set(pustaka.filter((x) => x.jenis === 'custom').map((x) => x.id))
  const dariId = (id: string) => isi.find((t) => t.ahsp_id === id)!
  const pilihan = usePilihBaris({
    urut: isi.map((t) => t.ahsp_id), sebutan: 'analisa', label: (id) => per.get(id)?.uraian ?? dariId(id).uraian,
    aksi: (id) => aksiAda({ label: buka === id ? 'Tutup rincian' : 'Lihat rincian', jalankan: () => setBuka(buka === id ? null : id) },
      kelola.boleh && per.has(id) && { label: 'Ubah analisa', jalankan: () => kelola.ubah(per.get(id)!, dariId(id).itemIds) },
      per.has(id) && { label: 'Buka kumpulan analisanya', jalankan: () => navigate(`/proyek/${proyekId}/analisa/${per.get(id)!.pustaka_id}`) }),
    salin: {
      kepala: ['Kode', 'Uraian', 'Sumber', 'Satuan', 'Dipakai di (pekerjaan)', 'Harga Satuan (Rp)'],
      baris: (id) => { const t = dariId(id); const a = per.get(id); return [a?.kode, a?.uraian ?? t.uraian, a && (custom.has(a.pustaka_id) ? 'Custom' : 'Resmi'), satuanTampil(a?.satuan ?? t.satuan), t.pekerjaan.length, t.hargaSatuan] },
    },
  })
  if (q.isLoading || (!q.isError && !ahsp)) return <div className="card animate-pulse h-40" aria-label="Memuat analisa yang dipakai" />
  if (!q.data) return <GalatMuat teks="Analisa yang dipakai di RAB tidak bisa dimuat." />

  const belum = daftarTanpaAnalisa(q.data.menu, q.data.item).length
  const keRab = <Link to={`/proyek/${proyekId}/rab`} className="btn btn-sm ml-auto">Buka RAB</Link>
  const tombolTambah = kelola.boleh && <button type="button" className="btn btn-sm" onClick={kelola.tambah}><Plus aria-hidden strokeWidth={1.75} size={15} />Tambah analisa</button>
  if (!isi.length) {
    return (
      <div className="space-y-2">
        <div className="list-row flex flex-wrap items-center gap-2 text-sm"><span className="mr-auto">Belum ada analisa yang dipakai. Pilih analisa di kolom Harga Satuan pada RAB.</span>{tombolTambah}{keRab}</div>
        {kelola.lapisan}
      </div>
    )
  }
  return (
    <div className="card panel">
      {pilihan.lapisan}
      {kelola.lapisan}
      <div className="bilah-alat justify-end">
        {kelola.alasan && <span className="mr-auto" style={{ color: 'var(--text-secondary)' }}>{kelola.alasan}</span>}
        {pilihan.tombol()}{tombolTambah}
      </div>
      <div className="overflow-x-auto">
        <table className="tabel tabel-rupiah tabel-isian text-sm" style={{ width: '100%', minWidth: 860 }} aria-label="Analisa yang dipakai di RAB">
          <thead>
            <tr>
              {pilihan.kepala}<th scope="col" style={{ width: 110 }}>Kode</th><th scope="col" className="kiri">Uraian</th><th scope="col" style={{ width: 100 }}>Sumber</th>
              <th scope="col" style={{ width: 80 }}>Satuan</th><th scope="col" style={{ width: 120 }}>Dipakai di</th><th scope="col" style={{ width: 170 }}>Harga Satuan (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {isi.map((t) => {
              const { ahsp_id: ahspId, pekerjaan } = t
              const a = per.get(ahspId)
              const nama = a?.uraian ?? t.uraian
              const satuan = a?.satuan ?? t.satuan
              const terbuka = buka === ahspId
              return (
                <Fragment key={ahspId}>
                  <tr aria-label={nama} {...pilihan.baris(ahspId)}>
                    {pilihan.kotak(ahspId)}
                    <td style={{ overflowWrap: 'anywhere' }}>{a?.kode}</td>
                    <td className="kiri">
                      <button type="button" className="judul-lipat" aria-expanded={terbuka} onClick={() => setBuka(terbuka ? null : ahspId)}>
                        <ChevronDown aria-hidden strokeWidth={1.75} size={15} /><span style={{ overflowWrap: 'anywhere' }}>{nama}</span>
                      </button>
                    </td>
                    <td>{a && (custom.has(a.pustaka_id) ? 'Custom' : 'Resmi')}</td>
                    <td>{satuanTampil(satuan)}</td>
                    <td>{pekerjaan.length} pekerjaan</td>
                    <td>{t.hargaSatuan === null ? <span className="belum-diisi">Harga dasar belum ada</span> : angkaRupiah(t.hargaSatuan)}</td>
                  </tr>
                  {terbuka && (
                    <tr>
                      <td colSpan={6 + pilihan.kolom} className="kiri space-y-3">
                        <div className="flex flex-wrap items-start gap-2">
                          <div className="w-full sm:w-auto sm:mr-auto">
                            <p className="font-semibold">Dipakai di pekerjaan</p>
                            <ul>{pekerjaan.map((x) => <li key={x.id}>{x.uraian} <span style={{ color: 'var(--text-secondary)' }}>({x.ruang})</span></li>)}</ul>
                          </div>
                          {a && kelola.boleh && <button type="button" className="btn btn-sm" onClick={() => kelola.ubah(a, t.itemIds)}>Ubah analisa</button>}
                          {a && <Link to={`/proyek/${proyekId}/analisa/${a.pustaka_id}`} className="btn btn-sm">Buka kumpulan analisanya</Link>}
                        </div>
                        <TabelAnalisa a={t} judul={nama} satuan={satuan} tkdn={!!q.data.pengaturan?.tkdn_aktif} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="panel-kaki text-sm">
        <span>{isi.length} analisa dipakai</span>
        {belum > 0 && <span className="belum-diisi">{belum} pekerjaan belum ada analisa</span>}
        {keRab}
      </div>
    </div>
  )
}
