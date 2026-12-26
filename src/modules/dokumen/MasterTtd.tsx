// Master TTD: satu daftar orang untuk semua kolom tanda tangan. Pejabat sekolah = Data sekolah proyek ini;
// daftar kantor dipakai bersama semua sekolah. Mengubah nama di sini mengubah semua lembar yang memakai orangnya.
import { arahkan } from '../../layout/arahkan'
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { Dialog } from '../../layout/Dialog'
import { useToast } from '../../layout/Toast'
import { PERAN_PEJABAT, type PeranPejabat } from '../../lib/db-types'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { ambilProyek, keProyekInput, simpanProyek, useProyek } from '../proyek/api'
import { LABEL_PERAN } from '../proyek/proyek-core'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hapusPenandaTangan, simpanPenandaTangan, useAturanDokumen, usePenandaTangan } from './api-ttd'
import { DOKUMEN_BERTTD, type PenandaTangan } from './atur-core'

type Isi = Record<string, string>
interface Bidang { kunci: string; label: string; wajib?: boolean; angka?: boolean }

/** Satu orang: tombol Simpan muncul setelah diketik; galat tidak membuang ketikan. */
function BarisOrang({ judul, ket, bidang, isi, bisaUbah, onSimpan, onHapus, baru }: {
  judul: string
  ket?: string
  bidang: Bidang[]
  isi: Isi
  bisaUbah: boolean
  onSimpan: (i: Isi) => Promise<void>
  onHapus?: () => Promise<void>
  baru?: boolean
}) {
  const [ketikan, setKetikan] = useState<Isi>({})
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const [tanyaHapus, setTanyaHapus] = useState(false)
  const kotak = useRef<HTMLFieldSetElement>(null)
  const nilai = { ...isi, ...ketikan }
  const berubah = Object.keys(ketikan).some((k) => ketikan[k] !== isi[k])
  usePenjagaKeluar(berubah, { simpan: async () => simpan() })
  async function jalankan(kerja: () => Promise<void>): Promise<boolean> {
    setProses(true); setGalat(null)
    try { await kerja(); setKetikan({}); setTanyaHapus(false); return true } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan'); return false } finally { setProses(false) }
  }
  async function simpan(): Promise<boolean> {
    const kurang = bidang.find((b) => b.wajib && !nilai[b.kunci].trim())
    if (kurang) { arahkan(`Isi ${kurang.label.toLowerCase()} dulu`, kotak.current?.querySelector(`[data-bidang="${kurang.kunci}"]`)); return false }
    return jalankan(() => onSimpan(Object.fromEntries(bidang.map((b) => [b.kunci, nilai[b.kunci].trim()]))))
  }
  return (
    <fieldset ref={kotak} className="ttd-isian" disabled={proses}>
      <legend className="text-sm font-semibold">{judul}</legend>
      {ket && <p className="form-ket">{ket}</p>}
      <div className="grid sm:grid-cols-2 gap-2">
        {bidang.map((b) => (
          <label key={b.kunci} className="block"><span className="label">{b.label}</span>
            <input className={b.angka ? 'input num' : 'input'} inputMode={b.angka ? 'numeric' : undefined} maxLength={b.angka ? 40 : 120} readOnly={!bisaUbah} data-bidang={b.kunci} aria-label={`${b.label} ${judul}`}
              value={nilai[b.kunci]} onChange={(e) => setKetikan({ ...ketikan, [b.kunci]: e.target.value })} /></label>
        ))}
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {bisaUbah && (
        <div className="flex flex-wrap justify-end gap-2">
          {tanyaHapus ? (
            <>
              <span className="text-sm mr-auto">Hapus dari daftar kantor? Dokumen yang sudah memakai orang ini tetap menampilkan namanya.</span>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void jalankan(onHapus!)}>Ya, hapus</button>
              <button type="button" className="btn btn-sm" onClick={() => setTanyaHapus(false)}>Batal</button>
            </>
          ) : (
            <>
              {onHapus && <button type="button" className="btn btn-sm btn-ghost btn-danger" aria-label={`Hapus ${judul}`} onClick={() => setTanyaHapus(true)}>Hapus</button>}
              {(berubah || baru) && <button type="button" className="btn btn-sm" aria-label={`${baru ? 'Tambah' : 'Simpan'} ${judul}`} onClick={() => void simpan()}>{baru ? 'Tambah' : 'Simpan'}</button>}
            </>
          )}
        </div>
      )}
    </fieldset>
  )
}

