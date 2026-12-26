// Papan tim: anggota di kiri, sekolah di kanan. Menugaskan = menyeret orang ke kotak tugas.
import { lengkapDulu } from '../../layout/arahkan'
import { useEffect, useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { tanya } from '../../layout/Tanya'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { Dialog } from '../../layout/Dialog'
import { useToast } from '../../layout/Toast'
import { JABATAN, type Jabatan, type Pengguna } from '../../lib/db-types'
import { useDaftarProyek } from '../proyek/api'
import { aturSandi, gantiPetugas, setAktif, setPeranUtama, setTeamLeader, tambahAnggota, useAktivitasAnggota, useAnggotaKantor, usePenugasanSemua } from './api'
import { LABEL_JABATAN } from './akses-core'
import { DaftarOrang, type Kelompok } from './DaftarOrang'
import { jumlahSekolah, peranUtama, type Pegangan } from './petugas-core'
import { PetugasSekolah } from './PetugasSekolah'
import { StrukturTim } from './StrukturTim'
import { TimBawaan } from './TimBawaan'
import { useSusunTim } from './useSusunTim'

export function HalamanAnggota() {
  const { pengguna } = useSesi()
  const qc = useQueryClient()
  const q = useAnggotaKantor()
  const [galat, setGalat] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const tl = !!pengguna?.team_leader
  const aktivitas = useAktivitasAnggota(tl).data
  const tugas = usePenugasanSemua(tl).data ?? []
  const berjalan = new Set((useDaftarProyek().data ?? []).filter((p) => !p.diarsipkan_pada).map((p) => p.id))
  const beban = (id: string) => jumlahSekolah(tugas, id, berjalan)
  const [ganti, setGanti] = useState<Pengguna | null>(null)
  const [reset, setReset] = useState<Pengguna | null>(null)
  const [tambah, setTambah] = useState(false)
  const susun = useSusunTim()
  const [alamat, setAlamat] = useSearchParams()
  const struktur = alamat.get('tab') === 'struktur'
  const { tampilkan } = useToast()
  /** Orang yang diketuk, menunggu kotak tugasnya diketuk. */
  const [pilihan, setPilihan] = useState<string | null>(null)
  const [seret, setSeret] = useState<Pegangan | null>(null)
  useEffect(() => {
    if (!pilihan) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPilihan(null) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [pilihan])

  if (!pengguna || !tl) return <p className="text-sm">Hanya Team Leader yang bisa mengelola anggota.</p>

  async function ubah(tanyaan: string, opsi: { ya: string; bahaya?: boolean }, kerjakan: () => Promise<void>) {
    if (await tanya(tanyaan, opsi)) await simpan(kerjakan)
  }
  async function simpan(kerjakan: () => Promise<void>) {
    setGalat(null); setInfo(null)
    try {
      await kerjakan()
      await qc.invalidateQueries({ queryKey: ['anggota'] })
    } catch (err) {
      setGalat(err instanceof Error ? err.message : 'Gagal menyimpan')
    }
  }
  const ubahAktif = (o: Pengguna) => {
    const n = beban(o.id)
    return ubah(o.aktif
      ? `Nonaktifkan ${o.nama}? Ia tidak bisa membuka proyek apa pun sampai diaktifkan lagi.${n ? ` Ia masih bertugas di ${n} sekolah; pakai "Ganti dengan orang lain" dulu supaya tugasnya ada yang meneruskan.` : ''}`
      : `Aktifkan lagi ${o.nama}?`, { ya: o.aktif ? 'Nonaktifkan' : 'Aktifkan', bahaya: o.aktif }, () => setAktif(o.id, !o.aktif))
  }
  const ubahPeran = (o: Pengguna) => ubah(o.team_leader
    ? `Cabut peran Team Leader ${o.nama}? Ia hanya bisa membuka sekolah yang ditugaskan kepadanya.`
    : `Jadikan ${o.nama} Team Leader? Ia bisa melihat dan mengatur semua proyek, tim, dan Keuangan Team Leader.`,
  { ya: o.team_leader ? 'Cabut' : 'Jadikan', bahaya: o.team_leader }, () => setTeamLeader(o.id, !o.team_leader))
  const beriPeran = (o: Pengguna, j: Jabatan) => simpan(async () => {
    const lama = o.jabatan_utama ?? null
    await setPeranUtama(o.id, j)
    tampilkan({ teks: `Peran utama ${o.nama} sekarang ${LABEL_JABATAN[j]}`, durasi: 6000, aksi: { label: 'Urungkan', jalankan: () => void simpan(() => setPeranUtama(o.id, lama)) } })
  })

  const pindah = async (o: Pengguna, ke: Kelompok) => {
    if (ke === 'nonaktif' || !o.aktif) return ubahAktif(o)
    if (ke === 'tl' || ke === 'tanpa') return ubahPeran(o)
    if (!o.team_leader) return beriPeran(o, ke)
    return ubah(`Cabut peran Team Leader ${o.nama} dan jadikan ${LABEL_JABATAN[ke]}? Ia hanya bisa membuka sekolah yang ditugaskan kepadanya.`, { ya: 'Cabut', bahaya: true }, async () => { await setTeamLeader(o.id, false); await setPeranUtama(o.id, ke) })
  }
  const semua = q.data ?? []
  const lepas = () => {
    const t = seret?.asal
    setSeret(null)
    if (t) void susun([], [t], `${semua.find((o) => o.id === t.pengguna_id)?.nama ?? 'Petugas'} dilepas dari ${LABEL_JABATAN[t.jabatan].toLowerCase()}`)
  }
  const terpilih = semua.find((o) => o.id === pilihan)

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold">Pengaturan tim</h1>
          <p className="form-ket">Atur siapa bertugas di sekolah mana, dan siapa saja anggota kantor.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setInfo(null); setGalat(null); setTambah(true) }}><UserPlus aria-hidden="true" /> Tambah anggota</button>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {info && <p className="badge ok" role="status">{info}</p>}
      <div role="tablist" aria-label="Tampilan tim" className="flex flex-wrap gap-2">
        {([[false, 'Atur petugas'], [true, 'Struktur dan tugas']] as const).map(([s, l]) => <button key={l} role="tab" type="button" aria-selected={struktur === s} className={`seg-btn${struktur === s ? ' is-active' : ''}`} onClick={() => { setPilihan(null); setAlamat(s ? { tab: 'struktur' } : {}, { replace: true }) }}>{l}</button>)}
      </div>
      {struktur ? <StrukturTim /> : <div className="papan-tim">
        <section className="card panel papan-tim-orang" aria-label="Anggota kantor">
          <div className="panel-kepala"><h2 className="font-semibold mr-auto">Anggota kantor</h2><span className="form-ket">{semua.length} orang</span></div>
          <DaftarOrang orang={semua} saya={pengguna.id} peran={(o) => peranUtama(o, tugas)} beban={beban} aktivitas={aktivitas} pilihan={pilihan} seret={seret} onPilih={setPilihan} onSeret={setSeret} onLepas={lepas} onPindah={(o, ke) => void pindah(o, ke)}
            onGanti={(o) => { setInfo(null); setGalat(null); setGanti(o) }} onSandi={(o) => { setInfo(null); setGalat(null); setReset(o) }} />
        </section>
        <div className="space-y-4">
          <TimBawaan orang={semua} pilihan={pilihan} seret={seret} onSeret={setSeret} />
          <PetugasSekolah pilihan={pilihan} seret={seret} onSeret={setSeret} susun={susun} />
        </div>
      </div>}
      {terpilih && <div className="bilah-pilih" role="status"><span><strong>{terpilih.nama}</strong> dipilih. Ketuk kotak tugasnya.</span><button type="button" className="btn btn-sm" onClick={() => setPilihan(null)}>Selesai</button></div>}
      {tambah && <DialogTambah onTutup={() => setTambah(false)} onSelesai={async (nama) => { setTambah(false); setInfo(`${nama} ditambahkan. Berikan kata sandi sementara kepadanya.`); await qc.invalidateQueries({ queryKey: ['anggota'] }) }} />}
      {ganti && <DialogGanti orang={ganti} jumlah={beban(ganti.id)} pilihan={(q.data ?? []).filter((o) => o.aktif && !o.team_leader && o.id !== ganti.id)} onTutup={() => setGanti(null)}
        onSelesai={async (ke) => { setInfo(`Tugas ${ganti.nama} sudah dipindah ke ${ke}.`); setGanti(null); await Promise.all([qc.invalidateQueries({ queryKey: ['penugasan'] }), qc.invalidateQueries({ queryKey: ['tim-bawaan'] })]) }} />}
      {reset && <DialogSandi orang={reset} onTutup={() => setReset(null)} onSelesai={() => { setInfo(`Kata sandi ${reset.nama} sudah diganti. Sampaikan kata sandi sementaranya, lalu minta ia menggantinya sendiri.`); setReset(null) }} />}
    </section>
  )
}

