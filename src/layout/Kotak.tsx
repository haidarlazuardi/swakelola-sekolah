// Kotak isian ala RumpakaSupervisor: judul dengan ikon di kiri, angka atau tombol kecil di kanan, isi di bawahnya.
import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function Kotak(p: { judul: string; ikon: LucideIcon; kanan?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={`kotak-isian${p.className ? ` ${p.className}` : ''}`} aria-labelledby={id}>
      <div className="kotak-kepala">
        <p.ikon aria-hidden="true" size={16} strokeWidth={1.75} />
        <h3 id={id}>{p.judul}</h3>
        {p.kanan}
      </div>
      <div className="space-y-2">{p.children}</div>
    </section>
  )
}
