import { useMemo, useState } from 'react'
import { tanya } from '../../layout/Tanya'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import type { Foto, SumberFoto, TahapFoto } from '../../lib/db-types'
import { useRab } from '../ahsp-rab/api-rab'
import { useAnggotaKantor } from '../tim/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { buangDariAntrean, cobaLagi, type ItemAntrean } from './antrean-foto'
import { GambarLokal, useAntreanProyek } from './AntreanProyek'
import { hapusFoto, ubahTag, useFoto, useUrlTanda } from './api-foto'
import { DetailFoto } from './DetailFoto'
import { belumDitag, KATEGORI_FOTO, kategoriFoto, LABEL_TAHAP, saringFoto, URUTAN_TAHAP, type FilterGaleri } from './foto-core'
import { Dialog } from '../../layout/Dialog'
import { FormUnggah } from './FormUnggah'
import { GaleriPintar } from './GaleriPintar'
import { PilihFile } from './PilihFile'
import { aturTanggalLaporan, useFotoGrup } from './api-galeri'
import { usePengawasan } from './api-pengawasan'
import { useProyek } from '../proyek/api'
import { useCco } from '../cco/api-cco'
import { jumlahMinggu } from './progres-core'

type Tampilan = 'grup' | 'semua' | 'kategori'
const KUNCI_TAMPILAN = 'rs-galeri-tampilan'
const bacaTampilan = (): Tampilan => { try { const v = localStorage.getItem(KUNCI_TAMPILAN); return v === 'semua' || v === 'kategori' ? v : 'grup' } catch { return 'grup' } }

