// Kartu "Langkah berikutnya" di dashboard proyek: urutan kerja perencana sampai kurva S dikunci.
import { Link } from 'react-router-dom'
import type { Langkah } from './langkah-core'

export function LangkahMulai({ langkah }: { langkah: Langkah[] }) {
  const berikut = langkah.find((l) => !l.selesai)
  if (!berikut) return null
  return (
    <section className="card panel" aria-label="Langkah berikutnya">
      <div className="panel-kepala">
        <h2 className="font-semibold mr-auto">Langkah berikutnya</h2>
        <span className="badge">{langkah.filter((l) => l.selesai).length} dari {langkah.length} selesai</span>
      </div>
      <ol className="daftar-langkah">
        {langkah.map((l, i) => (
          <li key={l.id} className={l.selesai ? 'is-selesai' : l === berikut ? 'is-kini' : undefined} aria-current={l === berikut ? 'step' : undefined}>
            <span className="langkah-tanda" aria-hidden="true">
              {l.selesai ? <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="m5 12 5 5 9-10" /></svg> : i + 1}
            </span>
            <div className="mr-auto min-w-0">
              <p className="text-sm font-semibold">{l.judul}{l.selesai && <span className="sr-only"> (selesai)</span>}</p>
              <p className="form-ket">{l.ket}</p>
            </div>
            {l === berikut ? <Link to={l.ke} className="btn btn-primary">{l.tombol}</Link>
              : <Link to={l.ke} className="btn btn-sm btn-ghost" aria-label={`Buka ${l.judul}`}>Buka</Link>}
          </li>
        ))}
      </ol>
    </section>
  )
}
