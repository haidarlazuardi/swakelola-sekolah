// Smart Gallery ala RumpakaSupervisor: panel samping berisi grup (minggu proyek, grup sendiri) dan tujuan kirim; foto
// bisa dipilih banyak atau diseret ke laporan harian, laporan mingguan, grup, atau backup volume.
import { arahkan, lengkapDulu } from '../../layout/arahkan'
import { useState, type DragEvent, type ReactNode } from 'react'
import { simpanCco } from '../cco/api-cco'
import { nomorCco } from '../cco/cco-core'
import { useQueryClient } from '@tanstack/react-query'
import type { Foto, StatusCcoDok } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { Dialog } from '../../layout/Dialog'
import { aturTanggalLaporan, buatGrup, keluarGrup, masukGrup, pakaiCco, pakaiItem, pakaiTanggal, type FotoGrup, type FotoGrupIsi } from './api-galeri'
import { grupMinggu, namaCco, pemakaianFoto, tanggalFoto, tanggalSingkat } from './galeri-grup-core'
import { mingguKe, rentangMinggu } from './progres-core'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'
import { hariIniIso } from './ringkas'

type Tujuan = { jenis: 'pilih' } | { jenis: 'harian' } | { jenis: 'mingguan'; minggu?: number } | { jenis: 'grup' } | { jenis: 'backup' } | { jenis: 'cco' }
const TUJUAN = [
  { jenis: 'harian', teks: 'Laporan harian' }, { jenis: 'mingguan', teks: 'Laporan mingguan' }, { jenis: 'cco', teks: 'CCO' }, { jenis: 'backup', teks: 'Backup volume' }, { jenis: 'grup', teks: 'Grup' },
] as const
type CcoTujuan = { id: string; nomor: string; tanggal: string; status: StatusCcoDok }
const geser = (t: string, n: number) => { const [y, m, d] = t.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }

