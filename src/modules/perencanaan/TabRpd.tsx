// Tab "RPD" di halaman RAB: rencana penggunaan dana disusun dari bangunan di RAB. Perencana hanya mengatur volume dan
// satuan yang ditampilkan; cetaknya di Cetak > Perencanaan. Isian tersimpan otomatis.
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { bacaAngka } from '../../lib/angka-ketik'
import { angkaRupiah, satuanTampil } from '../../lib/format'
import { StatusSimpanOtomatis } from '../../layout/StatusSimpan'
import { useSimpanOtomatis } from '../../lib/useSimpanOtomatis'
import type { DataRab } from '../ahsp-rab/api-rab'
import { itemManagement, nilaiPerMenu } from '../ahsp-rab/rab-data'
import type { NilaiTkdn } from '../ahsp-rab/tkdn-core'
import { simpanRpd, useRpd, type DataRpd } from './api-rpd'
import { RPD_BAWAAN, susunRpd, type BarisRpdGuna, type PengaturanRpd } from './perencanaan-core'
import { persenTkdn, tkdnRpd } from './rpd-tkdn'

type Persen = keyof PengaturanRpd
type IsianMenu = { volume: string; satuan: string; mebelair: string }
const PERSEN: [Persen, string][] = [['persen_perencanaan', 'Biaya perencanaan (%)'], ['persen_pengawasan', 'Biaya pengawasan (%)'], ['persen_pengelolaan', 'Biaya pengelolaan (%)']]
const teksAngka = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))
const angka = (s: string) => bacaAngka(s).nilai ?? 0
const salahPersen = (s: string) => { const r = bacaAngka(s); return r.salah || r.nilai === null || r.nilai < 0 || r.nilai > 100 }
const salahVolume = (s: string) => { const r = bacaAngka(s); return r.salah || (r.nilai !== null && r.nilai < 0) }

export function TabRpd({ data, bolehUbah }: { data: DataRab; bolehUbah: boolean }) {
  const q = useRpd(data.proyek.id)
  if (q.isLoading) return <div className="panel-isi"><div className="animate-pulse h-40" aria-label="Memuat RPD" /></div>
  if (!q.data) return <p className="panel-isi field-error" role="alert">RPD tidak bisa dimuat. Muat ulang halaman.</p>
  return <IsiRpd data={data} awal={q.data} bolehUbah={bolehUbah} />
}

