// Toast global: konfirmasi singkat + "Urungkan" (2 detik) dan panduan langkah berikutnya (tautan).
// Waktu berhenti selama toast disorot/difokus supaya tombol sempat ditekan (WCAG 2.2.1).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export type AksiToast = { label: string; jalankan: () => void } | { label: string; ke: string }
export interface IsiToast { teks: string; aksi?: AksiToast; durasi?: number }
interface Toast extends IsiToast { id: number }

const MAKS = 3
const BAWAAN = 2000
const Konteks = createContext<{ tampilkan: (t: IsiToast) => number; tutup: (id: number) => void } | null>(null)

let urut = 0

function SatuToast({ t, tutup }: { t: Toast; tutup: (id: number) => void }) {
  const sisa = useRef(t.durasi ?? BAWAAN)
  const mulai = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const jalan = useCallback(() => {
    mulai.current = Date.now()
    timer.current = setTimeout(() => tutup(t.id), sisa.current)
  }, [t.id, tutup])
  const jeda = () => {
    if (!timer.current) return
    clearTimeout(timer.current)
    timer.current = null
    sisa.current = Math.max(500, sisa.current - (Date.now() - mulai.current))
  }
  useEffect(() => { jalan(); return () => { if (timer.current) clearTimeout(timer.current) } }, [jalan])
  return (
    <div data-toast className="card flex items-center gap-3 shadow-lg" style={{ padding: '10px 14px' }}
      onMouseEnter={jeda} onMouseLeave={() => { if (!timer.current) jalan() }}
      onFocus={jeda} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !timer.current) jalan() }}
      onKeyDown={(e) => { if (e.key === 'Escape') tutup(t.id) }}>
      <span className="text-sm mr-auto">{t.teks}</span>
      {t.aksi && ('ke' in t.aksi
        ? <Link to={t.aksi.ke} className="btn btn-sm" onClick={() => tutup(t.id)}>{t.aksi.label}</Link>
        : <button type="button" className="btn btn-sm" onClick={() => { (t.aksi as { jalankan: () => void }).jalankan(); tutup(t.id) }}>{t.aksi.label}</button>)}
      <button type="button" className="btn btn-sm btn-ghost" aria-label="Tutup pemberitahuan" onClick={() => tutup(t.id)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </button>
    </div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [daftar, setDaftar] = useState<Toast[]>([])
  const tutup = useCallback((id: number) => setDaftar((d) => d.filter((x) => x.id !== id)), [])
  const tampilkan = useCallback((t: IsiToast) => {
    const id = ++urut
    setDaftar((d) => [...d, { ...t, id }].slice(-MAKS))
    return id
  }, [])
  const nilai = useMemo(() => ({ tampilkan, tutup }), [tampilkan, tutup])
  return (
    <Konteks.Provider value={nilai}>
      {children}
      <div role="status" aria-live="polite" className="toast-wilayah no-print fixed left-1/2 z-[60] flex w-[min(92vw,28rem)] -translate-x-1/2 flex-col gap-2">
        {daftar.map((t) => <SatuToast key={t.id} t={t} tutup={tutup} />)}
      </div>
    </Konteks.Provider>
  )
}

const TANPA_PENYEDIA = { tampilkan: () => 0, tutup: () => undefined }
/** Di luar ToastProvider (mis. tes komponen tunggal) toast diabaikan tanpa galat. */
export const useToast = () => useContext(Konteks) ?? TANPA_PENYEDIA
