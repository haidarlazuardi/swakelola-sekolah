// Panel Atur TTD: susunan tanda tangan satu jenis dokumen. Pratinjau di kertas ikut berubah selama diatur; tersimpan lewat tombol Simpan.
import { lengkapDulu } from '../../layout/arahkan'
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useToast } from '../../layout/Toast'
import { PERAN_PEJABAT, type PeranPejabat } from '../../lib/db-types'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { useProyek } from '../proyek/api'
import { LABEL_PERAN } from '../proyek/proyek-core'
import { hapusTtdDokumen, simpanTtdDokumen } from './api-ttd'
import {
  BATAS_UKURAN, dokumenSekelompok, DOKUMEN_BERTTD, jagaUkuran, lepasBawaan, MAKS_KOLOM, susunanBawaan, UKURAN_BAWAAN,
  type KolomBlok, type KolomTtd, type SumberNama, type SusunanTtd,
} from './atur-core'
import { MasterTtd } from './MasterTtd'

const IKON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
// Perencana & pengawas dipilih lewat grup Tim proyek (isian Pejabat sekolah, kalau kosong akun yang ditugaskan)
const PERAN_SEKOLAH = PERAN_PEJABAT.filter((r) => r !== 'perencana' && r !== 'pengawas')
const nilaiOrang = (k: KolomTtd) => (k.sumber === 'bawaan' ? `bawaan:${k.asal}` : k.sumber === 'peran' ? `peran:${k.peran ?? ''}` : k.sumber === 'daftar' ? `daftar:${k.penanda_tangan_id ?? ''}` : k.sumber)

export interface SasaranTtd {
  dokumen: string
  bawaan: KolomBlok[]
  /** Blok di kertas yang tombolnya ditekan. */
  blok?: Element | null
}

