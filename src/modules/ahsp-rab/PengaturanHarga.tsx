// Daerah, tahun, dan kumpulan analisa resmi yang dipakai RAB satu proyek.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { lengkapDulu } from '../../layout/arahkan'
import { useDaerahTahun, usePustaka } from './api-pustaka'

export function PengaturanHarga({ boleh, awal, onSimpan, onBatal }: {
  boleh: boolean
  awal?: { daerah: string; tahun: number; pustaka_id: string | null }
  onSimpan: (daerah: string, tahun: number, pustakaId: string | null) => void
  onBatal?: () => void
}) {
  const qDt = useDaerahTahun()
  const dt = qDt.data ?? []
  const acuan = (usePustaka().data ?? []).filter((x) => x.jenis === 'acuan')
  const [pustakaId, setPustakaId] = useState(awal?.pustaka_id ?? '')
  const pustakaTerpilih = pustakaId || acuan[0]?.id || ''
  const [daerah, setDaerah] = useState(awal?.daerah ?? dt[0]?.daerah ?? '')
  const [tahun, setTahun] = useState(String(awal?.tahun ?? dt[0]?.tahun ?? new Date().getFullYear()))
  const [disentuh, setDisentuh] = useState(false)
  const pertama = qDt.data?.[0]
  useEffect(() => {
    // Daftar daerah sering datang setelah form tampil: isi pilihan pertama selama pengguna belum mengetik
    if (awal || disentuh || !pertama) return
    setDaerah(pertama.daerah)
    setTahun(String(pertama.tahun))
  }, [awal, disentuh, pertama])
  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">Harga yang dipakai RAB ini</h2>
      <p className="form-ket">
        Harga satuan pekerjaan dihitung dari koefisien analisa dikali harga dasar upah, material, dan alat di daerah dan tahun ini.
        {awal ? ' Kalau diganti, harga semua baris dihitung ulang.' : ' Setelah disimpan, RAB bisa diketik langsung atau diimpor dari Excel.'}
      </p>
      {!awal && boleh && qDt.data && qDt.data.length === 0 && (
        <p className="text-sm" role="status">
          Belum ada harga dasar. Impor dulu di <Link to="/pustaka" className="underline" style={{ color: 'var(--accent-primary)' }}>halaman Analisa</Link> agar harga RAB terisi.
        </p>
      )}
      {boleh ? (
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="label" htmlFor="rab-daerah">Daerah harga dasar</label>
            <input id="rab-daerah" className="input" list="rab-daerah-list" value={daerah} onChange={(e) => { setDisentuh(true); setDaerah(e.target.value) }} />
            <datalist id="rab-daerah-list">{[...new Set(dt.map((d) => d.daerah))].map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <div>
            <label className="label" htmlFor="rab-tahun">Tahun harga</label>
            <input id="rab-tahun" className="input num w-24" inputMode="numeric" value={tahun} onChange={(e) => { setDisentuh(true); setTahun(e.target.value) }} />
          </div>
          {acuan.length > 0 && (
            <div>
              <label className="label" htmlFor="rab-pustaka">Analisa resmi</label>
              <select id="rab-pustaka" className="input" value={pustakaTerpilih} onChange={(e) => setPustakaId(e.target.value)}>
                {acuan.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
              </select>
            </div>
          )}
          <button type="button" className="btn btn-primary"
            onClick={() => { if (lengkapDulu([!daerah.trim(), 'Isi daerah harga dasar dulu', '#rab-daerah'], [!/^\d{4}$/.test(tahun), 'Isi tahun harga empat angka, misalnya 2026', '#rab-tahun'])) onSimpan(daerah.trim(), Number(tahun), pustakaTerpilih || null) }}>Simpan</button>
          {onBatal && <button type="button" className="btn" onClick={onBatal}>Batal</button>}
        </div>
      ) : (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Menunggu perencana memilihnya.</p>
      )}
    </div>
  )
}
