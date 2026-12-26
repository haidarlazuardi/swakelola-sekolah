// Potongan isian yang dipakai catatan uang dan rencana uang.
import { lengkapDulu } from '../../layout/arahkan'
import type { ReactNode } from 'react'
import { InputRupiah } from '../../layout/InputRupiah'
import type { Proyek } from '../../lib/db-types'
import { LABEL_JENIS_UANG, LAINNYA, saranUraian, type FormUang, type GalatUang, type JenisUang, type UangTl } from './uang-tl-core'

type Isi = (x: Partial<FormUang>) => void

export function Isian({ id, label, galat, children }: { id: string; label: string; galat?: string; children: ReactNode }) {
  return <div><label className="label" htmlFor={id}>{label}</label>{children}{galat && <p id={`${id}-galat`} className="field-error" role="alert">{galat}</p>}</div>
}
export const atribut = (id: string, galat?: string) => ({ id, 'aria-invalid': !!galat || undefined, 'aria-describedby': galat ? `${id}-galat` : undefined })

export function PilihJenis({ id, jenis, isi }: { id: string; jenis: JenisUang; isi: Isi }) {
  return (
    <fieldset>
      <legend className="label">Jenis</legend>
      <div className="grid grid-cols-2 gap-2">
        {(['masuk', 'keluar'] as JenisUang[]).map((j) => (
          <label key={j} className={`seg-btn cursor-pointer${jenis === j ? ' is-active' : ''}`}>
            <input type="radio" name={`${id}-jenis`} className="sr-only" checked={jenis === j} onChange={() => isi({ jenis: j })} />{LABEL_JENIS_UANG[j]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Nominal dengan tombol ribu dan juta: ketik 25 lalu ketuk Ribu = 25.000. */
export function IsianNominal({ id, nilai, galat, isi }: { id: string; nilai: string; galat?: string; isi: Isi }) {
  return (
    <Isian id={id} label="Nominal (Rp)" galat={galat}>
      <div className="flex gap-2">
        <InputRupiah {...atribut(id, galat)} className="input min-w-0 grow" value={nilai} onChange={(e) => isi({ nominal: e.target.value })} />
        {([['Ribu', '000'], ['Juta', '000000']] as const).map(([l, nol]) => (
          <button key={l} type="button" className="btn shrink-0" disabled={!!Number(nilai) && nilai.length + nol.length > 13} aria-label={`Kalikan seribu${l === 'Juta' ? ' ribu' : ''}`} title={`Ketik angkanya, lalu ketuk ${l}`} onClick={() => { if (lengkapDulu([!Number(nilai), `Ketik angkanya dulu, misalnya 25, lalu ketuk ${l}`, document.getElementById(id)])) isi({ nominal: nilai + nol }) }}>{l}</button>
        ))}
      </div>
    </Isian>
  )
}

export function IsianProyek({ id, nilai, galat, proyek, isi, mati, lainnya }: { id: string; nilai: string; galat?: string; proyek: Proyek[]; isi: Isi; mati?: boolean; /** Tawarkan uang pribadi di luar proyek. */ lainnya?: boolean }) {
  return (
    <Isian id={id} label="Proyek" galat={galat}>
      <select {...atribut(id, galat)} className="input" value={nilai} disabled={mati} onChange={(e) => isi({ proyek_id: e.target.value })}>
        <option value="">Pilih proyek</option>
        {lainnya && <option value={LAINNYA}>Lainnya (pribadi, di luar proyek)</option>}
        {proyek.map((p) => <option key={p.id} value={p.id}>{p.nama_sekolah}</option>)}
      </select>
    </Isian>
  )
}

export function IsianUraian({ id, f, galat, uang, isi }: { id: string; f: FormUang; galat?: string; uang: UangTl[]; isi: Isi }) {
  const saran = f.uraian ? [] : saranUraian(uang, f.jenis)
  return (
    <Isian id={id} label="Keterangan" galat={galat}>
      <input {...atribut(id, galat)} className="input" maxLength={300} value={f.uraian} onChange={(e) => isi({ uraian: e.target.value })} />
      {saran.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Keterangan yang sering dipakai">
          {saran.map((s) => <button key={s.uraian} type="button" className="btn btn-sm" onClick={() => isi({ uraian: s.uraian, ...(f.pihak ? {} : { pihak: s.pihak }) })}>{s.uraian}</button>)}
        </div>
      )}
    </Isian>
  )
}

export const labelPihak = (j: JenisUang) => (j === 'masuk' ? 'Diterima dari (boleh kosong)' : 'Diberikan kepada (boleh kosong)')
export const tanpaGalat = (g: GalatUang, x: Partial<FormUang>): GalatUang => Object.fromEntries(Object.entries(g).filter(([k]) => !(k in x)))
