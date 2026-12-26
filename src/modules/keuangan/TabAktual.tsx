import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { PilihBaris } from '../../layout/PilihBaris'
import { InputRupiah } from '../../layout/InputRupiah'
import { formatTanggal, parseRupiah } from '../../lib/format'
import { hariIniIso } from '../pengawasan/ringkas'
import { hapusAktual, tambahAktual, tambahPelaksana, type DataKeuangan } from './api-keuangan'
import { Bidang, hapusBanyak, hapusSatu, rp, TombolHapus, type Jalankan } from './bagian'
import { LABEL_KATEGORI_TRX, sisaPlafon, type KategoriTrx } from './keuangan-core'

// ---------- Aktual & plafon (Admin/TL) ----------
export function TabAktual({ proyekId, d, jalankan }: { proyekId: string; d: DataKeuangan; jalankan: Jalankan }) {
  const [pl, setPl] = useState({ nama: '', plafon: '' })
  const [f, setF] = useState({ pelaksana_id: '', tanggal: hariIniIso(), uraian: '', kategori: 'bahan', nominal: '' })
  const urut = [...d.aktual].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const per = new Map(urut.map((a) => [a.id, a]))
  const pelaksana = (id: string) => d.pelaksana.find((p) => p.id === id)?.nama
  const pilih = f.pelaksana_id || d.pelaksana[0]?.id || ''
  return (
    <div className="space-y-3">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Hanya terlihat oleh Admin dan Team Leader. Tidak masuk buku resmi sekolah.</p>
      <div className="card grid gap-3 sm:grid-cols-3 items-end">
        <Bidang id="pl-nama" label="Nama pelaksana"><input id="pl-nama" className="input" value={pl.nama} onChange={(e) => setPl({ ...pl, nama: e.target.value })} /></Bidang>
        <Bidang id="pl-plafon" label="Plafon (Rp)"><InputRupiah id="pl-plafon" value={pl.plafon} onChange={(e) => setPl({ ...pl, plafon: e.target.value })} /></Bidang>
        <button type="button" className="btn" onClick={() => {
          const n = parseRupiah(pl.plafon)
          if (!lengkapDulu([!pl.nama.trim(), 'Isi nama pelaksana', '#pl-nama'], [n === null, 'Isi plafon', '#pl-plafon']) || n === null) return
          void jalankan(() => tambahPelaksana({ proyek_id: proyekId, nama: pl.nama.trim(), plafon: n })).then((ok) => { if (ok) setPl({ nama: '', plafon: '' }) })
        }}>Tambah pelaksana</button>
      </div>
      {d.pelaksana.map((p) => {
        const s = sisaPlafon(p, d.aktual)
        return (
          <div key={p.id} className="card space-y-1">
            <div className="flex flex-wrap gap-2"><span className="font-semibold mr-auto">{p.nama}</span><span className="num">{rp(s.terpakai)} dari {rp(p.plafon)}</span></div>
            <div style={{ height: 8, background: 'var(--bg-hover)', borderRadius: 4 }}>
              <div style={{ width: `${Math.min(100, s.persen)}%`, height: 8, borderRadius: 4, background: s.persen > 100 ? 'var(--crit)' : s.persen > 85 ? 'var(--mild)' : 'var(--accent-primary)' }} />
            </div>
            <p className="text-xs num" style={{ color: 'var(--text-secondary)' }}>Sisa {rp(s.sisa)} ({s.persen}%)</p>
          </div>
        )
      })}
      {d.pelaksana.length > 0 && (
        <div className="card grid gap-3 sm:grid-cols-5 items-end">
          <Bidang id="ak-pl" label="Pelaksana">
            <select id="ak-pl" className="input" value={pilih} onChange={(e) => setF({ ...f, pelaksana_id: e.target.value })}>{d.pelaksana.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select>
          </Bidang>
          <Bidang id="ak-tanggal" label="Tanggal"><input id="ak-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id="ak-uraian" label="Uraian"><input id="ak-uraian" className="input" value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value })} /></Bidang>
          <Bidang id="ak-kategori" label="Kategori">
            <select id="ak-kategori" className="input" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })}>
              {(['bahan', 'upah', 'alat', 'transport', 'operasional', 'lainnya'] as KategoriTrx[]).map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
            </select>
          </Bidang>
          <Bidang id="ak-nominal" label="Nominal (Rp)"><InputRupiah id="ak-nominal" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
          <div className="sm:col-span-5 flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="btn" onClick={() => {
              const n = parseRupiah(f.nominal)
              if (!lengkapDulu([!f.tanggal, 'Isi tanggal', '#ak-tanggal'], [!f.uraian.trim(), 'Isi uraian', '#ak-uraian'], [!n, 'Isi nominal lebih dari 0', '#ak-nominal']) || !n) return
              void jalankan(() => tambahAktual({ proyek_id: proyekId, pelaksana_id: pilih, tanggal: f.tanggal, uraian: f.uraian.trim(), kategori: f.kategori, nominal: n }))
                .then((ok) => { if (ok) setF({ ...f, uraian: '', nominal: '' }) })
            }}>Catat pengeluaran aktual</button>
          </div>
        </div>
      )}
      {urut.length > 0 && (
      <PilihBaris urut={urut.map((a) => a.id)} sebutan="pengeluaran" label={(id) => `pengeluaran ${per.get(id)!.uraian}`}
        aksi={(id) => [hapusSatu(`Hapus pengeluaran ${per.get(id)!.uraian}`, () => void jalankan(() => hapusAktual(id)))]}
        aksiBanyak={hapusBanyak('pengeluaran', hapusAktual, jalankan)}
        salin={{ kepala: ['Tanggal', 'Uraian', 'Pelaksana', 'Kategori', 'Nominal (Rp)'], baris: (id) => { const a = per.get(id)!; return [formatTanggal(a.tanggal), a.uraian, pelaksana(a.pelaksana_id), LABEL_KATEGORI_TRX[a.kategori as KategoriTrx] ?? a.kategori, a.nominal] } }}>
      {(pilihan) => (<>
      <div className="flex justify-end">{pilihan.tombol(true)}</div>
      {urut.map((a) => (
        <div key={a.id} {...pilihan.baris(a.id, 'list-row flex items-center gap-2 text-sm')}>
          {pilihan.centangan(a.id)}
          <span className="mr-auto">{formatTanggal(a.tanggal)} · {a.uraian} · {pelaksana(a.pelaksana_id)}</span>
          <span className="num">{rp(a.nominal)}</span>
          <TombolHapus label={`Hapus pengeluaran ${a.uraian}`} onClick={() => void jalankan(() => hapusAktual(a.id))} />
        </div>
      ))}
      </>)}
      </PilihBaris>
      )}
    </div>
  )
}
