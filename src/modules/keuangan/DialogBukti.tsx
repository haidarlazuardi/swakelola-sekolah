// Lampiran satu pengeluaran: foto nota/bukti setor, serta tanggal setor dan NTPN tiap pajaknya.
import { lengkapDulu } from '../../layout/arahkan'
import { useRef, useState } from 'react'
import { Dialog } from '../../layout/Dialog'
import { tanya } from '../../layout/Tanya'
import { formatTanggal } from '../../lib/format'
import { hapusBerkasProyek, urlUnduh } from '../dokumen-proyek/api-berkas'
import { validasiBerkas } from '../dokumen-proyek/berkas-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { setorPajak, unggahNota, type DataKeuangan } from './api-keuangan'
import { Bidang, rp } from './bagian'
import { LABEL_PAJAK, type Pajak, type Trx } from './keuangan-core'
import { ditutupSampai, terkunci } from './tutup-core'

function BarisSetor({ p, kunci, boleh, simpan }: { p: Pajak; kunci: string | null; boleh: boolean; simpan: (x: { disetor_pada: string | null; ntpn: string }) => Promise<void> }) {
  const [tanggal, setTanggal] = useState(p.disetor_pada ?? '')
  const [ntpn, setNtpn] = useState(p.ntpn ?? '')
  const berubah = tanggal !== (p.disetor_pada ?? '') || ntpn.trim() !== (p.ntpn ?? '')
  return (
    <fieldset className="grup-form space-y-2" disabled={!boleh}>
      <legend className="label">{LABEL_PAJAK[p.jenis]} · {rp(p.nominal)}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang id={`st-tgl-${p.id}`} label="Tanggal setor"><input id={`st-tgl-${p.id}`} type="date" className="input" max={hariIniIso()} disabled={!!p.disetor_pada && terkunci(p.disetor_pada, kunci)} value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></Bidang>
        <Bidang id={`st-ntpn-${p.id}`} label="NTPN (dari bukti setor)"><input id={`st-ntpn-${p.id}`} className="input" maxLength={40} autoCapitalize="characters" value={ntpn} onChange={(e) => setNtpn(e.target.value.toUpperCase())} /></Bidang>
      </div>
      {boleh && <button type="button" className="btn btn-sm" onClick={() => lengkapDulu([!berubah, tanggal ? 'Belum ada yang diubah. Isi tanggal setor atau NTPN dulu.' : 'Isi tanggal setor dulu', `#st-tgl-${p.id}`]) && void simpan({ disetor_pada: tanggal || null, ntpn: ntpn.trim() })}>Simpan setoran</button>}
    </fieldset>
  )
}

export function DialogBukti({ proyekId, t, d, boleh, onUbah, onTutup }: { proyekId: string; t: Trx; d: DataKeuangan; boleh: boolean; onUbah: () => Promise<unknown>; onTutup: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const nota = d.nota.filter((n) => n.transaksi_id === t.id)
  const pajak = d.pajak.filter((p) => p.transaksi_id === t.id)
  const kunci = ditutupSampai(d.tutup)
  const kerjakan = async (f: () => Promise<unknown>) => {
    setProses(true); setGalat(null)
    try { await f() } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan') } finally { await onUbah(); setProses(false) }
  }
  const unggah = (files: File[]) => kerjakan(async () => {
    for (const f of files) {
      const salah = validasiBerkas(f)
      if (salah) throw new Error(salah)
      await unggahNota(proyekId, t.id, f, t.uraian)
    }
  })
  return (
    <Dialog judul="Nota dan setoran pajak" onTutup={onTutup}>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(t.tanggal)} · {t.uraian} · <span className="num">{rp(t.nominal)}</span></p>
      <div className="space-y-2">
        <h3 className="font-semibold">Foto nota atau bukti</h3>
        {nota.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada berkas.</p>}
        <ul className="space-y-1">
          {nota.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="mr-auto" style={{ overflowWrap: 'anywhere' }}>{n.nama}</span>
              <button type="button" className="btn btn-sm btn-ghost" aria-label={`Lihat ${n.nama}`} onClick={() => {
                // Tab dibuka sebelum menunggu alamatnya supaya tidak dihalangi pemblokir pop-up
                const tab = window.open('', '_blank')
                void kerjakan(async () => { try { const u = await urlUnduh(n, false); if (tab) { tab.opener = null; tab.location.href = u } } catch (e) { tab?.close(); throw e } })
              }}>Lihat</button>
              {boleh && <button type="button" className="btn btn-sm btn-ghost btn-danger" aria-label={`Hapus ${n.nama}`} disabled={proses}
                onClick={async () => { if (await tanya(`Hapus berkas ${n.nama}?`)) void kerjakan(() => hapusBerkasProyek(n)) }}>Hapus</button>}
            </li>
          ))}
        </ul>
        {boleh && <>
          <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden" aria-label="Pilih foto nota" onChange={(e) => { const x = [...(e.target.files ?? [])]; e.target.value = ''; if (x.length) void unggah(x) }} />
          <button type="button" className="btn btn-sm" disabled={proses} onClick={() => input.current?.click()}>{proses ? 'Memproses…' : 'Tambah foto atau PDF'}</button>
        </>}
      </div>
      {pajak.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Setoran pajak</h3>
          {pajak.map((p) => <BarisSetor key={`${p.id}|${p.disetor_pada}|${p.ntpn}`} p={p} kunci={kunci} boleh={boleh} simpan={(x) => kerjakan(() => setorPajak(p.id, x))} />)}
        </div>
      )}
      {galat && <p className="field-error" role="alert">{galat}</p>}
    </Dialog>
  )
}
