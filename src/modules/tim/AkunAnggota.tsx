// Team Leader membuat akun anggota sampai jadi, lalu mengirim info loginnya. Dipakai juga untuk kata sandi baru.
import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { namaMasuk, PESAN_USERNAME, usernameSah } from '../../../supabase/functions/tambah-anggota/validasi'
import { Dialog } from '../../layout/Dialog'
import { arahkan } from '../../layout/arahkan'
import { fokusGalat } from '../../lib/fokus-galat'
import { useToast } from '../../layout/Toast'
import { JABATAN, type Jabatan, type Pengguna, type Proyek } from '../../lib/db-types'
import { LABEL_JABATAN } from './akses-core'
import { alamatWeb, pesanAkun, sandiAcak, saranUsername } from './akun-core'
import { aturSandi, tambahAnggota } from './api'

function KolomSandi({ nilai, onUbah, galat }: { nilai: string; onUbah: (s: string) => void; galat?: string }) {
  return (
    <div>
      <label className="label" htmlFor="akun-sandi">Kata sandi</label>
      <div className="flex gap-2">
        <input id="akun-sandi" className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} value={nilai} aria-invalid={!!galat || undefined} aria-describedby="akun-sandi-ket" onChange={(e) => onUbah(e.target.value)} />
        <button type="button" className="btn shrink-0" onClick={() => onUbah(sandiAcak())}>Acak lagi</button>
      </div>
      <p id="akun-sandi-ket" className={galat ? 'field-error' : 'form-ket mt-1'}>{galat ?? 'Dibuatkan otomatis. Bisa diketik sendiri.'}</p>
    </div>
  )
}

