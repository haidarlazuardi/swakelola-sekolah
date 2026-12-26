// Halaman singgah setelah pengguna memberi izin di Google: menyimpan sambungannya, lalu kembali ke Keuangan.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { selesaiGmail } from './api-gmail'

const KE = '/keuangan?tab=email'

export function KembaliGmail() {
  const [alamat] = useSearchParams()
  const pergi = useNavigate()
  const qc = useQueryClient()
  const jalan = useRef(false)
  const [galat, setGalat] = useState<string | null>(null)
  useEffect(() => {
    // Kode dari Google hanya berlaku sekali
    if (jalan.current) return
    jalan.current = true
    const kode = alamat.get('code'), state = alamat.get('state')
    if (!kode || !state) { setGalat(alamat.get('error') === 'access_denied' ? 'Izin Gmail tidak diberikan.' : 'Google tidak mengirim izinnya. Coba hubungkan lagi.'); return }
    selesaiGmail(kode, state).then(async () => { await qc.invalidateQueries({ queryKey: ['uang-tl'] }); pergi(KE, { replace: true }) })
      .catch((e) => setGalat(e instanceof Error ? e.message : 'Gmail gagal dihubungkan.'))
  }, [alamat, pergi, qc])
  return galat
    ? <section className="card space-y-3"><h1 className="font-semibold">Gmail belum terhubung</h1><p className="text-sm" role="alert">{galat}</p><Link to={KE} replace className="btn">Kembali ke Keuangan</Link></section>
    : <p className="card text-sm" role="status">Menghubungkan Gmail…</p>
}
