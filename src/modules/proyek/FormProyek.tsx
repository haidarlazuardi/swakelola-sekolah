import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { JENJANG, PERAN_PEJABAT, type PeranPejabat } from '../../lib/db-types'
import { parseRupiah } from '../../lib/format'
import { durasiDariTanggal, LABEL_PERAN, proyekInputKosong, tanggalSelesai, validasiProyek, type ProyekInput } from './proyek-core'

interface Props {
  awal?: ProyekInput
  bisaUbah: boolean
  onSimpan: (i: ProyekInput) => Promise<void>
  onBatal?: () => void
}

type Teks = Omit<ProyekInput, 'tahun_anggaran' | 'nilai_bantuan' | 'durasi_hari'> & {
  tahun_anggaran: string
  nilai_bantuan: string
  /** Diisi pengguna; durasi_hari dihitung dari tanggal mulai s.d. tanggal ini. */
  tanggal_selesai: string
}

const ribuan = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const PESAN_RUPIAH = 'Tulis angka rupiah, mis. 392.426.700'
const PESAN_NILAI_WAJIB = 'Nilai bantuan wajib diisi'

function keTeks(i: ProyekInput): Teks {
  return {
    ...i,
    tahun_anggaran: String(i.tahun_anggaran),
    nilai_bantuan: i.nilai_bantuan ? ribuan(i.nilai_bantuan) : '',
    tanggal_selesai: i.tanggal_mulai && i.durasi_hari ? tanggalSelesai(i.tanggal_mulai, i.durasi_hari) : '',
  }
}

function galatTanggalSelesai(t: Teks): string | null {
  if (!t.tanggal_selesai) return null
  if (!t.tanggal_mulai) return 'Isi tanggal mulai dulu'
  return durasiDariTanggal(t.tanggal_mulai, t.tanggal_selesai) === null ? 'Tanggal selesai tidak boleh sebelum tanggal mulai' : null
}

function keInput(t: Teks): { input: ProyekInput; galatRupiah: string | null } {
  const { tanggal_selesai, ...sisa } = t
  const kosong = t.nilai_bantuan.trim() === ''
  const nilai = kosong ? null : parseRupiah(t.nilai_bantuan)
  return {
    input: {
      ...sisa,
      tahun_anggaran: Number(t.tahun_anggaran),
      nilai_bantuan: nilai ?? 0,
      durasi_hari: durasiDariTanggal(t.tanggal_mulai, tanggal_selesai),
    },
    galatRupiah: kosong ? PESAN_NILAI_WAJIB : nilai === null ? PESAN_RUPIAH : null,
  }
}

function Field(p: { id: string; label: string; wajib?: boolean; galat?: string; children: ReactNode; catatan?: ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={p.id}>
        {p.label}
        {p.wajib && <span aria-hidden="true"> *</span>}
      </label>
      {p.children}
      {p.galat && <p id={`${p.id}-galat`} className="field-error">{p.galat}</p>}
      {p.catatan}
    </div>
  )
}

