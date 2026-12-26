// Kartu yang bisa dibuka-tutup lewat judulnya. Pilihan diingat per perangkat; isi kartu tetap terpasang (hidden)
// supaya ketikan yang belum disimpan tidak hilang saat kartu ditutup.
import { useId, useState } from 'react'

const kunciSimpan = (kunci: string) => `rs-lipat-${kunci}`

export function useLipat(kunci: string) {
  const idIsi = useId()
  const [lipat, setLipat] = useState(() => { try { return localStorage.getItem(kunciSimpan(kunci)) === '1' } catch { return false } })
  const atur = (v: boolean) => {
    setLipat(v)
    try { if (v) localStorage.setItem(kunciSimpan(kunci), '1'); else localStorage.removeItem(kunciSimpan(kunci)) } catch { /* tetap berlaku di halaman ini */ }
  }
  return { lipat, atur, idIsi, kelas: `card panel${lipat ? ' is-lipat' : ''}` }
}

export type Lipat = ReturnType<typeof useLipat>

export function JudulLipat({ judul, l }: { judul: string; l: Lipat }) {
  return (
    <h2 className="font-semibold">
      <button type="button" className="judul-lipat" aria-expanded={!l.lipat} aria-controls={l.idIsi} onClick={() => l.atur(!l.lipat)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        {judul}
      </button>
    </h2>
  )
}