export function GaleriPintar(p: {
  proyekId: string
  foto: Foto[]
  url: Map<string, string> | undefined
  mulai: string | null
  nMinggu: number
  menu: { id: string; nama: string; urutan: number }[]
  item: { id: string; menu_id: string; uraian: string }[]
  grup: { grup: FotoGrup[]; isi: FotoGrupIsi[] }
  /** CCO proyek; yang sudah disetujui terkunci dan tidak ditawarkan. */
  cco: CcoTujuan[]
  boleh: boolean
  /** Tanggal yang sudah punya laporan harian; kosong = pemakaian foto belum diketahui (masih dimuat). */
  tanggalLaporan?: ReadonlySet<string>
  tampilan: 'grup' | 'semua'
  label: (f: Foto) => string
  onBuka: (f: Foto) => void
}) {
  const qc = useQueryClient()
  const [pilih, setPilih] = useState<Set<string>>(new Set())
  const [fokus, setFokus] = useState<{ jenis: 'minggu'; n: number } | { jenis: 'grup'; id: string } | { jenis: 'belum' } | null>(null)
  const [seret, setSeret] = useState<string[] | null>(null)
  const [tujuan, setTujuan] = useState<(Tujuan & { ids: string[] }) | null>(null)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [grupBaru, setGrupBaru] = useState(false)
  const dipakai = (f: Foto) => (p.tanggalLaporan ? pemakaianFoto(f, p.tanggalLaporan) : null)
  const belum = p.foto.filter((f) => dipakai(f)?.length === 0).sort((a, b) => tanggalFoto(b).localeCompare(tanggalFoto(a)) || b.dibuat_pada.localeCompare(a.dibuat_pada))
  // Foto yang belum dipakai punya kelompok sendiri di atas, jadi tidak diulang di minggunya
  const perMinggu = grupMinggu(p.foto.filter((f) => dipakai(f)?.length !== 0), p.mulai)
  const isiGrup = (id: string) => p.foto.filter((f) => p.grup.isi.some((x) => x.grup_id === id && x.foto_id === f.id))
  const namaMinggu = (n: number) => (n === 0 ? (p.mulai ? 'Sebelum mulai' : 'Tanpa minggu') : `Minggu ke-${n}`)
  const segarkan = () => Promise.all([qc.invalidateQueries({ queryKey: ['foto', p.proyekId] }), qc.invalidateQueries({ queryKey: ['foto-grup', p.proyekId] }), qc.invalidateQueries({ queryKey: ['cco', p.proyekId] })])

  async function jalankan(aksi: () => Promise<unknown>, teks: string) {
    setPesan(null)
    try { await aksi(); await segarkan(); setPilih(new Set()); setTujuan(null); setPesan({ ok: true, teks }) }
    catch (e) { setPesan({ ok: false, teks: e instanceof Error ? e.message : 'Gagal menyimpan' }) }
  }
  /** CCO langsung masuk tanpa ditanya: ke satu-satunya CCO yang terbuka, atau ke draf baru bila belum ada. */
  function kirimKe(jenis: Tujuan['jenis'], ids: string[]) {
    const terbuka = p.cco.filter((c) => c.status !== 'disetujui')
    if (jenis !== 'cco' || terbuka.length > 1) return setTujuan({ jenis, ids })
    const c = terbuka[0]
    if (c) return void jalankan(() => pakaiCco(p.proyekId, ids, c.id), `${ids.length} foto masuk ${namaCco(c)}.`)
    const nomor = nomorCco(p.cco)
    void jalankan(() => simpanCco({ proyek_id: p.proyekId, nomor, tanggal: hariIniIso(), alasan: '', status: 'draf', foto: ids }, []), `${ids.length} foto masuk draf baru ${nomor}.`)
  }
  const alih = (ids: string[], nyala: boolean) => setPilih((s) => { const x = new Set(s); for (const id of ids) { if (nyala) x.add(id); else x.delete(id) } return x })
  const terpilih = p.foto.filter((f) => pilih.has(f.id)).map((f) => f.id)

  // Seret: foto yang diseret ikut semua yang sudah dicentang (bila ia salah satunya).
  const mulaiSeret = (e: DragEvent, id: string) => { setSeret(pilih.has(id) ? terpilih : [id]); try { e.dataTransfer.setData('text/plain', id) } catch { /* abaikan */ } }
  const target = (aksi: (ids: string[]) => void) => p.boleh ? {
    onDragOver: (e: DragEvent) => { if (seret) e.preventDefault() },
    onDrop: (e: DragEvent) => { if (!seret) return; e.preventDefault(); const ids = seret; setSeret(null); aksi(ids) },
  } : {}

  const ubin = (f: Foto) => {
    const teks = p.label(f)
    const src = p.url?.get(f.path_thumb)
    const dipilih = pilih.has(f.id)
    const pakai = dipakai(f)
    return (
      <li key={f.id} className="relative" draggable={p.boleh ? true : undefined} onDragStart={(e) => mulaiSeret(e, f.id)} onDragEnd={() => setSeret(null)}
        style={dipilih ? { outline: '2px solid var(--accent-primary)', borderRadius: 6 } : undefined}>
        <button type="button" className="block w-full text-left" aria-label={`Buka foto ${teks}`} onClick={() => p.onBuka(f)}>
          {src ? <img src={src} alt={teks} loading="lazy" className="aspect-square w-full rounded object-cover" />
            : <div className="aspect-square w-full animate-pulse rounded" style={{ background: 'var(--bg-hover)' }} />}
          <span className="mt-1 block truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{teks || 'Tanpa keterangan'}</span>
          <span className="block text-xs num text-left" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(tanggalFoto(f))}{f.tanggal_laporan && ' (dipindah)'}</span>
          {pakai && <span className={`badge ${pakai.length ? 'ok' : ''}`} title={pakai.join(', ') || undefined}>{pakai.length ? pakai[0] : 'Belum dipakai'}{pakai.length > 1 && ` +${pakai.length - 1}`}</span>}
        </button>
        {p.boleh && (
          <input type="checkbox" className="absolute left-1 top-1 h-6 w-6" aria-label={`Pilih foto ${teks}`} checked={dipilih} onChange={(e) => alih([f.id], e.target.checked)} />
        )}
      </li>
    )
  }
  const kelompok = (judul: string, sub: string | null, xs: Foto[], kunci: string) => (
    <section key={kunci} className="card space-y-2" aria-label={judul}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold mr-auto">{judul} <span className="badge num">{xs.length} foto</span>{sub && <span className="ml-2 text-xs font-normal" style={{ color: 'var(--text-secondary)' }}>{sub}</span>}</h2>
        {p.boleh && xs.length > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" aria-label={`Pilih semua foto ${judul}`} onClick={() => alih(xs.map((f) => f.id), !xs.every((f) => pilih.has(f.id)))}>
            {xs.every((f) => pilih.has(f.id)) ? 'Lepas semua' : 'Pilih semua'}
          </button>
        )}
      </div>
      {xs.length ? <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">{xs.map(ubin)}</ul>
        : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{kunci === 'belum' ? 'Semua foto sudah dipakai di laporan.' : 'Belum ada foto. Seret foto ke grup ini di panel samping.'}</p>}
    </section>
  )

  const grupTampil = p.grup.grup.filter((g) => !fokus || (fokus.jenis === 'grup' && fokus.id === g.id))
  const mingguTampil = perMinggu.filter((m) => !fokus || (fokus.jenis === 'minggu' && fokus.n === m.minggu))
  const tombolNav = (teks: string, aktif: boolean, onClick: () => void, extra: object = {}) => (
    <button key={teks.replace(/ \(\d+\)$/, '')} type="button" className={`btn btn-sm justify-start ${aktif ? '' : 'btn-ghost'}`} aria-pressed={aktif} onClick={onClick} {...extra}>{teks}</button>
  )
  const grupAktif = fokus?.jenis === 'grup' ? p.grup.grup.find((g) => g.id === fokus.id) : undefined

  return (
    <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] items-start">
      <nav className="card nav-galeri lg:sticky lg:top-4" aria-label="Grup foto">
        {tombolNav(`Semua foto (${p.foto.length})`, !fokus, () => setFokus(null))}
        {p.tanggalLaporan && tombolNav(`Belum dipakai (${belum.length})`, fokus?.jenis === 'belum', () => setFokus({ jenis: 'belum' }))}
        {perMinggu.map((m) => tombolNav(`${namaMinggu(m.minggu)} (${m.foto.length})`, fokus?.jenis === 'minggu' && fokus.n === m.minggu,
          () => setFokus({ jenis: 'minggu', n: m.minggu }),
          target((ids) => setTujuan(m.minggu > 0 ? { jenis: 'mingguan', minggu: m.minggu, ids } : { jenis: 'harian', ids }))))}
        {p.grup.grup.length > 0 && <p className="label pt-2">Grup sendiri</p>}
        {p.grup.grup.map((g) => tombolNav(`${g.nama} (${isiGrup(g.id).length})`, fokus?.jenis === 'grup' && fokus.id === g.id, () => setFokus({ jenis: 'grup', id: g.id }),
          target((ids) => void jalankan(() => masukGrup(p.proyekId, g.id, ids), `${ids.length} foto masuk grup ${g.nama}.`))))}
        {p.boleh && tombolNav('+ Grup baru', false, () => setGrupBaru(true))}
        {p.boleh && (
          <div className="hidden lg:flex lg:flex-col lg:gap-1">
            <p className="label pt-2">Kirim foto ke sini</p>
            <p className="form-ket">Seret foto ke sini, atau centang lalu tap tujuannya.</p>
            {/* Satu tujuan per baris, berbentuk kotak tujuan seret (tidak lagi mengalir dua per baris) */}
            {TUJUAN.map((t) => (
              <button key={t.jenis} type="button" className="btn btn-sm zona-kirim" onClick={() => { if (lengkapDulu([!terpilih.length, 'Centang dulu fotonya, lalu klik lagi tujuannya', '[aria-label^="Pilih foto "]', { salahSatu: true }])) kirimKe(t.jenis, terpilih) }}
                {...target((ids) => kirimKe(t.jenis, ids))}>{t.teks}</button>
            ))}
          </div>
        )}
      </nav>

      <div className="space-y-3">
        {pesan && <p className={pesan.ok ? 'badge ok' : 'field-error'} role={pesan.ok ? 'status' : 'alert'}>{pesan.teks}</p>}
        {p.boleh && terpilih.length > 0 && (
          <section className="card flex flex-wrap items-center gap-2" aria-label="Foto terpilih" style={{ position: 'sticky', top: 0, zIndex: 5 }}>
            <span className="font-semibold mr-auto"><span className="num">{terpilih.length}</span> foto dipilih</span>
            <span className="hidden lg:flex flex-wrap gap-2">{TUJUAN.map((t) => <button key={t.jenis} type="button" className="btn btn-sm" onClick={() => kirimKe(t.jenis, terpilih)}>{t.teks}</button>)}</span>
            <button type="button" className="btn btn-primary lg:hidden" onClick={() => setTujuan({ jenis: 'pilih', ids: terpilih })}>Masukkan ke…</button>
            {grupAktif && <button type="button" className="btn btn-sm btn-ghost" onClick={() => void jalankan(() => keluarGrup(grupAktif.id, terpilih), `${terpilih.length} foto dikeluarkan dari ${grupAktif.nama}.`)}>Keluarkan dari {grupAktif.nama}</button>}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setPilih(new Set())}>Batal pilih</button>
          </section>
        )}
        {p.tampilan === 'semua'
          ? kelompok('Semua foto', null, [...p.foto].sort((a, b) => tanggalFoto(b).localeCompare(tanggalFoto(a)) || b.dibuat_pada.localeCompare(a.dibuat_pada)), 'semua')
          : (
            <>
              {(fokus ? fokus.jenis === 'belum' : belum.length > 0) && kelompok('Belum dipakai', 'belum masuk laporan mana pun', belum, 'belum')}
              {grupTampil.map((g) => kelompok(g.nama, 'grup sendiri', isiGrup(g.id), `g-${g.id}`))}
              {mingguTampil.map((m) => {
                const r = m.minggu > 0 && p.mulai ? rentangMinggu(p.mulai, m.minggu) : null
                return kelompok(namaMinggu(m.minggu), r ? `${formatTanggal(r.mulai)} – ${formatTanggal(r.selesai)}` : null, m.foto, `m-${m.minggu}`)
              })}
              {!p.foto.length && <p className="list-row text-sm">Belum ada foto untuk proyek ini.</p>}
            </>
          )}
      </div>

      {grupBaru && <DialogGrupBaru onTutup={() => setGrupBaru(false)} onSimpan={(nama) => { setGrupBaru(false); void jalankan(() => buatGrup(p.proyekId, nama), `Grup ${nama} dibuat.`) }} />}
      {tujuan && <DialogTujuan key={tujuan.jenis} {...p} tujuan={tujuan} onTujuan={(j) => { setTujuan(null); kirimKe(j, tujuan.ids) }} onTutup={() => setTujuan(null)} jalankan={jalankan} />}
    </div>
  )
}

