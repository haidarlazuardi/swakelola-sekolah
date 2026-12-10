import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useSesi } from '../auth/useSesi'
import { TemaToggle } from './TemaToggle'
import { ChipAntrean } from '../modules/pengawasan/ChipAntrean'

const kelasMenu = ({ isActive }: { isActive: boolean }) =>
  `seg-btn${isActive ? ' is-active' : ''}`

export function AppShell({ children }: { children: ReactNode }) {
  const { pengguna, keluar } = useSesi()
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <span className="font-semibold">Revitalisasi Sekolah</span>
        <nav className="flex gap-2" aria-label="Menu utama">
          <NavLink to="/" end className={kelasMenu}>Proyek</NavLink>
          <NavLink to="/pustaka" className={kelasMenu}>Pustaka AHSP</NavLink>
          {pengguna?.team_leader && <NavLink to="/anggota" className={kelasMenu}>Anggota</NavLink>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ChipAntrean />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{pengguna?.nama}</span>
          <TemaToggle />
          <button type="button" className="btn btn-sm" onClick={() => void keluar()}>Keluar</button>
        </div>
      </header>
      <main className="p-4 max-w-6xl mx-auto">{children}</main>
    </div>
  )
}
