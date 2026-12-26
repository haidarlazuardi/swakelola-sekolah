// Dari email: sambungan Gmail (satu akun) dan transaksi dari email bank yang menunggu dicatat.
import { useState } from 'react'
import { Mail } from 'lucide-react'
import { SUMBER_EMAIL } from '../../../supabase/functions/gmail/baca-email'
import { GalatMuat } from '../../layout/GalatMuat'
import { tanya } from '../../layout/Tanya'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { abaikanEmail, mulaiGmail, putusGmail, type useGmail } from './api-gmail'
import { simpanUang } from './api-uang-tl'
import { pasanganPindah, type UangEmail } from './email-core'

const jamBaca = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const namaSumber = (teruji: boolean) => SUMBER_EMAIL.filter((s) => s.teruji === teruji).map((s) => s.nama).join(', ')

export function TabEmail({ gmail, terbuka, semua, gagalMuat, segarkan, coba, onCatat }: {
  gmail: ReturnType<typeof useGmail>; terbuka: UangEmail[]; semua: UangEmail[] | undefined; gagalMuat: boolean
  segarkan: () => Promise<unknown>; coba: (f: () => Promise<unknown>) => Promise<void>; onCatat: (e: UangEmail) => void
}) {
  const [proses, setProses] = useState(false)
  const [lihatAbai, setLihatAbai] = useState(false)
  const { koneksi, baca } = gmail
  const k = koneksi.data
  const pasangan = pasanganPindah(terbuka)
  const abai = (semua ?? []).filter((e) => e.diabaikan)
  const kerja = (f: () => Promise<unknown>) => { setProses(true); void coba(f).finally(() => setProses(false)) }
  const hubungkan = () => kerja(mulaiGmail)
  const putus = async () => { if (await tanya(`Putuskan ${k?.email}? Email baru tidak dibaca lagi. Catatan dan usulan yang sudah masuk tetap ada.`, { ya: 'Putuskan', bahaya: true })) kerja(async () => { await putusGmail(); await segarkan() }) }
  const lainnya = (e: UangEmail) => kerja(async () => { await simpanUang({ proyek_id: null, tanggal: e.tanggal, jenis: e.jenis!, nominal: e.nominal!, uraian: e.uraian, pihak: e.pihak, email_id: e.id }, null); await segarkan() })
  const abaikan = (id: string[], ya = true) => kerja(async () => { await abaikanEmail(id, ya); await segarkan() })
  if (koneksi.isError || gagalMuat) return <GalatMuat teks="Sambungan Gmail tidak bisa dimuat." />
  if (koneksi.isLoading || !semua) return <div className="card animate-pulse h-40" aria-label="Memuat sambungan Gmail" />
  return (
    <div className="space-y-4">
      <section className="card space-y-3" aria-label="Sambungan Gmail">
        <div className="flex flex-wrap items-center gap-3">
          <Mail size={16} strokeWidth={1.75} aria-hidden="true" />
          <div className="grow min-w-0" style={{ flexBasis: 220 }}>
            <h2 className="font-semibold flex flex-wrap items-center gap-2">Gmail {k && <span className={`badge ${k.galat ? 'bad' : 'ok'}`}>{k.galat ? 'Perlu dihubungkan ulang' : 'Terhubung'}</span>}</h2>
            <p className="form-ket" style={{ overflowWrap: 'anywhere' }}>{k ? <>{k.email}{k.terakhir_baca && ` · dibaca ${jamBaca(k.terakhir_baca)}`}</> : 'Transaksi dari email bank masuk sendiri ke sini, lalu Anda pilih proyeknya. Satu akun Gmail.'}</p>
          </div>
          <span className="flex flex-wrap gap-2">
            {(!k || k.galat) && <button type="button" className="btn" disabled={proses} onClick={hubungkan}>{k ? 'Hubungkan ulang' : 'Hubungkan Gmail'}</button>}
            {k && !k.galat && <button type="button" className="btn" disabled={baca.isPending} onClick={() => baca.mutate()}>{baca.isPending ? 'Membaca…' : 'Cek email sekarang'}</button>}
            {k && <button type="button" className="btn btn-ghost btn-danger" disabled={proses} onClick={() => void putus()}>Putuskan</button>}
          </span>
        </div>
        {baca.isError && <p className="field-error" role="alert">{baca.error.message}</p>}
        <div className="form-ket space-y-1">
          <p>Yang dibaca hanya email dari {namaSumber(true)}. {namaSumber(false)} ikut dicek kalau mengirim email transaksi.</p>
          <p>Isi emailnya tidak disimpan. Google menampilkan izin membaca seluruh Gmail karena tidak ada izin khusus untuk email bank.</p>
        </div>
      </section>

      <section className="card panel" aria-label="Perlu dicek">
        <div className="panel-kepala"><h2 className="font-semibold mr-auto">Perlu dicek</h2>{terbuka.length > 0 && <span className="form-ket">{terbuka.length} transaksi, belum dihitung ke saldo</span>}</div>
        {terbuka.length === 0 ? <p className="panel-isi text-sm">{k ? 'Tidak ada transaksi baru.' : 'Hubungkan Gmail untuk mulai.'}</p> : (
          <ul className="space-y-2 p-3">{terbuka.map((e) => {
            const p = pasangan.get(e.id), sebut = `${e.uraian || e.subjek} ${formatTanggal(e.tanggal)}`
            return (
              <li key={e.id} className="list-row flex flex-wrap items-center gap-2 text-sm">
                <div className="grow min-w-0" style={{ flexBasis: 240 }}>
                  <p className="flex flex-wrap items-center gap-2"><span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{e.uraian || e.subjek}</span>
                    {e.jenis ? <span className={`badge ${e.jenis === 'masuk' ? 'ok' : 'warn'}`}>{e.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span> : <span className="badge bad">Tidak terbaca</span>}</p>
                  <p className="form-ket">{e.sumber} · {formatTanggal(e.tanggal)}{e.jam && ` ${e.jam}`}</p>
                  {!e.jenis && <p className="form-ket">Nominalnya tidak terbaca. Buka emailnya, lalu catat sendiri.</p>}
                  {p && <p className="form-ket">Mungkin pindah antar rekening sendiri ({e.jenis === 'keluar' ? `masuk ke ${p.sumber}` : `dari ${p.sumber}`}). <button type="button" className="underline" disabled={proses} onClick={() => abaikan([e.id, p.id])}>Abaikan keduanya</button></p>}
                </div>
                {e.nominal !== null && <strong className="num">{formatRupiah(e.nominal)}</strong>}
                <span className="flex flex-wrap gap-1">
                  <button type="button" className="btn btn-sm" aria-label={`${e.jenis ? 'Pilih proyek' : 'Catat'}: ${sebut}`} disabled={proses} onClick={() => onCatat(e)}>{e.jenis ? 'Pilih proyek' : 'Catat'}</button>
                  {e.jenis && <button type="button" className="btn btn-sm" aria-label={`Catat ke Lainnya: ${sebut}`} disabled={proses} onClick={() => lainnya(e)}>Lainnya</button>}
                  <button type="button" className="btn btn-sm btn-ghost" aria-label={`Abaikan ${sebut}`} disabled={proses} onClick={() => abaikan([e.id])}>Abaikan</button>
                </span>
              </li>
            )
          })}</ul>
        )}
        {abai.length > 0 && <div className="panel-isi space-y-2">
          <button type="button" className="btn btn-sm btn-ghost" aria-expanded={lihatAbai} onClick={() => setLihatAbai((x) => !x)}>{lihatAbai ? 'Sembunyikan' : 'Lihat'} yang diabaikan ({abai.length})</button>
          {lihatAbai && <ul className="space-y-2">{abai.map((e) => (
            <li key={e.id} className="list-row flex flex-wrap items-center gap-2 text-sm"><span className="grow min-w-0" style={{ overflowWrap: 'anywhere' }}>{e.uraian || e.subjek} · {formatTanggal(e.tanggal)}{e.nominal !== null && ` · ${formatRupiah(e.nominal)}`}</span>
              <button type="button" className="btn btn-sm btn-ghost" aria-label={`Kembalikan ${e.uraian || e.subjek}`} disabled={proses} onClick={() => abaikan([e.id], false)}>Kembalikan</button></li>
          ))}</ul>}
        </div>}
      </section>
    </div>
  )
}
