// Data sekolah: kartu Identitas, Alamat, Kontrak, dan tabel pejabat. Tiap kartu diubah dan disimpan sendiri;
// yang belum lengkap ditandai supaya jelas apa yang masih kurang.
import { flushSync } from 'react-dom'
import { fokusGalat } from '../../lib/fokus-galat'
import { lengkapDulu } from '../../layout/arahkan'
import { useState, type FormEvent } from 'react'
import { useLayarHp } from '../../layout/useLayarHp'
import { tanya } from '../../layout/Tanya'
import { PERAN_PEJABAT, type PeranPejabat } from '../../lib/db-types'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { atributIsian, Field, IsianIdentitas } from './IsianProyek'
import { durasiDariTanggal, galatKartu, KARTU_DATA, kekuranganKartu, LABEL_PERAN, tanggalSelesai, TUGAS_PERAN, type KartuData, type KartuIsian, type ProyekInput } from './proyek-core'

type Simpan = (kartu: KartuData, isian: ProyekInput, awal: ProyekInput) => Promise<void>
interface Props { data: ProyekInput; bisaUbah: boolean; onSimpan: Simpan }
type Pejabat = ProyekInput['pejabat'][PeranPejabat]

const KARTU: KartuIsian[] = ['identitas', 'alamat', 'kontrak']

/** Jumlah kartu (dari empat) yang semua isiannya sudah ada. */
export const jumlahLengkap = (d: ProyekInput) => ([...KARTU, 'pejabat'] as KartuData[]).filter((k) => kekuranganKartu(d, k).length === 0).length

function useSimpan(onSimpan: Simpan) {
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const jalankan = async (kartu: KartuData, isian: ProyekInput, awal: ProyekInput, sesudah: () => void): Promise<boolean> => {
    setProses(true)
    setGalat(null)
    try {
      await onSimpan(kartu, isian, awal)
      sesudah()
      return true
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan. Coba lagi.')
      return false
    } finally {
      setProses(false)
    }
  }
  return { proses, galat, jalankan }
}

function nilaiTampil(d: ProyekInput, kunci: string): string {
  if (kunci === 'durasi_hari') {
    return d.tanggal_mulai && d.durasi_hari ? `${formatTanggal(tanggalSelesai(d.tanggal_mulai, d.durasi_hari))} (${d.durasi_hari} hari)` : ''
  }
  const v = String(d[kunci as keyof ProyekInput] ?? '').trim()
  return v && kunci.startsWith('tanggal_') ? formatTanggal(v) : v
}

function RincianKartu({ kartu, data }: { kartu: KartuIsian; data: ProyekInput }) {
  return (
    <dl className="daftar-data">
      {KARTU_DATA[kartu].field.map(({ kunci, label }) => {
        const v = nilaiTampil(data, kunci)
        return <div key={kunci}><dt>{label}</dt><dd className={v ? undefined : 'belum-diisi'}>{v || 'Belum diisi'}</dd></div>
      })}
      {kartu === 'kontrak' && (
        <div><dt>Nilai kontrak</dt><dd>{data.nilai_bantuan > 0 ? formatRupiah(data.nilai_bantuan) : 'Belum ada RAB'}</dd></div>
      )}
    </dl>
  )
}

