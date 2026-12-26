// Dompetku: saldo yang seharusnya masih dipegang, pencocokan dengan uang yang ada, dan mutasinya.
import { useState } from 'react'
import { InputRupiah } from '../../layout/InputRupiah'
import { useLayarHp } from '../../layout/useLayarHp'
import { angkaRupiah, formatRupiah, formatTanggal, parseRupiah } from '../../lib/format'
import { hariIniIso } from '../pengawasan/ringkas'
import type { AwalUang } from './DialogUang'
import { hitungDompet, selisihDompet } from './dompet-core'
import { asalUang, LAINNYA, type UangTl } from './uang-tl-core'

const PER_TAMPIL = 50
const warnaSaldo = (n: number) => (n < 0 ? { color: 'var(--danger)' } : undefined)

export function TabDompet({ uang, pengguna, nama, catat }: { uang: UangTl[]; pengguna: string; nama: Map<string, string>; catat: (awal: Partial<AwalUang>) => void }) {
  const hp = useLayarHp()
  const [ada, setAda] = useState('')
  const [tampil, setTampil] = useState(PER_TAMPIL)
  const d = hitungDompet(uang, pengguna, hariIniIso())
  const kosong = d.mutasi.length === 0
  const nominalAda = parseRupiah(ada)
  const selisih = nominalAda === null ? null : selisihDompet(d.saldo, nominalAda)
  const terlihat = d.mutasi.slice(0, tampil)
  const asal = (u: UangTl) => nama.get(asalUang(u)) ?? ''
  return (
    <div className="space-y-4">
      <section className="card space-y-3" aria-label="Saldo Dompetku">
        <div>
          <h2 className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Saldo seharusnya</h2>
          <p className="num text-2xl font-semibold text-left" style={warnaSaldo(d.saldo)}>{formatRupiah(d.saldo)}</p>
        </div>
        <dl className="grid gap-3 grid-cols-2 sm:grid-cols-4 text-sm">
          {([['Uang masuk', d.masuk], ['Uang keluar', d.keluar], ['Sisa dari proyek', d.proyek], ['Sisa dari Lainnya', d.lainnya]] as const).map(([l, n]) => (
            <div key={l}><dt className="text-xs" style={{ color: 'var(--text-secondary)' }}>{l}</dt><dd className="num font-semibold text-left" style={warnaSaldo(n)}>{formatRupiah(n)}</dd></div>
          ))}
        </dl>
        <p className="form-ket">Dari semua catatan yang Anda buat sampai hari ini, di proyek maupun Lainnya.{d.nanti > 0 && ` ${d.nanti} catatan bertanggal setelah hari ini belum dihitung.`}</p>
      </section>

      <section className="card space-y-3" aria-label="Cocokkan saldo">
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <div><label className="label" htmlFor="dompet-ada">Uang yang ada sekarang (Rp)</label><InputRupiah id="dompet-ada" value={ada} onChange={(e) => setAda(e.target.value)} aria-describedby="dompet-ket" /></div>
          {selisih && <button type="button" className="btn" onClick={() => catat({ proyek: LAINNYA, ...selisih, uraian: kosong ? 'Saldo awal' : 'Penyesuaian saldo' })}>{kosong ? 'Catat sebagai saldo awal' : 'Catat selisihnya'}</button>}
        </div>
        <p id="dompet-ket" className="text-sm" role="status">
          {nominalAda === null ? <span className="form-ket">Jumlahkan uang tunai dan isi rekening, lalu bandingkan dengan saldo seharusnya.</span>
            : !selisih ? <span className="badge ok">Cocok dengan catatan</span>
              : kosong ? 'Belum ada catatan. Mulai dengan mencatat uang ini sebagai saldo awal.'
                : selisih.jenis === 'keluar' ? <>Kurang <strong className="num">{formatRupiah(selisih.nominal)}</strong>. Mungkin ada uang keluar yang belum dicatat.</>
                  : <>Lebih <strong className="num">{formatRupiah(selisih.nominal)}</strong>. Mungkin ada uang masuk yang belum dicatat.</>}
        </p>
      </section>

      <section className="card panel" aria-label="Mutasi Dompetku">
        <div className="panel-kepala"><h2 className="font-semibold mr-auto">Mutasi</h2>{!kosong && <span className="form-ket">{d.mutasi.length} catatan</span>}</div>
        {kosong ? <p className="panel-isi text-sm">Belum ada catatan sampai hari ini.</p> : hp ? (
          <ul className="space-y-2 p-3">{terlihat.map(({ uang: u, saldo }) => (
            <li key={u.id} className="list-row space-y-1 text-sm">
              <div className="flex items-start gap-2"><span className="font-semibold mr-auto min-w-0" style={{ overflowWrap: 'anywhere' }}>{u.uraian}</span><span className={`badge shrink-0 ${u.jenis === 'masuk' ? 'ok' : 'warn'}`}>{u.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span></div>
              <p className="num font-semibold text-left">{formatRupiah(u.nominal)}</p>
              <p className="form-ket">{formatTanggal(u.tanggal)} · {asal(u)}</p>
              <p className="form-ket">Saldo <span className="num" style={warnaSaldo(saldo)}>{formatRupiah(saldo)}</span></p>
            </li>
          ))}</ul>
        ) : (
          <div className="lembar-gulir"><table className="tabel tabel-rupiah w-full text-sm" aria-label="Mutasi Dompetku">
            <thead><tr><th scope="col">Tanggal</th><th scope="col" className="kiri">Asal</th><th scope="col" className="kiri">Keterangan</th><th scope="col" className="kanan">Masuk (Rp)</th><th scope="col" className="kanan">Keluar (Rp)</th><th scope="col" className="kanan">Saldo (Rp)</th></tr></thead>
            <tbody>{terlihat.map(({ uang: u, saldo }) => (
              <tr key={u.id}><td className="whitespace-nowrap">{formatTanggal(u.tanggal)}</td><td className="kiri">{asal(u)}</td><td className="kiri" style={{ overflowWrap: 'anywhere' }}>{u.uraian}</td>
                <td className="kanan">{u.jenis === 'masuk' ? angkaRupiah(u.nominal) : ''}</td><td className="kanan">{u.jenis === 'keluar' ? angkaRupiah(u.nominal) : ''}</td><td className="kanan font-semibold" style={warnaSaldo(saldo)}>{angkaRupiah(saldo)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {d.mutasi.length > tampil && <p className="panel-isi"><button type="button" className="btn btn-sm" onClick={() => setTampil((n) => n + PER_TAMPIL)}>Tampilkan yang lebih lama</button></p>}
      </section>
    </div>
  )
}
