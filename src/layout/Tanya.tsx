// Kotak konfirmasi aplikasi, pengganti window.confirm: `if (!(await tanya('Hapus item ini?'))) return`.
// <WadahTanya> dipasang sekali di main.tsx; tanpa wadah (mis. di tes komponen) dipakai kotak bawaan peramban.
import { useEffect, useState } from 'react'
import { Dialog } from './Dialog'
import { susunTanya, type IsiTanya, type OpsiTanya } from './tanya-core'

type Antre = { isi: IsiTanya; jawab: (ya: boolean) => void }
let buka: ((a: Antre) => void) | null = null

export function tanya(pesan: string, opsi?: OpsiTanya): Promise<boolean> {
  if (!buka) return Promise.resolve(window.confirm(pesan))
  return new Promise((jawab) => buka!({ isi: susunTanya(pesan, opsi), jawab }))
}

export function WadahTanya() {
  const [antre, setAntre] = useState<Antre[]>([])
  useEffect(() => {
    buka = (a) => setAntre((x) => [...x, a])
    return () => { buka = null }
  }, [])
  const kini = antre[0]
  if (!kini) return null
  const jawab = (ya: boolean) => { setAntre((x) => x.slice(1)); kini.jawab(ya) }
  const { judul, ket, ya, batal, bahaya, lain } = kini.isi
  return (
    <Dialog judul={judul} lebar="max-w-md" tanya onTutup={() => jawab(false)}>
      {ket && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{ket}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn" onClick={() => jawab(false)}>{batal}</button>
        {lain && <button type="button" className="btn" onClick={() => { jawab(false); lain.jalankan() }}>{lain.label}</button>}
        <button type="button" className={bahaya ? 'btn btn-danger' : 'btn btn-primary'} onClick={() => jawab(true)}>{ya}</button>
      </div>
    </Dialog>
  )
}
