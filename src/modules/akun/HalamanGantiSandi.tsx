// Ganti kata sandi sendiri. Kata sandi lama diperiksa dulu supaya HP yang tertinggal terbuka tidak bisa dipakai mengambil alih akun.
import { flushSync } from 'react-dom'
import { fokusGalat } from '../../lib/fokus-galat'
import { useState, type FormEvent } from 'react'
import { useSesi } from '../../auth/useSesi'
import { supabase } from '../../lib/supabase'
import { namaMasuk } from '../../../supabase/functions/tambah-anggota/validasi'
import { cekSandi, type IsiSandi } from './sandi-core'

const KOSONG: IsiSandi = { lama: '', baru: '', ulang: '' }
const FIELD = [['lama', 'Kata sandi sekarang', 'current-password'], ['baru', 'Kata sandi baru', 'new-password'], ['ulang', 'Ulangi kata sandi baru', 'new-password']] as const

export function HalamanGantiSandi() {
  const { pengguna } = useSesi()
  const [f, setF] = useState(KOSONG)
  const [salah, setSalah] = useState<Partial<IsiSandi>>({})
  const [galat, setGalat] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [lihat, setLihat] = useState(false)

  async function kirim(e: FormEvent) {
    e.preventDefault()
    setGalat(null); setPesan(null)
    const g = cekSandi(f)
    const form = e.currentTarget as HTMLFormElement
    flushSync(() => setSalah(g))
    fokusGalat(form)
    if (Object.keys(g).length || !pengguna) return
    setProses(true)
    try {
      const masuk = await supabase.auth.signInWithPassword({ email: pengguna.email, password: f.lama })
      if (masuk.error) {
        if (masuk.error.status === 400) { flushSync(() => setSalah({ lama: 'Kata sandi sekarang salah' })); fokusGalat(form) }
        else setGalat(masuk.error.status === 429 ? 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.' : 'Server tidak terjangkau. Periksa internet, lalu coba lagi.')
        return
      }
      const r = await supabase.auth.updateUser({ password: f.baru })
      if (r.error) return setGalat('Kata sandi baru ditolak server. Pakai yang lebih panjang atau lebih sulit ditebak.')
      setF(KOSONG)
      setPesan('Kata sandi sudah diganti. Pakai yang baru saat masuk berikutnya.')
    } finally { setProses(false) }
  }

  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold">Ganti kata sandi</h1>
      <form onSubmit={kirim} className="card max-w-md space-y-3" noValidate>
        <input className="sr-only" tabIndex={-1} aria-hidden="true" autoComplete="username" value={namaMasuk(pengguna?.email ?? '')} readOnly />
        {FIELD.map(([k, label, isi]) => (
          <div key={k}>
            <label className="label" htmlFor={`sandi-${k}`}>{label}</label>
            <input id={`sandi-${k}`} type={lihat ? 'text' : 'password'} className="input" autoComplete={isi} value={f[k]} aria-invalid={!!salah[k] || undefined}
              aria-describedby={salah[k] ? `sandi-${k}-galat` : undefined} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            {salah[k] && <p id={`sandi-${k}-galat`} className="field-error">{salah[k]}</p>}
          </div>
        ))}
        <label className="flex items-center gap-2 text-sm min-h-[40px]"><input type="checkbox" checked={lihat} onChange={(e) => setLihat(e.target.checked)} /> Tampilkan kata sandi</label>
        {galat && <p className="field-error" role="alert">{galat}</p>}
        {pesan && <p className="text-sm" role="status">{pesan}</p>}
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Ganti kata sandi'}</button></div>
      </form>
    </section>
  )
}
