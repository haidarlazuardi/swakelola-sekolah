// Catat atau ubah satu uang masuk/keluar Team Leader. Dibuat secepat mungkin: foto nota, nominal, simpan.
import { flushSync } from 'react-dom'
import { fokusGalat } from '../../lib/fokus-galat'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Camera, FileText, Paperclip, X } from 'lucide-react'
import { Dialog } from '../../layout/Dialog'
import { tanya } from '../../layout/Tanya'
import type { Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { validasiBerkas } from '../dokumen-proyek/berkas-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { simpanUang } from './api-uang-tl'
import type { RencanaUang } from './cashflow-core'
import { atribut, Isian, IsianNominal, IsianProyek, IsianUraian, labelPihak, PilihJenis, tanpaGalat } from './isian-uang'
import type { UangEmail } from './email-core'
import { asalUang, LAINNYA, periksaUang, type FormUang, type GalatUang, type JenisUang, type UangTl } from './uang-tl-core'

const KUNCI_PROYEK = 'rs-uang-tl-proyek'
const ikon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
const proyekTerakhir = () => { try { return localStorage.getItem(KUNCI_PROYEK) ?? '' } catch { return '' } }
const ingatProyek = (id: string) => { try { localStorage.setItem(KUNCI_PROYEK, id) } catch { /* penyimpanan penuh: tidak apa-apa */ } }
export const bisaJadiBukti = (f: File) => f.type.startsWith('image/') || f.type === 'application/pdf'

export interface AwalUang { proyek: string; jenis: JenisUang; bukti?: File; rencana?: RencanaUang; nominal?: number; uraian?: string; /** Usulan dari email bank. */ email?: UangEmail }

export function DialogUang({ proyek, uang, pengguna, lama, awal: mulai, onTutup, onSimpan }: {
  proyek: Proyek[]; pengguna: string; uang: UangTl[]; lama: UangTl | null; awal: AwalUang; onTutup: () => void; onSimpan: () => Promise<unknown>
}) {
  const id = useId()
  const r = mulai.rencana
  const m = mulai.email
  const [awal, setAwal] = useState<FormUang>(() => {
    if (lama) return { proyek_id: asalUang(lama), tanggal: lama.tanggal, jenis: lama.jenis, nominal: String(lama.nominal), uraian: lama.uraian, pihak: lama.pihak }
    if (r) return { proyek_id: r.proyek_id, tanggal: hariIniIso(), jenis: r.jenis, nominal: String(r.nominal), uraian: r.uraian, pihak: r.pihak }
    const ingat = proyekTerakhir()
    if (m) return { proyek_id: '', tanggal: m.tanggal, jenis: m.jenis ?? 'keluar', nominal: m.nominal ? String(m.nominal) : '', uraian: m.uraian, pihak: m.pihak }
    return { proyek_id: mulai.proyek || (ingat === LAINNYA || proyek.some((p) => p.id === ingat) ? ingat : proyek.length === 1 ? proyek[0].id : ''), tanggal: hariIniIso(), jenis: mulai.jenis, nominal: mulai.nominal ? String(mulai.nominal) : '', uraian: mulai.uraian ?? '', pihak: '' }
  })
  const [f, setF] = useState(awal)
  /** undefined = belum diubah, null = bukti lama dilepas. */
  const [bukti, setBukti] = useState<File | null | undefined>(mulai.bukti)
  const [gambar, setGambar] = useState<string | null>(null)
  const [rincian, setRincian] = useState(!!lama)
  const [galat, setGalat] = useState<GalatUang>({})
  const [gagal, setGagal] = useState<string | null>(null)
  const [tersimpan, setTersimpan] = useState(0)
  const [proses, setProses] = useState(false)
  const kamera = useRef<HTMLInputElement>(null)
  const berkas = useRef<HTMLInputElement>(null)
  const kotor = bukti !== undefined || (Object.keys(awal) as (keyof FormUang)[]).some((k) => f[k] !== awal[k])
  usePenjagaKeluar(kotor, { simpan: () => simpan(false) })
  useEffect(() => {
    if (!bukti?.type.startsWith('image/') || !URL.createObjectURL) { setGambar(null); return }
    const u = URL.createObjectURL(bukti)
    setGambar(u)
    return () => URL.revokeObjectURL(u)
  }, [bukti])
  // Kursor langsung di nominal: di kebanyakan catatan hanya itu yang perlu diketik
  useEffect(() => { document.getElementById(`${id}-nominal`)?.focus() }, [id, tersimpan])

  const isi = (x: Partial<FormUang>) => { setF((s) => ({ ...s, ...x })); setGalat((g) => tanpaGalat(g, x)) }
  const pasang = (b: File | undefined) => {
    if (!b) return
    const salah = !bisaJadiBukti(b) ? 'Bukti harus foto atau PDF.' : validasiBerkas(b)
    setGagal(salah)
    if (!salah) setBukti(b)
  }
  const tutup = async () => { if (!proses && (!kotor || await tanya('Tutup tanpa menyimpan?', { ya: 'Tutup' }))) onTutup() }

  async function simpan(lagi: boolean): Promise<boolean> {
    const h = periksaUang(f)
    flushSync(() => { setGalat(h.galat); setGagal(null); if (h.galat.tanggal) setRincian(true) })
    if (!h.isi) { fokusGalat(document.getElementById(`${id}-nominal`)?.closest('form') ?? null); return false }
    setProses(true)
    try {
      await simpanUang({ ...h.isi, ...(r ? { rencana_id: r.id } : {}), ...(m ? { email_id: m.id } : {}) }, lama, bukti)
      ingatProyek(f.proyek_id)
      await onSimpan()
      if (!lagi) { onTutup(); return true }
      const baru = { ...f, nominal: '', uraian: '', pihak: '' }
      setAwal(baru); setF(baru); setBukti(undefined); setTersimpan((n) => n + 1)
      return true
    } catch (err) { setGagal(err instanceof Error ? err.message : 'Gagal menyimpan'); return false } finally { setProses(false) }
  }
  const namaBukti = bukti ? bukti.name : bukti === undefined ? lama?.bukti_nama : ''
  return (
    <Dialog judul={lama ? 'Ubah catatan uang' : 'Catat uang'} lebar="max-w-lg" onTutup={() => void tutup()}>
      <form className="space-y-3" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void simpan(false) }}
        onPaste={(e) => { const b = [...e.clipboardData.files].find(bisaJadiBukti); if (b) { e.preventDefault(); e.stopPropagation(); pasang(b) } }}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pasang(e.dataTransfer.files[0]) }}>
        {r ? <p className="form-ket">Dari rencana {formatTanggal(r.tanggal)}. Sesuaikan nominalnya kalau beda.</p> : <PilihJenis id={id} jenis={f.jenis} isi={isi} />}
        {m && <p className="form-ket">Dari email {m.sumber}: {m.subjek}</p>}
        <div>
          <p className="label">Bukti (boleh kosong)</p>
          {namaBukti ? (
            <div className="list-row flex items-center gap-3 text-sm">
              {gambar ? <img src={gambar} alt="Bukti yang dipilih" className="rounded" style={{ width: 56, height: 56, objectFit: 'cover' }} /> : <FileText {...ikon} />}
              <span className="mr-auto min-w-0" style={{ overflowWrap: 'anywhere' }}>{namaBukti}</span>
              <button type="button" className="btn btn-icon btn-ghost shrink-0" aria-label="Lepas bukti" onClick={() => setBukti(lama?.bukti_path ? null : undefined)}><X {...ikon} /></button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn" onClick={() => kamera.current?.click()}><Camera {...ikon} /> Foto nota</button>
              <button type="button" className="btn" onClick={() => berkas.current?.click()}><Paperclip {...ikon} /> Pilih berkas</button>
            </div>
          )}
          <input ref={kamera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Foto nota dengan kamera" onChange={(e) => { pasang(e.target.files?.[0]); e.target.value = '' }} />
          <input ref={berkas} type="file" accept="image/*,application/pdf" className="hidden" aria-label="Pilih berkas bukti" onChange={(e) => { pasang(e.target.files?.[0]); e.target.value = '' }} />
          <p className="form-ket mt-1 hidden md:block">Bisa juga tempel tangkapan layar dengan Ctrl+V.</p>
        </div>
        <IsianNominal id={`${id}-nominal`} nilai={f.nominal} galat={galat.nominal} isi={isi} />
        <IsianUraian id={`${id}-uraian`} f={f} galat={galat.uraian} uang={uang} isi={isi} />
        <IsianProyek id={`${id}-proyek`} nilai={f.proyek_id} galat={galat.proyek_id} proyek={proyek} isi={isi} mati={!!r || !!lama?.rencana_id}
          lainnya={!r && (!lama || lama.dibuat_oleh === pengguna)} />
        {f.proyek_id === LAINNYA && <p className="form-ket">Tidak dihitung ke proyek mana pun. Hanya Anda yang bisa melihatnya.</p>}
        {rincian ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Isian id={`${id}-tanggal`} label="Tanggal" galat={galat.tanggal}><input {...atribut(`${id}-tanggal`, galat.tanggal)} type="date" className="input" value={f.tanggal} onChange={(e) => isi({ tanggal: e.target.value })} /></Isian>
            <Isian id={`${id}-pihak`} label={labelPihak(f.jenis)}><input id={`${id}-pihak`} className="input" maxLength={120} value={f.pihak} onChange={(e) => isi({ pihak: e.target.value })} /></Isian>
          </div>
        ) : (
          <p className="form-ket flex flex-wrap items-center gap-2"><span className="mr-auto">{f.tanggal === hariIniIso() ? 'Hari ini' : formatTanggal(f.tanggal)}{f.pihak && ` · ${f.jenis === 'masuk' ? 'dari' : 'kepada'} ${f.pihak}`}</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRincian(true)}>Ubah tanggal atau nama</button></p>
        )}
        {gagal && <p className="field-error" role="alert">{gagal}</p>}
        {tersimpan > 0 && !kotor && <p className="badge ok" role="status">{tersimpan} catatan tersimpan. Lanjut yang berikutnya.</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {!lama && !r && !m && <button type="button" className="btn" disabled={proses} onClick={() => void simpan(true)}>Simpan, catat lagi</button>}
          <button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Dialog>
  )
}
