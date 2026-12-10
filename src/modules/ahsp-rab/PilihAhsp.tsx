import { useState } from 'react'
import type { AhspLengkap } from './api-pustaka'

export function PilihAhsp({ ahsp, onPilih, onBatal }: { ahsp: AhspLengkap[]; onPilih: (a: AhspLengkap) => void; onBatal: () => void }) {
  const [cari, setCari] = useState('')
  const q = cari.trim().toLowerCase()
  const hasil = q ? ahsp.filter((a) => a.kode.toLowerCase().includes(q) || a.uraian.toLowerCase().includes(q)).slice(0, 30) : []
  return (
    <div className="list-row space-y-2">
      <div className="flex gap-2 items-end">
        <div className="grow">
          <label className="label" htmlFor="pilih-ahsp">Cari AHSP</label>
          <input id="pilih-ahsp" className="input" autoFocus value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Kode atau uraian" />
        </div>
        <button type="button" className="btn" onClick={onBatal}>Batal</button>
      </div>
      {q && hasil.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tidak ada AHSP yang cocok. Tambahkan di Pustaka AHSP.</p>}
      <div className="flex flex-col gap-1">
        {hasil.map((a) => (
          <button key={a.id} type="button" className="btn btn-ghost justify-start text-left" style={{ height: 'auto', padding: '6px 10px', whiteSpace: 'normal' }}
            onClick={() => onPilih(a)}>
            <span className="font-semibold">{a.kode}</span> {a.uraian} <span style={{ color: 'var(--text-secondary)' }}>({a.satuan})</span>
          </button>
        ))}
      </div>
    </div>
  )
}
