// Sidebar kiri ala RumpakaSupervisor: zona atas (logo, proyek aktif), tengah (menu), bawah (mode demo, akun, tema, keluar).
// Di laptop bisa dilipat jadi ikon; di HP jadi laci yang dibuka dari tombol menu.
import { useState, type Ref } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, ChevronLeft, ChevronRight, Eye, FolderKanban, FolderOpen, FolderPlus, History, House, Images, Lightbulb, KeyRound, LogOut, Moon, Settings, Sun, Users, Wallet, X } from 'lucide-react'
import { useSesi } from '../auth/useSesi'
import { ChipAntrean } from '../modules/pengawasan/ChipAntrean'
import { useAntreanHarian } from '../modules/pengawasan/HalamanHarian'
import { useDaftarProyek } from '../modules/proyek/api'
import { urutkanProyek } from '../modules/proyek/urutan-core'
import { useUrutanProyek } from '../modules/proyek/useUrutanProyek'
import { bolehBuatProyek, labelPeran } from '../modules/tim/akses-core'
import { usePenugasanSaya } from '../modules/tim/useJabatan'
import { gantiModeDemo, useJabatanSaya, type ModeDemo } from '../modules/tim/api'
import { useIntip } from './intip'
import { usePanduanNyala } from './panduan'
import { pindahProyek, proyekDariPath } from './nav-core'
import { PilihTema } from './PilihTema'
import { bacaTema, pasangTema, type Tema } from './tema'

const ikon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const

function Item({ ke, akhir, label, Ikon, onPilih }: { ke: string; akhir?: boolean; label: string; Ikon: typeof BookOpen; onPilih: () => void }) {
  return (
    <NavLink to={ke} end={akhir} title={label} onClick={onPilih} className={({ isActive }) => `sidebar-item${isActive ? ' is-active' : ''}`}>
      <Ikon {...ikon} /><span className="sidebar-label">{label}</span>
    </NavLink>
  )
}

