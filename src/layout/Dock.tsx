// Dock bawah hitam matte ala RumpakaSupervisor, hanya di dalam proyek. Isinya mengikuti peran (lihat nav-core.menuDock);
// tombol + hanya untuk pengawas dan membuka tiga aksi cepat; titik tiga untuk mengatur urutan menu.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, BookOpen, Calculator, CalendarRange, ChevronDown, ChevronUp, ClipboardCheck, ClipboardPen, EllipsisVertical, Images, Layers, LayoutDashboard, LineChart, ListChecks, Plus, Printer, ShoppingCart, Truck, Wallet } from 'lucide-react'
import { useSesi } from '../auth/useSesi'
import { useJabatan } from '../modules/tim/useJabatan'
import { useIntip } from './intip'
import { aksiCepat, geserDock, indeksAktif, menuDock, tabAktif, urutkanDock, type TabDock } from './nav-core'
import { useLayarHp } from './useLayarHp'
import { useUrutanDock } from './urutan-dock'
import { useProyek } from '../modules/proyek/api'
import { jumlahMinggu, mingguKe } from '../modules/pengawasan/progres-core'
import { hariIniIso } from '../modules/pengawasan/ringkas'

const IKON: Record<TabDock, typeof Plus> = {
  dashboard: LayoutDashboard, rab: ListChecks, backup: Calculator, kerusakan: ClipboardCheck, analisa: BookOpen, kurva: LineChart, laporan: ClipboardPen, harian: ClipboardPen, mingguan: CalendarRange, galeri: Images, kontrak: Layers,
  keuangan: Wallet, pbj: ShoppingCart, logistik: Truck, cetak: Printer,
}
/** Foto dari kamera yang dibawa ke halaman galeri lewat state navigasi. */
export interface StateFoto { foto: File[] }
const KUNCI_KECIL = 'rs-dock-kecil'

