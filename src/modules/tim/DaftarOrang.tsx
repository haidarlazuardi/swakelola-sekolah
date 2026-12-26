// Daftar anggota di papan tim. Kartunya diseret ke kotak tugas, atau diketuk lalu ketuk kotak tugasnya.
// Menyeret kartu ke kelompok lain mengganti peran atau menonaktifkan (selalu ditanya dulu).
import { useState, type DragEvent } from 'react'
import { GripVertical, MoreHorizontal } from 'lucide-react'
import { aksiAda, MenuAksi } from '../../layout/MenuAksi'
import { JABATAN, type Jabatan, type Pengguna } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { namaMasuk } from '../../../supabase/functions/tambah-anggota/validasi'
import { LABEL_JABATAN } from './akses-core'
import { Avatar } from './Avatar'
import type { Pegangan } from './petugas-core'

export type Kelompok = Jabatan | 'tanpa' | 'tl' | 'nonaktif'
const URUTAN: Kelompok[] = [...JABATAN, 'tanpa', 'tl', 'nonaktif']
const JUDUL: Record<Kelompok, string> = { ...LABEL_JABATAN, tanpa: 'Belum ada peran', tl: 'Team Leader', nonaktif: 'Nonaktif' }
const KET: Record<Kelompok, string> = { perencana: 'Seret orang ke sini untuk menjadikan Perencana.', pengawas: 'Seret orang ke sini untuk menjadikan Pengawas.', admin: 'Seret orang ke sini untuk menjadikan Admin.', tanpa: '', tl: 'Seret ke sini untuk menjadikan Team Leader.', nonaktif: 'Seret ke sini untuk menonaktifkan.' }

