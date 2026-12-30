// Deretan tab bangunan di halaman RAB, seperti lembar di Excel: satu tab satu bangunan. Klik kanan atau tombol ⋮ di tab
// aktif membuka menunya. Aturan perubahannya ada di lembar-core.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { tanya } from '../../layout/Tanya'
import { EllipsisVertical, Plus } from 'lucide-react'
import { panahTab } from '../../lib/panah-tab'
import { KATEGORI_MENU, type KategoriMenu } from '../../lib/db-types'
import { Dialog } from '../../layout/Dialog'
import { MenuAksi } from '../../layout/MenuAksi'
import type { Titik } from '../../layout/Popover'
import { useToast } from '../../layout/Toast'
import { daftarBangunan, duplikatBangunan, hapusBaris, isiBangunan, isiBlok, pindahBaris, samakanBangunan, tambahBangunan, ubahBangunan, type BarisRuang, type Lembar, type PersenManajemen, type Ubahan } from './lembar-core'
import { hurufMenu, LABEL_KATEGORI } from './rab-tabel-core'

const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 15 } as const
type Aksi = 'tambah' | 'duplikat' | 'nama' | 'samakan' | 'kiri' | 'kanan' | 'hapus'

const KOSONG = new Set<string>()
const abaikan = () => undefined
/** Id tab "Semua bangunan". */
export const SEMUA = 'semua'

