// Live edit ala RumpakaSupervisor: klik teks di kertas, ketik, tersimpan saat kursor pergi. Angka tidak pernah memakai komponen ini.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useToast } from '../../layout/Toast'
import { formatTanggal } from '../../lib/format'
import { beriPoin, rapikanTeks } from './atur-core'
import { useAtur, useLokasiDokumen } from './AturDokumen'

/** Teks yang bisa diketik. Kosong saat ditinggalkan = `onSimpan('')`. Gagal simpan: ketikan tetap di kertas. */
function Sunting({ nilai, kosong = '', label, baris, poin = false, onSimpan }: { nilai: string; kosong?: string; label: string; baris: boolean; poin?: boolean; onSimpan: (t: string) => Promise<void> }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [galat, setGalat] = useState<string | null>(null)
  // Isi dipasang lewat DOM, bukan anak React: peramban yang mengubah isinya saat diketik. Yang sedang diketik tidak ditimpa.
  useLayoutEffect(() => {
    const el = ref.current
    if (el && el !== document.activeElement && el.textContent !== (nilai || kosong)) el.textContent = nilai || kosong
  }, [nilai, kosong])

  async function selesai() {
    const el = ref.current
    if (!el) return
    const rapi = rapikanTeks(el.textContent ?? '', baris)
    const t = poin ? beriPoin(rapi) : rapi
    el.textContent = t || kosong || nilai
    if (t === nilai) { setGalat(null); return }
    try { await onSimpan(t); setGalat(null) } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan') }
  }
  function tombol(e: KeyboardEvent<HTMLSpanElement>) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setGalat(null); if (ref.current) ref.current.textContent = nilai; ref.current?.blur() }
    if (e.key === 'Enter' && !baris) { e.preventDefault(); ref.current?.blur() }
  }
  return (
    <>
      <span ref={ref} className="teks-ubah" contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false} role="textbox" tabIndex={0}
        aria-label={label} aria-multiline={baris} aria-invalid={galat ? true : undefined} title="Klik untuk mengubah"
        onFocus={(e) => { if (!nilai && e.currentTarget.textContent === kosong) e.currentTarget.textContent = '' }} onBlur={() => void selesai()} onKeyDown={tombol} />
      {galat && <span className="no-print field-error" role="alert"> Belum tersimpan: {galat}</span>}
    </>
  )
}

/** Teks dokumen: ubahannya berlaku di lembar ini saja dan bisa dikembalikan ke teks awal. */
export function TeksUbah({ kunci, awal, label, baris = false, poin = false, lembar }: {
  kunci: string
  awal: string
  /** Nama teks untuk pembaca layar, mis. "Judul". */
  label: string
  /** Boleh lebih dari satu baris. */
  baris?: boolean
  /** Daftar berpoin: satu baris satu poin. */
  poin?: boolean
  /** Ganti bila satu halaman memuat beberapa lembar sejenis (mis. laporan harian dalam laporan mingguan). */
  lembar?: string
}) {
  return useAtur() ? <TeksTerhubung kunci={kunci} awal={awal} label={label} baris={baris} poin={poin} lembar={lembar} /> : <>{awal}</>
}

function TeksTerhubung({ kunci, awal, label, baris, poin, lembar }: { kunci: string; awal: string; label: string; baris: boolean; poin: boolean; lembar?: string }) {
  const atur = useAtur()!
  const toast = useToast()
  const l0 = useLokasiDokumen()
  if (!l0) return <>{awal}</>
  const l = lembar ? { ...l0, lembar } : l0
  const ubahan = atur.teks(l, kunci)
  if (!atur.boleh(l.dokumen)) return <span style={baris ? { whiteSpace: 'pre-wrap' } : undefined} aria-busy={atur.muat || undefined}>{ubahan ?? awal}</span>
  return (
    <>
      <Sunting nilai={ubahan ?? awal} label={label} baris={baris} poin={poin}
        onSimpan={(t) => (!t || t === awal ? (ubahan === undefined ? Promise.resolve() : atur.simpanTeks(l, kunci, null)) : atur.simpanTeks(l, kunci, t))} />
      {ubahan !== undefined && (
        <button type="button" className="no-print btn btn-sm btn-ghost teks-awal" aria-label={`Kembalikan teks awal ${label}`} onClick={() => void atur.simpanTeks(l, kunci, null).catch((e) => toast.tampilkan({ teks: `Gagal mengembalikan teks: ${e instanceof Error ? e.message : 'coba lagi'}`, durasi: 6000 }))}>Teks awal</button>
      )}
    </>
  )
}

/** Teks milik data lain (keterangan foto, catatan harian): ubahannya masuk ke data aslinya. `kosong` tampil bila belum diisi. */
export function TeksData({ nilai, kosong = '—', label, baris = false, onSimpan }: {
  nilai: string
  kosong?: string
  label: string
  baris?: boolean
  onSimpan?: (t: string) => Promise<void>
}) {
  const atur = useAtur()
  if (!atur?.bolehLapangan || !onSimpan) return <>{nilai || kosong}</>
  return <Sunting nilai={nilai} kosong={kosong} label={label} baris={baris} onSimpan={onSimpan} />
}

/** Isian laporan harian yang ikut tercetak; ubahannya masuk ke laporan hariannya. */
export function CatatanHarian({ laporan, kolom, label, kosong }: { laporan: { id: string; tanggal: string } & Partial<Record<KolomCatatan, string>>; kolom: KolomCatatan; label: string; kosong?: string }) {
  const atur = useAtur()
  return <TeksData nilai={laporan[kolom] ?? ''} kosong={kosong} label={`${label} ${formatTanggal(laporan.tanggal)}`} onSimpan={atur ? (t) => atur.simpanCatatan(laporan.id, { [kolom]: t }) : undefined} />
}
type KolomCatatan = 'catatan' | 'kendala' | 'rencana_besok'

/** Judul dokumen; ganti baris ditulis \n. */
export function JudulDok({ teks, kunci = 'judul', lembar, className = 'dok-judul', style }: { teks: string; kunci?: string; lembar?: string; className?: string; style?: CSSProperties }) {
  return <p className={className} style={{ whiteSpace: 'pre-line', ...style }}><TeksUbah kunci={kunci} awal={teks} label="Judul" baris lembar={lembar} /></p>
}