const BIDANG_PEJABAT: Bidang[] = [{ kunci: 'nama', label: 'Nama' }, { kunci: 'nip', label: 'NIP', angka: true }]
const BIDANG_ORANG: Bidang[] = [{ kunci: 'nama', label: 'Nama', wajib: true }, { kunci: 'jabatan', label: 'Jabatan', wajib: true }, { kunci: 'nip', label: 'NIP', angka: true }, { kunci: 'instansi', label: 'Instansi' }]

export function MasterTtd({ proyekId, onTutup }: { proyekId: string; onTutup: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const proyek = useProyek(proyekId)
  const daftar = usePenandaTangan()
  const aturan = useAturanDokumen(proyekId)
  const ubahSekolah = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'ubah_proyek')
  const pemakaian = (id: string) => Object.entries(aturan.data?.ttd ?? {}).filter(([, s]) => s.kolom.some((k) => k.sumber === 'daftar' && k.penanda_tangan_id === id)).map(([d]) => DOKUMEN_BERTTD[d] ?? 'dokumen lain')

  async function simpanPejabat(peran: PeranPejabat, i: Isi) {
    if (peran === 'kepala_sekolah' && !i.nama) throw new Error('Nama Kepala Sekolah wajib diisi.')
    // Ambil data terbaru dulu: simpan_proyek menulis seluruh data sekolah
    const d = await ambilProyek(proyekId)
    const isi = keProyekInput(d.proyek, d.pejabat)
    await simpanProyek({ ...isi, pejabat: { ...isi.pejabat, [peran]: { nama: i.nama, nip: i.nip } } }, proyekId)
    await qc.invalidateQueries({ queryKey: ['proyek'] })
    toast.tampilkan({ teks: `${LABEL_PERAN[peran]} tersimpan di Data sekolah` })
  }
  async function simpanOrang(i: Isi, id?: string) {
    await simpanPenandaTangan({ ...(i as unknown as Omit<PenandaTangan, 'id'>), id })
    await qc.invalidateQueries({ queryKey: ['penanda-tangan'] })
    toast.tampilkan({ teks: `${i.nama} tersimpan` })
  }

  return (
    <Dialog judul="Master TTD" onTutup={onTutup}>
      <p className="form-ket">Ubah nama di sini, semua lembar yang memakai orang itu ikut berubah.</p>
      <h3 className="font-semibold">Pejabat sekolah ini</h3>
      {!ubahSekolah && <p className="form-ket">Hanya perencana atau Team Leader yang bisa mengubah pejabat sekolah.</p>}
      <div className="grid md:grid-cols-2 gap-3">
        {proyek.data && PERAN_PEJABAT.map((r) => {
          const p = proyek.data.pejabat.find((x) => x.peran === r)
          return <BarisOrang key={r} judul={LABEL_PERAN[r]} bidang={BIDANG_PEJABAT} isi={{ nama: p?.nama ?? '', nip: p?.nip ?? '' }} bisaUbah={ubahSekolah} onSimpan={(i) => simpanPejabat(r, i)} />
        })}
      </div>
      <h3 className="font-semibold">Daftar kantor, dipakai semua sekolah</h3>
      {daftar.isError && <p className="field-error" role="alert">Daftar gagal dimuat. Tutup lalu buka lagi.</p>}
      {daftar.data?.length === 0 && <p className="form-ket">Belum ada orang di daftar kantor.</p>}
      <div className="grid md:grid-cols-2 gap-3">
        {daftar.data?.map((p) => {
          const pakai = pemakaian(p.id)
          return (
            <BarisOrang key={p.id} judul={p.nama || p.jabatan} ket={pakai.length ? `Dipakai di sekolah ini: ${pakai.join(', ')}` : 'Belum dipakai di sekolah ini'} bidang={BIDANG_ORANG}
              isi={{ nama: p.nama, jabatan: p.jabatan, nip: p.nip, instansi: p.instansi }} bisaUbah onSimpan={(i) => simpanOrang(i, p.id)}
              onHapus={async () => { await hapusPenandaTangan(p.id); await qc.invalidateQueries({ queryKey: ['penanda-tangan'] }) }} />
          )
        })}
        {daftar.data && <BarisOrang judul="Orang baru" baru bidang={BIDANG_ORANG} isi={{ nama: '', jabatan: '', nip: '', instansi: '' }} bisaUbah onSimpan={(i) => simpanOrang(i)} />}
      </div>
    </Dialog>
  )
}
