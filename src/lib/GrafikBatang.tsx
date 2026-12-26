// Grafik batang interaktif (SVG + warna token): rincian nilai saat disorot/difokus, panah kiri/kanan berpindah kolom,
// legenda untuk menyembunyikan seri, kolom bisa menjadi tautan.
import { useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'

const WARNA = { utama: 'var(--accent-primary)', kedua: 'var(--accent-line)', banding: 'var(--realisasi)', bahaya: 'var(--danger)' } as const
export interface SeriBatang { nama: string; nilai: number[]; warna: keyof typeof WARNA; /** Batang bergaris tepi, supaya dua seri beda bentuk dan bukan cuma beda warna. */ garis?: boolean }

export function GrafikBatang({ judul, kategori, seri, format, ke, tinggi = 160, maks: maksTetap, labelSumbu }: {
  judul: string
  kategori: string[]
  seri: SeriBatang[]
  format: (n: number) => string
  /** Tautan per kolom (opsional). */
  ke?: (i: number) => string | undefined
  tinggi?: number
  /** Skala tetap (mis. 100 untuk persen); bawaan: nilai terbesar yang tampil. */
  maks?: number
  /** Label pendek di bawah batang (mis. nama sekolah tanpa "SD Negeri"); nama lengkap tetap di rincian. */
  labelSumbu?: (k: string) => string
}) {
  const [sembunyi, setSembunyi] = useState<Set<string>>(new Set())
  const [aktif, setAktif] = useState<number | null>(null)
  const kolom = useRef<(HTMLElement | null)[]>([])
  const tampil = seri.filter((s) => !sembunyi.has(s.nama))
  const maks = maksTetap ?? Math.max(1, ...tampil.flatMap((s) => s.nilai.map((v) => Math.abs(v))))
  const rincian = (i: number) => tampil.map((s) => `${s.nama} ${format(s.nilai[i] ?? 0)}`)
  const pindah = (e: KeyboardEvent, i: number) => {
    const ke2 = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? kategori.length - 1 : null
    if (ke2 === null || ke2 < 0 || ke2 >= kategori.length) return
    e.preventDefault()
    kolom.current[ke2]?.focus()
  }
  const W = 40
  return (
    <figure aria-label={judul} className="space-y-2 min-w-0" style={{ margin: 0 }}>
      <p className="text-xs num text-left" style={{ color: 'var(--text-muted)' }} aria-hidden="true">{format(maks)}</p>
      <div className="flex items-end gap-1 overflow-x-auto pb-1" style={{ minHeight: tinggi + 36 }} onMouseLeave={() => setAktif(null)}>
        {kategori.map((k, i) => {
          const label = `${k}: ${rincian(i).join(', ')}`
          const isi = (
            <>
              <svg viewBox={`0 0 ${W} ${tinggi}`} preserveAspectRatio="none" width="100%" height={tinggi} aria-hidden="true">
                <line x1={0} x2={W} y1={tinggi - 0.5} y2={tinggi - 0.5} stroke="var(--border-subtle)" />
                {tampil.map((s, j) => {
                  const h = (Math.abs(s.nilai[i] ?? 0) / maks) * (tinggi - 4)
                  const lebar = (W - 8) / tampil.length
                  return <rect key={s.nama} data-seri={s.nama} x={4 + j * lebar} y={tinggi - h} width={Math.max(1, lebar - 2)} height={h} rx={2} fill={WARNA[s.warna]}
                    {...(s.garis ? { fillOpacity: 0.18, stroke: WARNA[s.warna], strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke' } : {})}
                    opacity={aktif === null || aktif === i ? 1 : 0.45} />
                })}
              </svg>
              <span className="block line-clamp-2 break-words text-center text-xs leading-tight" title={k} style={{ color: 'var(--text-secondary)' }}>{labelSumbu ? labelSumbu(k) : k}</span>
            </>
          )
          const umum = {
            'aria-label': label,
            className: 'block flex-1 rounded focus-visible:outline-2',
            style: { minWidth: 44 },
            onMouseEnter: () => setAktif(i),
            onFocus: () => setAktif(i),
            onKeyDown: (e: KeyboardEvent) => pindah(e, i),
          }
          const tujuan = ke?.(i)
          return tujuan
            ? <Link key={k + i} to={tujuan} ref={(el) => { kolom.current[i] = el }} {...umum}>{isi}</Link>
            : <button key={k + i} type="button" ref={(el) => { kolom.current[i] = el }} {...umum}>{isi}</button>
        })}
      </div>
      <p role="status" className="text-xs num" style={{ minHeight: '1.25rem', color: 'var(--text-secondary)' }}>
        {aktif === null ? 'Arahkan atau ketuk batang untuk melihat nilainya.' : [kategori[aktif], ...rincian(aktif)].join(' · ')}
      </p>
      {seri.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {seri.map((s) => {
            const nyala = !sembunyi.has(s.nama)
            return (
              <button key={s.nama} type="button" className="btn btn-sm btn-ghost" aria-pressed={nyala}
                onClick={() => setSembunyi((x) => { const y = new Set(x); if (nyala) y.add(s.nama); else y.delete(s.nama); return y })}>
                <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: !nyala ? 'transparent' : s.garis ? `color-mix(in srgb, ${WARNA[s.warna]} 18%, transparent)` : WARNA[s.warna], border: `1px solid ${WARNA[s.warna]}` }} />
                {s.nama}
              </button>
            )
          })}
        </div>
      )}
    </figure>
  )
}
