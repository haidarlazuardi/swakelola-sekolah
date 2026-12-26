// Kerangka aplikasi ala RumpakaSupervisor: sidebar kiri, header ringkas di HP, dock bawah di dalam proyek.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowLeft, Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSesi } from '../auth/useSesi'
import { Breadcrumb } from './Breadcrumb'
import { Dock } from './Dock'
import { useDaftarProyek } from '../modules/proyek/api'
import { judulTab, proyekDariPath } from './nav-core'
import { PemilihProyek, Sidebar } from './Sidebar'
import { useLayarLaci } from './useLayarHp'

const KUNCI_SIDEBAR = 'rs-sidebar-kecil'

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const proyekId = proyekDariPath(pathname)
  const tl = !!useSesi().pengguna?.team_leader
  const hp = useLayarLaci()
  const [laci, setLaci] = useState(false)
  const [kecil, setKecil] = useState(() => localStorage.getItem(KUNCI_SIDEBAR) === '1')
  const tombolMenu = useRef<HTMLButtonElement>(null)
  const refLaci = useRef<HTMLElement>(null)
  const laciTerbuka = hp && laci
  useEffect(() => setLaci(false), [pathname])
  // Laci HP: fokus masuk ke laci saat dibuka, Esc menutup dan fokus kembali ke tombol menu
  useEffect(() => {
    if (!laciTerbuka) return
    refLaci.current?.querySelector<HTMLElement>('button, a[href], select')?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setLaci(false); tombolMenu.current?.focus() } }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [laciTerbuka])
  const utama = useRef<HTMLElement>(null)
  const proyek = useDaftarProyek().data?.find((p) => p.id === proyekId)
  const namaProyek = proyek?.nama_sekolah
  useEffect(() => { document.title = judulTab(pathname + search, namaProyek) }, [pathname, search, namaProyek])
  // Pindah halaman: fokus ikut ke isi halaman baru, kecuali halaman itu sudah memfokuskan isiannya sendiri
  const pathLama = useRef(pathname)
  useEffect(() => {
    if (pathLama.current === pathname) return
    pathLama.current = pathname
    if (!utama.current?.contains(document.activeElement)) utama.current?.focus({ preventScroll: true })
  }, [pathname])
  const ubahKecil = (k: boolean) => { setKecil(k); localStorage.setItem(KUNCI_SIDEBAR, k ? '1' : '0') }

  return (
    <div className="min-h-screen">
      <button type="button" className="btn lewati no-print" onClick={() => utama.current?.focus()}>Lewati ke isi halaman</button>
      <header className="app-topbar no-print" inert={laciTerbuka}>
        <button ref={tombolMenu} type="button" className="btn btn-icon shrink-0" style={{ width: 40, height: 40 }} aria-label="Buka menu navigasi" aria-expanded={laciTerbuka} onClick={() => setLaci(true)}>
          <Menu size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {proyekId ? (
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <Link to="/proyek" className="btn shrink-0" style={{ height: 40, padding: '0 10px' }} aria-label="Kembali ke semua proyek"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /></Link>
            <PemilihProyek className="flex-1 min-w-0" label="Ganti proyek (HP)" />
          </div>
        ) : <span className="text-xs font-bold truncate flex-1">Revitalisasi Sekolah</span>}
      </header>
      {laci && <div className="sidebar-backdrop no-print lg:hidden" onClick={() => setLaci(false)} aria-hidden="true" />}
      <Sidebar ref={refLaci} terbuka={laci} kecil={kecil} tersembunyi={hp && !laci} onTutup={() => setLaci(false)} onKecil={ubahKecil} />
      <div className={`app-main-wrap${kecil ? ' sidebar-kecil' : ''}`} inert={laciTerbuka}>
        <main ref={utama} tabIndex={-1} className={`app-main${proyekId ? ' ada-dock' : ''}`}>{proyekId && <Breadcrumb />}
          {proyek?.diarsipkan_pada && (
            <div className="pita-status is-perhatian no-print mb-3" role="status">
              <p className="grow min-w-0 text-sm"><strong>Proyek ini diarsipkan dan hanya bisa dibaca.</strong> {tl ? 'Kembalikan dulu kalau isinya perlu diubah.' : 'Minta Team Leader mengembalikannya kalau isinya perlu diubah.'}</p>
              {tl && <Link to={`/proyek/${proyekId}/info`} className="btn btn-sm">Buka data sekolah</Link>}
            </div>
          )}
          {children}</main>
        {proyekId && !laci && <div className={kecil ? 'sidebar-kecil' : undefined}><Dock proyekId={proyekId} /></div>}
      </div>
    </div>
  )
}