export function PemilihProyek({ className, label = 'Ganti proyek' }: { className?: string; label?: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const q = useDaftarProyek()
  const { urut } = useUrutanProyek()
  const id = proyekDariPath(pathname)
  if (!id) return null
  return (
    <select aria-label={label} className={`input ${className ?? ''}`} style={{ fontWeight: 600 }} value={id}
      onChange={(e) => navigate(pindahProyek(pathname, e.target.value))}>
      {!q.data?.some((p) => p.id === id) && <option value={id}>Memuat…</option>}
      {urutkanProyek(q.data ?? [], urut).filter((p) => !p.diarsipkan_pada || p.id === id).map((p) => <option key={p.id} value={p.id}>{p.nama_sekolah}</option>)}
    </select>
  )
}

export function Sidebar({ ref, terbuka, kecil, tersembunyi, onTutup, onKecil }: {
  ref?: Ref<HTMLElement>; terbuka: boolean; kecil: boolean; tersembunyi: boolean; onTutup: () => void; onKecil: (k: boolean) => void
}) {
  const { pengguna, keluar, muatUlang } = useSesi()
  const jabatan = useJabatanSaya()
  const antreHarian = useAntreanHarian()
  const { pathname } = useLocation()
  const proyekId = proyekDariPath(pathname)
  const q = useDaftarProyek()
  const proyek = q.data?.find((p) => p.id === proyekId)
  const [tema, setTema] = useState<Tema>(bacaTema)
  const [ganti, setGanti] = useState(false)
  const [intip, setIntip] = useIntip()
  const [panduan, setPanduan] = usePanduanNyala()
  const tl = !!pengguna?.team_leader
  const bolehBuat = bolehBuatProyek(tl, usePenugasanSaya(), pengguna?.jabatan_utama)
  const modeSekarang: ModeDemo = tl ? 'team_leader' : (jabatan[0] ?? 'perencana')
  const lawan: Tema = tema === 'dark' ? 'light' : 'dark'

  async function pilihMode(m: ModeDemo) {
    setGanti(true)
    try { await gantiModeDemo(m); await muatUlang() } catch (e) { window.alert(e instanceof Error ? e.message : 'Gagal mengganti mode') } finally { setGanti(false) }
  }

  return (
    <aside ref={ref} inert={tersembunyi} className={`app-sidebar no-print${terbuka ? ' is-open' : ''}${kecil ? ' is-collapsed' : ''}`} aria-label="Navigasi">
      <div className="sidebar-zone space-y-2.5">
        <div className="flex items-center justify-between gap-2" style={kecil ? { flexDirection: 'column' } : undefined}>
          <NavLink to="/" onClick={onTutup} className="flex items-center gap-2.5 min-w-0" aria-label={tl ? 'Ke beranda' : 'Ke daftar proyek'}>
            <span className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border inline-flex items-center justify-center" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface-solid)' }}>
              <svg viewBox="0 0 64 64" className="w-7 h-7" fill="none" aria-hidden="true">
                <rect width="64" height="64" rx="14" fill="var(--accent-primary)" />
                <path d="M14 50h36M20 50V28l12-9 12 9v22M27 50V38h10v12" stroke="var(--accent-on)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="sidebar-label min-w-0">
              <span className="block text-xs font-bold truncate">Revitalisasi Sekolah</span>
              <span className="block text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>{proyek ? 'Ruang kerja proyek' : 'Portofolio proyek'}</span>
            </span>
          </NavLink>
          <button type="button" className="sidebar-ikon hidden lg:inline-flex shrink-0"
            aria-label={kecil ? 'Lebarkan sidebar' : 'Lipat sidebar'} onClick={() => onKecil(!kecil)}>
            {kecil ? <ChevronRight {...ikon} /> : <ChevronLeft {...ikon} />}
          </button>
          <button type="button" className="sidebar-ikon sidebar-tutup lg:hidden inline-flex" aria-label="Tutup menu" onClick={onTutup}>
            <X {...ikon} />
          </button>
        </div>
        {proyekId && (
          <div className="space-y-1.5">
            <div className="sidebar-hide-collapsed space-y-1">
              <PemilihProyek />
              {proyek && <p className="text-[10.5px] truncate px-0.5" style={{ color: 'var(--text-muted)' }}>NPSN {proyek.npsn}{proyek.kabupaten ? ` · ${proyek.kabupaten}` : ''}</p>}
            </div>
            <Item ke={`/proyek/${proyekId}/info`} label="Data sekolah" Ikon={Settings} onPilih={onTutup} />
          </div>
        )}
      </div>

      <nav className="sidebar-zone space-y-1" aria-label="Navigasi utama">
        <p className="sidebar-title">Proyek</p>
        {tl && <Item ke="/" akhir label="Beranda" Ikon={House} onPilih={onTutup} />}
        <Item ke="/proyek" akhir label="Semua proyek" Ikon={FolderKanban} onPilih={onTutup} />
        {bolehBuat && <Item ke="/proyek/baru" label="Proyek baru" Ikon={FolderPlus} onPilih={onTutup} />}
        {pengguna && !tl && <Item ke="/tim" label="Tim dan tugas" Ikon={Users} onPilih={onTutup} />}
        {proyekId && <>
          <p className="sidebar-title pt-2">Proyek ini</p>
          <Item ke={`/proyek/${proyekId}/dokumen`} label="Dokumen proyek" Ikon={FolderOpen} onPilih={onTutup} />
          <Item ke={`/proyek/${proyekId}/galeri`} label="Galeri foto" Ikon={Images} onPilih={onTutup} />
          <Item ke={`/proyek/${proyekId}/riwayat`} label="Riwayat perubahan" Ikon={History} onPilih={onTutup} />
        </>}
        {tl && <>
          <p className="sidebar-title pt-2">Team Leader</p>
          <Item ke="/keuangan" label="Keuangan Team Leader" Ikon={Wallet} onPilih={onTutup} />
          <Item ke="/anggota" label="Pengaturan tim" Ikon={Users} onPilih={onTutup} />
        </>}
        <p className="sidebar-title pt-2">Master</p>
        <Item ke="/pustaka" label="Master Analisa & Harga Satuan" Ikon={BookOpen} onPilih={onTutup} />
        <div className="sidebar-hide-collapsed pt-2 px-2.5 flex flex-wrap gap-1.5">
          <ChipAntrean />
          {antreHarian > 0 && <span className="badge warn" role="status">{antreHarian} laporan harian menunggu sinyal</span>}
        </div>
      </nav>

      <div className="sidebar-zone space-y-1.5">
        {pengguna?.demo && (
          <select aria-label="Mode demo" className="input sidebar-hide-collapsed" disabled={ganti} value={modeSekarang}
            onChange={(e) => void pilihMode(e.target.value as ModeDemo)}>
            <option value="team_leader">Mode: Team Leader</option>
            <option value="perencana">Mode: Perencana</option>
            <option value="pengawas">Mode: Pengawas</option>
            <option value="admin">Mode: Admin</option>
          </select>
        )}
        {pengguna && (
          <label className="sidebar-item cursor-pointer" title="Setelah menyimpan, tampilkan saran pekerjaan berikutnya">
            <Lightbulb {...ikon} />
            <span className="sidebar-label flex-1">Panduan langkah</span>
            <input type="checkbox" className="sidebar-hide-collapsed" checked={panduan} onChange={(e) => setPanduan(e.target.checked)} />
          </label>
        )}
        {pengguna && !tl && (
          <label className="sidebar-item cursor-pointer" title="Tampilkan menu peran lain (lihat saja)">
            <Eye {...ikon} />
            <span className="sidebar-label flex-1">Intip pekerjaan peran lain</span>
            <input type="checkbox" className="sidebar-hide-collapsed" checked={intip} onChange={(e) => setIntip(e.target.checked)} />
          </label>
        )}
        {pengguna && (
          <div className="sidebar-hide-collapsed px-2.5 leading-tight">
            <p className="text-sm truncate">{pengguna.nama}</p>
            <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{labelPeran({ teamLeader: tl, jabatan, utama: pengguna.jabatan_utama })}</p>
          </div>
        )}
        <PilihTema />
        <button type="button" className="sidebar-item" title={lawan === 'dark' ? 'Mode gelap' : 'Mode terang'}
          onClick={() => { pasangTema(lawan); setTema(lawan) }}>
          {lawan === 'dark' ? <Moon {...ikon} /> : <Sun {...ikon} />}
          <span className="sidebar-label">{lawan === 'dark' ? 'Mode gelap' : 'Mode terang'}</span>
        </button>
        <Item ke="/ganti-sandi" label="Ganti kata sandi" Ikon={KeyRound} onPilih={onTutup} />
        <button type="button" className="sidebar-item" title="Keluar" onClick={() => void keluar()}>
          <LogOut {...ikon} /><span className="sidebar-label">Keluar</span>
        </button>
      </div>
    </aside>
  )
}
