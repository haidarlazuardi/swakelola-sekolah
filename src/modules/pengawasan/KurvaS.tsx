// Grafik kurva S rencana vs realisasi (SVG, warna dari token).
export function KurvaS({ rencana, realisasi, mingguSekarang, cetak }: {
  rencana: number[]
  realisasi: number[]
  mingguSekarang: number
  cetak?: boolean
}) {
  const n = Math.max(rencana.length, 1)
  const W = 640
  const H = 260
  const kiri = 40
  const bawah = 28
  const lebar = W - kiri - 12
  const tinggi = H - bawah - 12
  const x = (m: number) => kiri + (m / n) * lebar
  const y = (p: number) => 12 + tinggi - (p / 100) * tinggi
  const garis = (data: number[]) => ['M', x(0), y(0), ...data.flatMap((p, i) => ['L', x(i + 1), y(p)])].join(' ')
  const real = realisasi.slice(0, Math.max(0, mingguSekarang))
  // Saat dicetak: hitam-putih (rencana garis penuh, realisasi garis putus)
  const warnaRencana = cetak ? 'currentColor' : 'var(--accent-primary)'
  const warnaReal = cetak ? 'currentColor' : 'var(--jump)'
  const teks = cetak ? 'currentColor' : 'var(--text-secondary)'
  const kisi = cetak ? 'currentColor' : 'var(--border-subtle)'
  return (
    <figure className="space-y-1">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kurva S rencana dan realisasi" style={{ width: '100%', height: 'auto' }}>
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line x1={kiri} x2={W - 12} y1={y(p)} y2={y(p)} stroke={kisi} strokeOpacity={cetak ? 0.2 : 1} strokeWidth={1} />
            <text x={kiri - 6} y={y(p) + 4} textAnchor="end" fontSize="10" fill={teks}>{p}%</text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => i + 1).filter((m) => n <= 20 || m % 2 === 0 || m === 1).map((m) => (
          <text key={m} x={x(m)} y={H - 10} textAnchor="middle" fontSize="10" fill={teks}>M{m}</text>
        ))}
        <path d={garis(rencana)} fill="none" stroke={warnaRencana} strokeWidth={2} />
        {real.length > 0 && <path d={garis(real)} fill="none" stroke={warnaReal} strokeWidth={2} strokeDasharray="5 3" />}
        {mingguSekarang > 0 && <line x1={x(mingguSekarang)} x2={x(mingguSekarang)} y1={12} y2={12 + tinggi} stroke={teks} strokeWidth={1} strokeDasharray="2 3" />}
      </svg>
      <figcaption className="flex gap-4 text-xs" style={{ color: teks }}>
        <span><span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 2, background: warnaRencana, verticalAlign: 'middle' }} /> Rencana</span>
        <span><span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 2, borderTop: `2px dashed ${warnaReal}`, verticalAlign: 'middle' }} /> Realisasi</span>
      </figcaption>
    </figure>
  )
}
