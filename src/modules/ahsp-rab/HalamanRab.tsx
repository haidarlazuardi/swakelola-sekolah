// Halaman RAB: kepala (status, impor, ekspor, minta dicek), pita status, lalu tab per bangunan, Rekap, dan RPD.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { arahkan } from '../../layout/arahkan'
import { tanya } from '../../layout/Tanya'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { GalatMuat } from '../../layout/GalatMuat'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah } from '../../lib/format'
import { usePanduan } from '../../layout/panduan'
import { useToast } from '../../layout/Toast'
import { useBackup } from '../cco/api-backup'
import { useJabatan } from '../tim/useJabatan'
import { hitungRab } from './ahsp-core'
import { useRpd } from '../perencanaan/api-rpd'
import { RPD_BAWAAN } from '../perencanaan/perencanaan-core'
import { TabRpd } from '../perencanaan/TabRpd'
import { daftarSumberDaya } from './api-pustaka'
import { ajukanRab, bukaKembaliRab, kembalikanRab, sahkanRab, simpanPengaturan, simpanTkdnAktif, sinkronNilaiKontrak, tarikRab, useLapanganMulai, useRab, type DataRab } from './api-rab'
import { ImporExcel } from './ImporExcel'
import { LembarRab } from './LembarRab'
import { daftarBangunan, daftarTanpaAnalisa, type PersenManajemen } from './lembar-core'
import { PengaturanHarga } from './PengaturanHarga'
import { PitaStatusRab } from './PitaStatusRab'
import { keBarisRab } from './rab-data'
import { LABEL_KATEGORI, rekapRab } from './rab-tabel-core'
import { BADGE_TAHAP, belumSiapDicek, celahRab, hakRab, LABEL_TAHAP, tahapRab, tanpaVolume } from './status-rab-core'
import { TabBangunan } from './TabBangunan'
import { TabRekap } from './TabRekap'
import { TombolEksporRab } from './TombolEksporRab'
import { useAnalisaProyek } from './useAnalisaProyek'
import { useLembarRab } from './useLembarRab'

const KUNCI_KODE = 'rab-tampil-kode'
const bacaTampilKode = () => { try { return localStorage.getItem(KUNCI_KODE) === '1' } catch { return false } }

/** Angka yang dipakai status dan nilai kontrak: total, nilai dengan PPN dibulatkan, dan alasan belum siap. */
function hitungKontrak(d: DataRab) {
  const hasil = hitungRab(keBarisRab(d.item, d.komponen))
  const nilai = hasil.lengkap && d.item.length
    ? Number(rekapRab(d.menu, hasil, { aktif: d.pengaturan?.ppn_aktif ?? true, persen: Number(d.pengaturan?.ppn_persen ?? 11) }).dibulatkan) : null
  return { hasil, nilai, belumSiap: belumSiapDicek({ jumlahItem: d.item.length, tanpaAnalisa: daftarTanpaAnalisa(d.menu, d.item).length, hargaLengkap: hasil.lengkap }) }
}

export function HalamanRab() {
  const { id } = useParams()
  const proyekId = id!
  const q = useRab(proyekId)
  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat RAB" />
  if (!q.data) return <GalatMuat teks="RAB tidak bisa dimuat." />
  return <IsiHalaman key={proyekId} data={q.data} muatUlang={q.refetch} />
}