function DialogGrupBaru({ onTutup, onSimpan }: { onTutup: () => void; onSimpan: (nama: string) => void }) {
  const [nama, setNama] = useState('')
  const [galat, setGalat] = useState(false)
  return (
    <Dialog judul="Grup baru" lebar="max-w-md" onTutup={onTutup}>
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); if (nama.trim()) onSimpan(nama.trim()); else setGalat(true) }}>
        <div><label className="label" htmlFor="gb-nama">Nama grup</label>
          <input id="gb-nama" className="input" maxLength={60} placeholder="Mis. Rangka atap" value={nama} aria-invalid={galat || undefined} onChange={(e) => { setNama(e.target.value); setGalat(false) }} />
          {galat && <p className="field-error">Nama grup wajib diisi</p>}</div>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onTutup}>Batal</button><button type="submit" className="btn btn-primary">Buat grup</button></div>
      </form>
    </Dialog>
  )
}

/** Daftar tujuan yang tinggal ditap, tanpa tombol kirim lagi. */
function DaftarTap({ label, isi }: { label: string; isi: { id: string; teks: string; ket?: string; pilih: () => void }[] }) {
  return (
    <ul className="space-y-2 overflow-y-auto" style={{ maxHeight: '55vh' }} aria-label={label}>
      {isi.map((x) => (
        <li key={x.id}><button type="button" className="btn w-full justify-start text-left" style={{ minHeight: 44, height: 'auto', whiteSpace: 'normal' }} onClick={x.pilih}>
          <span className="grow min-w-0">{x.teks}{x.ket && <span className="sel-ket block">{x.ket}</span>}</span></button></li>
      ))}
    </ul>
  )
}

