// Kartu yang bisa dibuka-tutup lewat judulnya. Pilihan diingat per perangkat; isi kartu tetap terpasang (hidden)
// supaya ketikan yang belum disimpan tidak hilang saat kartu ditutup.
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

const kunciSimpan = (kunci: string) => `rs-lipat-${kunci}`

/** `awal` = tertutup sebelum pengguna memilih. */
export function useLipat(kunci: string, awal = false) {
  const idIsi = useId()
  const [lipat, setLipat] = useState(() => { try { const x = localStorage.getItem(kunciSimpan(kunci)); return x === null ? awal : x === '1' } catch { return awal } })
  const atur = (v: boolean) => {
    setLipat(v)
    try { if (v === awal) localStorage.removeItem(kunciSimpan(kunci)); else localStorage.setItem(kunciSimpan(kunci), v ? '1' : '0') } catch { /* tetap berlaku di halaman ini */ }
  }
  return { lipat, atur, idIsi, kelas: `card panel${lipat ? ' is-lipat' : ''}` }
}

export type Lipat = ReturnType<typeof useLipat>

export function JudulLipat({ judul, l, ikon: Ikon, tingkat: H = 'h2', className = 'font-semibold', id }: {
  judul: ReactNode; l: Lipat; ikon?: LucideIcon; tingkat?: 'h2' | 'h3'; className?: string; id?: string
}) {
  return (
    <H className={className} id={id}>
      <button type="button" className="judul-lipat" aria-expanded={!l.lipat} aria-controls={l.idIsi} onClick={() => l.atur(!l.lipat)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        {Ikon && <Ikon aria-hidden="true" size={16} strokeWidth={1.75} />}
        {judul}
      </button>
    </H>
  )
}

/** true = isian di dalam kartu hanya dilihat. Judulnya tetap bisa dibuka-tutup (fieldset di luar kartu ikut mematikan judulnya). */
export const IsianTerkunci = createContext(false)
export function Isian({ className, children }: { className?: string; children: ReactNode }) {
  const kunci = useContext(IsianTerkunci)
  return kunci ? <fieldset disabled className={`min-w-0 border-0 p-0 m-0 ${className ?? ''}`}>{children}</fieldset> : <div className={className}>{children}</div>
}

export function KartuLipat({ kunci, judul, sebut, ikon, kanan, alat, kelasJudul, kelasIsi = 'space-y-2', className = '', elemen: E = 'section', children }: {
  /** Kunci penyimpanan pilihan buka-tutup, unik per kartu. */
  kunci: string
  judul: ReactNode
  /** Nama kartu untuk pembaca layar. */
  sebut: string
  ikon?: LucideIcon
  /** Selalu tampil di kepala, juga saat ditutup: jumlah, tanggal, tautan. */
  kanan?: ReactNode
  /** Tombol di kepala yang hanya berguna saat kartu terbuka. */
  alat?: ReactNode
  kelasJudul?: string
  kelasIsi?: string
  className?: string
  elemen?: 'section' | 'aside'
  children: ReactNode
}) {
  const l = useLipat(kunci)
  return (
    <E className={`card kartu-lipat${l.lipat ? ' is-lipat' : ''} ${className}`} aria-label={sebut}>
      <div className="flex flex-wrap items-center gap-2">
        <JudulLipat judul={judul} l={l} ikon={ikon} className={kelasJudul} />
        {kanan}
        {!l.lipat && alat && <Isian className="ml-auto flex flex-wrap gap-1">{alat}</Isian>}
      </div>
      <div id={l.idIsi} hidden={l.lipat}><Isian className={`pt-2 ${kelasIsi}`}>{children}</Isian></div>
    </E>
  )
}