/** Pindahkan semua tugas satu orang ke orang lain. */
function DialogGanti({ orang, jumlah, pilihan, onTutup, onSelesai }: { orang: Pengguna; jumlah: number; pilihan: Pengguna[]; onTutup: () => void; onSelesai: (nama: string) => Promise<void> }) {
  const [ke, setKe] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  async function kirim(e: FormEvent) {
    e.preventDefault()
    const baru = pilihan.find((o) => o.id === ke)
    if (!lengkapDulu([!baru, 'Pilih penggantinya', '#ganti-ke']) || !baru) return
    setGalat(null); setProses(true)
    try { await gantiPetugas(orang.id, baru.id); await onSelesai(baru.nama) }
    catch (err) { setGalat(err instanceof Error ? err.message : 'Gagal mengganti'); setProses(false) }
  }
  return (
    <Dialog judul={`Ganti ${orang.nama}`} lebar="max-w-md" onTutup={onTutup}>
      <form onSubmit={(e) => void kirim(e)} className="space-y-3" noValidate>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tugas di {jumlah} sekolah pindah ke penggantinya dengan jabatan yang sama. Data yang sudah diisi {orang.nama} tetap ada.</p>
        <div>
          <label className="label" htmlFor="ganti-ke">Pengganti</label>
          <select id="ganti-ke" className="input" value={ke} aria-invalid={!!galat || undefined} onChange={(e) => setKe(e.target.value)}><option value="">Pilih orang</option>{pilihan.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}</select>
          {galat && <p className="field-error" role="alert">{galat}</p>}
        </div>
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Memindahkan…' : 'Pindahkan tugas'}</button></div>
      </form>
    </Dialog>
  )
}

