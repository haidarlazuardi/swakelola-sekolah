// Klik kanan dan pilih banyak untuk tabel atau daftar apa pun. Satu tabel memakai satu `usePilihBaris` (atau komponen
// `PilihBaris` bila datanya baru ada setelah halaman selesai memuat), lalu tiap barisnya memasang `t.baris(id)` dan `t.kotak(id)`.
// Laptop: Ctrl + klik, Shift + klik, atau tombol "Pilih banyak". HP: tekan lama satu baris, lalu ketuk baris lain.
import { arahkan, lengkapDulu } from './arahkan'
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { MenuAksi, type Aksi } from './MenuAksi'
import type { Titik } from './Popover'
import { balik, pilihRentang, teksTempel, type SelSalin } from './pilih-baris-core'
import { useToast } from './Toast'

const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 14 } as const
const LAMA_TEKAN = 500
const GESER_BATAL = 10
const ACARA_PILIH = 'rs-pilih-baris'
/** Isian teks: klik kanan di sini tetap milik browser (salin, tempel). */
const ISIAN = 'input:not([type="checkbox"]), textarea, select, [contenteditable="true"]'
const KENDALI = `a, button, label, summary, ${ISIAN}`

export interface OpsiPilih {
  /** Id semua baris yang sedang tampil, urut dari atas. */
  urut: string[]
  /** Sebutan satu baris: "item", "transaksi". */
  sebutan: string
  /** Kata di menu klik kanan, "Pilih … ini"; bawaannya "baris". */
  satuan?: string
  label: (id: string) => string
  /** Aksi klik kanan satu baris. `kosongkan` membuang pilihan, perlu bila id baris berupa urutan. */
  aksi: (id: string, kosongkan: () => void) => Aksi[]
  /** Aksi untuk semua baris yang dicentang. */
  aksiBanyak?: (ids: string[], kosongkan: () => void) => Aksi[]
  /** Isi yang disalin untuk ditempel ke Excel. */
  salin: { kepala: string[]; baris: (id: string) => SelSalin[] }
  /** Menu satu baris buatan sendiri, menggantikan `aksi`. */
  onMenu?: (id: string, titik: Titik) => void
}