function FormKartu({ kartu, data, onSimpan, onTutup }: { kartu: KartuIsian; data: ProyekInput; onSimpan: Simpan; onTutup: () => void }) {
  const [i, setI] = useState(data)
  const [selesai, setSelesai] = useState(data.tanggal_mulai && data.durasi_hari ? tanggalSelesai(data.tanggal_mulai, data.durasi_hari) : '')
  const [awal] = useState({ data, selesai })
  const [disentuh, setDisentuh] = useState<Record<string, boolean>>({})
  const [sudahKirim, setSudahKirim] = useState(false)
  const s = useSimpan(onSimpan)
  const berubah = JSON.stringify([i, selesai]) !== JSON.stringify([awal.data, awal.selesai])
  usePenjagaKeluar(berubah, { simpan: () => simpan() })

  const durasi = durasiDariTanggal(i.tanggal_mulai, selesai)
  const isian: ProyekInput = kartu === 'kontrak' ? { ...i, durasi_hari: durasi } : i
  const galatSelesai = kartu !== 'kontrak' || !selesai ? null
    : !i.tanggal_mulai ? 'Isi tanggal mulai dulu'
      : durasi === null ? 'Tanggal selesai tidak boleh sebelum tanggal mulai' : null
  const semuaGalat: Record<string, string> = { ...galatKartu(isian, kartu), ...(galatSelesai ? { tanggal_selesai: galatSelesai } : {}) }
  const galat = (k: string) => (sudahKirim || disentuh[k] ? semuaGalat[k] : undefined)
  const sentuh = (k: string) => setDisentuh((x) => ({ ...x, [k]: true }))
  const ubah = (u: Partial<ProyekInput>) => setI((x) => ({ ...x, ...u }))
  const judul = KARTU_DATA[kartu].judul

  const kirim = (e: FormEvent) => { e.preventDefault(); void simpan() }
  async function simpan(): Promise<boolean> {
    flushSync(() => setSudahKirim(true))
    fokusGalat(document.querySelector(`form[aria-label="Ubah ${judul.toLowerCase()}"]`))
    return Object.keys(semuaGalat).length === 0 && s.jalankan(kartu, isian, awal.data, onTutup)
  }

  return (
    <form onSubmit={kirim} noValidate aria-label={`Ubah ${judul.toLowerCase()}`}>
      <div className="panel-isi grid gap-3">
        {kartu === 'identitas' && <IsianIdentitas nilai={i} onUbah={ubah} galat={galat} onSentuh={sentuh} />}
        {kartu === 'alamat' && KARTU_DATA.alamat.field.map(({ kunci, label }) => (
          <Field key={kunci} id={kunci} label={label}>
            <input {...atributIsian(kunci)} value={String(i[kunci])} onChange={(e) => ubah({ [kunci]: e.target.value })} />
          </Field>
        ))}
        {kartu === 'kontrak' && (
          <>
            <Field id="nomor_sk" label="Nomor SK"><input {...atributIsian('nomor_sk')} value={i.nomor_sk} onChange={(e) => ubah({ nomor_sk: e.target.value })} /></Field>
            <Field id="nomor_pks" label="Nomor PKS"><input {...atributIsian('nomor_pks')} value={i.nomor_pks} onChange={(e) => ubah({ nomor_pks: e.target.value })} /></Field>
            <Field id="tanggal_pks" label="Tanggal PKS"><input {...atributIsian('tanggal_pks')} type="date" value={i.tanggal_pks} onChange={(e) => ubah({ tanggal_pks: e.target.value })} /></Field>
            <Field id="tanggal_mulai" label="Tanggal mulai" catatan={<p className="form-ket">Diperlukan untuk menyusun kurva S.</p>}>
              <input {...atributIsian('tanggal_mulai')} type="date" value={i.tanggal_mulai} onChange={(e) => ubah({ tanggal_mulai: e.target.value })} />
            </Field>
            <Field id="tanggal_selesai" label="Tanggal selesai" galat={galat('tanggal_selesai')}
              catatan={<p className="form-ket" role="status">{durasi ? `${durasi} hari kalender` : 'Durasi dihitung otomatis.'}</p>}>
              <input {...atributIsian('tanggal_selesai', galat('tanggal_selesai'))} type="date" value={selesai} onBlur={() => sentuh('tanggal_selesai')} onChange={(e) => setSelesai(e.target.value)} />
            </Field>
            <p className="form-ket">Nilai kontrak mengikuti total RAB (termasuk PPN), tidak perlu diketik.</p>
          </>
        )}
        {s.galat && <p className="field-error" role="alert">{s.galat}</p>}
      </div>
      <div className="panel-kaki">
        <button type="button" className="btn ml-auto" disabled={s.proses}
          onClick={async () => { if (!berubah || await tanya('Tutup form? Perubahan yang belum disimpan akan hilang.')) onTutup() }}>Batal</button>
        <button type="submit" className="btn btn-primary" disabled={s.proses}>{s.proses ? 'Menyimpan…' : 'Simpan'}</button>
      </div>
    </form>
  )
}

