import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import type { Foto, SumberFoto, TahapFoto } from '../../lib/db-types'
import { useRab } from '../ahsp-rab/api-rab'
import { useAnggotaKantor } from '../tim/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { ambilBerkas, buangDariAntrean, cobaLagi, daftarAntrean, EVENT_BERUBAH, type ItemAntrean } from './antrean-foto'
import { hapusFoto, ubahTag, useFoto, useUrlTanda } from './api-foto'
import { DetailFoto } from './DetailFoto'
import { LABEL_TAHAP, saringFoto, URUTAN_TAHAP, type FilterGaleri } from './foto-core'
import { FormUnggah } from './FormUnggah'

function useAntreanProyek(proyekId: string): ItemAntrean[] {
  const [xs, setXs] = useState<ItemAntrean[]>([])
  useEffect(() => {
    let hidup = true
    const muat = () => void daftarAntrean(proyekId).then((r) => hidup && setXs(r)).catch(() => undefined)
    muat()
    window.addEventListener(EVENT_BERUBAH, muat)
    return () => {
      hidup = false
      window.removeEventListener(EVENT_BERUBAH, muat)
    }
  }, [proyekId])
  return xs
}

function GambarLokal({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let u: string | null = null
    let hidup = true
    void ambilBerkas(id).then((b) => {
      if (!hidup || !b) return
      u = URL.createObjectURL(b.thumb)
      setSrc(u)
    })
    return () => {
      hidup = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [id])
  return src ? <img src={src} alt={alt} className="aspect-square w-full rounded object-cover" /> : null
}

function PilihFile({ label, sumber, utama, onPilih }: { label: string; sumber: SumberFoto; utama: boolean; onPilih: (f: File[], s: SumberFoto) => void }) {
  return (
    <label className={`btn ${utama ? 'btn-primary' : ''} cursor-pointer focus-within:ring-2`}>
      {label}
      <input type="file" accept="image/*" multiple className="sr-only" {...(sumber === 'kamera' ? { capture: 'environment' } : {})}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) onPilih(files, sumber)
        }} />
    </label>
  )
}

export function HalamanGaleri() {
  const proyekId = useParams().id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const rab = useRab(proyekId).data
  const qFoto = useFoto(proyekId)
  const anggota = useAnggotaKantor().data ?? []
  const antre = useAntreanProyek(proyekId)
  const [filter, setFilter] = useState<FilterGaleri>({ tahap: 'semua', menuId: 'semua' })
  const [pilihan, setPilihan] = useState<{ files: File[]; sumber: SumberFoto } | null>(null)
  const [buka, setBuka] = useState<Foto | null>(null)

  const tl = !!pengguna?.team_leader
  const bolehUnggah = bisa({ teamLeader: tl, jabatan }, 'unggah_foto')
  const menu = rab?.menu ?? []
  const item = rab?.item ?? []
  const namaMenu = new Map(menu.map((m) => [m.id, m.nama]))
  const semua = qFoto.data ?? []
  const tampil = useMemo(() => saringFoto(semua, filter), [semua, filter])
  const antreTampil = saringFoto(antre.map((a) => ({ ...a, tahap: a.tag.tahap, menu_id: a.tag.menu_id })), filter)
  // Tanda tangan URL untuk semua foto sekaligus: ganti filter tidak membuat URL baru (hemat kuota transfer).
  const url = useUrlTanda(semua.map((f) => f.path_thumb)).data
  const label = (tahap: TahapFoto, menuId: string | null, ket: string) =>
    [LABEL_TAHAP[tahap], menuId ? namaMenu.get(menuId) : null, ket || null].filter(Boolean).join(' · ')
  const segarkan = () => qc.invalidateQueries({ queryKey: ['foto', proyekId] })

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Galeri foto · {rab?.proyek.nama_sekolah ?? ''}</h1>
        {bolehUnggah && (
          <>
            <PilihFile label="Ambil foto" sumber="kamera" utama={!pilihan} onPilih={(files, sumber) => setPilihan({ files, sumber })} />
            <PilihFile label="Pilih dari galeri" sumber="galeri" utama={false} onPilih={(files, sumber) => setPilihan({ files, sumber })} />
          </>
        )}
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>

      {pilihan && pengguna && (
        <FormUnggah proyekId={proyekId} penggunaId={pengguna.id} files={pilihan.files} sumber={pilihan.sumber} menu={menu} item={item}
          onSelesai={() => setPilihan(null)} onBatal={() => setPilihan(null)} />
      )}

      <div className="flex flex-wrap gap-3">
        <div>
          <label className="label" htmlFor="filter-tahap">Filter tahap</label>
          <select id="filter-tahap" className="input" value={filter.tahap}
            onChange={(e) => setFilter({ ...filter, tahap: e.target.value as FilterGaleri['tahap'] })}>
            <option value="semua">Semua tahap</option>
            {URUTAN_TAHAP.map((t) => <option key={t} value={t}>{LABEL_TAHAP[t]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="filter-menu">Filter menu</label>
          <select id="filter-menu" className="input" value={filter.menuId}
            onChange={(e) => setFilter({ ...filter, menuId: e.target.value })}>
            <option value="semua">Semua menu</option>
            <option value="umum">Umum (tanpa menu)</option>
            {menu.map((m) => <option key={m.id} value={m.id}>{m.nama}</option>)}
          </select>
        </div>
      </div>

      {qFoto.isLoading ? (
        <div className="card h-40 animate-pulse" aria-label="Memuat foto" />
      ) : tampil.length === 0 && antreTampil.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {semua.length === 0 && antre.length === 0 ? 'Belum ada foto untuk proyek ini.' : 'Tidak ada foto yang cocok dengan filter.'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {antreTampil.map((a) => (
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
                      onClick={() => { if (window.confirm('Buang foto ini dari antrean? Foto belum terkirim dan akan hilang.')) void buangDariAntrean(a.id) }}>Buang</button>
                  </div>
                </div>
              )}
            </li>
          ))}
          {tampil.map((f) => {
            const teks = label(f.tahap, f.menu_id, f.keterangan)
            const src = url?.get(f.path_thumb)
            return (
              <li key={f.id}>
                <button type="button" className="block w-full text-left" aria-label={`Buka foto ${teks}`} onClick={() => setBuka(f)}>
                  {src
                    ? <img src={src} alt={teks} loading="lazy" className="aspect-square w-full rounded object-cover" />
                    : <div className="aspect-square w-full animate-pulse rounded" style={{ background: 'var(--bg-hover)' }} />}
                  <span className="mt-1 block truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{teks}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {buka && (
        <DetailFoto foto={buka} menu={menu} item={item}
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