export function HalamanGaleri() {
  const proyekId = useParams().id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const rab = useRab(proyekId).data
  const qFoto = useFoto(proyekId)
  const anggota = useAnggotaKantor().data ?? []
  const antre = useAntreanProyek(proyekId)
  const [filter, setFilter] = useState<FilterGaleri>({ kategori: 'semua', tahap: 'semua', menuId: 'semua' })
  const [lihatSemua, setLihatSemua] = useState<(typeof KATEGORI_FOTO)[number] | null>(null)
  const [pilihan, setPilihan] = useState<{ files: File[]; sumber: SumberFoto } | null>(null)
  const [buka, setBuka] = useState<Foto | null>(null)
  const [tampilan, setTampilanState] = useState<Tampilan>(bacaTampilan)
  const setTampilan = (t: Tampilan) => { setTampilanState(t); try { localStorage.setItem(KUNCI_TAMPILAN, t) } catch { /* abaikan */ } }
  const proyek = useProyek(proyekId).data?.proyek
  const harian = usePengawasan(proyekId).data?.harian
  const tanggalLaporan = useMemo(() => harian && new Set(harian.map((h) => h.tanggal)), [harian])
  const grupFoto = useFotoGrup(proyekId).data ?? { grup: [], isi: [] }

  const cco = useCco(proyekId).data?.cco ?? []

  const tl = !!pengguna?.team_leader
  const bolehUnggah = bisa({ teamLeader: tl, jabatan }, 'unggah_foto')
  const menu = rab?.menu ?? []
  const item = rab ? [...rab.item, ...(rab.itemCco ?? [])] : []
  const namaMenu = new Map(menu.map((m) => [m.id, m.nama]))
  const semua = qFoto.data ?? []
  const tampil = useMemo(() => saringFoto(semua, filter), [semua, filter])
  const antreTampil = saringFoto(antre.map((a) => ({ ...a, tahap: a.tag.tahap, menu_id: a.tag.menu_id })), filter)
  // Tanda tangan URL untuk semua foto sekaligus: ganti filter tidak membuat URL baru (hemat kuota transfer).
  const url = useUrlTanda(semua.map((f) => f.path_thumb)).data
  const label = (tahap: TahapFoto, menuId: string | null, ket: string) =>
    [LABEL_TAHAP[tahap], menuId ? namaMenu.get(menuId) : null, ket || null].filter(Boolean).join(' · ')
  const segarkan = () => qc.invalidateQueries({ queryKey: ['foto', proyekId] })
  // Tanpa filter: foto dikelompokkan per pulau kategori, masing-masing dengan tombol "Lihat semua".
  const modePulau = (filter.kategori ?? 'semua') === 'semua' && filter.tahap === 'semua' && filter.menuId === 'semua' && !filter.belumDitag
  const PER_PULAU = 8

  const ubinFoto = (f: Foto, saatBuka?: () => void) => {
    const teks = label(f.tahap, f.menu_id, f.keterangan)
    const src = url?.get(f.path_thumb)
    return (
      <li key={f.id}>
        <button type="button" className="block w-full text-left" aria-label={`Buka foto ${teks}`} onClick={() => { saatBuka?.(); setBuka(f) }}>
          {src
            ? <img src={src} alt={teks} loading="lazy" className="aspect-square w-full rounded object-cover" />
            : <div className="aspect-square w-full animate-pulse rounded" style={{ background: 'var(--bg-hover)' }} />}
          <span className="mt-1 block truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{teks}</span>
          {belumDitag(f) && <span className="badge warn">Belum ditag</span>}
        </button>
      </li>
    )
  }
  const ubinAntre = (a: ItemAntrean) => (
    <li key={a.id} className="space-y-1">
      <GambarLokal id={a.id} alt={label(a.tag.tahap, a.tag.menu_id, a.tag.keterangan)} />
      {a.pengguna_id !== pengguna?.id ? (
        <span className="badge">Milik akun lain</span>
      ) : a.status === 'menunggu' ? (
        <span className="badge info">Menunggu dikirim</span>
      ) : (
        <div className="space-y-1">
          <span className="badge warn">Gagal</span>
          <p className="field-error">{a.pesan}</p>
          <div className="flex gap-1">
            <button type="button" className="btn btn-sm" onClick={() => void cobaLagi(a.id)}>Coba lagi</button>
            <button type="button" className="btn btn-sm btn-ghost"
              onClick={async () => { if (await tanya('Buang foto ini dari antrean? Foto belum terkirim dan akan hilang.')) void buangDariAntrean(a.id) }}>Buang</button>
          </div>
        </div>
      )}
    </li>
  )
  const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5'

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Galeri foto</h1>
        {bolehUnggah && (
          <>
            <PilihFile label="Ambil foto" sumber="kamera" utama={!pilihan} onPilih={(files, sumber) => setPilihan({ files, sumber })} />
            <PilihFile label="Pilih dari galeri" sumber="galeri" utama={false} onPilih={(files, sumber) => setPilihan({ files, sumber })} />
          </>
        )}
        <Link to={`/proyek/${proyekId}/galeri/peta`} className="btn btn-sm btn-ghost">Peta foto</Link>
      </div>

      {pilihan && pengguna && (
        <FormUnggah proyekId={proyekId} penggunaId={pengguna.id} files={pilihan.files} sumber={pilihan.sumber} cap={{ sekolah: proyek?.nama_sekolah ?? '', pengawas: pengguna.nama }} menu={menu} item={item}
          onSelesai={() => setPilihan(null)} onBatal={() => setPilihan(null)} />
      )}

      {semua.filter(belumDitag).length > 0 && (
        <div className="list-row flex flex-wrap items-center gap-2 text-sm" role="status">
          <span className="badge warn num">{semua.filter(belumDitag).length}</span>
          <span className="mr-auto">foto belum diberi tag ruang dan tahap. Rapikan supaya bisa dipakai di laporan.</span>
          <button type="button" className="btn btn-sm" aria-pressed={!!filter.belumDitag} onClick={() => setFilter({ ...filter, belumDitag: !filter.belumDitag })}>
            {filter.belumDitag ? 'Tampilkan semua' : 'Tampilkan yang belum ditag'}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tampilan galeri">
        {([['grup', 'Per grup'], ['semua', 'Semua foto'], ['kategori', 'Per kategori']] as const).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={tampilan === k} className={`seg-btn${tampilan === k ? ' is-active' : ''}`} onClick={() => setTampilan(k)}>{t}</button>
        ))}
      </div>
      <details open={!modePulau || undefined}>
        <summary className="cursor-pointer text-sm font-semibold">Saring foto</summary>
        <div className="flex flex-wrap items-end gap-3 pt-2">
          <div>
            <label className="label" htmlFor="filter-kategori">Filter kategori</label>
            <select id="filter-kategori" className="input" value={filter.kategori ?? 'semua'}
              onChange={(e) => setFilter({ ...filter, kategori: e.target.value as FilterGaleri['kategori'] })}>
              <option value="semua">Semua kategori</option>
              {KATEGORI_FOTO.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-tahap">Filter tahap</label>
            <select id="filter-tahap" className="input" value={filter.tahap}
              onChange={(e) => setFilter({ ...filter, tahap: e.target.value as FilterGaleri['tahap'] })}>
              <option value="semua">Semua tahap</option>
              {URUTAN_TAHAP.map((t) => <option key={t} value={t}>{LABEL_TAHAP[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-menu">Filter ruang</label>
            <select id="filter-menu" className="input" value={filter.menuId}
              onChange={(e) => setFilter({ ...filter, menuId: e.target.value })}>
              <option value="semua">Semua ruang</option>
              <option value="umum">Umum (tanpa ruang)</option>
              {menu.map((m) => <option key={m.id} value={m.id}>{m.nama}</option>)}
            </select>
          </div>
        </div>
      </details>

      {qFoto.isLoading ? (
        <div className="card h-40 animate-pulse" aria-label="Memuat foto" />
      ) : tampilan !== 'kategori' ? (
        <div className="space-y-4">
          {antreTampil.length > 0 && (
            <section className="card space-y-2" aria-label="Foto antrean">
              <h2 className="font-semibold">Antrean kirim <span className="badge num">{antreTampil.length}</span></h2>
              <ul className={GRID}>{antreTampil.map(ubinAntre)}</ul>
            </section>
          )}
          <GaleriPintar proyekId={proyekId} foto={tampil} url={url} mulai={proyek?.tanggal_mulai ?? null} nMinggu={jumlahMinggu(proyek?.durasi_hari ?? 120)}
            menu={menu} item={item} grup={grupFoto} cco={cco} tanggalLaporan={tanggalLaporan} boleh={bolehUnggah} tampilan={tampilan}
            label={(f) => label(f.tahap, f.menu_id, f.keterangan)} onBuka={setBuka} />
        </div>
      ) : modePulau ? (
        semua.length === 0 && antre.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada foto untuk proyek ini.</p>
        ) : (
          <div className="space-y-4">
            {antre.length > 0 && (
              <section className="card space-y-2" aria-label="Foto antrean">
                <h2 className="font-semibold">Antrean kirim <span className="badge num">{antre.length}</span></h2>
                <ul className={GRID}>{antre.map(ubinAntre)}</ul>
              </section>
            )}
            {KATEGORI_FOTO.map((k) => {
              const xs = semua.filter((f) => kategoriFoto(f.tahap) === k.id)
              const nama = k.label.toLowerCase()
              return (
                <section key={k.id} className="card space-y-2" aria-label={`Foto ${nama}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold mr-auto">{k.label} <span className="badge num">{xs.length}</span></h2>
                    {xs.length > 0 && (
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setLihatSemua(k)}>
                        <span className="sr-only">Lihat semua foto {nama} ({xs.length})</span><span aria-hidden="true">Lihat semua ({xs.length})</span>
                      </button>
                    )}
                  </div>
                  {xs.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada foto {nama}.</p>
                    : <ul className={GRID}>{xs.slice(0, PER_PULAU).map((f) => ubinFoto(f))}</ul>}
                </section>
              )
            })}
          </div>
        )
      ) : tampil.length === 0 && antreTampil.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {semua.length === 0 && antre.length === 0 ? 'Belum ada foto untuk proyek ini.' : 'Tidak ada foto yang cocok dengan filter.'}
        </p>
      ) : (
        <ul className={GRID}>
          {antreTampil.map(ubinAntre)}
          {tampil.map((f) => ubinFoto(f))}
        </ul>
      )}

      {lihatSemua && (
        <Dialog judul={`Semua foto ${lihatSemua.label.toLowerCase()}`} lebar="max-w-5xl" onTutup={() => setLihatSemua(null)}>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {semua.filter((f) => kategoriFoto(f.tahap) === lihatSemua.id).map((f) => ubinFoto(f, () => setLihatSemua(null)))}
          </ul>
        </Dialog>
      )}

      {buka && (
        <DetailFoto foto={semua.find((f) => f.id === buka.id) ?? buka} tanggalLaporan={tanggalLaporan} onAsal={async () => { await aturTanggalLaporan([buka.id], null); await segarkan() }} menu={menu} item={item}
          namaPengunggah={anggota.find((a) => a.id === buka.dibuat_oleh)?.nama ?? null}
          bolehUbah={bolehUnggah}
          bolehHapus={tl || (bolehUnggah && buka.dibuat_oleh === pengguna?.id)}
          onSimpan={async (tag) => { await ubahTag(buka.id, tag); await segarkan(); setBuka(null) }}
          onHapus={async () => { await hapusFoto(buka); await segarkan(); setBuka(null) }}
          onTutup={() => setBuka(null)} />
      )}
    </section>
  )
}
