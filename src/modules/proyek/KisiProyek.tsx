// Kartu proyek di halaman depan: seret untuk mengatur urutan, klik kanan (atau tekan lama di HP) untuk mengatur proyeknya.
import { useState, type DragEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { aksiAda, type Aksi } from '../../layout/MenuAksi'
import { menuDock } from '../../layout/nav-core'
import { ringkasHasil, satuPerSatu } from '../../layout/pilih-baris-core'
import { usePilihBaris } from '../../layout/PilihBaris'
import { tanya } from '../../layout/Tanya'
import { useToast } from '../../layout/Toast'
import type { Jabatan, Proyek } from '../../lib/db-types'
import { KartuRingkasanProyek } from '../dashboard/RingkasanProyek'
import { bisa, hanyaPengawas } from '../tim/akses-core'
import { arsipkanProyek } from './api'
import { geserUrutan, keUjung } from './urutan-core'
import type { useUrutanProyek } from './useUrutanProyek'

export function KisiProyek({ proyek, urutSemua, urutan, penugasan, persiapan, ringkas, onRingkas }: {
  /** Yang sedang tampil, sudah urut dan tersaring. */
  proyek: Proyek[]
  /** Id semua proyek menurut urutan sekarang, termasuk yang tersaring keluar. */
  urutSemua: string[]
  urutan: ReturnType<typeof useUrutanProyek>
  penugasan: Map<string, Jabatan[]>
  persiapan: (id: string) => string[]
  /** Kartu hanya menampilkan nama, realisasi, dan jumlah catatan. */
  ringkas: boolean
  onRingkas: (v: boolean) => void
}) {
  const { pengguna } = useSesi()
  const tl = !!pengguna?.team_leader
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { tampilkan } = useToast()
  const [seret, setSeret] = useState<{ id: string; ids: string[] } | null>(null)
  const [atas, setAtas] = useState<string | null>(null)
  const per = new Map(proyek.map((p) => [p.id, p]))
  const nama = (id: string) => per.get(id)?.nama_sekolah ?? ''
  const letak = (id: string) => proyek.findIndex((p) => p.id === id)
  const sebut = (ids: string[]) => (ids.length === 1 ? nama(ids[0]) : `${ids.length} proyek`)
  const simpan = (baru: string[], ids: string[]) => { if (baru.join() !== urutSemua.join()) urutan.simpan(baru, `${sebut(ids)} dipindah`) }

  const arsipkan = async (ids: string[], selesai?: () => void) => {
    if (!await tanya(`Arsipkan ${sebut(ids)}? Proyek hilang dari daftar dan hitungan portofolio. Semua isinya tetap tersimpan dan bisa dikembalikan kapan saja.`)) return
    const h = await satuPerSatu(ids, (id) => arsipkanProyek(id, true))
    await qc.invalidateQueries({ queryKey: ['proyek'] })
    if (h.berhasil.length) selesai?.()
    tampilkan({ teks: ringkasHasil(h, 'proyek', 'diarsipkan'), durasi: 6000 })
  }
  const aksiUrutan = (ids: string[]): Aksi => {
    const i = ids.length === 1 ? letak(ids[0]) : -1
    const langkah = (n: 1 | -1) => simpan(geserUrutan(urutSemua, ids, proyek[i + n].id, n > 0), ids)
    return {
      label: 'Urutan', pisah: true, mati: !urutan.siap && 'Urutan belum bisa dimuat', anak: aksiAda(
        { label: 'Paling depan', jalankan: () => simpan(keUjung(urutSemua, ids, 'depan'), ids) },
        i > 0 && { label: 'Maju satu', jalankan: () => langkah(-1) },
        i >= 0 && i < proyek.length - 1 && { label: 'Mundur satu', jalankan: () => langkah(1) },
        { label: 'Paling belakang', jalankan: () => simpan(keUjung(urutSemua, ids, 'belakang'), ids) },
        urutan.urut.length > 0 && { label: 'Kembali ke urutan abjad', pisah: true, jalankan: () => urutan.simpan([], 'Proyek diurutkan menurut abjad') },
      ),
    }
  }
  const t = usePilihBaris({
    urut: proyek.map((p) => p.id), sebutan: 'proyek', satuan: 'proyek', label: nama,
    aksi: (id) => {
      const hak = { teamLeader: tl, jabatan: penugasan.get(id) ?? [] }
      return aksiAda(
        { label: 'Buka', jalankan: () => navigate(`/proyek/${id}`) },
        { label: 'Buka di tab baru', jalankan: () => window.open(`/proyek/${id}`, '_blank', 'noopener') },
        { label: 'Langsung ke', anak: menuDock(id, hak).filter((m) => m.tab !== 'dashboard').map((m) => ({ label: m.label, jalankan: () => navigate(m.ke) })) },
        { label: bisa(hak, 'ubah_proyek') ? 'Ubah data sekolah' : 'Lihat data sekolah', pisah: true, jalankan: () => navigate(`/proyek/${id}/info`) },
        tl && { label: 'Atur tim', jalankan: () => navigate('/anggota') },
        aksiUrutan([id]),
        tl && { label: 'Arsipkan', pisah: true, jalankan: () => void arsipkan([id]) },
      )
    },
    aksiBanyak: (ids, kosongkan) => aksiAda(aksiUrutan(ids), tl && { label: 'Arsipkan', jalankan: () => void arsipkan(ids, kosongkan) }),
    salin: {
      kepala: ['Nama sekolah', 'NPSN', 'Jenjang', 'Kabupaten', 'Nilai kontrak'],
      baris: (id) => { const p = per.get(id)!; return [p.nama_sekolah, p.npsn, p.jenjang, p.kabupaten, p.nilai_bantuan] },
    },
  })

  const lepas = () => { setSeret(null); setAtas(null) }
  const kartu = (p: Proyek) => {
    const tujuan = !!seret && !seret.ids.includes(p.id)
    const sesudah = !!seret && letak(seret.id) < letak(p.id)
    const garis = tujuan && atas === p.id ? (sesudah ? ' is-sesudah' : ' is-sebelum') : ''
    return (
      <div key={p.id} {...t.baris(p.id, `kartu-proyek${seret?.ids.includes(p.id) ? ' is-seret' : ''}${garis}`)}
        draggable={urutan.siap && proyek.length > 1}
        onDragStart={(e: DragEvent) => {
          e.dataTransfer.setData('text/plain', p.nama_sekolah)
          e.dataTransfer.effectAllowed = 'move'
          const ids = t.terpilih.includes(p.id) ? t.terpilih : [p.id]
          // Chrome membatalkan seretan bila elemennya berubah saat dragstart
          setTimeout(() => setSeret({ id: p.id, ids }))
        }}
        onDragEnd={lepas}
        onDragOver={(e: DragEvent) => { if (!tujuan) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (atas !== p.id) setAtas(p.id) }}
        onDragLeave={(e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAtas((x) => (x === p.id ? null : x)) }}
        onDrop={(e: DragEvent) => { if (!tujuan) return; e.preventDefault(); simpan(geserUrutan(urutSemua, seret.ids, p.id, sesudah), seret.ids); lepas() }}>
        <KartuRingkasanProyek proyek={p} tanda={persiapan(p.id)} centang={t.centangan(p.id)} ringkas={ringkas} uang={tl || !hanyaPengawas(penugasan.get(p.id))} />
      </div>
    )
  }
  return (
    <>
      {proyek.length > 0 && <div className="flex flex-wrap items-center gap-2">
        <p className="form-ket mr-auto"><span className="ket-tetikus">Seret kartu untuk mengatur urutan, klik kanan untuk pilihan lain.</span><span className="ket-sentuh">Tekan lama kartu untuk mengatur atau memindahkannya.</span></p>
        <div className="flex items-center gap-2">
          <button type="button" role="switch" aria-checked={ringkas} aria-labelledby="dp-ringkas" className={`saklar${ringkas ? ' is-on' : ''}`} onClick={() => onRingkas(!ringkas)}><span /></button>
          <span id="dp-ringkas" className="text-sm">Kartu ringkas</span>
        </div>
        {t.tombol(true)}
      </div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{proyek.map(kartu)}</div>
      {t.lapisan}
    </>
  )
}
