import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { GalatMuat } from '../../layout/GalatMuat'
import { JABATAN, type Jabatan, type Pengguna } from '../../lib/db-types'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { LABEL_JABATAN } from './akses-core'
import { setJabatan, useAnggotaKantor, usePenugasan } from './api'

interface TabelProps {
  anggota: Pengguna[]
  /** pengguna_id → jabatan saat ini */
  penugasan: Record<string, Jabatan[]>
  bisaUbah: boolean
  setJabatan: (penggunaId: string, jabatan: Jabatan[]) => Promise<void>
}

export function TabelPenugasan({ anggota, penugasan, bisaUbah, setJabatan: simpan }: TabelProps) {
  const [nilai, setNilai] = useState(penugasan)
  const [proses, setProses] = useState<Record<string, boolean>>({})
  const [galat, setGalat] = useState<string | null>(null)
  useEffect(() => setNilai(penugasan), [penugasan])

  async function ganti(o: Pengguna, j: Jabatan, cek: boolean) {
    const lama = nilai[o.id] ?? []
    const baru = JABATAN.filter((x) => (x === j ? cek : lama.includes(x)))
    setNilai((s) => ({ ...s, [o.id]: baru }))
    setProses((s) => ({ ...s, [o.id]: true }))
    setGalat(null)
    try {
      await simpan(o.id, baru)
    } catch (e) {
      setNilai((s) => ({ ...s, [o.id]: lama }))
      setGalat(`Gagal menyimpan ${o.nama}: ${e instanceof Error ? e.message : 'coba lagi'}`)
    } finally {
      setProses((s) => ({ ...s, [o.id]: false }))
    }
  }

  return (
    <div className="space-y-2">
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="text-left p-2 font-semibold">Anggota</th>
              {JABATAN.map((j) => <th key={j} className="p-2 font-semibold">{LABEL_JABATAN[j]}</th>)}
            </tr>
          </thead>
          <tbody>
            {anggota.map((o) => (
              <tr key={o.id} aria-label={o.nama} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <td className="p-2" style={{ overflowWrap: 'anywhere' }}>
                  {o.nama}
                  {!o.aktif && <span className="badge bad ml-2">Nonaktif</span>}
                </td>
                {JABATAN.map((j) => (
                  <td key={j} className="p-2 text-center">
                    <input type="checkbox" aria-label={LABEL_JABATAN[j]} className="h-4 w-4"
                      style={{ accentColor: 'var(--accent-primary)' }}
                      checked={(nilai[o.id] ?? []).includes(j)} disabled={!bisaUbah || !!proses[o.id]}
                      onChange={(e) => void ganti(o, j, e.target.checked)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PanelPenugasan({ proyekId, bisaUbah }: { proyekId: string; bisaUbah: boolean }) {
  const l = useLipat('data-sekolah-tim')
  const qc = useQueryClient()
  const qa = useAnggotaKantor()
  const qp = usePenugasan(proyekId)

  if (qa.isLoading || qp.isLoading) return <div className="card animate-pulse h-24" aria-label="Memuat tim" />
  if (qa.isError || qp.isError) return <GalatMuat teks="Gagal memuat tim proyek." />

  const peta: Record<string, Jabatan[]> = {}
  for (const t of qp.data ?? []) (peta[t.pengguna_id] ??= []).push(t.jabatan)
  // Non Team Leader hanya melihat anggota yang memang ditugaskan
  const anggota = (qa.data ?? []).filter((o) => !o.team_leader && (bisaUbah || peta[o.id]?.length))

  return (
    <section className={l.kelas} aria-label="Tim proyek">
      <div className="panel-kepala"><JudulLipat judul="Tim proyek" l={l} /></div>
      <div id={l.idIsi} hidden={l.lipat}>
        <div className="panel-isi">
          {anggota.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {bisaUbah ? 'Belum ada anggota di kantor. Tambahkan lewat Pengaturan tim.' : 'Belum ada anggota yang ditugaskan.'}
            </p>
          ) : (
            <TabelPenugasan anggota={anggota} penugasan={peta} bisaUbah={bisaUbah}
              setJabatan={async (id, j) => {
                await setJabatan(proyekId, id, j)
                await qc.invalidateQueries({ queryKey: ['penugasan'] })
              }} />
          )}
        </div>
      </div>
    </section>
  )
}
