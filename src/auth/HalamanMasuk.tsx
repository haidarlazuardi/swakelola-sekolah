import { lengkapDulu } from '../layout/arahkan'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { alamatMasuk } from '../../supabase/functions/tambah-anggota/validasi'
import { useSesi } from './useSesi'

/** Server tidak terjangkau atau sedang bermasalah tidak boleh terbaca sebagai kata sandi salah. */
function pesanMasuk(e: { name?: string; status?: number }): string {
  if (e.name === 'AuthRetryableFetchError' || (e.status !== undefined && (e.status === 0 || e.status >= 500))) return 'Server tidak terjangkau. Periksa internet, lalu coba lagi.'
  if (e.status === 429) return 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.'
  return 'Username atau kata sandi salah.'
}

export function HalamanMasuk() {
  const { status, pesan } = useSesi()
  const [username, setUsername] = useState('')
  const [sandi, setSandi] = useState('')
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)

  useEffect(() => {
    const ubah = () => setOnline(navigator.onLine)
    window.addEventListener('online', ubah)
    window.addEventListener('offline', ubah)
    return () => {
      window.removeEventListener('online', ubah)
      window.removeEventListener('offline', ubah)
    }
  }, [])

  if (status === 'masuk') return <Navigate to="/" replace />

  async function kirim(e: FormEvent) {
    e.preventDefault()
    if (!lengkapDulu([!online, 'Tidak ada koneksi. Sambungkan internet, lalu coba lagi.', '#masuk-putus'], [!username.trim(), 'Isi username dulu', '#username'], [!sandi, 'Isi kata sandi dulu', '#sandi'])) return
    setGalat(null)
    setProses(true)
    const { error } = await supabase.auth.signInWithPassword({ email: alamatMasuk(username), password: sandi })
    setProses(false)
    if (error) setGalat(pesanMasuk(error))
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={kirim} className="card w-full max-w-sm space-y-4" noValidate>
        <div>
          <h1 className="text-lg font-semibold">Revitalisasi Sekolah</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Masuk dengan akun dari Team Leader.</p>
        </div>
        {pesan && <p className="badge warn" role="status">{pesan}</p>}
        {!online && (
          <div id="masuk-putus" className="list-row text-sm space-y-2" role="alert">
            <p>Tidak ada koneksi. Masuk butuh internet.</p>
            <button type="button" className="btn btn-sm" onClick={() => setOnline(navigator.onLine)}>Coba lagi</button>
          </div>
        )}
        <div>
          <label className="label" htmlFor="username">Username</label>
          <input id="username" className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username}
            onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="sandi">Kata sandi</label>
          <input id="sandi" className={`input${galat ? ' input-error' : ''}`} type="password" autoComplete="current-password"
            value={sandi} onChange={(e) => setSandi(e.target.value)} required
            aria-describedby={galat ? 'galat-masuk' : undefined} />
          {galat && <p id="galat-masuk" className="field-error">{galat}</p>}
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={proses}>
          {proses ? 'Memproses…' : 'Masuk'}
        </button>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Lupa kata sandi? Minta Team Leader memberi kata sandi sementara yang baru.</p>
      </form>
    </main>
  )
}