export function DaftarOrang({ orang, saya, peran, beban, aktivitas, pilihan, seret, onPilih, onSeret, onLepas, onPindah, onGanti, onSandi }: {
  orang: Pengguna[]; saya: string; peran: (o: Pengguna) => Jabatan | null; beban: (id: string) => number; aktivitas: Map<string, string | null> | undefined
  pilihan: string | null; seret: Pegangan | null
  onPilih: (id: string | null) => void; onSeret: (p: Pegangan | null) => void
  /** Orang dari kotak tugas ditaruh di sini: tugasnya dicabut. */
  onLepas: () => void
  onPindah: (o: Pengguna, ke: Kelompok) => void
  onGanti: (o: Pengguna) => void; onSandi: (o: Pengguna) => void
}) {
  const [menu, setMenu] = useState<{ o: Pengguna; jangkar: HTMLElement; titik?: { x: number; y: number } } | null>(null)
  const [atas, setAtas] = useState<Kelompok | null>(null)
  const kelompok = (o: Pengguna): Kelompok => (!o.aktif ? 'nonaktif' : o.team_leader ? 'tl' : peran(o) ?? 'tanpa')
  const diseret = seret && !seret.asal ? orang.find((o) => o.id === seret.id) : undefined
  const melepas = !!seret?.asal
  const terima = (k: Kelompok) => !!diseret && diseret.id !== saya && k !== 'tanpa' && kelompok(diseret) !== k
    // Dari nonaktif hanya bisa diaktifkan (kembali ke peran semula); perannya diatur setelah itu
    && (diseret.aktif || k === (diseret.team_leader ? 'tl' : peran(diseret)))
  const lepas = (k: Kelompok) => ({
    onDragOver: (e: DragEvent) => { if (!terima(k)) return; e.preventDefault(); if (atas !== k) setAtas(k) },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAtas(null) },
    onDrop: (e: DragEvent) => { if (!terima(k)) return; e.preventDefault(); setAtas(null); onSeret(null); onPindah(diseret!, k) },
  })
  const kartu = (o: Pengguna) => {
    const bisa = o.aktif && !o.team_leader
    const n = beban(o.id)
    const kapan = aktivitas && (aktivitas.get(o.id) ? `Terakhir mengisi ${formatTanggal(aktivitas.get(o.id)!)}` : 'Belum pernah mengisi data')
    const isi = <>
      <Avatar id={o.id} nama={o.nama} />
      <span className="min-w-0 grow">
        <span className="block font-medium" style={{ overflowWrap: 'anywhere' }}>{o.nama}{o.id === saya && ' (Anda)'}</span>
        <span className="block form-ket">{!o.aktif ? 'Tidak bisa masuk' : o.team_leader ? 'Semua sekolah' : `${n} sekolah`}</span>
      </span>
    </>
    return (
      <li key={o.id} className={`kartu-orang${pilihan === o.id ? ' is-active' : ''}${seret?.id === o.id && !seret.asal ? ' is-seret' : ''}`} draggable={o.id !== saya} title={[namaMasuk(o.email), kapan].filter(Boolean).join(' · ')}
        onDragStart={(e) => { e.dataTransfer.setData('text/plain', o.nama); e.dataTransfer.effectAllowed = 'copyMove'; onPilih(null); setTimeout(() => onSeret({ id: o.id })) }}
        onDragEnd={() => { onSeret(null); setAtas(null) }}
        onContextMenu={o.id === saya ? undefined : (e) => { e.preventDefault(); setMenu({ o, jangkar: e.currentTarget, titik: { x: e.clientX, y: e.clientY } }) }}>
        {o.id !== saya && <GripVertical className="pegangan" size={14} strokeWidth={1.75} aria-hidden="true" />}
        {bisa
          ? <button type="button" className="kartu-orang-isi" aria-pressed={pilihan === o.id} aria-label={`Pilih ${o.nama}, ${n} sekolah`} onClick={() => onPilih(pilihan === o.id ? null : o.id)}>{isi}</button>
          : <div className="kartu-orang-isi">{isi}</div>}
        {o.id !== saya && <button type="button" className="btn btn-icon btn-sm btn-ghost shrink-0" aria-haspopup="menu" aria-label={`Menu ${o.nama}`} onClick={(e) => setMenu({ o, jangkar: e.currentTarget })}><MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" /></button>}
      </li>
    )
  }
  const aksi = (o: Pengguna) => aksiAda(
    o.aktif && !o.team_leader && { label: 'Tugaskan ke sekolah', jalankan: () => onPilih(o.id) },
    o.aktif && !o.team_leader && { label: 'Peran utama', anak: JABATAN.filter((j) => j !== o.jabatan_utama).map((j) => ({ label: LABEL_JABATAN[j], jalankan: () => onPindah(o, j) })) },
    !o.team_leader && beban(o.id) > 0 && { label: 'Ganti dengan orang lain', jalankan: () => onGanti(o) },
    !o.team_leader && { label: 'Buat kata sandi baru', jalankan: () => onSandi(o) },
    o.aktif && !o.team_leader && { label: 'Jadikan Team Leader', jalankan: () => onPindah(o, 'tl') },
    o.team_leader && o.aktif && { label: 'Cabut Team Leader', jalankan: () => onPindah(o, 'tanpa') },
    o.aktif ? { label: 'Nonaktifkan', bahaya: true, pisah: true, jalankan: () => onPindah(o, 'nonaktif') } : { label: 'Aktifkan', pisah: true, jalankan: () => onPindah(o, 'tanpa') },
  )
  return (
    <div className={`daftar-orang${melepas ? ' is-lepas' : ''}`}
      onDragOver={melepas ? (e) => e.preventDefault() : undefined} onDrop={melepas ? (e) => { e.preventDefault(); onLepas() } : undefined}>
      {melepas && <p className="zona-lepas" role="presentation">Taruh di sini untuk mencabut tugasnya</p>}
      {URUTAN.map((k) => {
        const xs = orang.filter((o) => kelompok(o) === k)
        if (!xs.length && !terima(k) && !JABATAN.some((j) => j === k)) return null
        return (
          <section key={k} aria-label={JUDUL[k]} className={`kelompok-orang${xs.length ? '' : ' is-kosong'}${terima(k) ? ' is-terima' : ''}${atas === k ? ' is-atas' : ''}`} {...lepas(k)}>
            <h3 className="form-ket font-semibold">{JUDUL[k]} <span className="num">({xs.length})</span></h3>
            {xs.length > 0 ? <ul className="deret-orang">{xs.map(kartu)}</ul> : <p className="form-ket">{KET[k]}</p>}
          </section>
        )
      })}
      {menu && <MenuAksi jangkar={menu.jangkar} titik={menu.titik} label={`Menu ${menu.o.nama}`} judul={namaMasuk(menu.o.email)} aksi={aksi(menu.o)} onTutup={() => setMenu(null)} />}
    </div>
  )
}
