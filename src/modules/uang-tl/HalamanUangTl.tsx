// Menu Keuangan Team Leader: uang masuk, keluar, dan sisa per proyek, uang di luar proyek, dan Dompetku. Terpisah dari buku resmi sekolah.
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Camera } from 'lucide-react'
import { useSesi } from '../../auth/useSesi'
import { GalatMuat } from '../../layout/GalatMuat'
import { tanya } from '../../layout/Tanya'
import { useLayarHp } from '../../layout/useLayarHp'
import { angkaRupiah, formatRupiah, formatTanggal } from '../../lib/format'
import { useDaftarProyek } from '../proyek/api'
import { useAnggotaKantor } from '../tim/api'
import { hapusUang, urlBukti, useRencanaUang, useUangTl } from './api-uang-tl'
import { rencanaTerbuka } from './cashflow-core'
import { bisaJadiBukti, DialogUang, type AwalUang } from './DialogUang'
import { TabCashflow } from './TabCashflow'
import { useGmail, useUangEmail } from './api-gmail'
import { emailTerbuka } from './email-core'
import { TabEmail } from './TabEmail'
import { TabDompet } from './TabDompet'
import { asalUang, jumlahUang, LABEL_JENIS_UANG, LAINNYA, saringUang, uangPerProyek, type JenisUang, type UangTl } from './uang-tl-core'

const TAB = [['catatan', 'Catatan uang'], ['dompet', 'Dompetku'], ['email', 'Dari email'], ['cashflow', 'Cashflow']] as const
const KET_LAINNYA = 'Pribadi, di luar proyek. Hanya Anda yang bisa melihat.'
const warnaSisa = (n: number) => (n < 0 ? { color: 'var(--danger)' } : undefined)

