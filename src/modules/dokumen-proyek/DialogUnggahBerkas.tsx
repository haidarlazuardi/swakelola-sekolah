// Popup unggah berkas: seret-lepas atau pilih banyak berkas sekaligus, kategori tujuan per berkas (tertebak dari jenisnya)
// atau dicentang beberapa lalu diatur sekaligus.
import { lengkapDulu } from '../../layout/arahkan'
import { useState, type DragEvent } from 'react'
import { Dialog } from '../../layout/Dialog'
import { FOLDER_BERKAS, formatUkuran, tebakFolder, validasiBerkas, type FolderBerkas } from './berkas-core'

interface Antre { kunci: number; file: File; folder: FolderBerkas; galat: string | null; pilih: boolean }
let urut = 0
export const keAntrean = (files: File[]): Antre[] =>
  files.map((file) => ({ kunci: ++urut, file, folder: tebakFolder(file.name, file.type), galat: validasiBerkas(file), pilih: false }))

const daftarFolder = Object.keys(FOLDER_BERKAS) as FolderBerkas[]

export function DialogUnggahBerkas(p: {
  awal: File[]
  onTutup: () => void
  onUnggah: (xs: { file: File; folder: FolderBerkas }[]) => Promise<void>
}) {
  const [xs, setXs] = useState<Antre[]>(() => keAntrean(p.awal))
  const [massal, setMassal] = useState<FolderBerkas>('lainnya')
  const [sorot, setSorot] = useState(false)
  const [proses, setProses] = useState(false)
  const sah = xs.filter((x) => !x.galat)
  const terpilih = sah.filter((x) => x.pilih)
  const ubah = (k: number, u: Partial<Antre>) => setXs((a) => a.map((x) => (x.kunci === k ? { ...x, ...u } : x)))
  const tambah = (files: File[]) => setXs((a) => [...a, ...keAntrean(files)])
  const lepas = (e: DragEvent) => { e.preventDefault(); setSorot(false); tambah(Array.from(e.dataTransfer?.files ?? [])) }

  async function unggah() {
    setProses(true)
    try { await p.onUnggah(sah.map((x) => ({ file: x.file, folder: x.folder }))) } finally { setProses(false) }
  }

  return (
    <Dialog judul="Unggah berkas" onTutup={() => { if (!proses) p.onTutup() }}>
      <div className="rounded p-4 text-center text-sm space-y-2" aria-label="Area seret berkas unggahan"
        style={{ border: `2px dashed ${sorot ? 'var(--accent-primary)' : 'var(--border-subtle)'}`, background: sorot ? 'var(--bg-hover)' : undefined }}
        onDragOver={(e) => { e.preventDefault(); setSorot(true) }} onDragLeave={() => setSorot(false)} onDrop={lepas}>
        <p>Seret berkas ke sini, atau</p>
        <label id="ub-pilih" className="btn btn-sm cursor-pointer focus-within:ring-2">
          Pilih berkas
          <input type="file" multiple className="sr-only" aria-label="Pilih berkas" disabled={proses}
            onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; tambah(f) }} />
        </label>
        <p className="form-ket">Maksimal 20 MB per berkas. Kategori tertebak dari jenis berkas; ubah bila perlu.</p>
      </div>

      {xs.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex items-center gap-2 text-sm mr-auto">
              <input type="checkbox" aria-label="Pilih semua berkas" checked={sah.length > 0 && terpilih.length === sah.length}
                onChange={(e) => setXs((a) => a.map((x) => (x.galat ? x : { ...x, pilih: e.target.checked })))} />
              Pilih semua
            </label>
            <div>
              <label className="label" htmlFor="ub-massal">Kategori berkas terpilih</label>
              <select id="ub-massal" className="input" value={massal} onChange={(e) => setMassal(e.target.value as FolderBerkas)}>
                {daftarFolder.map((f) => <option key={f} value={f}>{FOLDER_BERKAS[f]}</option>)}
              </select>
            </div>
            <button type="button" className="btn" onClick={() => lengkapDulu([!terpilih.length, 'Centang berkasnya dulu', '#ub-daftar input:not([disabled])', { salahSatu: true }]) && setXs((a) => a.map((x) => (x.pilih && !x.galat ? { ...x, folder: massal, pilih: false } : x)))}>
              Terapkan ke {terpilih.length} berkas
            </button>
          </div>
          <ul id="ub-daftar" className="divide-y" aria-label="Berkas yang akan diunggah" style={{ borderColor: 'var(--border-subtle)' }}>
            {xs.map((x) => (
              <li key={x.kunci} className="flex flex-wrap items-center gap-2 py-2">
                <input type="checkbox" aria-label={`Pilih ${x.file.name}`} checked={x.pilih} disabled={!!x.galat} onChange={(e) => ubah(x.kunci, { pilih: e.target.checked })} />
                <div className="mr-auto min-w-0">
                  <p className="truncate text-sm font-medium">{x.file.name}</p>
                  {x.galat ? <p className="field-error">{x.galat}</p> : <p className="text-xs num" style={{ color: 'var(--text-secondary)' }}>{formatUkuran(x.file.size)}</p>}
                </div>
                {!x.galat && (
                  <select className="input" aria-label={`Kategori ${x.file.name}`} value={x.folder} onChange={(e) => ubah(x.kunci, { folder: e.target.value as FolderBerkas })}>
                    {daftarFolder.map((f) => <option key={f} value={f}>{FOLDER_BERKAS[f]}</option>)}
                  </select>
                )}
                <button type="button" className="btn btn-sm btn-ghost" aria-label={`Buang ${x.file.name} dari daftar`} disabled={proses}
                  onClick={() => setXs((a) => a.filter((y) => y.kunci !== x.kunci))}>Buang</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" disabled={proses} onClick={p.onTutup}>Batal</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => lengkapDulu([!sah.length, xs.length ? 'Belum ada berkas yang bisa diunggah. Pilih berkas lain.' : 'Pilih berkasnya dulu', '#ub-pilih']) && void unggah()}>
          {proses ? 'Mengunggah…' : `Unggah ${sah.length} berkas`}
        </button>
      </div>
    </Dialog>
  )
}
