// Mengembalikan atau menolak usulan: catatan wajib diisi supaya pengaju tahu apa yang perlu diperbaiki.
import { arahkan } from './arahkan'
import { useId, useState, type FormEvent } from 'react'
import { Dialog } from './Dialog'

export function DialogCatatan({ judul, label, ket, ya, onKirim, onTutup }: {
  judul: string; label: string; ket: string; ya: string
  /** Pesan galat bila gagal; null = berhasil (penutupan diurus pemanggil). */
  onKirim: (catatan: string) => Promise<string | null>; onTutup: () => void
}) {
  const id = useId()
  const [catatan, setCatatan] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  async function kirim(e: FormEvent) {
    e.preventDefault()
    if (!catatan.trim()) return arahkan('Isi catatan dulu', document.getElementById(id))
    setProses(true)
    const g = await onKirim(catatan.trim())
    setProses(false); setGalat(g)
  }
  return (
    <Dialog judul={judul} onTutup={onTutup} lebar="max-w-lg">
      <form className="space-y-3" noValidate onSubmit={(e) => void kirim(e)}>
        <div>
          <label className="label" htmlFor={id}>{label}</label>
          <textarea id={id} className="input" rows={3} maxLength={1000} value={catatan} aria-invalid={!!galat || undefined} onChange={(e) => { setCatatan(e.target.value); setGalat(null) }} />
          {galat && <p className="field-error" role="alert">{galat}</p>}
          <p className="form-ket mt-1">{ket}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" disabled={proses} onClick={onTutup}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Mengirim…' : ya}</button>
        </div>
      </form>
    </Dialog>
  )
}