export function Dock({ proyekId }: { proyekId: string }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const [buka, setBuka] = useState<TabDock | 'cepat' | 'urutan' | null>(null)
  const proyek = useProyek(proyekId).data?.proyek
  const [kecil, setKecil] = useState(() => localStorage.getItem(KUNCI_KECIL) === '1')
  const ref = useRef<HTMLElement>(null)
  const aktif = tabAktif(pathname + search)
  const [intip] = useIntip()
  const peran = { teamLeader: !!pengguna?.team_leader, jabatan }
  const [urutan, setUrutan] = useUrutanDock()
  const semuaMenu = urutkanDock(menuDock(proyekId, { ...peran, intip }), urutan)
  const hp = useLayarHp()
  const menu = semuaMenu.filter((t) => !(hp && t.lipatHp))
  const terlipat = semuaMenu.filter((t) => hp && t.lipatHp)
  const terlipatAktif = terlipat.some((t) => t.tab === aktif)
  const labelLain = terlipat.length ? 'Menu lainnya' : 'Atur urutan menu'
  const hariIni = hariIniIso()
  const mingguSekarang = proyek?.tanggal_mulai && hariIni >= proyek.tanggal_mulai
    ? Math.min(jumlahMinggu(proyek.durasi_hari ?? 120), Math.max(1, mingguKe(proyek.tanggal_mulai, hariIni))) : null
  const cepat = aksiCepat(peran, proyekId, mingguSekarang)
  // + di tengah (setelah ⌈n/2⌉ tab): pengawas = Dashboard · RAB · Harian · Mingguan · + · Galeri · Kontrak · Cetak
  const posisiFab = Math.ceil(menu.length / 2)
  const iAktif = indeksAktif(menu, aktif)

  const pemicu = useRef(new Map<TabDock | 'cepat' | 'urutan', HTMLButtonElement>())
  useEffect(() => setBuka(null), [pathname, search])
  useEffect(() => {
    if (!buka) return
    const luar = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setBuka(null) }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      pemicu.current.get(buka)?.focus()
      setBuka(null)
    }
    document.addEventListener('pointerdown', luar)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc) }
  }, [buka])

  const setUkuran = (k: boolean) => { setKecil(k); localStorage.setItem(KUNCI_KECIL, k ? '1' : '0') }
  if (kecil) {
    return (
      <button type="button" className="dock-pill no-print" onClick={() => setUkuran(false)} aria-label="Tampilkan menu proyek">
        <ChevronUp aria-hidden="true" strokeWidth={1.75} /> Menu
      </button>
    )
  }

  // Submenu memakai pola buka-tutup (disclosure): panel tepat setelah tombolnya, jadi Tab langsung masuk ke isinya.
  const tab = (t: (typeof menu)[number], i: number) => {
    const Ikon = IKON[t.tab]
    const aktifIni = i === iAktif
    const kelas = `dock-tab${aktifIni ? ' is-active' : ''}`
    const isi = <><Ikon aria-hidden="true" /><span className={t.pendek && 'dock-label-panjang'}>{t.label}</span>{t.pendek && <span className="dock-label-pendek" aria-hidden="true">{t.pendek}</span>}</>
    const idPanel = `dock-sub-${t.tab}`
    return [
      i === posisiFab && cepat && (
        <span key="cepat" className="contents">
          <button type="button" className="dock-fab" aria-label="Aksi cepat" title="Aksi cepat" aria-expanded={buka === 'cepat'} aria-controls="dock-sub-cepat"
            ref={(el) => { if (el) pemicu.current.set('cepat', el); else pemicu.current.delete('cepat') }}
            onClick={() => setBuka(buka === 'cepat' ? null : 'cepat')}><Plus aria-hidden="true" /></button>
          {buka === 'cepat' && (
            <div id="dock-sub-cepat" role="group" className="dock-sub" aria-label="Aksi cepat">
              {cepat.map((a) => a.kamera ? (
                <label key={a.ke} className="dock-sub-item cursor-pointer">
                  <span>{a.label}</span>
                  <input type="file" accept="image/*" multiple capture="environment" className="sr-only"
                    onChange={(e) => {
                      const foto = Array.from(e.target.files ?? [])
                      if (!foto.length) return
                      setBuka(null)
                      navigate(a.ke, { state: { foto } satisfies StateFoto })
                    }} />
                </label>
              ) : <Link key={a.ke} to={a.ke} className="dock-sub-item"><span>{a.label}</span></Link>)}
            </div>
          )}
        </span>
      ),
      <span key={t.tab} className="contents">
        {t.sub ? (
          <>
            <button type="button" className={kelas} aria-label={t.label} aria-expanded={buka === t.tab} aria-controls={idPanel}
              ref={(el) => { if (el) pemicu.current.set(t.tab, el); else pemicu.current.delete(t.tab) }}
              onClick={() => setBuka(buka === t.tab ? null : t.tab)}>{isi}</button>
            {buka === t.tab && (
              <div id={idPanel} className="dock-sub" aria-label={t.label}>
                {t.sub.map((s) => {
                  // Harian dan Mingguan berbagi path /harian: bedakan lewat tab miliknya
                  const disini = s.ke.split('?')[0] === pathname && tabAktif(s.ke) === aktif
                  return (
                    <Link key={s.ke} to={s.ke} className={`dock-sub-item${disini ? ' is-active' : ''}`} aria-current={disini ? 'page' : undefined}>
                      <span>{s.label}</span>{(s.lihatSaja || s.ket) && <span className="ket">{s.lihatSaja ? 'lihat saja' : s.ket}</span>}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        ) : (
          <Link to={t.ke} className={kelas} aria-label={t.label} aria-current={aktifIni ? 'page' : undefined} title={t.lihatSaja ? `${t.label} (lihat saja)` : undefined}>{isi}</Link>
        )}
      </span>,
    ]
  }

  return (
    <nav ref={ref} className={`dock no-print${terlipat.length ? ' is-lega' : ''}`} aria-label="Menu proyek">
      <div className="dock-baris">
        {menu.flatMap(tab)}
        <span className="dock-pisah" aria-hidden="true" />
        <button type="button" className={`dock-kecil${terlipatAktif ? ' is-active' : ''}`} aria-label={labelLain} title={labelLain} aria-expanded={buka === 'urutan'} aria-controls="dock-sub-urutan"
          ref={(el) => { if (el) pemicu.current.set('urutan', el); else pemicu.current.delete('urutan') }}
          onClick={() => setBuka(buka === 'urutan' ? null : 'urutan')}><EllipsisVertical aria-hidden="true" /></button>
        {buka === 'urutan' && (
          <div id="dock-sub-urutan" role="group" className="dock-sub dock-urutan" aria-label={labelLain}>
            {terlipat.map((t) => <Link key={t.tab} to={t.ke} className={`dock-sub-item${t.tab === aktif ? ' is-active' : ''}`} aria-current={t.tab === aktif ? 'page' : undefined}><span>{t.label}</span></Link>)}
            <p className="dock-urutan-judul">Urutan menu</p>
            {menu.map((t, i) => (
              <div key={t.tab} className="dock-urutan-baris">
                <span>{t.label}</span>
                <button type="button" className="dock-kecil" aria-label={`Majukan ${t.label}`} disabled={i === 0} onClick={() => setUrutan(geserDock(semuaMenu, t.tab, -1, urutan))}><ArrowUp aria-hidden="true" /></button>
                <button type="button" className="dock-kecil" aria-label={`Mundurkan ${t.label}`} disabled={i === menu.length - 1} onClick={() => setUrutan(geserDock(semuaMenu, t.tab, 1, urutan))}><ArrowDown aria-hidden="true" /></button>
              </div>
            ))}
            <button type="button" className="dock-sub-item" disabled={!urutan.length} onClick={() => setUrutan([])}>Kembalikan urutan awal</button>
          </div>
        )}
        <button type="button" className="dock-kecil" aria-label="Perkecil menu proyek" title="Perkecil menu" onClick={() => setUkuran(true)}><ChevronDown aria-hidden="true" /></button>
      </div>
    </nav>
  )
}
