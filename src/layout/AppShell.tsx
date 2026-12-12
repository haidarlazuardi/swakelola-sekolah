import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useSesi } from '../auth/useSesi'
import { TemaToggle } from './TemaToggle'
import { ChipAntrean } from '../modules/pengawasan/ChipAntrean'
import { gantiModeDemo, useJabatanSaya, type ModeDemo } from '../modules/tim/api'
import { labelPeran } from '../modules/tim/akses-core'
import { useAntreanHarian } from '../modules/pengawasan/HalamanHarian'

const kelasMenu = ({ isActive }: { isActive: boolean }) =>
  `seg-btn${isActive ? ' is-active' : ''}`

export function AppShell({ children }: { children: ReactNode }) {
  const { pengguna, keluar, muatUlang } = useSesi()
  const jabatan = useJabatanSaya()
  const antreHarian = useAntreanHarian()
  const [ganti, setGanti] = useState(false)
  const modeSekarang: ModeDemo = pengguna?.team_leader ? 'team_leader' : (jabatan[0] ?? 'perencana')
  async function pilihMode(m: ModeDemo) {
    setGanti(true)
    try {
      await gantiModeDemo(m)
      await muatUlang()
    } finally {
      setGanti(false)
    }
  }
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
          {antreHarian > 0 && <span className="badge warn" role="status">{antreHarian} laporan harian menunggu sinyal</span>}
          {pengguna?.demo && (
            <select aria-label="Mode demo" className="input" style={{ width: 'auto' }} disabled={ganti} value={modeSekarang}
              onChange={(e) => void pilihMode(e.target.value as ModeDemo)}>
              <option value="team_leader">Mode: Team Leader</option>
              <option value="perencana">Mode: Perencana</option>
              <option value="pengawas">Mode: Pengawas</option>
              <option value="admin">Mode: Admin</option>
            </select>
          )}
          {pengguna && (
            <span className="flex flex-col items-end leading-tight">
              <span className="text-sm">{pengguna.nama}</span>
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{labelPeran({ teamLeader: pengguna.team_leader, jabatan })}</span>
            </span>
          )}
          <TemaToggle />
          <button type="button" className="btn btn-sm" onClick={() => void keluar()}>Keluar</button>
        </div>
      </header>
      <main className="p-4 max-w-6xl mx-auto">{children}</main>
    </div>
  )
}
