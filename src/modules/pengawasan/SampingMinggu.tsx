// Kolom samping isi mingguan: tenaga, cuaca, alat, bahan. Di HP tiap bagian dibuka lewat tab.
import { useState } from 'react'
import { CloudSun, Package, Users, Wrench, X } from 'lucide-react'
import { lengkapDulu } from '../../layout/arahkan'
import { Kotak } from '../../layout/Kotak'
import { formatTanggal, satuanTampil } from '../../lib/format'
import type { MaterialMutasi } from '../keuangan/api-keuangan'
import { LABEL_CUACA, type Cuaca } from './api-pengawasan'
import { hariKe } from './harian-core'
import { JENIS_TENAGA_HARIAN, LABEL_TENAGA_HARIAN, type JenisTenagaHarian } from './progres-core'

const CUACA: Cuaca[] = ['cerah', 'berawan', 'hujan', 'hujan_lebat']
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
export const sebutTanggal = (t: string) => `${HARI[hariKe(t)]} ${Number(t.slice(8))}`

export type TenagaHari = Record<JenisTenagaHarian, string>
export interface IsiSamping {
  cuaca: Record<string, Cuaca | null>
  tenaga: Record<string, TenagaHari>
  alat: { nama: string; jumlah: string }[]
}

export function TenagaCuaca({ isi, tanggal, kerja, onUbah }: { isi: IsiSamping; tanggal: string[]; kerja: string[]; onUbah: (u: Partial<IsiSamping>) => void }) {
  const [perHari, setPerHari] = useState(() => new Set(kerja.map((t) => JSON.stringify(isi.tenaga[t]))).size > 1)
  const [pilih, setPilih] = useState<string | null>(null)
  const hari = pilih && kerja.includes(pilih) ? pilih : kerja[0] ?? tanggal[0]
  const total = JENIS_TENAGA_HARIAN.reduce((s, j) => s + (Number(isi.tenaga[hari]?.[j]) || 0), 0)
  const samakan = () => { setPerHari(false); onUbah({ tenaga: Object.fromEntries(tanggal.map((t) => [t, { ...isi.tenaga[hari] }])) }) }
  const ubah = (j: JenisTenagaHarian, v: string) => {
    const kena = perHari ? [hari] : tanggal
    onUbah({ tenaga: { ...isi.tenaga, ...Object.fromEntries(kena.map((t) => [t, { ...isi.tenaga[t], [j]: v.replace(/\D/g, '').slice(0, 4) }])) } })
  }
  return (
    <>
      <Kotak kunci="mingguan-tenaga" judul="Tenaga kerja" ikon={Users} kanan={<span className="badge num">{total} orang{perHari ? '' : ' per hari'}</span>}>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Cara mengisi tenaga">
          <button type="button" className={`seg-btn${perHari ? '' : ' is-active'}`} aria-pressed={!perHari} onClick={samakan}>Sama tiap hari</button>
          <button type="button" className={`seg-btn${perHari ? ' is-active' : ''}`} aria-pressed={perHari} onClick={() => setPerHari(true)}>Per hari</button>
        </div>
        {perHari ? (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Tenaga untuk hari">
            {kerja.map((t) => <button key={t} type="button" className={`seg-btn${t === hari ? ' is-active' : ''}`} aria-pressed={t === hari} aria-label={`Tenaga ${formatTanggal(t)}`} onClick={() => setPilih(t)}>{sebutTanggal(t)}</button>)}
          </div>
        ) : <p className="form-ket">Angka berlaku untuk semua tanggal yang dipilih.</p>}
        <div className="grid grid-cols-3 gap-2">
          {JENIS_TENAGA_HARIAN.map((j) => (
            <div key={j} className="min-w-0">
              <label className="label" htmlFor={`tg-${j}`}>{j === 'logistik' ? 'Logistik' : LABEL_TENAGA_HARIAN[j]}</label>
              <input id={`tg-${j}`} className="input num" inputMode="numeric" value={isi.tenaga[hari]?.[j] ?? '0'} onChange={(e) => ubah(j, e.target.value)} />
            </div>
          ))}
        </div>
      </Kotak>
      <Kotak kunci="mingguan-cuaca" judul="Cuaca" ikon={CloudSun}>
        {!kerja.length && <p className="form-ket">Pilih tanggal kerja dulu.</p>}
        {kerja.map((t) => (
          <div key={t} className="cuaca-hari">
            <span className="font-semibold num">{sebutTanggal(t)}</span>
            <div role="radiogroup" aria-label={`Cuaca ${formatTanggal(t)}`} className="flex flex-wrap gap-1">
              {CUACA.map((c) => (
                <label key={c} className={`seg-btn cursor-pointer${isi.cuaca[t] === c ? ' is-active' : ''}`}>
                  <input type="radio" name={`cuaca-${t}`} className="sr-only" checked={isi.cuaca[t] === c} onChange={() => onUbah({ cuaca: { ...isi.cuaca, [t]: c } })} />{LABEL_CUACA[c]}
                </label>
              ))}
            </div>
          </div>
        ))}
        <p className="form-ket">Rincian pagi, siang, dan sore di laporan harian yang sudah ada tetap utuh.</p>
      </Kotak>
    </>
  )
}