function KartuDataSekolah({ kartu, data, bisaUbah, onSimpan }: Props & { kartu: KartuIsian }) {
  const [buka, setBuka] = useState(false)
  const l = useLipat(`data-sekolah-${kartu}`)
  const kurang = kekuranganKartu(data, kartu).length
  const { judul } = KARTU_DATA[kartu]
  return (
    <section className={l.kelas} aria-label={judul}>
      <div className="panel-kepala">
        <JudulLipat judul={judul} l={l} />
        <span className={`badge ${kurang ? 'warn' : 'ok'}`}>{kurang ? `Kurang ${kurang}` : 'Lengkap'}</span>
        {buka && l.lipat && <span className="badge warn">Sedang diubah</span>}
        {bisaUbah && !buka && (
          <button type="button" className="btn btn-sm ml-auto" aria-label={`${kurang ? 'Lengkapi' : 'Ubah'} ${judul.toLowerCase()}`} onClick={() => { setBuka(true); l.atur(false) }}>
            {kurang ? 'Lengkapi' : 'Ubah'}
          </button>
        )}
      </div>
      <div id={l.idIsi} hidden={l.lipat}>
        {buka ? <FormKartu kartu={kartu} data={data} onSimpan={onSimpan} onTutup={() => setBuka(false)} />
          : <div className="panel-isi"><RincianKartu kartu={kartu} data={data} /></div>}
      </div>
    </section>
  )
}