function IsiRpd({ data, awal, bolehUbah }: { data: DataRab; awal: DataRpd; bolehUbah: boolean }) {
  const qc = useQueryClient()
  const proyekId = data.proyek.id
  const { menu, item, komponen } = data
  const [atur, setAtur] = useState<Record<Persen, string>>(() => {
    const a = awal.pengaturan ?? RPD_BAWAAN
    return { persen_perencanaan: teksAngka(a.persen_perencanaan), persen_pengawasan: teksAngka(a.persen_pengawasan), persen_pengelolaan: teksAngka(a.persen_pengelolaan) }
  })
  const [isi, setIsi] = useState<Record<string, IsianMenu>>(() =>
    Object.fromEntries(awal.menu.map((r) => [r.menu_id, { volume: teksAngka(r.volume), satuan: r.satuan ?? '', mebelair: r.mebelair ? String(r.mebelair) : '' }])))
  const ubah = (id: string, u: Partial<IsianMenu>) => setIsi((x) => ({ ...x, [id]: { ...(x[id] ?? { volume: '', satuan: '', mebelair: '' }), ...u } }))
  const keDb = (a: typeof atur, x: typeof isi): { pengaturan: PengaturanRpd; menu: DataRpd['menu'] } => ({
    pengaturan: { persen_perencanaan: angka(a.persen_perencanaan), persen_pengawasan: angka(a.persen_pengawasan), persen_pengelolaan: angka(a.persen_pengelolaan) },
    menu: menu.filter((m) => x[m.id]).map((m) => ({ menu_id: m.id, volume: angka(x[m.id].volume) || null, satuan: x[m.id].satuan || null, mebelair: angka(x[m.id].mebelair) })),
  })
  const valid = !PERSEN.some(([k]) => salahPersen(atur[k])) && !menu.some((m) => salahVolume(isi[m.id]?.volume ?? ''))
  const otomatis = useSimpanOtomatis({
    nilai: { atur, isi }, valid, label: 'RPD', pulihkan: (v) => { setAtur(v.atur); setIsi(v.isi) },
    simpan: async (v) => { await simpanRpd(proyekId, keDb(v.atur, v.isi)); await qc.invalidateQueries({ queryKey: ['rpd', proyekId] }) },
  })
  const db = keDb(atur, isi)
  const nilai = useMemo(() => nilaiPerMenu(item, komponen), [item, komponen])
  const management = useMemo(() => itemManagement(menu, item, komponen), [menu, item, komponen])
  const r = susunRpd({ menu, nilai, pengaturan: db.pengaturan, rpdMenu: db.menu, itemManagement: management })
  const tkdn = data.pengaturan?.tkdn_aktif ? tkdnRpd(r, item, komponen) : null
  const nKolom = tkdn ? 8 : 6

  const selTkdn = (t: NilaiTkdn | undefined) => tkdn && (
    <><td>{t?.persen == null ? <span className="belum-diisi">Belum diisi</span> : persenTkdn(t)}</td><td className="kanan">{t?.nilai == null ? '' : angkaRupiah(t.nilai)}</td></>
  )
  const baris = (b: BarisRpdGuna) => {
    const m = b.menuId ? menu.find((x) => x.id === b.menuId) : undefined
    const x = m ? isi[m.id] : undefined
    const salah = salahVolume(x?.volume ?? '')
    return (
      <tr key={b.menuId ?? b.itemId ?? b.mebelairDari ?? b.no} aria-label={b.uraian}>
        <td>{b.no}</td>
        <td className="kiri">
          {b.uraian}
          {b.mebelairDari && <span className="sel-ket block">Diketik sebelum ada bangunan Mebeler</span>}
          {b.mebelairDari && bolehUbah && <button type="button" className="btn btn-sm btn-ghost" onClick={() => ubah(b.mebelairDari!, { mebelair: '' })}><X aria-hidden="true" strokeWidth={1.75} size={14} /> Hapus dari RPD</button>}
        </td>
        <td className={m && bolehUbah ? 'p-0' : undefined}>
          {m && bolehUbah ? (
            <input className="sel sel-isian" inputMode="decimal" aria-label={`Volume ${m.nama}`} aria-invalid={salah || undefined} placeholder={teksAngka(m.jumlah)} value={x?.volume ?? ''} onChange={(e) => ubah(m.id, { volume: e.target.value })} />
          ) : b.volume === null ? '' : b.volume.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          {salah && <span className="field-error block px-2 pb-1">Angka tidak terbaca</span>}
        </td>
        <td className={m && bolehUbah ? 'p-0' : undefined}>
          {m && bolehUbah ? <input className="sel sel-isian" aria-label={`Satuan ${m.nama}`} placeholder={m.satuan} value={x?.satuan ?? ''} onChange={(e) => ubah(m.id, { satuan: e.target.value })} /> : satuanTampil(b.satuan)}
        </td>
        <td>{b.hargaSatuan === null ? '' : angkaRupiah(Math.round(b.hargaSatuan))}</td>
        <td className="kanan">{angkaRupiah(b.jumlah)}</td>
        {selTkdn(tkdn?.baris.get(b))}
      </tr>
    )
  }
  const bagian = (judul: string, xs: BarisRpdGuna[], sub: string, n: number, t: NilaiTkdn | undefined, kosong: string) => (
    <tbody>
      <tr className="baris-ruang"><td>{judul[0]}</td><td className="kiri" colSpan={nKolom - 1}>{judul.slice(3)}</td></tr>
      {xs.map(baris)}
      {!xs.length && <tr><td /><td className="kiri" colSpan={nKolom - 1} style={{ color: 'var(--text-secondary)' }}>{kosong}</td></tr>}
      <tr className="baris-judul" aria-label={sub}><td /><td className="kiri">{sub}</td><td /><td /><td /><td className="kanan">{angkaRupiah(n)}</td>{selTkdn(t)}</tr>
    </tbody>
  )
  return (
    <div>
      <div className="lembar-gulir">
        <table className="tabel tabel-rupiah tabel-isian lembar-rab" style={{ minWidth: tkdn ? 1040 : 780 }} aria-label="Rencana penggunaan dana">
          <thead><tr>
            <th scope="col" style={{ width: 56 }}>No</th><th scope="col" className="kiri">Uraian</th><th scope="col" style={{ width: 100 }}>Volume</th><th scope="col" style={{ width: 90 }}>Satuan</th>
            <th scope="col" style={{ width: 160 }}>Harga Satuan (Rp)</th><th scope="col" className="kanan" style={{ width: 170 }}>Jumlah Harga (Rp)</th>
            {tkdn && <><th scope="col" style={{ width: 100 }}>TKDN (%)</th><th scope="col" className="kanan" style={{ width: 160 }}>Jumlah TKDN (Rp)</th></>}
          </tr></thead>
          {bagian('A. Biaya pembangunan fisik', r.a, 'Sub total A', r.subA, tkdn?.subA, 'Belum ada bangunan.')}
          {bagian('B. Biaya administrasi', r.b, 'Sub total B', r.subB, tkdn?.subB, 'Bangunan Management belum berisi item.')}
          {bagian('C. Biaya mebeler', r.c, 'Sub total C', r.subC, tkdn?.subC, 'Tambahkan bangunan berkategori Mebeler bila ada.')}
          <tfoot>
            {([['Total', r.total], ['Dibulatkan', r.dibulatkan]] as const).map(([l, n], i) => (
              <tr key={l} className="baris-total" aria-label={l}><td /><th scope="row" className="kiri">{l}</th><td /><td /><td /><td className="kanan">{angkaRupiah(n)}</td>{i === 0 ? selTkdn(tkdn?.total) : tkdn && <><td /><td /></>}</tr>
            ))}
          </tfoot>
        </table>
      </div>
      {!r.dariManagement && (
        <div className="panel-isi space-y-2">
          <p className="text-sm">Biaya administrasi masih dihitung dari persen karena RAB ini belum punya bangunan Management. Begitu bangunannya ditambahkan, persen ini menjadi isi awalnya dan selanjutnya diubah di sana.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {PERSEN.map(([k, l]) => (
              <div key={k}>
                <label className="label" htmlFor={`rpd-${k}`}>{l}</label>
                <input id={`rpd-${k}`} className="input num" inputMode="decimal" disabled={!bolehUbah} value={atur[k]} onChange={(e) => setAtur({ ...atur, [k]: e.target.value })}
                  aria-invalid={salahPersen(atur[k]) || undefined} aria-describedby={salahPersen(atur[k]) ? `rpd-${k}-g` : undefined} />
                {salahPersen(atur[k]) && <p id={`rpd-${k}-g`} className="field-error">Isi angka 0 sampai 100</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="panel-kaki text-sm">
        <span>Biaya fisik dan mebeler diambil dari RAB, tanpa PPN.</span>
        {bolehUbah && <StatusSimpanOtomatis status={otomatis.status} pesan={otomatis.pesan} />}
        <Link className="btn btn-sm ml-auto" to={`/proyek/${proyekId}/cetak/rpd`}>Lihat cetakan RPD</Link>
      </div>
    </div>
  )
}