export function usePilihBaris(o: OpsiPilih) {
  const toast = useToast()
  const idTombol = useId()
  const [aktif, setAktif] = useState(false)
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set())
  const [menu, setMenu] = useState<{ id: string | null; jangkar: HTMLElement; titik: Titik } | null>(null)
  const [menuBilah, setMenuBilah] = useState<{ jangkar: HTMLElement; aksi: Aksi } | null>(null)
  const dari = useRef<string | null>(null)
  const sentuh = useRef(false)
  const tekan = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; seret: HTMLElement | null } | null>(null)
  const abaikanKlik = useRef(false)
  const asalFokus = useRef<HTMLElement | null>(null)
  // Yang tersaring keluar dari tampilan tidak pernah ikut diproses
  const terpilih = useMemo(() => o.urut.filter((id) => pilih.has(id)), [o.urut, pilih])
  const isi = useMemo(() => new Set(terpilih), [terpilih])

  const kosongkan = () => { setPilih(new Set()); dari.current = null }
  const matikan = () => { setAktif(false); kosongkan() }
  const centang = (id: string, rentang = false) => {
    setAktif(true)
    setPilih(rentang ? pilihRentang(o.urut, isi, dari.current, id) : balik(isi, id))
    dari.current = id
  }
  const mulai = (id: string) => { setAktif(true); setPilih(new Set(isi).add(id)); dari.current = id }
  const semua = o.urut.length > 0 && terpilih.length === o.urut.length

  useEffect(() => {
    if (!aktif) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"], [role="menu"]')) return
      setAktif(false); setPilih(new Set()); dari.current = null
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aktif])
  // Bilah aksi hanya satu di layar: mulai memilih di satu tabel membatalkan pilihan di tabel lain
  const memilih = terpilih.length > 0
  useEffect(() => {
    if (!memilih) return
    document.dispatchEvent(new CustomEvent(ACARA_PILIH, { detail: idTombol }))
    const lain = (e: Event) => { if ((e as CustomEvent<string>).detail !== idTombol) { setAktif(false); setPilih(new Set()); dari.current = null } }
    document.addEventListener(ACARA_PILIH, lain)
    return () => document.removeEventListener(ACARA_PILIH, lain)
  }, [memilih, idTombol])
  const lepas = () => {
    if (!tekan.current) return
    clearTimeout(tekan.current.timer)
    if (tekan.current.seret) tekan.current.seret.draggable = true
    tekan.current = null
  }
  useEffect(() => lepas, [])

  async function salin(ids: string[]) {
    try {
      await navigator.clipboard.writeText(teksTempel([o.salin.kepala, ...ids.map(o.salin.baris)]))
      toast.tampilkan({ teks: `${ids.length} baris disalin, tinggal tempel ke Excel`, durasi: 4000 })
    } catch {
      toast.tampilkan({ teks: 'Browser tidak mengizinkan menyalin', durasi: 4000 })
    }
  }
  const aksiUmum = (id: string): Aksi[] => [
    ...(isi.has(id) ? [] : [{ label: `Pilih ${o.satuan ?? 'baris'} ini`, pisah: true, jalankan: () => mulai(id) }]),
    { label: `Salin ${o.satuan ?? 'baris'}`, pisah: isi.has(id), jalankan: () => void salin([id]) },
  ]
  const aksiTerpilih = (ids: string[]): Aksi[] => [{ label: 'Salin', jalankan: () => void salin(ids) }, ...(o.aksiBanyak?.(ids, kosongkan) ?? [])]

  const bukaMenu = (id: string, e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest(ISIAN)) return
    e.preventDefault()
    e.stopPropagation()
    // Tekan lama di Android juga mengirim contextmenu: artinya mulai memilih
    if (sentuh.current) { mulai(id); abaikanKlik.current = true; return }
    const kotak = e.currentTarget.getBoundingClientRect()
    // Tombol menu di keyboard tidak membawa posisi kursor
    const titik = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: kotak.left + 24, y: kotak.top + kotak.height / 2 }
    asalFokus.current = document.activeElement as HTMLElement | null
    if (isi.has(id) && terpilih.length > 1) setMenu({ id: null, jangkar: e.currentTarget, titik })
    else if (o.onMenu) o.onMenu(id, titik)
    else setMenu({ id, jangkar: e.currentTarget, titik })
  }

  /** Dipasang di `<tr>` atau `<li>`. `kelas` = kelas lain milik baris itu. */
  const baris = (id: string, kelas = '') => ({
    className: `bisa-pilih ${kelas}${isi.has(id) ? ' is-pilih' : ''}${menu?.id === id ? ' is-menu' : ''}`.trim(),
    onContextMenu: (e: MouseEvent<HTMLElement>) => bukaMenu(id, e),
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      sentuh.current = e.pointerType === 'touch'
      abaikanKlik.current = false
      lepas()
      if (!sentuh.current || (e.target as HTMLElement).closest(ISIAN)) return
      // Baris yang bisa digeser akan mulai terseret saat ditekan lama di HP
      const seret = e.currentTarget.draggable ? e.currentTarget : null
      if (seret) seret.draggable = false
      tekan.current = { x: e.clientX, y: e.clientY, seret, timer: setTimeout(() => { abaikanKlik.current = true; mulai(id) }, LAMA_TEKAN) }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { const t = tekan.current; if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > GESER_BATAL) lepas() },
    onPointerUp: lepas,
    onPointerCancel: lepas,
    // Shift + klik memilih baris, bukan menyorot teks
    onMouseDownCapture: (e: MouseEvent<HTMLElement>) => { if (e.shiftKey && !(e.target as HTMLElement).closest(ISIAN)) e.preventDefault() },
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      const t = e.target as HTMLElement
      const tahan = () => { e.preventDefault(); e.stopPropagation() }
      if (abaikanKlik.current) { abaikanKlik.current = false; tahan(); return }
      if (t.closest('[data-kotak-pilih]') || !e.currentTarget.contains(t)) return
      if (e.ctrlKey || e.metaKey) { if (!t.closest('select')) { tahan(); centang(id) } return }
      if (t.closest(ISIAN)) return
      if (e.shiftKey) { tahan(); centang(id, true); return }
      if (aktif && (sentuh.current || !t.closest(KENDALI))) { tahan(); centang(id) }
    },
  })
  const kotakIsi = (id: string) => (
    <label className="kotak-pilih" data-kotak-pilih>
      <input type="checkbox" aria-label={`Pilih ${o.label(id)}`} checked={isi.has(id)} onChange={(e) => centang(id, (e.nativeEvent as globalThis.MouseEvent).shiftKey)} />
    </label>
  )
  const kotakSemua = (
    <label className="kotak-pilih">
      <input type="checkbox" aria-label={`Pilih semua ${o.sebutan}`} checked={semua} ref={(e) => { if (e) e.indeterminate = terpilih.length > 0 && !semua }}
        onChange={() => { setPilih(semua ? new Set() : new Set(o.urut)); dari.current = null }} />
    </label>
  )

  return {
    aktif, terpilih, baris, kosongkan, matikan, aksiUmum,
    /** 1 bila kolom centang sedang tampil, untuk menambah colSpan. */
    kolom: aktif ? 1 : 0,
    kepala: aktif && <th scope="col" className="kolom-pilih">{kotakSemua}</th>,
    kotak: (id: string) => aktif && <td className="kolom-pilih">{kotakIsi(id)}</td>,
    /** Sel kosong untuk baris yang tidak bisa dipilih. */
    kotakKosong: aktif && <td className="kolom-pilih" />,
    /** Kotak centang tanpa sel, untuk daftar yang bukan tabel. */
    centangan: (id: string) => aktif && kotakIsi(id),
    /** Tombol nyala/mati; `denganSemua` untuk daftar yang tidak punya kepala tabel. */
    tombol: (denganSemua = false): ReactNode => (
      <span className="inline-flex items-center gap-2">
        {denganSemua && aktif && <span className="inline-flex items-center gap-1 text-sm">{kotakSemua} Semua</span>}
        <button type="button" role="switch" aria-checked={aktif} aria-labelledby={idTombol} className={`saklar${aktif ? ' is-on' : ''}`} title="Atau Ctrl + klik di barisnya. Di HP, tekan lama." onClick={(e) => { if (aktif) matikan(); else if (lengkapDulu([!o.urut.length, `Belum ada ${o.sebutan} yang bisa dipilih`, e.currentTarget])) setAktif(true) }}><span /></button>
        <span id={idTombol} className="text-sm">Pilih banyak</span>
      </span>
    ),
    /** Bilah aksi dan menu klik kanan; cukup dipasang sekali. */
    lapisan: (
      <>
        {terpilih.length > 0 && createPortal(
          <div className="bilah-pilih no-print" role="toolbar" aria-label={`Aksi ${o.sebutan} terpilih`}>
            <strong className="num whitespace-nowrap" role="status">{terpilih.length} dipilih</strong>
            {aksiTerpilih(terpilih).map((a) => (
              <button key={a.label} type="button" className={`btn btn-sm${a.bahaya ? ' btn-danger' : ''}`} title={a.mati || undefined} aria-haspopup={a.anak ? 'menu' : undefined}
                onClick={(e) => { if (a.mati) arahkan(a.mati, e.currentTarget); else if (a.anak) setMenuBilah({ jangkar: e.currentTarget, aksi: a }); else a.jalankan?.() }}>{a.label}</button>
            ))}
            <button type="button" className="btn btn-sm btn-icon btn-ghost" aria-label="Batal memilih" title="Batal (Esc)" onClick={matikan}><X {...IKON} /></button>
          </div>, document.body)}
        {menuBilah && terpilih.length > 0 && <MenuAksi jangkar={menuBilah.jangkar} label={menuBilah.aksi.label} aksi={menuBilah.aksi.anak!} onTutup={() => setMenuBilah(null)} />}
        {menu && (menu.id === null ? terpilih.length > 0 : o.urut.includes(menu.id)) && (
          <MenuAksi jangkar={menu.jangkar} titik={menu.titik} label={menu.id === null ? `Menu ${terpilih.length} ${o.sebutan}` : `Menu ${o.label(menu.id)}`}
            judul={menu.id === null ? `${terpilih.length} ${o.sebutan} dipilih` : undefined}
            aksi={menu.id === null ? aksiTerpilih(terpilih) : [...o.aksi(menu.id, kosongkan), ...aksiUmum(menu.id)]}
            onTutup={() => { setMenu(null); if (asalFokus.current?.isConnected) asalFokus.current.focus() }} />
        )}
      </>
    ),
  }
}
export type TabelPilih = ReturnType<typeof usePilihBaris>

export function PilihBaris({ children, ...o }: OpsiPilih & { children: (t: TabelPilih) => ReactNode }) {
  const t = usePilihBaris(o)
  return <>{children(t)}{t.lapisan}</>
}
