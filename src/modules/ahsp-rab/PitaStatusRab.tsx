// Pita status RAB sesuai peran: dikembalikan dengan catatan, menunggu dicek (tarik, kembalikan, kunci), atau terkunci.
import { useState } from 'react'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { lengkapDulu } from '../../layout/arahkan'
import { Dialog } from '../../layout/Dialog'
import { PitaKunci } from './PitaKunci'
import type { HakRab, TahapRab } from './status-rab-core'

/** Waktu dari server (UTC) menjadi tanggal di perangkat pengguna, "2026-12-23". */
const tanggalLokal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function PitaStatusRab(p: {
  proyekId: string
  tahap: TahapRab
  hak: HakRab
  /** Pengawas (atau Team Leader) yang mengecek; perencana melihat "Tarik kembali" dan "Kunci sendiri". */
  pengecek: boolean
  diajukanPada?: string | null
  catatan?: string | null
  /** Nilai kontrak menurut harga sekarang, dan nilai saat RAB dikirim. */
  nilai: number | null
  nilaiDikirim: number
  belumSiap: string | null
  lapanganMulai: boolean
  proses: boolean
  onTarik: () => void
  onKembalikan: (catatan: string) => void
  onKunci: () => void
  onBuka: () => void
}) {
  const [kembalikan, setKembalikan] = useState(false)
  if (p.tahap === 'terkunci') return <PitaKunci jenis="rab" lapanganMulai={p.lapanganMulai} bolehBuka={p.hak.buka} onBukaKunci={p.onBuka} keCco={`/proyek/${p.proyekId}/cco`} />
  if (p.tahap === 'draf') {
    if (p.catatan) {
      return (
        <div className="pita-status is-perhatian" role="status">
          <div className="grow min-w-0">
            <p className="font-semibold">RAB dikembalikan pengawas</p>
            <p className="text-sm whitespace-pre-line" style={{ overflowWrap: 'anywhere' }}>{p.catatan}</p>
          </div>
        </div>
      )
    }
    return p.hak.ubah ? null : <p className="form-ket">RAB masih disusun perencana. Pengecekan dimulai setelah perencana menekan "Minta dicek".</p>
  }
  const berubah = p.nilai !== null && p.nilaiDikirim > 0 && p.nilai !== p.nilaiDikirim
  return (
    <div className={`pita-status ${p.pengecek ? 'is-kunci' : 'is-perhatian'}`} role="status">
      <div className="grow min-w-0">
        <p className="font-semibold">{p.pengecek ? 'RAB menunggu dicek' : 'RAB sedang dicek pengawas'}</p>
        <p className="text-sm">
          {p.pengecek ? (p.nilai !== null && `Setelah dikunci, nilai kontrak menjadi ${formatRupiah(p.nilai)}.`)
            : `${p.diajukanPada ? `Dikirim ${formatTanggal(tanggalLokal(p.diajukanPada))}. ` : ''}RAB tidak bisa diubah selama dicek.`}
        </p>
        {berubah && <p className="text-sm belum-diisi">Harga dasar berubah sejak RAB dikirim. Nilai kontrak waktu dikirim {formatRupiah(p.nilaiDikirim)}, sekarang {formatRupiah(p.nilai!)}.</p>}
        {p.belumSiap && <p className="text-sm belum-diisi">Belum bisa dikunci: {p.belumSiap[0].toLowerCase() + p.belumSiap.slice(1)}.</p>}
      </div>
      {p.hak.tarik && <button type="button" className="btn" disabled={p.proses} onClick={p.onTarik}>Tarik kembali</button>}
      {p.hak.kembalikan && <button type="button" className="btn" disabled={p.proses} onClick={() => setKembalikan(true)}>Kembalikan dengan catatan</button>}
      {p.hak.kunci && <button type="button" className={`btn${p.pengecek ? ' btn-primary' : ''}`} disabled={p.proses} onClick={p.onKunci}>{p.pengecek ? 'Kunci RAB' : 'Kunci sendiri'}</button>}
      {kembalikan && <DialogKembalikan onTutup={() => setKembalikan(false)} onKirim={(c) => { setKembalikan(false); p.onKembalikan(c) }} />}
    </div>
  )
}

function DialogKembalikan({ onKirim, onTutup }: { onKirim: (catatan: string) => void; onTutup: () => void }) {
  const [catatan, setCatatan] = useState('')
  return (
    <Dialog judul="Kembalikan RAB" onTutup={onTutup} lebar="max-w-lg">
      <div>
        <label className="label" htmlFor="kb-catatan">Catatan untuk perencana</label>
        <textarea id="kb-catatan" className="input" maxLength={1000} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
        <p className="form-ket mt-1">Tulis apa yang perlu diperbaiki. RAB kembali ke Draf dan catatan ini tampil di halaman RAB.</p>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onTutup}>Batal</button>
        <button type="button" className="btn btn-primary" onClick={() => { if (lengkapDulu([!catatan.trim(), 'Tulis dulu apa yang perlu diperbaiki perencana', '#kb-catatan'])) onKirim(catatan.trim()) }}>Kembalikan</button>
      </div>
    </Dialog>
  )
}