export function TabBangunan({ lembar, aktif, bolehUbah = false, adaSemua = false, kategoriBaru = true, kurang, ketKurang = 'item belum ada harga', dariBackup = KOSONG, persenManajemen, onPilih, onUbah = abaikan, onUrungkan = abaikan, children }: {
  lembar: Lembar
  /** Id bangunan yang dibuka; null bila yang dibuka tab lain (Rekap, RPD). */
  aktif: string | null
  /** false = tab hanya untuk berpindah bangunan. */
  bolehUbah?: boolean
  /** Tampilkan tab "Semua bangunan" di paling kiri (id SEMUA). */
  adaSemua?: boolean
  /** false = database belum mengenal kategori Management dan Sanitasi. */
  kategoriBaru?: boolean
  /** Banyaknya item yang belum lengkap per bangunan, dan keterangannya. */
  kurang: Map<string, number>
  ketKurang?: string
  dariBackup?: Set<string>
  /** Isi awal bangunan Management yang baru dibuat. */
  persenManajemen?: PersenManajemen
  onPilih: (id: string | null) => void
  onUbah?: (u: Ubahan) => void
  onUrungkan?: () => void
  /** Tab gabungan di sebelah kanan (Rekap, RPD). */
  children?: ReactNode
}) {
  const toast = useToast()
  const bangunan = daftarBangunan(lembar)
  const [menu, setMenu] = useState<{ id: string; jangkar: HTMLElement; titik?: Titik } | null>(null)
  const [dialog, setDialog] = useState<{ jenis: 'tambah' } | { jenis: 'nama' | 'samakan'; id: string } | null>(null)
  const tabAktif = useRef<HTMLButtonElement>(null)
  useEffect(() => { tabAktif.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) }, [aktif, bangunan.length])
  const urung = useRef(onUrungkan)
  useEffect(() => { urung.current = onUrungkan })

  const berhasil = (u: Ubahan, buka: string | null, teks: string) => {
    onUbah(u)
    onPilih(buka)
    toast.tampilkan({ teks, aksi: { label: 'Urungkan', jalankan: () => urung.current() }, durasi: 6000 })
  }
  const catatanBackup = (id: string) => (isiBangunan(lembar, id).some((x) => dariBackup.has(x.id)) ? ' Hitungan backup volumenya ikut terhapus.' : '')
  const jalankan = async (a: Aksi, b: BarisRuang) => {
    setMenu(null)
    if (a === 'tambah') return setDialog({ jenis: 'tambah' })
    if (a === 'nama' || a === 'samakan') return setDialog({ jenis: a, id: b.id })
    if (a === 'duplikat') {
      const u = duplikatBangunan(lembar, b.id)
      if (u) berhasil(u, u.fokus, `${b.nama} diduplikat`)
      return
    }
    if (a === 'kiri' || a === 'kanan') {
      const u = pindahBaris(lembar, b.id, a === 'kiri' ? -1 : 1)
      if (u) onUbah(u)
      return
    }
    const n = isiBlok(lembar, b.id)
    if (!await tanya(n ? `Hapus ${b.nama} beserta ${n} item di dalamnya?${catatanBackup(b.id)}` : `Hapus ${b.nama}?`)) return
    const u = hapusBaris(lembar, b.id)
    const i = bangunan.findIndex((x) => x.id === b.id)
    if (u) berhasil(u, aktif === b.id ? (bangunan[i + 1] ?? bangunan[i - 1])?.id ?? null : aktif, `${b.nama} dihapus`)
  }
  const dipilih = dialog && dialog.jenis !== 'tambah' ? bangunan.find((b) => b.id === dialog.id) : undefined
  const iMenu = menu ? bangunan.findIndex((b) => b.id === menu.id) : -1

  return (
    <div className="deret-tab" onKeyDown={panahTab}>
      <div className="tab-bangunan">
        {/* Tombol menu "⋮" duduk di antara tab, padahal tablist hanya boleh berisi tab: kepemilikannya ditulis lewat aria-owns */}
        {bangunan.length > 0 && <div role="tablist" aria-label="Bangunan" aria-owns={[...(adaSemua ? [SEMUA] : []), ...bangunan.map((b) => b.id)].map((id) => `tab-${id}`).join(' ')} />}
        <div className="flex">
          {adaSemua && bangunan.length > 0 && (
            <span role="presentation" className={`tab-berisi${aktif === SEMUA ? ' is-active' : ''}`}>
              <button id={`tab-${SEMUA}`} ref={aktif === SEMUA ? tabAktif : undefined} type="button" role="tab" aria-selected={aktif === SEMUA} className={`tab-garis${aktif === SEMUA ? ' is-active' : ''}`} onClick={() => onPilih(SEMUA)}>Semua bangunan</button>
            </span>
          )}
          {bangunan.map((b, i) => {
            const buka = aktif === b.id
            const n = kurang.get(b.id) ?? 0
            return (
              <span key={b.id} role="presentation" className={`tab-berisi${buka ? ' is-active' : ''}`} onContextMenu={(e) => { if (bolehUbah) { e.preventDefault(); setMenu({ id: b.id, jangkar: e.currentTarget, titik: e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined }) } }}>
                <button id={`tab-${b.id}`} ref={buka ? tabAktif : undefined} type="button" role="tab" aria-selected={buka} className={`tab-garis${buka ? ' is-active' : ''}`} title={LABEL_KATEGORI[b.kategori]} onClick={() => onPilih(b.id)}>
                  <span className="tab-huruf">{hurufMenu(i)}</span> {b.nama}
                  {n > 0 && <span className="tab-titik" title={`${n} ${ketKurang}`}><span className="sr-only">, {n} {ketKurang}</span></span>}
                </button>
                {buka && bolehUbah && (
                  <button type="button" className="tab-menu" aria-label={`Menu ${b.nama}`} aria-haspopup="menu" aria-expanded={menu?.id === b.id} onClick={(e) => setMenu({ id: b.id, jangkar: e.currentTarget })}><EllipsisVertical {...IKON} /></button>
                )}
              </span>
            )
          })}
        </div>
        {bolehUbah && <button type="button" className={bangunan.length ? 'tab-tambah' : 'btn btn-sm btn-primary my-2'} aria-label="Tambah bangunan" title="Tambah bangunan" onClick={() => setDialog({ jenis: 'tambah' })}><Plus {...IKON} />{!bangunan.length && ' Tambah bangunan'}</button>}
      </div>
      {children && <div role="tablist" aria-label="Gabungan" className="tab-gabungan">{children}</div>}

      {menu && iMenu >= 0 && (
        <MenuAksi jangkar={menu.jangkar} titik={menu.titik} label={`Menu ${bangunan[iMenu].nama}`} onTutup={() => setMenu(null)}
          aksi={([
            ['tambah', 'Tambah bangunan', false], ['duplikat', 'Duplikat', false], ['nama', 'Ganti nama atau kategori', false], ['samakan', 'Samakan dengan tab lain', bangunan.length < 2 && 'Belum ada tab lain'],
            ['kiri', 'Geser ke kiri', iMenu === 0 && 'Sudah paling kiri'], ['kanan', 'Geser ke kanan', iMenu === bangunan.length - 1 && 'Sudah paling kanan'], ['hapus', 'Hapus', false],
          ] as [Aksi, string, string | false][]).map(([a, label, mati]) => ({ label, mati, bahaya: a === 'hapus', jalankan: () => jalankan(a, bangunan[iMenu]) }))} />
      )}
      {(dialog?.jenis === 'tambah' || (dialog?.jenis === 'nama' && dipilih)) && (
        <DialogBangunan awal={dipilih} kategoriBaru={kategoriBaru} onTutup={() => setDialog(null)} onSimpan={(nama, kategori) => {
          setDialog(null)
          const u = dipilih ? ubahBangunan(lembar, dipilih.id, nama, kategori) : tambahBangunan(lembar, nama, kategori, persenManajemen)
          if (!u) return
          onUbah(u)
          if (!dipilih) onPilih(u.fokus)
        }} />
      )}
      {dialog?.jenis === 'samakan' && dipilih && (
        <DialogSamakan tujuan={dipilih} pilihan={bangunan.filter((b) => b.id !== dipilih.id)} jumlahItem={(id) => isiBlok(lembar, id)} catatan={catatanBackup(dipilih.id)} onTutup={() => setDialog(null)}
          onSimpan={(sumber) => {
            setDialog(null)
            const u = samakanBangunan(lembar, dipilih.id, sumber.id)
            if (u) berhasil(u, dipilih.id, `Isi ${dipilih.nama} disamakan dengan ${sumber.nama}`)
          }} />
      )}
    </div>
  )
}