/** Kata sandi sementara baru untuk anggota yang lupa. */
function DialogSandi({ orang, onTutup, onSelesai }: { orang: Pengguna; onTutup: () => void; onSelesai: () => void }) {
  const [sandi, setSandi] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  async function kirim(e: FormEvent) {
    e.preventDefault()
    if (!lengkapDulu([sandi.length < 8, 'Minimal 8 karakter', '#reset-sandi'])) return
    setGalat(null); setProses(true)
    try { await aturSandi(orang.id, sandi); onSelesai() }
    catch (err) { setGalat(err instanceof Error ? err.message : 'Gagal mengatur kata sandi') }
    finally { setProses(false) }
  }
  return (
    <Dialog judul={`Atur kata sandi ${orang.nama}`} lebar="max-w-md" onTutup={onTutup}>
      <form onSubmit={kirim} className="space-y-3" noValidate>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Kata sandi lama langsung tidak berlaku. Pekerjaan dan datanya tidak berubah.</p>
        <div>
          <label className="label" htmlFor="reset-sandi">Kata sandi sementara baru</label>
          <input id="reset-sandi" className="input" autoComplete="new-password" value={sandi} aria-invalid={!!galat || undefined} onChange={(e) => setSandi(e.target.value)} />
          {galat && <p className="field-error" role="alert">{galat}</p>}
        </div>
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Menyimpan…' : 'Simpan kata sandi'}</button></div>
      </form>
    </Dialog>
  )
}

function DialogTambah({ onTutup, onSelesai }: { onTutup: () => void; onSelesai: (nama: string) => Promise<void> }) {
  const [nama, setNama] = useState('')
  const [email, setEmail] = useState('')
  const [sandi, setSandi] = useState('')
  const [jabatan, setJabatan] = useState<Jabatan | null>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  async function kirim(e: FormEvent) {
    e.preventDefault()
    if (!lengkapDulu([!nama.trim(), 'Isi nama dulu', '#ang-nama'], [!jabatan, 'Pilih peran utamanya dulu', '#ang-peran'],
      [!/^\S+@\S+$/.test(email.trim()), 'Isi alamat email yang lengkap', '#ang-email'], [sandi.length < 8, 'Isi kata sandi sementara, minimal 8 karakter', '#ang-sandi']) || !jabatan) return
    setGalat(null); setProses(true)
    try { await tambahAnggota({ jabatan, nama: nama.trim(), email: email.trim(), passwordSementara: sandi }); await onSelesai(nama.trim()) }
    catch (err) { setGalat(err instanceof Error ? err.message : 'Gagal menambah anggota'); setProses(false) }
  }
  return (
    <Dialog judul="Tambah anggota" lebar="max-w-md" onTutup={onTutup}>
      <form onSubmit={(e) => void kirim(e)} className="space-y-3" noValidate>
        <div><label className="label" htmlFor="ang-nama">Nama</label><input id="ang-nama" className="input" value={nama} onChange={(e) => setNama(e.target.value)} /></div>
        <fieldset id="ang-peran">
          <legend className="label">Peran utama</legend>
          <div className="grid grid-cols-3 gap-2">{JABATAN.map((j) => <label key={j} className={`seg-btn cursor-pointer${jabatan === j ? ' is-active' : ''}`}><input type="radio" name="ang-peran" className="sr-only" checked={jabatan === j} onChange={() => setJabatan(j)} />{LABEL_JABATAN[j]}</label>)}</div>
          <p className="form-ket mt-1">Bisa diganti kapan saja, dan boleh ditugaskan sebagai peran lain di sekolah tertentu.</p>
        </fieldset>
        <div><label className="label" htmlFor="ang-email">Email</label><input id="ang-email" type="email" className="input" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="ang-sandi">Kata sandi sementara</label><input id="ang-sandi" className="input" autoComplete="new-password" value={sandi} onChange={(e) => setSandi(e.target.value)} /></div>
        {galat && <p className="field-error" role="alert">{galat}</p>}
        <div className="flex justify-end"><button type="submit" className="btn btn-primary" disabled={proses}>{proses ? 'Memproses…' : 'Simpan anggota'}</button></div>
      </form>
    </Dialog>
  )
}