export function HalamanUangTl() {
  const saya = useSesi().pengguna
  const tl = !!saya?.team_leader
  const qc = useQueryClient()
  const hp = useLayarHp()
  const [alamat, setAlamat] = useSearchParams()
  const qU = useUangTl(tl)
  const qR = useRencanaUang(tl)
  const qP = useDaftarProyek()
  const gmail = useGmail(tl)
  const qE = useUangEmail(tl)
  const anggota = useAnggotaKantor().data ?? []
  const [form, setForm] = useState<{ lama: UangTl | null; awal: AwalUang } | null>(null)
  const kamera = useRef<HTMLInputElement>(null)
  const [jenis, setJenis] = useState<'' | JenisUang>('')
  const [bulan, setBulan] = useState('')
  const [cari, setCari] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const tab = TAB.find(([k]) => k === alamat.get('tab'))?.[0] ?? 'catatan'
  // Rencana uang selalu milik proyek, jadi Cashflow tidak punya pilihan Lainnya
  const dipilih = alamat.get('proyek') ?? ''
  const proyek = tab === 'cashflow' && dipilih === LAINNYA ? '' : dipilih
  const siap = tl && !!qU.data && !!qP.data
  const catat = (awal: Partial<AwalUang>) => { setGalat(null); setForm({ lama: null, awal: { proyek, jenis: 'keluar', ...awal } }) }
  const aturAlamat = (x: Record<string, string>) => setAlamat((lama) => { const b = new URLSearchParams(lama); for (const [k, v] of Object.entries(x)) if (v) b.set(k, v); else b.delete(k); return b }, { replace: true })
  // Tautan "Uang masuk" / "Uang keluar" dari halaman lain langsung membuka isiannya
  const minta = alamat.get('catat')
  useEffect(() => {
    if (!siap || !minta) return
    catat({ jenis: minta === 'masuk' ? 'masuk' : 'keluar' })
    aturAlamat({ catat: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siap, minta])
  // Tempel tangkapan layar bukti transfer di mana saja di halaman ini
  useEffect(() => {
    if (!siap || form) return
    const tempel = (e: ClipboardEvent) => { const b = [...(e.clipboardData?.files ?? [])].find(bisaJadiBukti); if (b && !document.querySelector('[role="dialog"]')) { e.preventDefault(); catat({ bukti: b }) } }
    document.addEventListener('paste', tempel)
    return () => document.removeEventListener('paste', tempel)
  })
  if (!saya || !tl) return <p className="text-sm">Halaman ini hanya untuk Team Leader.</p>
  if (qU.isLoading || qR.isLoading || qP.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat keuangan" />
  if (!qU.data || !qR.data || !qP.data) return <GalatMuat teks="Keuangan tidak bisa dimuat." />

  const pilihProyek = (id: string) => aturAlamat({ proyek: id })
  const nama = new Map([...qP.data.map((p): [string, string] => [p.id, p.nama_sekolah]), [LAINNYA, 'Lainnya']])
  const pencatat = new Map(anggota.map((a) => [a.id, a.nama]))
  const per = uangPerProyek([...qP.data, { id: LAINNYA, nama_sekolah: 'Lainnya', diarsipkan_pada: null }], qU.data)
  const perluDicek = emailTerbuka(qE.data ?? [], qU.data)
  const lingkup = proyek ? qU.data.filter((u) => asalUang(u) === proyek) : qU.data
  const total = jumlahUang(lingkup)
  const terbuka = rencanaTerbuka(qR.data, qU.data).filter((x) => !proyek || x.proyek_id === proyek)
  const daftar = saringUang(qU.data, { proyek, jenis, bulan, cari })
  const tersaring = !!(jenis || bulan || cari.trim())
  const jumlah = jumlahUang(daftar)
  const segarkan = () => qc.invalidateQueries({ queryKey: ['uang-tl'] })
  const coba = async (f: () => Promise<unknown>) => { setGalat(null); try { await f() } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal') } }
  const hapus = async (u: UangTl) => { if (await tanya(`Hapus ${LABEL_JENIS_UANG[u.jenis].toLowerCase()} "${u.uraian}" sebesar ${formatRupiah(u.nominal)}? Tidak bisa dikembalikan.`, { ya: 'Hapus', bahaya: true })) void coba(async () => { await hapusUang(u); await segarkan() }) }
  const lihat = (u: UangTl) => {
    // Tab dibuka sebelum menunggu alamatnya supaya tidak dihalangi pemblokir pop-up
    const tab = window.open('', '_blank')
    void coba(async () => { try { const a = await urlBukti(u.bukti_path!); if (tab) { tab.opener = null; tab.location.href = a } } catch (e) { tab?.close(); throw e } })
  }
  const aksi = (u: UangTl) => (
    <span className="flex flex-wrap gap-1 justify-end">
      {u.bukti_path && <button type="button" className="btn btn-sm btn-ghost" aria-label={`Lihat bukti ${u.uraian}`} onClick={() => lihat(u)}>Bukti</button>}
      <button type="button" className="btn btn-sm btn-ghost" aria-label={`Ubah ${u.uraian}`} onClick={() => setForm({ lama: u, awal: { proyek: asalUang(u), jenis: u.jenis } })}>Ubah</button>
      <button type="button" className="btn btn-sm btn-ghost btn-danger" aria-label={`Hapus ${u.uraian}`} onClick={() => void hapus(u)}>Hapus</button>
    </span>
  )
  const rincian = (u: UangTl) => [u.pihak && `${u.jenis === 'masuk' ? 'Dari' : 'Kepada'} ${u.pihak}`, u.dibuat_oleh && pencatat.get(u.dibuat_oleh) && `Dicatat ${pencatat.get(u.dibuat_oleh)}`].filter(Boolean).join(' · ')

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold">Keuangan Team Leader</h1>
          <p className="form-ket">Hanya Team Leader yang bisa melihat. Tidak masuk buku resmi sekolah.</p>
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
          <button type="button" className="btn btn-primary col-span-2" onClick={() => kamera.current?.click()}><Camera aria-hidden="true" /> Foto nota</button>
          <button type="button" className="btn" onClick={() => catat({ jenis: 'masuk' })}><ArrowDownLeft aria-hidden="true" /> Uang masuk</button>
          <button type="button" className="btn" onClick={() => catat({ jenis: 'keluar' })}><ArrowUpRight aria-hidden="true" /> Uang keluar</button>
        </div>
        <input ref={kamera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Foto nota" onChange={(e) => { const b = e.target.files?.[0]; e.target.value = ''; if (b) catat({ bukti: b }) }} />
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}

      {tab !== 'dompet' && tab !== 'email' && <dl className="grid gap-3 grid-cols-2 sm:grid-cols-3" aria-label={proyek ? `Jumlah ${nama.get(proyek) ?? 'proyek'}` : 'Jumlah semua proyek'}>
        {([['Uang masuk', total.masuk], ['Uang keluar', total.keluar], ['Sisa', total.sisa]] as const).map(([l, n]) => (
          <div key={l} className={`card space-y-1${l === 'Sisa' ? ' col-span-2 sm:col-span-1' : ''}`}><dt className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{l}</dt><dd className="num font-semibold text-left angka-sedang" style={l === 'Sisa' ? warnaSisa(n) : undefined}>{formatRupiah(n)}</dd></div>
        ))}
      </dl>}

      <div role="tablist" aria-label="Tampilan keuangan" className="flex flex-wrap items-end gap-2">
        {TAB.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} onClick={() => aturAlamat({ tab: k === 'catatan' ? '' : k })}>{l}{k === 'email' && perluDicek.length > 0 && ` (${perluDicek.length})`}</button>)}
        {tab === 'cashflow' && <select aria-label="Proyek" className="input sm:ml-auto sm:max-w-xs" value={proyek} onChange={(e) => pilihProyek(e.target.value)}><option value="">Semua proyek</option>{per.filter((b) => b.proyek.id !== LAINNYA).map((b) => <option key={b.proyek.id} value={b.proyek.id}>{b.proyek.nama_sekolah}</option>)}</select>}
      </div>

      {tab === 'dompet' ? <TabDompet uang={qU.data} pengguna={saya.id} nama={nama} catat={catat} />
        : tab === 'email' ? <TabEmail gmail={gmail} terbuka={perluDicek} semua={qE.data} gagalMuat={qE.isError} segarkan={segarkan} coba={coba} onCatat={(email) => catat({ email })} />
        : tab === 'cashflow' ? <TabCashflow uang={lingkup} semuaUang={qU.data} terbuka={terbuka} proyek={proyek} daftarProyek={qP.data} nama={nama} segarkan={segarkan} coba={coba}
        onTerjadi={(x) => catat({ proyek: x.proyek_id, jenis: x.jenis, rencana: x })} /> : <>
      <section className="card panel" aria-label="Per proyek">
        <div className="panel-kepala"><h2 className="font-semibold mr-auto">Per proyek</h2>{proyek && <button type="button" className="btn btn-sm" onClick={() => pilihProyek('')}>Semua proyek</button>}</div>
        {per.length === 0 ? <p className="panel-isi text-sm">Belum ada proyek.</p> : hp ? (
          <ul className="space-y-2 p-3">
            {per.map((b) => (
              <li key={b.proyek.id}>
                <button type="button" aria-pressed={proyek === b.proyek.id} className={`list-row w-full text-left space-y-1${proyek === b.proyek.id ? ' is-pilih' : ''}`} onClick={() => pilihProyek(proyek === b.proyek.id ? '' : b.proyek.id)}>
                  <span className="flex gap-2 font-semibold text-sm"><span className="mr-auto min-w-0">{b.proyek.nama_sekolah}</span></span>
                  {b.proyek.id === LAINNYA && <span className="form-ket block">{KET_LAINNYA}</span>}
                  <span className="flex flex-wrap gap-x-3 text-xs"><span>Masuk <span className="num">{formatRupiah(b.masuk)}</span></span><span>Keluar <span className="num">{formatRupiah(b.keluar)}</span></span><span>Sisa <strong className="num" style={warnaSisa(b.sisa)}>{formatRupiah(b.sisa)}</strong></span></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="lembar-gulir">
            <table className="tabel tabel-rupiah w-full text-sm" aria-label="Uang per proyek">
              <thead><tr><th scope="col" className="kiri">Proyek</th><th scope="col">Catatan</th><th scope="col" className="kanan">Masuk (Rp)</th><th scope="col" className="kanan">Keluar (Rp)</th><th scope="col" className="kanan">Sisa (Rp)</th></tr></thead>
              <tbody>{per.map((b) => (
                <tr key={b.proyek.id} className={proyek === b.proyek.id ? 'is-pilih' : undefined}>
                  <td className="kiri"><button type="button" className="underline text-left" aria-pressed={proyek === b.proyek.id} onClick={() => pilihProyek(proyek === b.proyek.id ? '' : b.proyek.id)}>{b.proyek.nama_sekolah}</button>{b.proyek.diarsipkan_pada && <span className="badge ml-2">Arsip</span>}{b.proyek.id === LAINNYA && <span className="form-ket block">{KET_LAINNYA}</span>}</td>
                  <td>{b.catatan}</td><td className="kanan">{angkaRupiah(b.masuk)}</td><td className="kanan">{angkaRupiah(b.keluar)}</td><td className="kanan font-semibold" style={warnaSisa(b.sisa)}>{angkaRupiah(b.sisa)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card panel" aria-label="Daftar catatan">
        <div className="panel-kepala"><h2 className="font-semibold mr-auto">{proyek ? `Catatan ${nama.get(proyek) ?? 'proyek'}` : 'Semua catatan'}</h2></div>
        <div className="grid gap-3 p-3 grid-cols-2 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1"><label className="label" htmlFor="u-cari">Cari</label><input id="u-cari" className="input" placeholder="Keterangan atau nama" value={cari} onChange={(e) => setCari(e.target.value)} /></div>
          <div className="col-span-2 lg:col-span-1"><label className="label" htmlFor="u-proyek">Proyek</label><select id="u-proyek" className="input" value={proyek} onChange={(e) => pilihProyek(e.target.value)}><option value="">Semua proyek</option>{per.map((b) => <option key={b.proyek.id} value={b.proyek.id}>{b.proyek.nama_sekolah}</option>)}</select></div>
          <div><label className="label" htmlFor="u-jenis">Jenis</label><select id="u-jenis" className="input" value={jenis} onChange={(e) => setJenis(e.target.value as '' | JenisUang)}><option value="">Semua</option><option value="masuk">Uang masuk</option><option value="keluar">Uang keluar</option></select></div>
          <div><label className="label" htmlFor="u-bulan">Bulan</label><input id="u-bulan" type="month" className="input" value={bulan} onChange={(e) => setBulan(e.target.value)} /></div>
        </div>
        {daftar.length === 0 ? <p className="panel-isi text-sm">{lingkup.length ? 'Tidak ada catatan yang cocok.' : 'Belum ada catatan. Foto notanya, atau tekan Uang masuk atau Uang keluar.'}</p> : hp ? (
          <ul className="space-y-2 p-3">
            {daftar.map((u) => (
              <li key={u.id} className="list-row space-y-1 text-sm">
                <div className="flex items-start gap-2"><span className="font-semibold mr-auto min-w-0" style={{ overflowWrap: 'anywhere' }}>{u.uraian}</span><span className={`badge shrink-0 ${u.jenis === 'masuk' ? 'ok' : 'warn'}`}>{u.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span></div>
                <p className="num font-semibold text-left">{formatRupiah(u.nominal)}</p>
                <p className="form-ket">{formatTanggal(u.tanggal)}{!proyek && ` · ${nama.get(asalUang(u)) ?? ''}`}</p>
                {rincian(u) && <p className="form-ket">{rincian(u)}</p>}
                {aksi(u)}
              </li>
            ))}
          </ul>
        ) : (
          <div className="lembar-gulir">
            <table className="tabel tabel-rupiah w-full text-sm" aria-label="Catatan uang">
              <thead><tr><th scope="col">Tanggal</th>{!proyek && <th scope="col" className="kiri">Proyek</th>}<th scope="col" className="kiri">Keterangan</th><th scope="col" className="kanan">Masuk (Rp)</th><th scope="col" className="kanan">Keluar (Rp)</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
              <tbody>{daftar.map((u) => (
                <tr key={u.id}>
                  <td className="whitespace-nowrap">{formatTanggal(u.tanggal)}</td>{!proyek && <td className="kiri">{nama.get(asalUang(u))}</td>}
                  <td className="kiri"><span style={{ overflowWrap: 'anywhere' }}>{u.uraian}</span>{rincian(u) && <span className="form-ket block">{rincian(u)}</span>}</td>
                  <td className="kanan">{u.jenis === 'masuk' ? angkaRupiah(u.nominal) : ''}</td><td className="kanan">{u.jenis === 'keluar' ? angkaRupiah(u.nominal) : ''}</td><td>{aksi(u)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {tersaring && daftar.length > 0 && <p className="panel-isi text-sm" role="status">{daftar.length} catatan: masuk <strong className="num">{formatRupiah(jumlah.masuk)}</strong>, keluar <strong className="num">{formatRupiah(jumlah.keluar)}</strong></p>}
      </section>
      </>}
      {form && <DialogUang proyek={qP.data.filter((p) => !p.diarsipkan_pada || [proyek, form.lama?.proyek_id, form.awal.rencana?.proyek_id].includes(p.id))} uang={qU.data} pengguna={saya.id} lama={form.lama} awal={form.awal} onTutup={() => setForm(null)} onSimpan={segarkan} />}
    </section>
  )
}