export function FormProyek({ awal, bisaUbah, onSimpan, onBatal }: Props) {
  const mula = useMemo(() => keTeks(awal ?? proyekInputKosong()), [awal])
  const [t, setT] = useState<Teks>(mula)
  const [disentuh, setDisentuh] = useState<Record<string, boolean>>({})
  const [sudahKirim, setSudahKirim] = useState(false)
  const [proses, setProses] = useState(false)
  const [galatSimpan, setGalatSimpan] = useState<string | null>(null)
  const berubah = JSON.stringify(t) !== JSON.stringify(mula)

  useEffect(() => {
    if (!berubah) return
    const cegah = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', cegah)
    return () => window.removeEventListener('beforeunload', cegah)
  }, [berubah])

  const { input, galatRupiah } = keInput(t)
  const galatSelesai = galatTanggalSelesai(t)
  const semuaGalat: Record<string, string> = {
    ...validasiProyek(input),
    ...(galatRupiah ? { nilai_bantuan: galatRupiah } : {}),
    ...(galatSelesai ? { tanggal_selesai: galatSelesai } : {}),
  }
  const galat = (k: string) => (sudahKirim || disentuh[k] ? semuaGalat[k] : undefined)

  const ubah = <K extends keyof Teks>(k: K, v: Teks[K]) => setT((s) => ({ ...s, [k]: v }))
  const ubahPejabat = (peran: PeranPejabat, k: 'nama' | 'nip', v: string) =>
    setT((s) => ({ ...s, pejabat: { ...s.pejabat, [peran]: { ...s.pejabat[peran], [k]: v } } }))
  const sentuh = (k: string) => () => setDisentuh((s) => ({ ...s, [k]: true }))

  const atribut = (k: string) => {
    const g = galat(k)
    return {
      id: k,
      readOnly: !bisaUbah,
      onBlur: sentuh(k),
      className: `input${g ? ' input-error' : ''}`,
      'aria-invalid': g ? true : undefined,
      'aria-describedby': g ? `${k}-galat` : undefined,
    }
  }

  async function kirim(e: FormEvent) {
    e.preventDefault()
    setSudahKirim(true)
    setGalatSimpan(null)
    if (Object.keys(semuaGalat).length > 0) return
    setProses(true)
    try {
      await onSimpan(input)
    } catch (err) {
      setGalatSimpan(err instanceof Error ? err.message : 'Gagal menyimpan. Coba lagi.')
    } finally {
      setProses(false)
    }
  }

  function batal() {
    if (berubah && !window.confirm('Perubahan belum disimpan. Tutup form?')) return
    onBatal?.()
  }

  return (
    <form onSubmit={kirim} className="space-y-4" noValidate>
      <section className="card space-y-3">
        <h2 className="font-semibold">Sekolah</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="nama_sekolah" label="Nama sekolah" wajib galat={galat('nama_sekolah')}>
            <input {...atribut('nama_sekolah')} value={t.nama_sekolah} onChange={(e) => ubah('nama_sekolah', e.target.value)} />
          </Field>
          <Field id="npsn" label="NPSN" wajib galat={galat('npsn')}>
            <input {...atribut('npsn')} inputMode="numeric" maxLength={8} value={t.npsn} onChange={(e) => ubah('npsn', e.target.value.trim())} />
          </Field>
          <Field id="jenjang" label="Jenjang" wajib galat={galat('jenjang')}>
            <select {...atribut('jenjang')} disabled={!bisaUbah} value={t.jenjang}
              onChange={(e) => ubah('jenjang', e.target.value as Teks['jenjang'])}>
              <option value="">Pilih jenjang</option>
              {JENJANG.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
          </Field>
          <Field id="alamat" label="Alamat">
            <input {...atribut('alamat')} value={t.alamat} onChange={(e) => ubah('alamat', e.target.value)} />
          </Field>
          {(['desa', 'kecamatan', 'kabupaten', 'provinsi'] as const).map((k) => (
            <Field key={k} id={k} label={{ desa: 'Desa/kelurahan', kecamatan: 'Kecamatan', kabupaten: 'Kabupaten/kota', provinsi: 'Provinsi' }[k]}>
              <input {...atribut(k)} value={t[k]} onChange={(e) => ubah(k, e.target.value)} />
            </Field>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Bantuan dan kontrak</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="nilai_bantuan" label="Nilai bantuan (Rp)" wajib galat={galat('nilai_bantuan')}>
            <input {...atribut('nilai_bantuan')} inputMode="numeric" className={`${atribut('nilai_bantuan').className} num`}
              value={t.nilai_bantuan} onChange={(e) => ubah('nilai_bantuan', e.target.value)} />
          </Field>
          <Field id="tahun_anggaran" label="Tahun anggaran" wajib galat={galat('tahun_anggaran')}>
            <input {...atribut('tahun_anggaran')} inputMode="numeric" maxLength={4} value={t.tahun_anggaran}
              onChange={(e) => ubah('tahun_anggaran', e.target.value)} />
          </Field>
          <Field id="nomor_sk" label="Nomor SK">
            <input {...atribut('nomor_sk')} value={t.nomor_sk} onChange={(e) => ubah('nomor_sk', e.target.value)} />
          </Field>
          <Field id="nomor_pks" label="Nomor PKS">
            <input {...atribut('nomor_pks')} value={t.nomor_pks} onChange={(e) => ubah('nomor_pks', e.target.value)} />
          </Field>
          <Field id="tanggal_pks" label="Tanggal PKS">
            <input {...atribut('tanggal_pks')} type="date" value={t.tanggal_pks} onChange={(e) => ubah('tanggal_pks', e.target.value)} />
          </Field>
          <Field id="tanggal_mulai" label="Tanggal mulai">
            <input {...atribut('tanggal_mulai')} type="date" value={t.tanggal_mulai} onChange={(e) => ubah('tanggal_mulai', e.target.value)} />
          </Field>
          <Field id="tanggal_selesai" label="Tanggal selesai" galat={galat('tanggal_selesai')}>
            <input {...atribut('tanggal_selesai')} type="date" value={t.tanggal_selesai} onChange={(e) => ubah('tanggal_selesai', e.target.value)} />
          </Field>
          <Field id="durasi_hari" label="Durasi (hari kalender)"
            catatan={<p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>Dihitung otomatis dari tanggal mulai s.d. selesai.</p>}>
            <input id="durasi_hari" className="input num" readOnly value={input.durasi_hari ?? ''} />
          </Field>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Pejabat sekolah</h2>
        <div className="space-y-3">
          {PERAN_PEJABAT.map((peran) => {
            const kunci = `pejabat.${peran}`
            const g = galat(kunci)
            return (
              <div key={peran} className="grid gap-3 sm:grid-cols-2">
                <Field id={`${peran}-nama`} label={`Nama ${LABEL_PERAN[peran]}`} wajib={peran === 'kepala_sekolah'} galat={g}>
                  <input id={`${peran}-nama`} readOnly={!bisaUbah} onBlur={sentuh(kunci)}
                    className={`input${g ? ' input-error' : ''}`} aria-invalid={g ? true : undefined}
                    aria-describedby={g ? `${peran}-nama-galat` : undefined}
                    value={t.pejabat[peran].nama} onChange={(e) => ubahPejabat(peran, 'nama', e.target.value)} />
                </Field>
                <Field id={`${peran}-nip`} label={`NIP ${LABEL_PERAN[peran]}`}>
                  <input id={`${peran}-nip`} readOnly={!bisaUbah} className="input" inputMode="numeric"
                    value={t.pejabat[peran].nip} onChange={(e) => ubahPejabat(peran, 'nip', e.target.value)} />
                </Field>
              </div>
            )
          })}
        </div>
      </section>

      {galatSimpan && <p className="field-error" role="alert">{galatSimpan}</p>}
      {bisaUbah && (
        <div className="flex gap-2 justify-end">
          {onBatal && <button type="button" className="btn" onClick={batal}>Batal</button>}
          <button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      )}
    </form>
  )
}