function DialogTujuan(p: {
  proyekId: string; mulai: string | null; nMinggu: number
  menu: { id: string; nama: string; urutan: number }[]; item: { id: string; menu_id: string; uraian: string }[]
  grup: { grup: FotoGrup[] }
  cco: CcoTujuan[]
  tanggalLaporan?: ReadonlySet<string>
  tujuan: Tujuan & { ids: string[] }
  onTujuan: (jenis: Tujuan['jenis']) => void
  onTutup: () => void
  jalankan: (aksi: () => Promise<unknown>, teks: string) => Promise<void>
}) {
  const t = p.tujuan
  const { ids } = t
  const n = ids.length
  const kini = p.mulai ? Math.min(Math.max(1, mingguKe(p.mulai, hariIniIso())), Math.max(1, p.nMinggu)) : 1
  const [tanggal, setTanggal] = useState(hariIniIso())
  const [minggu, setMinggu] = useState(t.jenis === 'mingguan' && t.minggu ? t.minggu : kini)
  const [cari, setCari] = useState('')
  const [namaBaru, setNamaBaru] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  /** Laporan mingguan memakai foto hariannya: ditempel di hari pertama minggu itu yang sudah punya laporan. */
  const hariMinggu = () => {
    if (!p.mulai) return null
    const awal = rentangMinggu(p.mulai, minggu).mulai
    return Array.from({ length: 7 }, (_, i) => geser(awal, i)).find((d) => p.tanggalLaporan?.has(d)) ?? awal
  }
  const keTanggal = (tgl: string | null, sebutan: string, pindah: boolean) => {
    if (!tgl || !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return setGalat('Pilih tanggal laporan')
    void p.jalankan(() => (pindah ? aturTanggalLaporan(ids, tgl) : pakaiTanggal(p.proyekId, ids, tgl)), `${n} foto ${pindah ? 'pindah ke' : 'masuk'} ${sebutan}.`)
  }
  const tombolTanggal = (tgl: () => string | null, sebutan: string) => (
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="btn" title="Lepas dari tanggal lamanya" onClick={() => keTanggal(tgl(), sebutan, true)}>Pindahkan</button>
      <button type="button" className="btn btn-primary" onClick={() => keTanggal(tgl(), sebutan, false)}>Masukkan</button>
    </div>
  )
  let isi: ReactNode
  let judul: string
  if (t.jenis === 'pilih') {
    judul = `Masukkan ${n} foto ke`
    isi = <DaftarTap label="Tujuan foto" isi={TUJUAN.map((x) => ({ id: x.jenis, teks: x.teks, pilih: () => p.onTujuan(x.jenis) }))} />
  } else if (t.jenis === 'harian') {
    judul = `Masukkan ${n} foto ke laporan harian`
    isi = (
      <>
        <div><label className="label" htmlFor="gp-tgl">Tanggal laporan</label>
          <input id="gp-tgl" type="date" className="input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></div>
        {tombolTanggal(() => tanggal, `laporan harian ${tanggal && formatTanggal(tanggal)}`)}
      </>
    )
  } else if (t.jenis === 'mingguan') {
    judul = `Masukkan ${n} foto ke laporan mingguan`
    isi = !p.mulai ? <MintaTanggalMulai proyekId={p.proyekId} supaya="minggu proyek bisa dihitung" /> : (
      <>
        <div><label className="label" htmlFor="gp-minggu">Minggu</label>
          <select id="gp-minggu" className="input" value={minggu} onChange={(e) => setMinggu(Number(e.target.value))}>
            {Array.from({ length: Math.max(1, p.nMinggu) }, (_, i) => i + 1).map((m) => { const r = rentangMinggu(p.mulai!, m); return <option key={m} value={m}>Minggu ke-{m} ({tanggalSingkat(r.mulai)} – {tanggalSingkat(r.selesai)})</option> })}
          </select></div>
        {tombolTanggal(hariMinggu, `laporan mingguan minggu ke-${minggu}`)}
      </>
    )
  } else if (t.jenis === 'grup') {
    judul = `Masukkan ${n} foto ke grup`
    const buat = () => {
      const nama = namaBaru.trim()
      if (!nama) return arahkan('Tulis nama grup baru dulu', '#gp-baru')
      void p.jalankan(async () => { await masukGrup(p.proyekId, await buatGrup(p.proyekId, nama), ids) }, `${n} foto masuk grup ${nama}.`)
    }
    isi = (
      <>
        {p.grup.grup.length > 0 && <DaftarTap label="Grup" isi={p.grup.grup.map((g) => ({ id: g.id, teks: g.nama, pilih: () => void p.jalankan(() => masukGrup(p.proyekId, g.id, ids), `${n} foto masuk grup ${g.nama}.`) }))} />}
        <form className="flex items-end gap-2" noValidate onSubmit={(e) => { e.preventDefault(); buat() }}>
          <div className="grow"><label className="label" htmlFor="gp-baru">Nama grup baru</label>
            <input id="gp-baru" className="input" maxLength={60} value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary">Buat grup</button>
        </form>
      </>
    )
  } else if (t.jenis === 'cco') {
    judul = `Masukkan ${n} foto ke CCO`
    isi = <DaftarTap label="CCO" isi={p.cco.filter((c) => c.status !== 'disetujui').map((c) => ({ id: c.id, teks: `${namaCco(c)}${c.status === 'draf' ? ' (draf)' : ''}`,
      pilih: () => void p.jalankan(() => pakaiCco(p.proyekId, ids, c.id), `${n} foto masuk ${namaCco(c)}.`) }))} />
  } else {
    judul = `Masukkan ${n} foto ke Backup volume`
    const ruang = new Map(p.menu.map((m) => [m.id, m]))
    const kata = cari.toLowerCase().split(/\s+/).filter(Boolean)
    const cocok = p.item.filter((i) => { const s = `${i.uraian} ${ruang.get(i.menu_id)?.nama ?? ''}`.toLowerCase(); return kata.every((k) => s.includes(k)) })
      .sort((a, b) => (ruang.get(a.menu_id)?.urutan ?? 0) - (ruang.get(b.menu_id)?.urutan ?? 0))
    isi = (
      <>
        <div><label className="label" htmlFor="gp-cari">Cari item pekerjaan</label>
          <input id="gp-cari" type="search" className="input" autoComplete="off" value={cari} onChange={(e) => setCari(e.target.value)} /></div>
        {cocok.length ? <DaftarTap label="Item pekerjaan" isi={cocok.slice(0, 40).map((i) => ({ id: i.id, teks: i.uraian, ket: ruang.get(i.menu_id)?.nama,
          pilih: () => void p.jalankan(() => pakaiItem(p.proyekId, ids, i.id, i.menu_id), `${n} foto masuk backup volume ${i.uraian}.`) }))} /> : <p className="text-sm">Item pekerjaan tidak ditemukan.</p>}
        {cocok.length > 40 && <p className="form-ket">{cocok.length - 40} item lain, ketik nama pekerjaan untuk mencari.</p>}
      </>
    )
  }
  return (
    <Dialog judul={judul} lebar="max-w-md" onTutup={p.onTutup}>
      <div className="space-y-3">{isi}</div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
    </Dialog>
  )
}
