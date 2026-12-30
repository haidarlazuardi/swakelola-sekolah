// Kotak isian ala RumpakaSupervisor: judul dengan ikon di kiri, angka atau tombol kecil di kanan, isi di bawahnya.
// Judulnya membuka dan menutup kotak; angka di kanan tetap tampil saat ditutup.
import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Isian, JudulLipat, useLipat } from './KartuLipat'

export function Kotak(p: { kunci: string; judul: string; ikon: LucideIcon; kanan?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId()
  const l = useLipat(p.kunci)
  return (
    <section className={`kotak-isian${l.lipat ? ' is-lipat' : ''}${p.className ? ` ${p.className}` : ''}`} aria-labelledby={id}>
      <div className="kotak-kepala">
        <JudulLipat judul={p.judul} l={l} ikon={p.ikon} tingkat="h3" className="" id={id} />
        {/* Tombol di kepala (mis. tambah alat) sekaligus membuka kotaknya supaya hasilnya terlihat */}
        {p.kanan && <div className="contents" onClick={(e) => { if (l.lipat && (e.target as Element).closest('button')) l.atur(false) }}>{p.kanan}</div>}
      </div>
      <div id={l.idIsi} hidden={l.lipat}><Isian className="space-y-2">{p.children}</Isian></div>
    </section>
  )
}
