// Menahan perpindahan halaman di dalam aplikasi selama ada isian yang akan hilang (lihat lib/penjaga-keluar):
// tetap di sini, tinggalkan, atau simpan dulu lalu lanjut ke halaman tujuan.
import { useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { bisaSimpanDulu, pindahMenghilangkanIsian, simpanDulu } from '../lib/penjaga-keluar'
import { Dialog } from './Dialog'
import { useToast } from './Toast'

export function PenjagaPindah() {
  const blok = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && pindahMenghilangkanIsian())
  const toast = useToast()
  const [menyimpan, setMenyimpan] = useState(false)
  /** Naik setiap kali kotak ditutup: simpanan yang selesai belakangan tidak lagi memindahkan halaman. */
  const giliran = useRef(0)
  if (blok.state !== 'blocked') return null

  const tetap = () => { giliran.current++; setMenyimpan(false); blok.reset() }
  const simpan = async () => {
    const ini = giliran.current
    setMenyimpan(true)
    const ok = await simpanDulu().catch(() => false)
    if (giliran.current !== ini) return
    if (ok) { giliran.current++; setMenyimpan(false); blok.proceed(); return }
    tetap()
    toast.tampilkan({ teks: 'Belum tersimpan. Periksa isian di halaman ini.', durasi: 5000 })
  }
  const bisaSimpan = menyimpan || bisaSimpanDulu()
  return (
    <Dialog judul="Tinggalkan halaman ini?" lebar="max-w-md" tanya onTutup={tetap}>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Isian yang belum disimpan akan hilang{bisaSimpan ? ' kalau ditinggalkan' : ''}.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn" onClick={tetap}>Tetap di sini</button>
        <button type="button" className="btn btn-danger" disabled={menyimpan} onClick={() => blok.proceed()}>Tinggalkan</button>
        {bisaSimpan && <button type="button" className="btn btn-primary" disabled={menyimpan} onClick={() => void simpan()}>{menyimpan ? 'Menyimpan…' : 'Simpan'}</button>}
      </div>
    </Dialog>
  )
}
