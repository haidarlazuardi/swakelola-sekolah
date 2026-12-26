// Riwayat perubahan proyek: siapa mengubah apa dan kapan, dengan Urungkan untuk perubahan yang bisa dibalik.
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { GalatMuat } from '../../layout/GalatMuat'
import { useToast } from '../../layout/Toast'
import { formatTanggal } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { tanggalLokal } from '../pengawasan/FotoTanggal'
import { LABEL_JABATAN } from '../tim/akses-core'
import { useAnggotaKantor } from '../tim/api'
import { urungkanRiwayat, useNamaBaris, useRiwayat } from './api-riwayat'
import { bolehUrungkan, kunciNama, labelTabel, MODUL_RIWAYAT, namaDariIsi, ringkasPerubahan, tampilkanRiwayat, type Riwayat } from './riwayat-core'

const LABEL_AKSI = { tambah: 'Tambah', ubah: 'Ubah', hapus: 'Hapus' } as const
const KELAS_AKSI = { tambah: 'ok', ubah: 'info', hapus: 'warn' } as const
const jam = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

export function HalamanRiwayat() {
  const proyekId = useParams().id!
  const qc = useQueryClient()
  const toast = useToast()
  const [modul, setModul] = useState('semua')
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState<number | null>(null)
  const rab = useRab(proyekId).data
  const anggota = useAnggotaKantor().data ?? []
  const q = useRiwayat(proyekId, modul)
  const semua = (q.data?.pages.flat() ?? []).filter(tampilkanRiwayat)

  const namaLain = useNamaBaris(proyekId, semua).data

  // Nama baris yang mudah dikenali ("ubah" hanya menyimpan kolom yang berubah, "tambah" tidak menyimpan isinya).
  const namaBaris = (r: Riwayat) => {
    const dariData = namaDariIsi(r)
    if (dariData) return dariData
    if (['rab_item', 'jadwal_item', 'mc0_item'].includes(r.tabel)) return rab?.item.find((i) => i.id === r.baris_id)?.uraian
    if (r.tabel === 'rab_menu') return rab?.menu.find((m) => m.id === r.baris_id)?.nama
    return namaLain?.get(kunciNama(r))
  }
  const judul = (r: Riwayat) => [labelTabel(r.tabel), namaBaris(r)].filter(Boolean).join(' · ')

  async function urungkan(r: Riwayat) {
    setGalat(null); setProses(r.id)
    try {
      await urungkanRiwayat(r)
      await qc.invalidateQueries()
      toast.tampilkan({ teks: 'Perubahan diurungkan' })
    } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal mengurungkan') } finally { setProses(null) }
  }

  const perHari = new Map<string, Riwayat[]>()
  for (const r of semua) { const t = tanggalLokal(r.pada); perHari.set(t, [...(perHari.get(t) ?? []), r]) }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="mr-auto">
          <h1 className="text-lg font-semibold">Riwayat perubahan</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Semua isian yang ditambah, diubah, atau dihapus di proyek ini. Urungkan mengembalikan nilai lama selama datanya belum diubah lagi.</p>
        </div>
        <div><label className="label" htmlFor="rw-modul">Modul</label>
          <select id="rw-modul" className="input" value={modul} onChange={(e) => setModul(e.target.value)}>
            <option value="semua">Semua modul</option>
            {MODUL_RIWAYAT.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select></div>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {q.isLoading ? <div className="card h-40 animate-pulse" aria-label="Memuat riwayat" />
        : q.isError ? <GalatMuat teks="Riwayat tidak bisa dimuat." />
        : semua.length === 0 ? <p className="card text-sm">Belum ada perubahan tercatat{modul === 'semua' ? '' : ' di modul ini'}.</p>
        : (
          <ul className="space-y-4" aria-label="Riwayat perubahan">
            {[...perHari].map(([tgl, xs]) => (
              <li key={tgl} className="space-y-2" style={{ listStyle: 'none' }}>
                <h2 className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(tgl)}</h2>
                <ul className="card divide-y p-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  {xs.map((r) => {
                    const ubah = ringkasPerubahan(r)
                    const siapa = anggota.find((a) => a.id === r.oleh)?.nama ?? (r.oleh ? 'Anggota' : 'Sistem')
                    const jabatan = r.jabatan_saat_input.map((j) => (j === 'team_leader' ? 'Team Leader' : LABEL_JABATAN[j as keyof typeof LABEL_JABATAN] ?? j)).join(', ')
                    return (
                      <li key={r.id} className="flex flex-wrap items-start gap-2 p-3">
                        <div className="mr-auto min-w-0 space-y-1">
                          <p className="text-sm"><span className={`badge ${KELAS_AKSI[r.aksi]}`}>{LABEL_AKSI[r.aksi]}</span> <span className="font-medium">{judul(r)}</span></p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}><span className="num">{jam(r.pada)}</span> · {siapa}{jabatan ? ` (${jabatan})` : ''}</p>
                          {r.aksi === 'ubah' && ubah.length > 0 && (
                            <ul className="text-xs space-y-0.5">{ubah.map((u) => <li key={u.kolom}>{u.kolom}: <span className="num">{u.lama}</span> → <span className="num">{u.baru}</span></li>)}</ul>
                          )}
                          {r.aksi === 'hapus' && ubah.length > 0 && (
                            <p className="text-xs" style={{ color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{ubah.slice(0, 4).map((u) => `${u.kolom}: ${u.lama}`).join(' · ')}</p>
                          )}
                        </div>
                        {bolehUrungkan(r) && (
                          <button type="button" className="btn btn-sm" disabled={proses !== null} aria-label={`Urungkan perubahan ${judul(r)}`} onClick={() => void urungkan(r)}>
                            {proses === r.id ? 'Mengurungkan…' : 'Urungkan'}
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      {q.hasNextPage && (
        <button type="button" className="btn" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? 'Memuat…' : 'Muat lebih banyak'}</button>
      )}
    </section>
  )
}
