import { useRef, useState } from 'react'
import { bacaSheet, unduhTemplate } from './excel-io'
import type { Galat, Hasil, KOLOM_TEMPLATE } from './excel-core'

interface Props<T> {
  /** dipakai untuk aria-label "Pilih file Excel <label>" */
  label: string
  sheet: keyof typeof KOLOM_TEMPLATE
  parse: (rows: unknown[][]) => Hasil<T>
  ringkasan: (data: T) => string
  simpan: (data: T) => Promise<void>
}

export function PanelImpor<T>({ label, sheet, parse, ringkasan, simpan }: Props<T>) {
  const input = useRef<HTMLInputElement>(null)
  const [hasil, setHasil] = useState<Hasil<T> | null>(null)
  const [galatBaca, setGalatBaca] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [selesai, setSelesai] = useState<string | null>(null)

  async function pilih(f: File | undefined) {
    if (!f) return
    setHasil(null)
    setGalatBaca(null)
    setSelesai(null)
    try {
      setHasil(parse(await bacaSheet(f, sheet)))
    } catch (e) {
      setGalatBaca(e instanceof Error ? e.message : 'File tidak bisa dibaca')
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  async function konfirmasi() {
    if (!hasil) return
    setProses(true)
    try {
      await simpan(hasil.data)
      setSelesai(`${ringkasan(hasil.data)} tersimpan.`)
      setHasil(null)
    } catch (e) {
      setGalatBaca(e instanceof Error ? e.message : 'Gagal menyimpan')
    } finally {
      setProses(false)
    }
  }

  const galat: Galat[] = hasil?.galat ?? []
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="btn btn-sm cursor-pointer">
          Impor Excel
          <input ref={input} type="file" accept=".xlsx" className="sr-only" aria-label={`Pilih file Excel ${label}`}
            onChange={(e) => void pilih(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void unduhTemplate(sheet)}>Unduh template</button>
      </div>
      {galatBaca && <p className="field-error" role="alert">{galatBaca}</p>}
      {selesai && <p className="badge ok" role="status">{selesai}</p>}
      {hasil && galat.length > 0 && (
        <div className="list-row space-y-1" role="alert">
          <p className="text-sm font-semibold">File belum bisa diimpor. Perbaiki baris berikut lalu pilih ulang file:</p>
          <ul className="text-sm list-disc pl-5">
            {galat.slice(0, 50).map((g, i) => <li key={i}>Baris {g.baris}: {g.pesan}</li>)}
          </ul>
          {galat.length > 50 && <p className="text-xs">…dan {galat.length - 50} galat lain.</p>}
        </div>
      )}
      {hasil && galat.length === 0 && (
        <div className="list-row flex flex-wrap items-center gap-2">
          <span className="text-sm">{ringkasan(hasil.data)} siap diimpor</span>
          <button type="button" className="btn btn-sm ml-auto" onClick={() => setHasil(null)}>Batal</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={proses} onClick={() => void konfirmasi()}>
            {proses ? 'Menyimpan…' : 'Simpan hasil impor'}
          </button>
        </div>
      )}
    </div>
  )
}
