// Proyek baru: hanya lima isian wajib. Alamat, kontrak, dan pejabat lain dilengkapi belakangan di Data sekolah.
import { useRef, useState, type FormEvent } from 'react'
import { tanya } from '../../layout/Tanya'
import { flushSync } from 'react-dom'
import { fokusGalat } from '../../lib/fokus-galat'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { atributIsian, Field, IsianIdentitas } from './IsianProyek'
import { proyekInputKosong, validasiProyek, type ProyekInput } from './proyek-core'

export function FormProyekBaru({ onSimpan, onBatal }: { /** `tetap`: sedang menuju halaman lain, jadi proyek barunya tidak dibuka. */ onSimpan: (i: ProyekInput, tetap: boolean) => Promise<void>; onBatal: () => void }) {
  const [i, setI] = useState(proyekInputKosong)
  const [disentuh, setDisentuh] = useState<Record<string, boolean>>({})
  const [sudahKirim, setSudahKirim] = useState(false)
  const [proses, setProses] = useState(false)
  const [galatSimpan, setGalatSimpan] = useState<string | null>(null)
  const berubah = JSON.stringify(i) !== JSON.stringify(proyekInputKosong())
  const form = useRef<HTMLFormElement>(null)
  usePenjagaKeluar(berubah, { simpan: () => simpan(true) })

  const semuaGalat = validasiProyek(i)
  const galat = (k: string) => (sudahKirim || disentuh[k] ? semuaGalat[k] : undefined)
  const sentuh = (k: string) => setDisentuh((s) => ({ ...s, [k]: true }))
  const KEPALA = 'pejabat.kepala_sekolah'

  const kirim = (e: FormEvent) => { e.preventDefault(); void simpan(false) }
  async function simpan(tetap: boolean): Promise<boolean> {
    flushSync(() => { setSudahKirim(true); setGalatSimpan(null) })
    if (Object.keys(semuaGalat).length > 0) { fokusGalat(form.current); return false }
    setProses(true)
    try {
      await onSimpan(i, tetap)
      return true
    } catch (err) {
      setGalatSimpan(err instanceof Error ? err.message : 'Gagal menyimpan. Coba lagi.')
      return false
    } finally {
      setProses(false)
    }
  }

  return (
    <form ref={form} onSubmit={kirim} className="card panel max-w-3xl" noValidate>
      <div className="panel-kepala">
        <h2 className="font-semibold mr-auto">Data wajib</h2>
        <p className="form-ket">Alamat, kontrak, dan pejabat menyusul</p>
      </div>
      <div className="panel-isi grid gap-3 sm:grid-cols-2">
        <IsianIdentitas nilai={i} galat={galat} onSentuh={sentuh} onUbah={(u) => setI((s) => ({ ...s, ...u }))} />
        <Field id="kepala-sekolah" label="Nama kepala sekolah" wajib galat={galat(KEPALA)}>
          <input {...atributIsian('kepala-sekolah', galat(KEPALA))} placeholder="Nama lengkap dengan gelar" onBlur={() => sentuh(KEPALA)}
            value={i.pejabat.kepala_sekolah.nama}
            onChange={(e) => { const nama = e.target.value; setI((s) => ({ ...s, pejabat: { ...s.pejabat, kepala_sekolah: { ...s.pejabat.kepala_sekolah, nama } } })) }} />
        </Field>
      </div>
      {galatSimpan && <p className="field-error panel-isi" role="alert">{galatSimpan}</p>}
      <div className="panel-kaki">
        <button type="button" className="btn ml-auto" onClick={async () => { if (!berubah || await tanya('Tutup form? Proyek belum dibuat dan isiannya akan hilang.')) onBatal() }}>Batal</button>
        <button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Buat proyek'}</button>
      </div>
    </form>
  )
}
