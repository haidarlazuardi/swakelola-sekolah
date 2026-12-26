// Tambah atau ubah rencana uang masuk/keluar; bisa berulang tiap bulan.
import { flushSync } from 'react-dom'
import { fokusGalat } from '../../lib/fokus-galat'
import { useId, useState, type FormEvent } from 'react'
import { Dialog } from '../../layout/Dialog'
import { tanya } from '../../layout/Tanya'
import type { Proyek } from '../../lib/db-types'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { simpanRencana } from './api-uang-tl'
import { tambahBulan, type RencanaUang } from './cashflow-core'
import { atribut, Isian, IsianNominal, IsianProyek, IsianUraian, labelPihak, PilihJenis, tanpaGalat } from './isian-uang'
import { periksaUang, type FormUang, type GalatUang, type UangTl } from './uang-tl-core'

export function DialogRencana({ proyek, uang, lama, proyekAwal, onTutup, onSimpan }: { proyek: Proyek[]; uang: UangTl[]; lama: RencanaUang | null; proyekAwal: string; onTutup: () => void; onSimpan: () => Promise<unknown> }) {
  const id = useId()
  const [awal] = useState<FormUang>(() => lama ? { ...lama, nominal: String(lama.nominal) }
    : { proyek_id: proyekAwal || (proyek.length === 1 ? proyek[0].id : ''), tanggal: '', jenis: 'masuk', nominal: '', uraian: '', pihak: '' })
  const [f, setF] = useState(awal)
  const [ulang, setUlang] = useState(1)
  const [galat, setGalat] = useState<GalatUang>({})
  const [gagal, setGagal] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const kotor = ulang !== 1 || (['proyek_id', 'tanggal', 'jenis', 'nominal', 'uraian', 'pihak'] as const).some((k) => f[k] !== awal[k])
  usePenjagaKeluar(kotor, { simpan: () => simpan() })
  const isi = (x: Partial<FormUang>) => { setF((s) => ({ ...s, ...x })); setGalat((g) => tanpaGalat(g, x)) }
  const tutup = async () => { if (!proses && (!kotor || await tanya('Tutup tanpa menyimpan?', { ya: 'Tutup' }))) onTutup() }
  async function simpan(): Promise<boolean> {
    const h = periksaUang(f)
    flushSync(() => { setGalat(h.galat); setGagal(null) })
    if (!h.isi) { fokusGalat(document.getElementById(`${id}-nominal`)?.closest('form') ?? null); return false }
    const x = h.isi
    setProses(true)
    try { await simpanRencana(Array.from({ length: lama ? 1 : ulang }, (_, n) => ({ ...x, tanggal: tambahBulan(x.tanggal, n) })), lama); await onSimpan(); onTutup(); return true }
    catch (err) { setGagal(err instanceof Error ? err.message : 'Gagal menyimpan'); return false } finally { setProses(false) }
  }
  return (
    <Dialog judul={lama ? 'Ubah rencana uang' : 'Tambah rencana uang'} lebar="max-w-lg" onTutup={() => void tutup()}>
      <form className="space-y-3" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void simpan() }}>
        <PilihJenis id={id} jenis={f.jenis} isi={isi} />
        <IsianNominal id={`${id}-nominal`} nilai={f.nominal} galat={galat.nominal} isi={isi} />
        <IsianUraian id={`${id}-uraian`} f={f} galat={galat.uraian} uang={uang} isi={isi} />
        <IsianProyek id={`${id}-proyek`} nilai={f.proyek_id} galat={galat.proyek_id} proyek={proyek} isi={isi} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Isian id={`${id}-tanggal`} label="Perkiraan tanggal" galat={galat.tanggal}><input {...atribut(`${id}-tanggal`, galat.tanggal)} type="date" className="input" value={f.tanggal} onChange={(e) => isi({ tanggal: e.target.value })} /></Isian>
          {!lama && <Isian id={`${id}-ulang`} label="Berulang"><select id={`${id}-ulang`} className="input" value={ulang} onChange={(e) => setUlang(Number(e.target.value))}><option value={1}>Sekali saja</option>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n + 2}>Tiap bulan, {n + 2} kali</option>)}</select></Isian>}
        </div>
        <Isian id={`${id}-pihak`} label={labelPihak(f.jenis)}><input id={`${id}-pihak`} className="input" maxLength={120} value={f.pihak} onChange={(e) => isi({ pihak: e.target.value })} /></Isian>
        {gagal && <p className="field-error" role="alert">{gagal}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" disabled={proses} onClick={() => void tutup()}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Dialog>
  )
}