/** Pesan siap kirim. Kata sandinya tidak disimpan di mana pun, jadi hanya tampil di sini. */
function KirimInfo({ judul, ringkas, nama, pesan, onTutup }: { judul: string; ringkas: string; nama: string; pesan: string; onTutup: () => void }) {
  const { tampilkan } = useToast()
  const [galat, setGalat] = useState<string | null>(null)
  async function salin() {
    try { await navigator.clipboard.writeText(pesan); setGalat(null); tampilkan({ teks: 'Pesan disalin.' }) }
    catch { setGalat('Tidak bisa menyalin otomatis. Blok teks pesannya, lalu salin.') }
  }
  return (
    <Dialog judul={judul} lebar="max-w-md" onTutup={onTutup}>
      <p className="badge ok" role="status">{ringkas}</p>
      <div>
        <p className="label">Pesan untuk {nama}</p>
        <p className="list-row text-sm whitespace-pre-line select-text" style={{ overflowWrap: 'anywhere' }}>{pesan}</p>
        <p className="form-ket mt-1">Kirim langsung ke orangnya, jangan ke grup. Kata sandi hanya tampil di sini sekali.</p>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn" onClick={() => void salin()}>Salin pesan</button>
        <a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(pesan)}`} target="_blank" rel="noreferrer">Kirim lewat WhatsApp</a>
      </div>
    </Dialog>
  )
}

export function DialogBuatAkun({ orang, sekolah, onTutup, onJadi }: { orang: Pengguna[]; sekolah: Pick<Proyek, 'id' | 'nama_sekolah'>[]; onTutup: () => void; onJadi: () => Promise<unknown> }) {
  const [nama, setNama] = useState('')
  const [jabatan, setJabatan] = useState<Jabatan | null>(null)
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set())
  /** null = masih mengikuti nama. */
  const [ketikan, setKetikan] = useState<string | null>(null)
  const [sandi, setSandi] = useState(sandiAcak)
  const [salah, setSalah] = useState<{ nama?: string; jabatan?: string; username?: string; sandi?: string }>({})
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [jadi, setJadi] = useState<{ nama: string; ringkas: string; pesan: string } | null>(null)
  const dipakai = new Set(orang.map((o) => namaMasuk(o.email)))
  const username = ketikan ?? saranUsername(nama, dipakai)

  async function kirim(e: FormEvent) {
    e.preventDefault()
    const n = nama.trim()
    const s = {
      ...(!n && { nama: 'Isi namanya' }),
      ...(!jabatan && { jabatan: 'Pilih perannya' }),
      ...(!usernameSah(username) ? { username: PESAN_USERNAME } : dipakai.has(username) && { username: 'Username sudah dipakai. Coba yang lain.' }),
      ...(sandi.length < 8 && { sandi: 'Minimal 8 karakter' }),
    }
    const form = e.currentTarget as HTMLFormElement
    flushSync(() => { setSalah(s); setGalat(null) })
    if (n && !jabatan) return arahkan('Pilih perannya dulu', '#akun-peran')
    if (Object.keys(s).length || !jabatan) return fokusGalat(form)
    setProses(true)
    const tugas = sekolah.filter((p) => pilih.has(p.id))
    try { await tambahAnggota({ nama: n, username, passwordSementara: sandi, jabatan, proyekIds: tugas.map((p) => p.id) }) }
    catch (err) {
      const pesan = err instanceof Error ? err.message : 'Gagal membuat akun'
      if (pesan.startsWith('Username')) setSalah({ username: pesan })
      else setGalat(pesan)
      setProses(false)
      return
    }
    // Akunnya sudah jadi: pesan ditampilkan dulu, penyegaran daftar tidak boleh menahannya
    setJadi({
      nama: n,
      ringkas: tugas.length ? `${LABEL_JABATAN[jabatan]} di ${tugas.length} sekolah, bisa langsung masuk` : `${LABEL_JABATAN[jabatan]}, belum ditugaskan ke sekolah`,
      pesan: pesanAkun({ nama: n, username, sandi, jabatan, sekolah: tugas.map((p) => p.nama_sekolah), web: alamatWeb(window.location) }),
    })
    void onJadi().catch(() => {})
  }
  if (jadi) return <KirimInfo judul={`Akun ${jadi.nama} sudah jadi`} {...jadi} onTutup={onTutup} />

  return (
    <Dialog judul="Buat akun anggota" lebar="max-w-md" onTutup={onTutup}>
      <form onSubmit={(e) => void kirim(e)} className="space-y-3" noValidate>
        <div>
          <label className="label" htmlFor="akun-nama">Nama</label>
          <input id="akun-nama" className="input" autoComplete="off" value={nama} aria-invalid={!!salah.nama || undefined} onChange={(e) => setNama(e.target.value)} />
          {salah.nama && <p className="field-error">{salah.nama}</p>}
        </div>
        <fieldset id="akun-peran">
          <legend className="label">Peran</legend>
          <div className="grid grid-cols-3 gap-2">{JABATAN.map((j) => <label key={j} className={`seg-btn cursor-pointer${jabatan === j ? ' is-active' : ''}`}><input type="radio" name="akun-peran" className="sr-only" checked={jabatan === j} onChange={() => setJabatan(j)} />{LABEL_JABATAN[j]}</label>)}</div>
          {salah.jabatan && <p className="field-error">{salah.jabatan}</p>}
        </fieldset>
        {sekolah.length > 0 && (
          <fieldset>
            <legend className="label">Bertugas di sekolah</legend>
            <div className="list-row overflow-auto" style={{ maxHeight: 176 }}>
              {sekolah.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm min-h-[40px] cursor-pointer">
                  <input type="checkbox" className="h-4 w-4 shrink-0" style={{ accentColor: 'var(--accent-primary)' }} checked={pilih.has(p.id)}
                    onChange={(e) => setPilih((s) => { const b = new Set(s); if (e.target.checked) b.add(p.id); else b.delete(p.id); return b })} />
                  {p.nama_sekolah}
                </label>
              ))}
            </div>
            <p className="form-ket mt-1">Boleh dikosongkan dan diatur nanti.</p>
          </fieldset>
        )}
        <div>
          <label className="label" htmlFor="akun-username">Username untuk masuk</label>
          <input id="akun-username" className="input" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} aria-invalid={!!salah.username || undefined} aria-describedby="akun-username-ket"
            onChange={(e) => setKetikan(e.target.value.toLowerCase().replace(/\s/g, ''))} />
          <p id="akun-username-ket" className={salah.username ? 'field-error' : 'form-ket mt-1'}>{salah.username ?? 'Terisi dari nama, bisa diganti. Huruf kecil dan angka, tanpa spasi.'}</p>
        </div>
        <KolomSandi nilai={sandi} onUbah={setSandi} galat={salah.sandi} />
        {galat && <p className="field-error" role="alert">{galat}</p>}
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Membuat…' : 'Buat akun'}</button></div>
      </form>
    </Dialog>
  )
}

/** Untuk anggota yang lupa kata sandi. */
export function DialogSandiBaru({ orang, onTutup }: { orang: Pengguna; onTutup: () => void }) {
  const [sandi, setSandi] = useState(sandiAcak)
  const [salah, setSalah] = useState<string>()
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [jadi, setJadi] = useState(false)
  async function kirim(e: FormEvent) {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    flushSync(() => { setGalat(null); setSalah(sandi.length < 8 ? 'Minimal 8 karakter' : undefined) })
    if (sandi.length < 8) return fokusGalat(form)
    setProses(true)
    try { await aturSandi(orang.id, sandi); setJadi(true) }
    catch (err) { setGalat(err instanceof Error ? err.message : 'Gagal mengatur kata sandi') }
    finally { setProses(false) }
  }
  if (jadi) return <KirimInfo judul={`Kata sandi ${orang.nama} sudah diganti`} ringkas="Kata sandi lama tidak berlaku lagi" nama={orang.nama} onTutup={onTutup}
    pesan={pesanAkun({ nama: orang.nama, username: namaMasuk(orang.email), sandi, web: alamatWeb(window.location) })} />
  return (
    <Dialog judul={`Kata sandi baru untuk ${orang.nama}`} lebar="max-w-md" onTutup={onTutup}>
      <form onSubmit={(e) => void kirim(e)} className="space-y-3" noValidate>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Kata sandi lama langsung tidak berlaku. Pekerjaan dan datanya tidak berubah.</p>
        <KolomSandi nilai={sandi} onUbah={setSandi} galat={salah} />
        {galat && <p className="field-error" role="alert">{galat}</p>}
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Simpan kata sandi'}</button></div>
      </form>
    </Dialog>
  )
}
