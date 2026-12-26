// Grafik kurva S rencana vs realisasi (SVG, warna dari token). Di layar: interaktif (sorot/panah = rincian minggu,
// legenda menyembunyikan garis). Saat dicetak: statis hitam-putih.
import { useState, type KeyboardEvent } from 'react'
import { useLayarHp } from '../../layout/useLayarHp'
import { formatPersen } from './ringkas'

export function KurvaS({ rencana, realisasi, mingguSekarang, cetak }: {
  rencana: number[]
  realisasi: number[]
  mingguSekarang: number
  cetak?: boolean
}) {
  const [aktif, setAktif] = useState<number | null>(null)
  const [sembunyi, setSembunyi] = useState<{ rencana: boolean; realisasi: boolean }>({ rencana: false, realisasi: false })
  const n = Math.max(rencana.length, 1)
  // Di HP kanvasnya dikecilkan supaya hurufnya tetap terbaca (SVG diskalakan ke lebar layar); cetakan tidak berubah
  const kecil = useLayarHp() && !cetak
  const W = kecil ? 340 : 640
  const H = kecil ? 230 : 260
  const huruf = kecil ? 12 : 10
  const jarak = kecil ? Math.ceil(n / 6) : n <= 20 ? 1 : 2
  const kiri = 40
  const bawah = 28
  const lebar = W - kiri - 12
  const tinggi = H - bawah - 12
  const x = (m: number) => kiri + (m / n) * lebar
  const y = (p: number) => 12 + tinggi - (p / 100) * tinggi
  const garis = (data: number[]) => ['M', x(0), y(0), ...data.flatMap((p, i) => ['L', x(i + 1), y(p)])].join(' ')
  const real = realisasi.slice(0, Math.max(0, mingguSekarang))
  const warnaRencana = cetak ? 'currentColor' : 'var(--accent-primary)'
  const warnaReal = cetak ? 'currentColor' : 'var(--realisasi)'
  const teks = cetak ? 'currentColor' : 'var(--text-secondary)'
  const kisi = cetak ? 'currentColor' : 'var(--border-subtle)'
  const tampilRencana = cetak || !sembunyi.rencana
  const tampilReal = cetak || !sembunyi.realisasi

  const rincian = (m: number) => {
    const r = rencana[m - 1] ?? 0
    const a = m <= real.length ? real[m - 1] : null
    return [`Minggu ke-${m}`, `Rencana ${formatPersen(r)}`, a === null ? 'Realisasi belum ada' : `Realisasi ${formatPersen(a)}`, ...(a === null ? [] : [`Deviasi ${formatPersen(Math.round((a - r) * 100) / 100)}`])].join(' · ')
  }
  const tombol = (e: KeyboardEvent<SVGSVGElement>) => {
    const s = aktif ?? (mingguSekarang || 1)
    const t = e.key === 'ArrowRight' ? s + 1 : e.key === 'ArrowLeft' ? s - 1 : e.key === 'Home' ? 1 : e.key === 'End' ? n : null
    if (t === null) return
    e.preventDefault()
    setAktif(Math.min(n, Math.max(1, t)))
  }

  return (
    <figure className="space-y-1" aria-label="Kurva S rencana dan realisasi" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kurva S rencana dan realisasi" style={{ width: '100%', height: 'auto' }}
        {...(cetak ? {} : { tabIndex: 0, onFocus: () => setAktif((a) => a ?? (mingguSekarang || 1)), onKeyDown: tombol, onMouseLeave: () => setAktif(null), className: 'focus-visible:outline-2 rounded' })}>
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line x1={kiri} x2={W - 12} y1={y(p)} y2={y(p)} stroke={kisi} strokeOpacity={cetak ? 0.2 : 1} strokeWidth={1} />
            <text x={kiri - 6} y={y(p) + 4} textAnchor="end" fontSize={huruf} fill={teks}>{p}%</text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => i + 1).filter((m) => m % jarak === 0 || m === 1).map((m) => (
          <text key={m} x={x(m)} y={H - 10} textAnchor="middle" fontSize={huruf} fill={teks}>M{m}</text>
        ))}
        {tampilRencana && <path data-seri="rencana" d={garis(rencana)} fill="none" stroke={warnaRencana} strokeWidth={2} />}
        {tampilReal && real.length > 0 && <path data-seri="realisasi" d={garis(real)} fill="none" stroke={warnaReal} strokeWidth={2} strokeDasharray="5 3" />}
        {mingguSekarang > 0 && <line x1={x(mingguSekarang)} x2={x(mingguSekarang)} y1={12} y2={12 + tinggi} stroke={teks} strokeWidth={1} strokeDasharray="2 3" />}
        {!cetak && aktif !== null && (
          <g aria-hidden="true">
            <line x1={x(aktif)} x2={x(aktif)} y1={12} y2={12 + tinggi} stroke="var(--text-muted)" strokeWidth={1} />
            {tampilRencana && <circle cx={x(aktif)} cy={y(rencana[aktif - 1] ?? 0)} r={4} fill={warnaRencana} />}
            {tampilReal && aktif <= real.length && <circle cx={x(aktif)} cy={y(real[aktif - 1])} r={4} fill={warnaReal} />}
          </g>
        )}
        {!cetak && Array.from({ length: n }, (_, i) => i + 1).map((m) => (
          <rect key={m} data-minggu={m} x={x(m - 0.5)} y={12} width={lebar / n} height={tinggi} fill="transparent" onMouseEnter={() => setAktif(m)} onClick={() => setAktif(m)} />
        ))}
      </svg>
      {cetak ? (
        <figcaption className="flex gap-4 text-xs" style={{ color: teks }}>
          <span><span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 2, background: warnaRencana, verticalAlign: 'middle' }} /> Rencana</span>
          <span><span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 2, borderTop: `2px dashed ${warnaReal}`, verticalAlign: 'middle' }} /> Realisasi</span>
        </figcaption>
      ) : (
        <>
          <p role="status" className="text-xs num" style={{ minHeight: '1.25rem', color: 'var(--text-secondary)' }}>
            {aktif === null ? kecil ? 'Ketuk grafik untuk melihat angka tiap minggu.' : 'Arahkan ke grafik atau fokus lalu tekan panah kiri/kanan untuk melihat tiap minggu.' : rincian(aktif)}
          </p>
          <div className="flex flex-wrap gap-2">
            {([['rencana', 'Rencana', warnaRencana, false], ['realisasi', 'Realisasi', warnaReal, true]] as const).map(([k, l, w, putus]) => (
              <button key={k} type="button" className="btn btn-sm btn-ghost" aria-pressed={!sembunyi[k]} onClick={() => setSembunyi((s) => ({ ...s, [k]: !s[k] }))}>
                <span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 0, borderTop: `2px ${putus ? 'dashed' : 'solid'} ${w}`, opacity: sembunyi[k] ? 0.35 : 1, verticalAlign: 'middle' }} /> {l}
              </button>
            ))}
          </div>
        </>
      )}
    </figure>
  )
}