export function AlatBahan({ isi, masuk, kata, onUbah }: { isi: IsiSamping; masuk: MaterialMutasi[]; kata: string; onUbah: (u: Partial<IsiSamping>) => void }) {
  const [baru, setBaru] = useState('')
  const tambah = () => {
    if (!lengkapDulu([!baru.trim(), 'Tulis nama alatnya dulu', '#mg-alat'])) return
    onUbah({ alat: [...isi.alat, { nama: baru.trim(), jumlah: '1' }] })
    setBaru('')
  }
  return (
    <>
      <Kotak kunci="mingguan-alat" judul="Alat" ikon={Wrench} kanan={<span className="badge num">{isi.alat.length} alat</span>}>
        {isi.alat.map((a, k) => (
          <div key={`${a.nama}-${k}`} className="baris-alat">
            <span className="text-sm">{a.nama}</span>
            <input className="input num" inputMode="numeric" aria-label={`Jumlah ${a.nama}`} value={a.jumlah}
              onChange={(e) => onUbah({ alat: isi.alat.map((x, y) => (y === k ? { ...x, jumlah: e.target.value.replace(/\D/g, '') } : x)) })} />
            <button type="button" className="btn btn-icon btn-sm btn-ghost btn-danger" aria-label={`Hapus alat ${a.nama}`} onClick={() => onUbah({ alat: isi.alat.filter((_, y) => y !== k) })}><X aria-hidden="true" strokeWidth={1.75} size={14} /></button>
          </div>
        ))}
        <div className="flex items-end gap-2">
          <div className="grow min-w-0"><label className="label" htmlFor="mg-alat">Tambah alat</label>
            <input id="mg-alat" className="input" value={baru} placeholder="Contoh: Molen" onChange={(e) => setBaru(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tambah() } }} /></div>
          <button type="button" className="btn" onClick={tambah}>Tambah</button>
        </div>
      </Kotak>
      <Kotak kunci="mingguan-bahan" judul="Bahan diterima" ikon={Package}>
        {masuk.length ? (
          <ul className="daftar-tipis">
            {masuk.map((m) => <li key={m.id}><span>{m.nama} <span className="sel-ket">{formatTanggal(m.tanggal)}</span></span><strong className="num">{Number(m.volume).toLocaleString('id-ID', { maximumFractionDigits: 4 })} {satuanTampil(m.satuan)}</strong></li>)}
          </ul>
        ) : <p className="form-ket">Belum ada bahan masuk {kata} di catatan Logistik.</p>}
      </Kotak>
    </>
  )
}
