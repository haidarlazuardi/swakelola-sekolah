// Siapa bertugas di sekolah mana: satu tabel untuk semua sekolah. Seret orang ke kotak tugas,
// seret antar kotak untuk memindahkan, atau pilih orang lalu ketuk kotaknya. Sekolah yang dicentang diisi sekaligus.
import { lengkapDulu } from '../../layout/arahkan'
import { useState, type DragEvent, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Dialog } from '../../layout/Dialog'
import { GalatMuat } from '../../layout/GalatMuat'
import { useLayarHp } from '../../layout/useLayarHp'
import { JABATAN, type Jabatan, type Pengguna, type Proyek } from '../../lib/db-types'
import { useDaftarProyek } from '../proyek/api'
import { LABEL_JABATAN } from './akses-core'
import { useAnggotaKantor, usePenugasanSemua } from './api'
import { Avatar } from './Avatar'
import { bedaPetugas, jumlahSekolah, peranUtama, taruhOrang, tugasBaru, type Pegangan, type Petugas } from './petugas-core'
import type { SusunTim } from './useSusunTim'

const IKON = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const

export function PetugasSekolah({ pilihan, seret, onSeret, susun }: { pilihan: string | null; seret: Pegangan | null; onSeret: (p: Pegangan | null) => void; susun: SusunTim }) {
  const hp = useLayarHp()
  const qP = useDaftarProyek()
  const qA = useAnggotaKantor()
  const qT = usePenugasanSemua(true)
  const [cari, setCari] = useState('')
  const [kurangSaja, setKurangSaja] = useState(false)
  const [atas, setAtas] = useState<string | null>(null)
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set())
  const [atur, setAtur] = useState<{ proyek: Proyek; jabatan: Jabatan } | null>(null)
  if (qP.isLoading || qA.isLoading || qT.isLoading) return <div className="card animate-pulse h-32" aria-label="Memuat petugas" />
  if (!qP.data || !qA.data || !qT.data) return <GalatMuat teks="Petugas sekolah tidak bisa dimuat." />

  const semua = qP.data.filter((p) => !p.diarsipkan_pada)
  const tugas = qT.data
  const orang = new Map(qA.data.map((a) => [a.id, a]))
  const kandidat = qA.data.filter((a) => a.aktif && !a.team_leader)
  const berjalan = new Set(semua.map((p) => p.id))
  const beban = (id: string) => jumlahSekolah(tugas, id, berjalan)
  const isi = (p: string, j: Jabatan) => tugas.filter((t) => t.proyek_id === p && t.jabatan === j).flatMap((t) => orang.get(t.pengguna_id) ?? [])
  const kata = cari.trim().toLowerCase()
  const kurang = (p: Proyek) => JABATAN.some((j) => !isi(p.id, j).some((o) => o.aktif))
  const jumlahKurang = semua.filter(kurang).length
  const saring = kurangSaja && jumlahKurang > 0
  const tampil = semua.filter((p) => (!saring || kurang(p)) && (!kata || p.nama_sekolah.toLowerCase().includes(kata) || p.npsn.includes(kata) || JABATAN.some((j) => isi(p.id, j).some((o) => o.nama.toLowerCase().includes(kata)))))
  const terpilih = tampil.filter((p) => pilih.has(p.id)).map((p) => p.id)
  const centang = (id: string, ya: boolean) => setPilih((s) => { const b = new Set(s); if (ya) b.add(id); else b.delete(id); return b })
  const kotak = (p: Proyek) => <input type="checkbox" className="h-4 w-4" style={{ accentColor: 'var(--accent-primary)' }} aria-label={`Pilih ${p.nama_sekolah}`} checked={pilih.has(p.id)} onChange={(e) => centang(p.id, e.target.checked)} />
  const dipegang = seret ?? (pilihan ? { id: pilihan } : null)
  const bolehTaruh = !!dipegang && kandidat.some((o) => o.id === dipegang.id)
  const peran = (id: string) => { const o = orang.get(id); return o ? peranUtama(o, tugas) : null }
  const peranPegang = dipegang ? peran(dipegang.id) : null
  /** Menaruh orang baru di salah satu sekolah yang dicentang mengisi semua yang dicentang. */
  const taruh = (g: Pegangan, p: Proyek, j: Jabatan) => {
    const ids = !g.asal && terpilih.includes(p.id) ? terpilih : [p.id]
    const x = taruhOrang(tugas, g, ids, j)
    if (!x) return
    const nama = orang.get(g.id)?.nama ?? ''
    void susun(x.tambah, x.cabut, `${nama} ${g.asal ? 'dipindah jadi' : 'jadi'} ${LABEL_JABATAN[j].toLowerCase()} ${ids.length > 1 ? `${x.tambah.length} sekolah` : p.nama_sekolah}`)
    if (ids.length > 1) setPilih(new Set())
  }
  const sel = (p: Proyek, j: Jabatan) => {
    const xs = isi(p.id, j)
    const kunci = `${p.id}-${j}`
    const jabatan = LABEL_JABATAN[j].toLowerCase()
    const sudah = !!dipegang && xs.some((o) => o.id === dipegang.id)
    const siap = bolehTaruh && !sudah
    /** Kolom yang sesuai peran utamanya ditonjolkan; kolom lain tetap bisa. */
    const cocok = siap && (!peranPegang || peranPegang === j)
    const nama = dipegang ? orang.get(dipegang.id)?.nama : ''
    return (
      <div className={`kotak-tugas${cocok ? ' is-siap' : ''}${siap && atas === kunci ? ' is-atas' : ''}${xs.length ? '' : ' is-kosong'}`}
        onDragOver={(e: DragEvent) => { if (!seret || !siap) return; e.preventDefault(); if (atas !== kunci) setAtas(kunci) }}
        onDragLeave={(e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAtas(null) }}
        onDrop={(e: DragEvent) => { if (!seret || !siap) return; e.preventDefault(); setAtas(null); onSeret(null); taruh(seret, p, j) }}>
        {xs.map((o) => {
          const tugasnya: Petugas = { proyek_id: p.id, pengguna_id: o.id, jabatan: j }
          const bisaSeret = o.aktif && !o.team_leader
          return (
            <span key={o.id} className={`chip-orang${bisaSeret ? ' bisa-seret' : ''}${seret?.asal && seret.id === o.id && seret.asal.proyek_id === p.id && seret.asal.jabatan === j ? ' is-seret' : ''}`} draggable={bisaSeret}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', o.nama); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => onSeret({ id: o.id, asal: tugasnya })) }}
              onDragEnd={() => { onSeret(null); setAtas(null) }}>
              <Avatar id={o.id} nama={o.nama} /><span className="min-w-0">{o.nama}{!o.aktif && ' (nonaktif)'}</span>
              <button type="button" className="chip-lepas" aria-label={`Lepas ${o.nama} dari ${jabatan} ${p.nama_sekolah}`} onClick={() => void susun([], [tugasnya], `${o.nama} dilepas dari ${jabatan} ${p.nama_sekolah}`)}><X {...IKON} /></button>
            </span>
          )
        })}
        {!seret && siap
          ? <button type="button" className={`btn btn-sm${cocok ? '' : ' btn-ghost'}`} aria-label={`Tugaskan ${nama} sebagai ${jabatan} ${p.nama_sekolah}`} onClick={() => taruh({ id: dipegang!.id }, p, j)}>{cocok ? 'Taruh di sini' : <Plus {...IKON} />}</button>
          : <button type="button" className="btn btn-sm btn-ghost tombol-isi" aria-label={`Atur ${jabatan} ${p.nama_sekolah}: ${xs.map((o) => o.nama).join(', ') || 'belum ada'}`} onClick={() => setAtur({ proyek: p, jabatan: j })}><Plus {...IKON} />{xs.length ? null : 'Isi'}</button>}
      </div>
    )
  }
  return (
    <section className="card panel" aria-label="Petugas per sekolah">
      <div className="panel-kepala"><h2 className="font-semibold mr-auto">Petugas per sekolah</h2><span className="form-ket">{semua.length} sekolah</span></div>
      {semua.length === 0 ? <p className="panel-isi text-sm">Belum ada proyek.</p> : <>
        <div className="p-3 space-y-3">
          <p className="form-ket">{hp ? 'Pilih orang di atas, lalu ketuk kotak tugasnya.' : 'Seret orang ke kotak tugas, atau seret antar kotak untuk memindahkan. Centang beberapa sekolah untuk mengisi sekaligus.'}</p>
          <div className="flex flex-wrap items-end gap-2">
          <div className="grow"><label className="label" htmlFor="pt-cari">Cari</label><input id="pt-cari" className="input" placeholder="Nama sekolah, NPSN, atau orang" value={cari} onChange={(e) => setCari(e.target.value)} /></div>
          {jumlahKurang > 0 && <button type="button" className={`seg-btn${saring ? ' is-active' : ''}`} aria-pressed={saring} onClick={() => setKurangSaja((x) => !x)}>Belum lengkap ({jumlahKurang})</button>}
          </div>
          {terpilih.length > 0 && <TugaskanBanyak peran={peran} jumlah={terpilih.length} kandidat={kandidat} beban={beban} onBatal={() => setPilih(new Set())}
            onTugaskan={(id, j) => { const t = tugasBaru(tugas, terpilih, id, j); if (t.length) void susun(t, [], `${orang.get(id)?.nama ?? ''} jadi ${LABEL_JABATAN[j].toLowerCase()} ${t.length} sekolah`); setPilih(new Set()) }} />}
        </div>
        {tampil.length === 0 ? <p className="panel-isi text-sm">Tidak ada sekolah yang cocok.</p> : hp ? (
          <ul className="space-y-2 px-3 pb-3">
            {tampil.map((p) => (
              <li key={p.id} className="list-row space-y-1 text-sm">
                <label className="flex items-center gap-2 font-semibold">{kotak(p)}<span className="min-w-0">{p.nama_sekolah}</span></label>
                {JABATAN.map((j) => <div key={j}><p className="form-ket">{LABEL_JABATAN[j]}</p>{sel(p, j)}</div>)}
              </li>
            ))}
          </ul>
        ) : (
          <div className="lembar-gulir">
            <table className="tabel tabel-tim w-full text-sm" aria-label="Petugas per sekolah">
              <thead><tr>
                <th className="kolom-pilih"><input type="checkbox" className="h-4 w-4" style={{ accentColor: 'var(--accent-primary)' }} aria-label="Pilih semua sekolah" checked={terpilih.length === tampil.length} onChange={(e) => setPilih(new Set(e.target.checked ? tampil.map((p) => p.id) : []))} /></th>
                <th scope="col">Sekolah</th>{JABATAN.map((j) => <th key={j} scope="col">{LABEL_JABATAN[j]}</th>)}
              </tr></thead>
              <tbody>{tampil.map((p) => (
                <tr key={p.id} className={pilih.has(p.id) ? 'is-pilih' : undefined}><td className="kolom-pilih">{kotak(p)}</td><td className="font-medium">{p.nama_sekolah}</td>{JABATAN.map((j) => <td key={j}>{sel(p, j)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </>}
      {atur && <DialogPetugas peran={peran} proyek={atur.proyek} jabatan={atur.jabatan} kandidat={kandidat} tugas={tugas} beban={beban} lama={isi(atur.proyek.id, atur.jabatan)} onTutup={() => setAtur(null)} susun={susun} />}
    </section>
  )
}

function TugaskanBanyak({ peran, jumlah, kandidat, beban, onTugaskan, onBatal }: { peran: (id: string) => Jabatan | null; jumlah: number; kandidat: Pengguna[]; beban: (id: string) => number; onTugaskan: (id: string, j: Jabatan) => void; onBatal: () => void }) {
  const [id, setId] = useState('')
  const [j, setJ] = useState<Jabatan>('pengawas')
  function kirim(e: FormEvent) {
    e.preventDefault()
    if (!lengkapDulu([!id, kandidat.length ? 'Pilih orangnya dulu' : 'Belum ada anggota. Tambahkan dulu lewat tombol Buat akun anggota.', '#tb-orang'])) return
    onTugaskan(id, j)
  }
  return (
    <form className="grup-form grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end" aria-label="Tugaskan ke sekolah terpilih" noValidate onSubmit={kirim}>
      <p className="font-semibold text-sm sm:col-span-3" role="status">{jumlah} sekolah dipilih</p>
      <div><label className="label" htmlFor="tb-orang">Orang</label><select id="tb-orang" className="input" value={id} onChange={(e) => { setId(e.target.value); const p = peran(e.target.value); if (p) setJ(p) }}><option value="">Pilih orang</option>{kandidat.map((o) => <option key={o.id} value={o.id}>{o.nama} ({beban(o.id)} sekolah)</option>)}</select></div>
      <div><label className="label" htmlFor="tb-jabatan">Sebagai</label><select id="tb-jabatan" className="input" value={j} onChange={(e) => setJ(e.target.value as Jabatan)}>{JABATAN.map((x) => <option key={x} value={x}>{LABEL_JABATAN[x]}</option>)}</select></div>
      <div className="flex gap-2"><button type="submit" className="btn btn-primary" >Tugaskan</button><button type="button" className="btn" onClick={onBatal}>Batal</button></div>
    </form>
  )
}

function DialogPetugas({ peran, proyek, jabatan, kandidat, tugas, lama, beban, onTutup, susun }: {
  peran: (id: string) => Jabatan | null; proyek: Proyek; jabatan: Jabatan; kandidat: Pengguna[]; tugas: Petugas[]; lama: Pengguna[]; beban: (id: string) => number; onTutup: () => void; susun: SusunTim
}) {
  const [pilih, setPilih] = useState(lama.map((o) => o.id))
  // Yang sudah bertugas tetap tampil walau nonaktif atau sekarang Team Leader, supaya bisa dicabut
  const urut = (o: Pengguna) => (peran(o.id) === jabatan ? 0 : 1)
  const daftar = [...kandidat, ...lama.filter((o) => !kandidat.some((k) => k.id === o.id))].sort((a, b) => urut(a) - urut(b))
  function kirim(e: FormEvent) {
    e.preventDefault()
    if (!lengkapDulu([!daftar.length, 'Tutup jendela ini, lalu tambahkan anggota dulu.', '#ptg-kosong'])) return
    const { tambah, cabut } = bedaPetugas(tugas, proyek.id, jabatan, pilih)
    if (tambah.length || cabut.length) void susun(tambah, cabut, `${LABEL_JABATAN[jabatan]} ${proyek.nama_sekolah} diperbarui`)
    onTutup()
  }
  return (
    <Dialog judul={`${LABEL_JABATAN[jabatan]} ${proyek.nama_sekolah}`} lebar="max-w-md" onTutup={onTutup}>
      <form className="space-y-3" onSubmit={kirim}>
        {daftar.length === 0 ? <p id="ptg-kosong" className="text-sm">Belum ada anggota. Tambahkan dulu lewat tombol Buat akun anggota.</p> : (
          <ul className="space-y-1">{daftar.map((o) => (
            <li key={o.id}><label className="list-row flex items-center gap-3 cursor-pointer text-sm">
              <input type="checkbox" className="h-4 w-4" style={{ accentColor: 'var(--accent-primary)' }} checked={pilih.includes(o.id)} onChange={(e) => setPilih((x) => (e.target.checked ? [...x, o.id] : x.filter((y) => y !== o.id)))} />
              <span className="mr-auto min-w-0">{o.nama}{!o.aktif && <span className="badge bad ml-2">Nonaktif</span>}</span><span className="form-ket">{peran(o.id) && `${LABEL_JABATAN[peran(o.id)!]} · `}{beban(o.id)} sekolah</span>
            </label></li>
          ))}</ul>
        )}
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onTutup}>Batal</button><button type="submit" className="btn btn-primary">Simpan</button></div>
      </form>
    </Dialog>
  )
}