function TabelPejabat({ data, bisaUbah, onSimpan }: Props) {
  // Hanya baris yang diketik yang disimpan di sini, supaya baris lain selalu mengikuti data server
  const [ketikan, setKetikan] = useState<Partial<Record<PeranPejabat, Pejabat>>>({})
  const [sudahKirim, setSudahKirim] = useState(false)
  const s = useSimpan(onSimpan)
  const l = useLipat('data-sekolah-pejabat')
  const hp = useLayarHp()
  const berubah = Object.keys(ketikan).length > 0
  usePenjagaKeluar(berubah, { simpan: () => simpan() })
  const isian: ProyekInput = { ...data, pejabat: { ...data.pejabat, ...ketikan } }
  const terisi = PERAN_PEJABAT.length - kekuranganKartu(data, 'pejabat').length
  const galat = galatKartu(isian, 'pejabat')
  const ubah = (p: PeranPejabat, u: Partial<Pejabat>) => setKetikan((k) => ({ ...k, [p]: { ...isian.pejabat[p], ...u } }))

  const isiNama = (p: PeranPejabat) => {
    const nama = isian.pejabat[p].nama
    const g = (sudahKirim || ketikan[p]) ? galat[`pejabat.${p}`] : undefined
    return (
      <>
        {bisaUbah ? <input {...atributIsian(`${p}-nama`, g)} aria-label={`Nama ${LABEL_PERAN[p]}`} placeholder={hp ? undefined : 'Nama'} value={nama} onChange={(e) => ubah(p, { nama: e.target.value })} />
          : nama || <span className="belum-diisi">Belum diisi</span>}
        {g && <p id={`${p}-nama-galat`} className="field-error">{g}</p>}
      </>
    )
  }
  const isiNip = (p: PeranPejabat) => bisaUbah
    ? <input id={`${p}-nip`} className="input" inputMode="numeric" aria-label={`NIP ${LABEL_PERAN[p]}`} placeholder={hp ? undefined : 'NIP'} value={isian.pejabat[p].nip} onChange={(e) => ubah(p, { nip: e.target.value })} />
    : isian.pejabat[p].nip || '-'

  const kirim = (e: FormEvent) => { e.preventDefault(); void simpan() }
  async function simpan(): Promise<boolean> {
    const kosong = PERAN_PEJABAT.find((p) => !data.pejabat[p].nama) ?? PERAN_PEJABAT[0]
    if (!lengkapDulu([!berubah, 'Belum ada yang diubah. Isi atau ubah dulu datanya di sini.', `#${kosong}-nama`])) return false
    flushSync(() => { l.atur(false); setSudahKirim(true) })
    fokusGalat(document.querySelector('form[aria-label="Pejabat sekolah"]'))
    return Object.keys(galat).length === 0 && s.jalankan('pejabat', isian, data, () => { setKetikan({}); setSudahKirim(false) })
  }

  return (
    <form className={l.kelas} onSubmit={kirim} noValidate aria-label="Pejabat sekolah">
      <div className="panel-kepala">
        <JudulLipat judul="Pejabat sekolah" l={l} />
        <span className={`badge ${terisi === PERAN_PEJABAT.length ? 'ok' : 'warn'}`}>{terisi} dari {PERAN_PEJABAT.length} terisi</span>
        {berubah && l.lipat && <span className="badge warn">Belum disimpan</span>}
        <p className="form-ket ml-auto">Untuk blok tanda tangan semua dokumen</p>
      </div>
      <div id={l.idIsi} hidden={l.lipat}>
        {hp ? (
          <ul className="divide-y" aria-label="Pejabat sekolah">
            {PERAN_PEJABAT.map((p) => (
              <li key={p} className="space-y-2 p-4">
                <div>
                  <h3 className="text-sm font-semibold">{LABEL_PERAN[p]}{p === 'kepala_sekolah' && <span aria-hidden="true"> *</span>}</h3>
                  <p className="form-ket">{TUGAS_PERAN[p]}</p>
                </div>
                {bisaUbah ? <>
                  <div><label className="label" htmlFor={`${p}-nama`}>Nama</label>{isiNama(p)}</div>
                  <div><label className="label" htmlFor={`${p}-nip`}>NIP</label>{isiNip(p)}</div>
                </> : <p className="text-sm">{isiNama(p)}{isian.pejabat[p].nip && <span className="num"> · NIP {isian.pejabat[p].nip}</span>}</p>}
              </li>
            ))}
          </ul>
        ) : (
        <div className="overflow-x-auto">
          <table className="tabel w-full text-sm" aria-label="Pejabat sekolah">
            <thead><tr><th className="tengah">No</th><th>Jabatan</th><th>Tugas</th><th className="tengah">Nama</th><th className="tengah">NIP</th></tr></thead>
            <tbody>
              {PERAN_PEJABAT.map((p, n) => (
                  <tr key={p}>
                    <td className="tengah">{n + 1}</td>
                    <td className="font-medium whitespace-nowrap">{LABEL_PERAN[p]}{p === 'kepala_sekolah' && <span aria-hidden="true"> *</span>}</td>
                    <td className="whitespace-nowrap">{TUGAS_PERAN[p]}</td>
                    <td style={{ minWidth: 220 }}>{isiNama(p)}</td>
                    <td style={{ minWidth: 200 }}>{isiNip(p)}</td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        <p className="form-ket panel-isi">Perencana dan pengawas yang belum diisi memakai nama akun yang ditugaskan di sekolah ini.</p>
        {bisaUbah && (
          <div className="panel-kaki">
            {s.galat && <p className="field-error" role="alert">{s.galat}</p>}
            <button type="submit" className="btn btn-primary ml-auto" disabled={s.proses}>{s.proses ? 'Menyimpan…' : 'Simpan pejabat'}</button>
          </div>
        )}
      </div>
    </form>
  )
}

export function DataSekolah(p: Props) {
  return (
    <>
      <div className="grid gap-4 items-start lg:grid-cols-3">{KARTU.map((k) => <KartuDataSekolah key={k} kartu={k} {...p} />)}</div>
      <TabelPejabat {...p} />
    </>
  )
}