function DialogBangunan(p: { awal?: BarisRuang; kategoriBaru: boolean; onSimpan: (nama: string, kategori: KategoriMenu) => void; onTutup: () => void }) {
  const [nama, setNama] = useState(p.awal?.nama ?? '')
  const [kategori, setKategori] = useState<KategoriMenu>(p.awal?.kategori ?? 'rehabilitasi')
  const [galat, setGalat] = useState(false)
  const isian = useRef<HTMLInputElement>(null)
  useEffect(() => { isian.current?.focus(); isian.current?.select() }, [])
  // Kategori lama (Persiapan) tetap tampil di bangunan yang masih memakainya
  const pilihan = p.awal && !KATEGORI_MENU.includes(p.awal.kategori) ? [p.awal.kategori, ...KATEGORI_MENU] : KATEGORI_MENU
  const belumAda = (k: KategoriMenu) => !p.kategoriBaru && (k === 'management' || k === 'sanitasi')
  return (
    <Dialog judul={p.awal ? 'Ganti nama atau kategori' : 'Tambah bangunan'} lebar="max-w-md" onTutup={p.onTutup}>
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); if (nama.trim()) p.onSimpan(nama, kategori); else { setGalat(true); isian.current?.focus() } }}>
        <div>
          <label className="label" htmlFor="bg-nama">Nama bangunan</label>
          <input ref={isian} id="bg-nama" className="input" autoComplete="off" value={nama} placeholder="Mis. Ruang Kelas 1" aria-invalid={galat || undefined} aria-describedby={galat ? 'bg-nama-g' : undefined}
            onChange={(e) => { setNama(e.target.value); setGalat(false) }} />
          {galat && <p id="bg-nama-g" className="field-error">Nama bangunan wajib diisi</p>}
        </div>
        <div>
          <label className="label" htmlFor="bg-kategori">Kategori</label>
          <select id="bg-kategori" className="input" value={kategori} onChange={(e) => setKategori(e.target.value as KategoriMenu)}>
            {pilihan.map((k) => <option key={k} value={k} disabled={belumAda(k)}>{LABEL_KATEGORI[k]}</option>)}
          </select>
          {!p.awal && kategori === 'management' && <p className="form-ket mt-1">Langsung berisi biaya perencanaan, pengawasan, dan pengelolaan sebagai persen dari biaya fisik. Persennya bisa diubah.</p>}
          {!p.awal && kategori === 'perabot' && <p className="form-ket mt-1">Harga tiap mebeler bisa diketik langsung tanpa analisa.</p>}
          {!p.kategoriBaru && <p className="form-ket mt-1">Management dan Sanitasi bisa dipilih setelah database diperbarui.</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={p.onTutup}>Batal</button>
          <button type="submit" className="btn btn-primary">{p.awal ? 'Simpan' : 'Tambah'}</button>
        </div>
      </form>
    </Dialog>
  )
}

function DialogSamakan(p: { tujuan: BarisRuang; pilihan: BarisRuang[]; jumlahItem: (id: string) => number; catatan: string; onSimpan: (sumber: BarisRuang) => void; onTutup: () => void }) {
  const berisi = p.pilihan.filter((b) => p.jumlahItem(b.id) > 0)
  const [id, setId] = useState(berisi[0]?.id ?? '')
  const sumber = berisi.find((b) => b.id === id)
  const n = p.jumlahItem(p.tujuan.id)
  return (
    <Dialog judul={`Samakan ${p.tujuan.nama}`} lebar="max-w-md" onTutup={p.onTutup}>
      {!sumber ? <p className="text-sm">Belum ada bangunan lain yang berisi item.</p> : (
        <>
          <div>
            <label className="label" htmlFor="bg-sumber">Salin isi dari</label>
            <select id="bg-sumber" className="input" value={id} onChange={(e) => setId(e.target.value)}>
              {berisi.map((b) => <option key={b.id} value={b.id}>{b.nama} ({p.jumlahItem(b.id)} item)</option>)}
            </select>
          </div>
          <p className="text-sm">{n ? `${n} item di ${p.tujuan.nama} diganti dengan salinan dari ${sumber.nama}.${p.catatan}` : `${p.tujuan.nama} diisi salinan dari ${sumber.nama}.`} Disalin sekali saja, jadi perubahan sesudahnya tidak ikut.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={p.onTutup}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={() => p.onSimpan(sumber)}>Samakan</button>
          </div>
        </>
      )}
    </Dialog>
  )
}