function IsiHalaman({ data: server, muatUlang: refetch }: { data: DataRab; muatUlang: () => Promise<{ data?: DataRab; error?: unknown }> }) {
  const proyekId = server.proyek.id
  const qc = useQueryClient()
  const toast = useToast()
  const panduan = usePanduan()
  const navigate = useNavigate()
  const qBackup = useBackup(proyekId)
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const [tempatPilih, setTempatPilih] = useState<HTMLElement | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)
  const [ubahHarga, setUbahHarga] = useState(false)
  const [tampilKode, setTampilKode] = useState(bacaTampilKode)
  const [sp, setSp] = useSearchParams()

  const muatUlang = useCallback(async (): Promise<DataRab> => {
    const r = await refetch()
    if (r.error || !r.data) throw new Error('RAB terbaru tidak bisa dimuat. Periksa sinyal lalu coba lagi.')
    return r.data
  }, [refetch])
  const hidup = useLembarRab(server, muatUlang)
  const data = hidup.tampil
  const { hasil, nilai, belumSiap } = useMemo(() => hitungKontrak(data), [data])
  // Tab yang dibuka: 'rekap', 'rpd', atau id bangunan; alamat lama atau bangunan yang sudah dihapus jatuh ke bangunan pertama.
  const bangunan = useMemo(() => daftarBangunan(hidup.lembar), [hidup.lembar])
  const tab = sp.get('tab')
  const gabungan = tab === 'rekap' || tab === 'rpd' ? tab : null
  const dibuka = gabungan ? undefined : bangunan.find((b) => b.id === tab) ?? bangunan[0]
  const kurang = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of daftarTanpaAnalisa(data.menu, data.item)) m.set(i.menu_id, (m.get(i.menu_id) ?? 0) + 1)
    return m
  }, [data.menu, data.item])
  // Persen yang sudah diatur di RPD proyek ini menjadi isi awal bangunan Management
  const qRpd = useRpd(proyekId)
  const persenManajemen = useMemo<PersenManajemen>(() => {
    const a = qRpd.data?.pengaturan ?? RPD_BAWAAN
    return { perencanaan: a.persen_perencanaan, pengawasan: a.persen_pengawasan, pengelolaan: a.persen_pengelolaan }
  }, [qRpd.data])

  const tl = !!pengguna?.team_leader
  const tahap = tahapRab(server.proyek)
  const lapanganMulai = useLapanganMulai(proyekId, tahap === 'terkunci').data ?? true
  const hak = hakRab({ tahap, jabatan, teamLeader: tl, lapanganMulai })
  const atur = server.pengaturan
  const adaPpn = atur?.ppn_aktif ?? true

  const acuan = atur?.pustaka_id ?? null
  const { pustaka: daftarPustaka, semua: semuaAhsp, ahsp, sumber, siap: ahspSiap } = useAnalisaProyek(acuan)
  const dariBackup = useMemo(() => new Set((qBackup.data ?? []).filter((x) => x.jenis === 'rencana').map((x) => x.rab_item_id)), [qBackup.data])

  const jalankan = async (f: () => Promise<void>): Promise<boolean> => {
    setGalat(null)
    setProses(true)
    try {
      await f()
      await Promise.all([qc.invalidateQueries({ queryKey: ['rab', proyekId] }), qc.invalidateQueries({ queryKey: ['proyek'] })])
      return true
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
      return false
    } finally {
      setProses(false)
    }
  }

  // Nilai kontrak proyek mengikuti total RAB (PPN, dibulatkan) selama draf; dikirim sekali per perubahan yang sudah tersimpan.
  const terkirim = useRef<number | null>(null)
  useEffect(() => {
    if (!hak.ubah || hidup.kotor || nilai === null || nilai === Number(server.proyek.nilai_bantuan ?? -1) || terkirim.current === nilai) return
    const t = setTimeout(() => {
      terkirim.current = nilai
      void sinkronNilaiKontrak(proyekId, nilai).then(() => qc.invalidateQueries({ queryKey: ['proyek'] })).catch(() => { terkirim.current = null })
    }, 800)
    return () => clearTimeout(t)
  }, [hak.ubah, hidup.kotor, nilai, server.proyek.nilai_bantuan, proyekId, qc])

  const berhasil = useRef(false)
  /** Buka tab yang isinya kurang, lalu sorot sel yang perlu dilengkapi. true = ada yang kurang. */
  const tunjukCelah = (d: DataRab, h: ReturnType<typeof hitungKontrak>['hasil']): boolean => {
    const per = new Map(h.baris.map((b) => [b.id, b.kurang]))
    const tanpa = new Set(daftarTanpaAnalisa(d.menu, d.item).map((i) => i.id))
    const celah = celahRab({
      bangunan: [...d.menu].sort((a, b) => a.urutan - b.urutan).map((m) => m.id), dibuka: dibuka?.id, item: d.item,
      tanpaAnalisa: (i) => tanpa.has(i), hargaKurang: (i) => !!per.get(i)?.length,
    })
    if (!celah) return false
    // Selain perencana yang sedang menyusun, isinya hanya bisa dilihat: sebutkan jalannya
    const perencana = tl || jabatan.includes('perencana')
    const caraUbah = hak.ubah ? '' : perencana ? ' Tarik kembali RAB ini dulu supaya bisa diubah.' : ' Kembalikan ke perencana dengan catatan supaya dilengkapi.'
    if (celah.jenis === 'bangunan') { arahkan(`RAB masih kosong. Tambah bangunan dulu, atau impor dari Excel.${caraUbah}`, '[aria-label="Tambah bangunan"]'); return true }
    if (celah.bangunan !== dibuka?.id) keTab(celah.bangunan)
    if (celah.jenis === 'item') { arahkan(`RAB masih kosong. Ketik pekerjaan pertamanya di sini.${caraUbah}`, '[data-baris-baru]'); return true }
    const sel = celah.ids.map((x) => `[data-harga="${x}"]`)
    const lain = celah.jumlah > celah.ids.length ? ` di bangunan ini, ${celah.jumlah - celah.ids.length} lagi di bangunan lain` : ''
    if (celah.jenis === 'analisa') {
      // Mebeler dan Management diisi harga atau persen, bukan analisa
      const harga = ['perabot', 'management'].includes(d.menu.find((m) => m.id === celah.bangunan)?.kategori ?? '')
      arahkan(hak.ubah ? `${harga ? 'Isi harga' : 'Pilih analisa'} untuk ${celah.ids.length} pekerjaan ini dulu${lain}.` : `${celah.ids.length} pekerjaan ini belum punya ${harga ? 'harga' : 'analisa'}${lain}.${caraUbah}`, sel)
      return true
    }
    const kosong = d.komponen.find((k) => k.rab_item_id === celah.ids[0] && k.harga === null)
    if (!kosong) { arahkan(`Analisa pekerjaan ini belum ada isinya. Pilih analisa lain${lain}.${caraUbah}`, sel); return true }
    arahkan(`Harga dasar ${kosong.nama} (${kosong.kode}) belum diisi untuk ${d.pengaturan?.daerah} ${d.pengaturan?.tahun}.`, sel, { aksi: { label: 'Isi harga dasar', jalankan: () => void keHargaDasar(kosong, d) } })
    return true
  }
  const keHargaDasar = async (k: DataRab['komponen'][number], d: DataRab) => {
    const semua = await qc.fetchQuery({ queryKey: ['sumber_daya'], queryFn: daftarSumberDaya, staleTime: 300_000 }).catch(() => [])
    const kumpulan = semua.find((s) => s.id === k.sumber_daya_id)?.pustaka_id ?? d.pengaturan?.pustaka_id
    navigate(`/proyek/${proyekId}/analisa${kumpulan ? `/${kumpulan}?${new URLSearchParams({ daerah: d.pengaturan?.daerah ?? '', tahun: String(d.pengaturan?.tahun ?? ''), cari: k.kode })}` : ''}`)
    arahkan(`Isi harga ${k.nama} di sini, lalu kembali ke RAB.`, `[aria-label=${JSON.stringify(`Harga ${k.kode}`)}]`)
  }
  /** Ketikan terakhir disimpan dulu; false = gagal, dan pita penyimpanannya yang ditunjuk. */
  const siapSimpan = async () => {
    if (!hidup.kotor || await hidup.simpanDulu()) return true
    arahkan('Perubahan terakhir belum tersimpan. Simpan dulu di sini.', '#rab-simpan-lagi')
    return false
  }
  /** Minta dicek dan kunci selalu memakai angka terbaru dari server, bukan yang tersimpan di layar. */
  const denganNilaiTerbaru = async (f: (nilai: number, item: DataRab['item']) => Promise<boolean>) => {
    berhasil.current = false
    if (!hidup.kotor && belumSiap && tunjukCelah(data, hasil)) return false
    return await siapSimpan() && jalankan(async () => {
      const terbaru = await muatUlang()
      const k = hitungKontrak(terbaru)
      if (tunjukCelah(terbaru, k.hasil)) return
      if (k.belumSiap || k.nilai === null) throw new Error(`${k.belumSiap ?? 'Harga belum lengkap'}. Periksa RAB lagi.`)
      berhasil.current = await f(k.nilai, terbaru.item)
    })
  }
  /** Pekerjaan pertama yang volumenya 0, sesuai urutan di RAB. */
  const keVolumeNol = (item: DataRab['item']) => {
    const pertama = [...data.menu].sort((a, b) => a.urutan - b.urutan).flatMap((m) => item.filter((i) => i.menu_id === m.id && Number(i.volume) === 0).sort((a, b) => a.urutan - b.urutan)).at(0)
    navigate(`/proyek/${proyekId}/rab/backup${pertama ? `?tab=${pertama.menu_id}#${pertama.id}` : ''}`)
  }
  const minta = async () => {
    const ok = await denganNilaiTerbaru(async (n, item) => {
      const nol = tanpaVolume(item)
      if (!await tanya(`Minta pengawas mengecek RAB ini? ${nol ? `${nol} pekerjaan volumenya masih 0, jadi belum terhitung di nilai kontrak. ` : ''}Nilai kontraknya ${formatRupiah(n)}. RAB tidak bisa diubah selama dicek, tapi bisa ditarik kembali.`,
        nol ? { ya: 'Tetap kirim', lain: { label: 'Isi volume dulu', jalankan: () => keVolumeNol(item) } } : { ya: 'Kirim untuk dicek' })) return false
      await ajukanRab(proyekId, n)
      return true
    })
    if (ok && berhasil.current) toast.tampilkan({ teks: 'RAB dikirim untuk dicek', durasi: 4000 })
  }
  const kunci = async () => {
    const ok = await denganNilaiTerbaru(async (n, item) => {
      const nol = tanpaVolume(item)
      if (!await tanya(`Kunci RAB dengan nilai kontrak ${formatRupiah(n)} (${adaPpn ? 'termasuk' : 'tanpa'} PPN, dibulatkan)? ${nol ? `${nol} pekerjaan volumenya masih 0. ` : ''}Koefisien dan harga dibekukan. Sebelum pekerjaan lapangan mulai, perencana masih bisa membuka kuncinya.`)) return false
      await sahkanRab(proyekId, n)
      return true
    })
    if (ok && berhasil.current) panduan('rab-disahkan', proyekId)
  }
  const buka = async () => {
    if (await tanya(`Buka kunci RAB? Status kembali ke Draf dan harga mengikuti harga dasar terbaru.${lapanganMulai ? '' : ' Kurva S ikut terbuka.'}`)) void jalankan(() => bukaKembaliRab(proyekId))
  }
  const keTab = (t: string | null) => setSp((x) => { const y = new URLSearchParams(x); if (t) y.set('tab', t); else y.delete('tab'); return y }, { replace: true })
  const gantiKode = () => { const v = !tampilKode; setTampilKode(v); try { localStorage.setItem(KUNCI_KODE, v ? '1' : '0') } catch { /* tetap berlaku di halaman ini */ } }
  const nilaiTampil = tahap === 'terkunci' && Number(server.proyek.nilai_bantuan) > 0 ? Number(server.proyek.nilai_bantuan) : nilai

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Rencana Anggaran Biaya</h1>
        <span className={`badge ${BADGE_TAHAP[tahap]}`}>{LABEL_TAHAP[tahap]}</span>
        {atur && (
          <div className="ml-auto flex flex-wrap gap-2">
            {hak.ubah && (
              <ImporExcel proyekId={proyekId} kantorId={pengguna?.kantor_id ?? ''} daerah={atur.daerah} tahun={atur.tahun} pustaka={daftarPustaka} ahsp={ahspSiap ? ahsp : undefined}
                kategoriBaru={atur.tkdn_aktif !== undefined} siapBuka={siapSimpan} onSelesai={(t) => { toast.tampilkan({ teks: t, durasi: 5000 }); void muatUlang().catch(() => undefined) }} />
            )}
            {data.item.length > 0 && <TombolEksporRab proyekId={proyekId} teks="Ekspor" />}
            {hak.minta && <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void minta()}>Minta dicek</button>}
          </div>
        )}
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {hidup.galat && (
        <div className="pita-status is-perhatian" role="alert">
          <div className="grow min-w-0"><p className="font-semibold">Perubahan terakhir belum tersimpan</p><p className="text-sm">{hidup.galat}</p></div>
          <button type="button" className="btn" onClick={async () => { if (await tanya('Buang perubahan yang belum tersimpan?')) hidup.buang() }}>Buang perubahan</button>
          <button id="rab-simpan-lagi" type="button" className="btn btn-primary" onClick={() => void hidup.cobaLagi()}>Coba simpan lagi</button>
        </div>
      )}
      <PitaStatusRab proyekId={proyekId} tahap={tahap} hak={hak} pengecek={tl || jabatan.includes('pengawas')} diajukanPada={server.proyek.rab_diajukan_pada} catatan={server.proyek.rab_catatan}
        nilai={nilai} nilaiDikirim={Number(server.proyek.nilai_bantuan ?? 0)} belumSiap={belumSiap} lapanganMulai={lapanganMulai} proses={proses}
        onTarik={() => void jalankan(() => tarikRab(proyekId))} onKembalikan={(c) => void jalankan(() => kembalikanRab(proyekId, c))} onKunci={() => void kunci()} onBuka={buka} />

      {!atur ? (
        <PengaturanHarga boleh={hak.ubah} onSimpan={(d, t, pk) => void jalankan(() => simpanPengaturan(proyekId, d, t, pk))} />
      ) : (
        <>
          {hak.ubah && ubahHarga && (
            <PengaturanHarga boleh awal={atur} onBatal={() => setUbahHarga(false)} onSimpan={(d, t, pk) => { setUbahHarga(false); void jalankan(() => simpanPengaturan(proyekId, d, t, pk)) }} />
          )}
          <div className="card panel">
            <dl className="strip-info">
              <div><dt>Sekolah</dt><dd>{server.proyek.nama_sekolah}</dd></div>
              {server.proyek.tahun_anggaran && <div><dt>Tahun anggaran</dt><dd>{server.proyek.tahun_anggaran}</dd></div>}
              <div>
                <dt>Harga dasar daerah</dt>
                <dd>{atur.daerah} {atur.tahun}{hak.ubah && !ubahHarga && <button type="button" className="btn btn-sm btn-ghost" aria-label="Ubah harga dasar daerah" onClick={() => setUbahHarga(true)}>Ubah</button>}</dd>
              </div>
              <div className="strip-nilai">
                <dt>Nilai kontrak{adaPpn ? ', termasuk PPN' : ', tanpa PPN'}{tahap === 'terkunci' ? '' : ' (belum dikunci)'}</dt>
                <dd className="num" data-testid="nilai-kontrak">{nilaiTampil === null ? 'Belum lengkap' : formatRupiah(nilaiTampil)}</dd>
              </div>
            </dl>
            <TabBangunan lembar={hidup.lembar} aktif={dibuka?.id ?? null} bolehUbah={hak.ubah} kategoriBaru={atur.tkdn_aktif !== undefined} kurang={kurang} dariBackup={dariBackup} persenManajemen={persenManajemen}
              onPilih={keTab} onUbah={hidup.terapkan} onUrungkan={hidup.urungkan}>
              {([['rekap', 'Rekap'], ['rpd', 'RPD']] as const).map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-selected={gabungan === k} className={`tab-garis${gabungan === k ? ' is-active' : ''}`} onClick={() => keTab(k)}>{t}</button>
              ))}
            </TabBangunan>
            <div className="bilah-alat">
              {dibuka && <span className="mr-auto">Kategori: <strong>{LABEL_KATEGORI[dibuka.kategori]}</strong></span>}
              {gabungan && <span className="mr-auto">{gabungan === 'rekap' ? 'Rekapitulasi semua bangunan' : 'Rencana penggunaan dana'}</span>}
              {dibuka && (
                <div className="flex items-center gap-2">
                  <span ref={setTempatPilih} />
                  {hak.ubah && <button type="button" className="btn btn-icon btn-sm btn-ghost" aria-label="Urungkan perubahan terakhir" title="Urungkan (Ctrl+Z)" disabled={!hidup.bisaUrung} onClick={hidup.urungkan}><Undo2 aria-hidden="true" strokeWidth={1.75} size={15} /></button>}
                  <button type="button" role="switch" aria-checked={tampilKode} aria-labelledby="rab-kode" className={`saklar${tampilKode ? ' is-on' : ''}`} onClick={gantiKode}><span /></button>
                  <span id="rab-kode">Tampilkan kode analisa</span>
                </div>
              )}
              {atur.tkdn_aktif !== undefined && (
                <div className="flex items-center gap-2">
                  <button type="button" role="switch" aria-checked={atur.tkdn_aktif} aria-labelledby="rab-tkdn" className={`saklar${atur.tkdn_aktif ? ' is-on' : ''}`} disabled={!hak.ubah || proses} title={hak.ubah ? undefined : 'Diatur oleh perencana proyek'}
                    onClick={() => void jalankan(() => simpanTkdnAktif(proyekId, !atur.tkdn_aktif))}><span /></button>
                  <span id="rab-tkdn">Tampilkan TKDN</span>
                </div>
              )}
            </div>
            {gabungan === 'rekap' ? <TabRekap data={data} hasil={hasil} bolehUbah={hak.ubah} jalankan={jalankan} /> : gabungan === 'rpd' ? <TabRpd data={data} bolehUbah={hak.ubah} /> : !dibuka ? (
              <div className="panel-isi">
                <p className="font-semibold">{hak.ubah ? 'Belum ada bangunan.' : 'RAB belum diisi perencana.'}</p>
                {hak.ubah && <p className="text-sm">Klik Tambah bangunan untuk membuat tab pertama, atau impor file Excel tim lewat tombol Impor di atas.</p>}
              </div>
            ) : (
              <LembarRab key={dibuka.id} bangunan={dibuka.id} hidup={hidup} hasil={hasil} bolehUbah={hak.ubah} dariBackup={dariBackup} semuaAhsp={semuaAhsp} ahsp={ahsp} sumber={sumber}
                daerah={atur.daerah} tahun={atur.tahun} pustakaAcuan={acuan} tampilKode={tampilKode} tempatPilih={tempatPilih} />
            )}
          </div>
        </>
      )}
    </section>
  )
}