export function PanelTtd({ proyekId, sasaran, awal, draf, setDraf, sumber, boleh, onTutup }: {
  proyekId: string
  sasaran: SasaranTtd
  /** Susunan tersimpan; kosong = masih bawaan. */
  awal: SusunanTtd | undefined
  draf: SusunanTtd | null
  setDraf: (s: SusunanTtd | null) => void
  sumber: SumberNama
  boleh: (dokumen: string) => boolean
  onTutup: () => void
}) {
  const { dokumen, bawaan } = sasaran
  const qc = useQueryClient()
  const toast = useToast()
  const pejabat = useProyek(proyekId).data?.pejabat ?? []
  const kotak = useRef<HTMLDivElement>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const [tanya, setTanya] = useState<'semua' | 'tutup' | null>(null)
  const [master, setMaster] = useState(false)
  usePenjagaKeluar(!!draf, { simpan: () => simpan() })
  useEffect(() => {
    // Blok yang diatur digeser ke atas panel supaya perubahannya kelihatan
    sasaran.blok?.scrollIntoView?.({ block: 'start' })
    const sebelum = document.activeElement as HTMLElement | null
    kotak.current?.focus({ preventScroll: true })
    return () => sebelum?.focus?.({ preventScroll: true })
  }, [sasaran.blok])

  const s = draf ?? awal ?? susunanBawaan(bawaan)
  const kosong = s.kolom.findIndex((k) => !k.judul.trim())
  const lain = dokumenSekelompok(dokumen).filter(boleh)
  const namaPeran = (r: PeranPejabat) => pejabat.find((x) => x.peran === r)?.nama
  const namaBawaan = (k: KolomBlok) => (k.peran ? namaPeran(k.peran) : k.nama) || 'belum diisi'
  const setKolom = (kolom: KolomTtd[]) => setDraf({ ...s, kolom })
  const ubah = (i: number, x: KolomTtd) => setKolom(s.kolom.map((k, j) => (j === i ? x : k)))
  const pindah = (i: number, ke: number) => { const k = [...s.kolom]; [k[i], k[ke]] = [k[ke], k[i]]; setKolom(k) }

  function pilihOrang(i: number, v: string) {
    const [jenis, id = ''] = v.split(':')
    const isi = { pengantar: s.kolom[i].pengantar, judul: s.kolom[i].judul }
    if (jenis === 'daftar') {
      const p = sumber.daftar.find((x) => x.id === id)
      ubah(i, { ...isi, judul: isi.judul || p?.jabatan || '', sumber: 'daftar', penanda_tangan_id: id, nama: p?.nama, nip: p?.nip })
    } else if (jenis === 'peran') ubah(i, { ...isi, judul: isi.judul || LABEL_PERAN[id as PeranPejabat], sumber: 'peran', peran: id as PeranPejabat })
    else if (jenis === 'bawaan') ubah(i, { ...isi, judul: isi.judul || bawaan[Number(id)]?.judul || '', sumber: 'bawaan', asal: Number(id) })
    else ubah(i, { ...isi, sumber: jenis as 'tulis' | 'perencana' | 'pengawas' })
  }

  async function jalankan(kerja: () => Promise<void>, teks: string): Promise<boolean> {
    setProses(true); setGalat(null)
    try {
      await kerja()
      await qc.invalidateQueries({ queryKey: ['atur-dokumen', proyekId] })
      toast.tampilkan({ teks })
      onTutup()
      return true
    } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan'); setProses(false); return false }
  }
  const periksa = () => lengkapDulu([kosong >= 0, `Isi jabatan kolom ${kosong + 1} dulu`, `#ttd-j${kosong}`])
  const simpan = async () => lengkapDulu([!draf, 'Belum ada yang diubah. Pilih dulu orang yang tanda tangan.', '#ttd-o0']) && periksa() && jalankan(() => simpanTtdDokumen(proyekId, [dokumen], s), 'Tanda tangan tersimpan')
  const simpanSemua = () => void jalankan(async () => {
    // Dokumen ini tetap memakai susunannya sendiri; yang lain memakai orang yang sama tanpa rujukan ke kolom bawaan
    await simpanTtdDokumen(proyekId, lain, { ...s, kolom: lepasBawaan(s.kolom, bawaan, sumber) })
    await simpanTtdDokumen(proyekId, [dokumen], s)
  }, `Tanda tangan dipakai di ${lain.length + 1} jenis dokumen`)
  const tutup = () => { if (draf) setTanya('tutup'); else onTutup() }

  const pengatur = (k: 'teks' | 'ruang', label: string, langkah: number, satuan: string) => {
    const n = s.ukuran[k] ?? UKURAN_BAWAAN[k]
    const geser = (d: number) => setDraf({ ...s, ukuran: { ...s.ukuran, [k]: jagaUkuran(k, n + d) } })
    return (
      <div role="group" aria-label={label}>
        <span className="label">{label}</span>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-sm" aria-label={`Kecilkan ${label.toLowerCase()}`} disabled={proses || n <= BATAS_UKURAN[k][0]} onClick={() => geser(-langkah)}>−</button>
          <span className="num text-sm" style={{ minWidth: 48, textAlign: 'center' }}>{n}{satuan}</span>
          <button type="button" className="btn btn-sm" aria-label={`Besarkan ${label.toLowerCase()}`} disabled={proses || n >= BATAS_UKURAN[k][1]} onClick={() => geser(langkah)}>+</button>
        </div>
      </div>
    )
  }

  return (
    <div ref={kotak} tabIndex={-1} role="dialog" aria-label="Atur TTD" className="no-print panel-ttd" onKeyDown={(e) => { if (e.key === 'Escape' && !master) { e.stopPropagation(); tutup() } }}>
      <div className="flex items-center gap-2">
        <div className="mr-auto">
          <h2 className="font-semibold">Atur TTD</h2>
          <p className="form-ket">{DOKUMEN_BERTTD[dokumen] ? `${DOKUMEN_BERTTD[dokumen]}, untuk semua periode` : 'Berlaku untuk jenis dokumen ini'}</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setMaster(true)}>Master TTD</button>
        <button type="button" className="btn btn-sm btn-ghost" aria-label="Tutup Atur TTD" onClick={tutup}><X {...IKON} /></button>
      </div>

      <div className="panel-ttd-isi">
        <div className="panel-ttd-kolom">
          {s.kolom.map((k, i) => (
            <fieldset key={i} className="ttd-isian" disabled={proses}>
              <legend className="text-sm font-semibold">Kolom {i + 1}</legend>
              <div className="flex justify-end gap-1">
                <button type="button" className="btn btn-sm btn-ghost" aria-label={`Geser kolom ${i + 1} ke kiri`} disabled={i === 0} onClick={() => pindah(i, i - 1)}><ChevronLeft {...IKON} /></button>
                <button type="button" className="btn btn-sm btn-ghost" aria-label={`Geser kolom ${i + 1} ke kanan`} disabled={i === s.kolom.length - 1} onClick={() => pindah(i, i + 1)}><ChevronRight {...IKON} /></button>
                <button type="button" className="btn btn-sm btn-ghost btn-danger" aria-label={`Hapus kolom ${i + 1}`} disabled={s.kolom.length === 1} onClick={() => setKolom(s.kolom.filter((_, j) => j !== i))}><X {...IKON} /></button>
              </div>
              <div><label className="label" htmlFor={`ttd-o${i}`}>Orang kolom {i + 1}</label>
                <select id={`ttd-o${i}`} className="input" value={nilaiOrang(k)} onChange={(e) => pilihOrang(i, e.target.value)}>
                  {bawaan.length > 0 && <optgroup label="Susunan asli dokumen">{bawaan.map((b, n) => <option key={n} value={`bawaan:${n}`}>{b.judul}: {namaBawaan(b)}</option>)}</optgroup>}
                  <optgroup label="Pejabat sekolah">{PERAN_SEKOLAH.map((r) => <option key={r} value={`peran:${r}`}>{LABEL_PERAN[r]}: {namaPeran(r) || 'belum diisi'}</option>)}</optgroup>
                  <optgroup label="Tim proyek">
                    <option value="pengawas">Pengawas: {sumber.pengawas?.nama || 'belum ditugaskan'}</option>
                    <option value="perencana">Perencana: {sumber.perencana?.nama || 'belum ditugaskan'}</option>
                  </optgroup>
                  <optgroup label="Daftar kantor">
                    {sumber.daftar.map((p) => <option key={p.id} value={`daftar:${p.id}`}>{p.nama || '(tanpa nama)'}, {p.jabatan}</option>)}
                    {k.sumber === 'daftar' && !sumber.daftar.some((p) => p.id === k.penanda_tangan_id) && <option value={nilaiOrang(k)}>{k.nama || 'Orang'} (sudah dihapus dari daftar)</option>}
                  </optgroup>
                  <option value="tulis">Tulis sendiri</option>
                </select></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor={`ttd-p${i}`}>Pengantar kolom {i + 1}</label>
                  <input id={`ttd-p${i}`} className="input" placeholder="Mengetahui," maxLength={120} value={k.pengantar ?? ''} onChange={(e) => ubah(i, { ...k, pengantar: e.target.value || undefined })} /></div>
                <div><label className="label" htmlFor={`ttd-j${i}`}>Jabatan kolom {i + 1}</label>
                  <input id={`ttd-j${i}`} className="input" maxLength={160} value={k.judul} onChange={(e) => ubah(i, { ...k, judul: e.target.value })} /></div>
                {k.sumber === 'tulis' && (
                  <>
                    <div><label className="label" htmlFor={`ttd-n${i}`}>Nama kolom {i + 1}</label>
                      <input id={`ttd-n${i}`} className="input" maxLength={120} value={k.nama ?? ''} onChange={(e) => ubah(i, { ...k, nama: e.target.value })} /></div>
                    <div><label className="label" htmlFor={`ttd-i${i}`}>NIP kolom {i + 1}</label>
                      <input id={`ttd-i${i}`} className="input num" inputMode="numeric" maxLength={40} value={k.nip ?? ''} onChange={(e) => ubah(i, { ...k, nip: e.target.value })} /></div>
                  </>
                )}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-4 mt-3">
          {pengatur('teks', 'Ukuran teks', 5, '%')}
          {pengatur('ruang', 'Tinggi ruang tanda tangan', 3, ' mm')}
          <button type="button" className="btn btn-sm" disabled={proses || s.kolom.length >= MAKS_KOLOM} onClick={() => setKolom([...s.kolom, { judul: '', sumber: 'tulis' }])}>Tambah kolom</button>
        </div>
      </div>

      {galat && <p className="field-error" role="alert">{galat}</p>}
      {tanya === 'semua' ? (
        <div className="space-y-2" role="alertdialog" aria-label="Pakai di semua lembar">
          <p className="text-sm">Ganti tanda tangan di {lain.length} jenis dokumen lain juga ({lain.map((d) => DOKUMEN_BERTTD[d]).join(', ')})? Pengaturan yang sudah ada di sana ikut diganti.</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" disabled={proses} onClick={simpanSemua}>Ganti semua</button>
            <button type="button" className="btn" disabled={proses} onClick={() => setTanya(null)}>Batal</button>
          </div>
        </div>
      ) : tanya === 'tutup' ? (
        <div className="space-y-2" role="alertdialog" aria-label="Buang perubahan">
          <p className="text-sm">Perubahan belum disimpan. Buang?</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-danger" onClick={onTutup}>Buang</button>
            <button type="button" className="btn" onClick={() => setTanya(null)}>Lanjut mengatur</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={proses} onClick={simpan}>{proses ? 'Menyimpan…' : 'Simpan'}</button>
          {lain.length > 0 && <button type="button" className="btn" disabled={proses} onClick={() => { if (periksa()) setTanya('semua') }}>Pakai di semua lembar</button>}
          <button type="button" className="btn btn-ghost" disabled={proses || (!awal && !draf)}
            onClick={() => { if (awal) void jalankan(() => hapusTtdDokumen(proyekId, dokumen), 'Tanda tangan kembali ke awal'); else setDraf(null) }}>Kembali ke awal</button>
        </div>
      )}
      {master && <MasterTtd proyekId={proyekId} onTutup={() => setMaster(false)} />}
    </div>
  )
}
