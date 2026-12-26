// Backup volume RAB (Perencana): kolom "Perhitungan" per item, diketik seperti rumus Excel (6,97 × 8,12 + 0,232 × 3,335),
// bisa beberapa baris dan bisa memakai koefisien besi. Begitu disimpan, volume item RAB = jumlah semua barisnya. Tanpa foto.
import { useEffect, useMemo, useRef, useState } from 'react'
import { arahkan } from '../../layout/arahkan'
import { tanya } from '../../layout/Tanya'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { GalatMuat } from '../../layout/GalatMuat'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { useSesi } from '../../auth/useSesi'
import { satuanTampil } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { useRab } from '../ahsp-rab/api-rab'
import { daftarBangunan, isiBangunan, keLembar, susunTampilan } from '../ahsp-rab/lembar-core'
import { PilihAnalisaItem } from '../ahsp-rab/PilihAnalisaItem'
import { TabBangunan } from '../ahsp-rab/TabBangunan'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { segmenPerItem, simpanBackup, simpanKeteranganVolume, useBackup } from './api-backup'
import { BARIS_KOSONG, barisRencana, barisTerisi, hitungBaris, hitungSemuaBaris, namaBerikut, segmenRencana, type BarisHitung } from './backup-core'
import { BarisBackup } from './BarisBackup'

/** Isi yang berarti saja, supaya menambah baris kosong tidak dianggap perubahan. */
const sidik = (b: BarisHitung[]) => JSON.stringify(b.filter(barisTerisi).map((x) => [x.nama.trim(), x.rumus.trim(), x.koef?.trim() ?? null]))

export function HalamanBackupRencana() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qB = useBackup(proyekId)
  const tl = !!pengguna?.team_leader
  const rabDraf = qR.data?.proyek.status_rab === 'draf' && !qR.data.proyek.rab_diajukan_pada
  const boleh = (bisa({ teamLeader: tl, jabatan }, 'kelola_rab') || tl) && rabDraf
  const [draf, setDraf] = useState<Record<string, BarisHitung[]>>({})
  const [drafKet, setDrafKet] = useState<Record<string, string>>({})
  const [sp, setSp] = useSearchParams()
  /** Item yang sel volumenya diklik di RAB. */
  const fokus = useLocation().hash.slice(1)
  const [proses, setProses] = useState(false)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  /** Pekerjaan yang analisanya sedang dipilih, dan tombol tempat pilihannya menempel. */
  const [analisa, setAnalisa] = useState<{ id: string; jangkar: HTMLElement; isian: HTMLElement | null } | null>(null)
  const mintaFokus = useRef<HTMLElement | null>(null)
  // Menunggu isian aktif lagi: selama menyimpan semuanya dimatikan
  useEffect(() => { if (!proses && mintaFokus.current) { mintaFokus.current.focus(); mintaFokus.current = null } })
  const server = useMemo(() => segmenPerItem(qB.data ?? [], 'rencana'), [qB.data])
  usePenjagaKeluar(Object.keys(draf).length + Object.keys(drafKet).length > 0, { simpan: () => simpan() })

  if (qP.isLoading || qR.isLoading || qB.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat backup volume" />
  if (!qP.data || !qR.data) return <GalatMuat teks="Backup volume tidak bisa dimuat." />

  const items = qR.data.item
  /** Biaya manajemen berupa persen: volumenya selalu 1, tidak dihitung di sini. */
  const persen = (itemId: string) => items.find((i) => i.id === itemId)?.persen_fisik != null
  const barisServer = (itemId: string) => barisRencana(persen(itemId) ? [] : server.get(itemId) ?? [], Number(items.find((i) => i.id === itemId)?.volume ?? 0))
  const barisItem = (itemId: string) => draf[itemId] ?? barisServer(itemId)
  const ketServer = (itemId: string) => items.find((i) => i.id === itemId)?.keterangan_volume ?? ''
  const barisKotor = Object.keys(draf).filter((k) => sidik(draf[k]) !== sidik(barisServer(k)))
  const ketKotor = Object.keys(drafKet).filter((k) => drafKet[k].trim() !== ketServer(k))
  const kotor = [...new Set([...barisKotor, ...ketKotor])]
  // Kolom keterangan baru muncul setelah database punya kolomnya.
  const adaKet = items.some((i) => i.keterangan_volume !== undefined)
  const sudah = items.filter((i) => barisItem(i.id).some(barisTerisi)).length
  const keTab = (b: string | null) => setSp(b ? { tab: b } : {}, { replace: true })

  async function simpan(): Promise<boolean> {
    const salah = barisKotor.find((k) => hitungSemuaBaris(draf[k]).salah)
    if (salah) {
      const it = items.find((i) => i.id === salah)
      if (it) keTab(it.menu_id)
      setPesan(null)
      arahkan(`Perhitungan "${it?.uraian ?? ''}" belum benar. Perbaiki isian ini dulu.`, '.lembar-backup [aria-invalid="true"]')
      return false
    }
    if (!kotor.length) {
      setPesan(null)
      if (tampil.some((x) => x.baris.jenis === 'item')) arahkan('Belum ada yang diubah. Isi perhitungan volumenya di sini dulu.', `[data-hitung="${kosongPertama ?? tampil.find((x) => x.baris.jenis === 'item')!.baris.id}|0"]`)
      else arahkan('Belum ada pekerjaan di bangunan ini. Tambahkan dulu di RAB.', '#bk-ke-rab')
      return false
    }
    setProses(true); setPesan(null)
    const kirim = new Map(barisKotor.map((k) => [k, draf[k]]))
    const kirimKet = new Map(ketKotor.map((k) => [k, drafKet[k]]))
    // Hanya draf yang terkirim (nilai yang sama) yang dibuang; isian baru selama menyimpan tetap.
    const buang = (keys: string[]) => {
      setDraf((cur) => Object.fromEntries(Object.entries(cur).filter(([k, v]) => !(keys.includes(k) && kirim.get(k) === v))))
      setDrafKet((cur) => Object.fromEntries(Object.entries(cur).filter(([k, v]) => !(keys.includes(k) && kirimKet.get(k) === v))))
    }
    let ok = 0
    try {
      for (const itemId of kotor) {
        const baris = kirim.get(itemId)
        const ket = kirimKet.get(itemId)
        if (baris) await simpanBackup(proyekId, itemId, 'rencana', segmenRencana(baris))
        if (ket !== undefined) await simpanKeteranganVolume(proyekId, itemId, ket.trim())
        ok++
      }
      buang(kotor)
      await qc.invalidateQueries({ queryKey: ['backup', proyekId] })
      await qc.invalidateQueries({ queryKey: ['rab', proyekId] })
      setPesan({ ok: true, teks: `${ok} item tersimpan.` })
      return true
    } catch (e) {
      buang(kotor.slice(0, ok))
      await qc.invalidateQueries({ queryKey: ['backup', proyekId] })
      await qc.invalidateQueries({ queryKey: ['rab', proyekId] })
      setPesan({ ok: false, teks: e instanceof Error ? e.message : 'Gagal menyimpan' })
      return false
    } finally { setProses(false) }
  }

  const { pengaturan } = qR.data
  const itemAnalisa = analisa && items.find((i) => i.id === analisa.id)
  const tutupAnalisa = (terpilih: boolean) => {
    // Setelah terpilih tombolnya hilang: lanjut mengetik di perhitungan pekerjaan yang sama
    mintaFokus.current = (terpilih ? analisa?.isian : analisa?.jangkar) ?? null
    setAnalisa(null)
  }
  const lembar = keLembar(qR.data)
  const bangunan = daftarBangunan(lembar)
  const diminta = sp.get('tab') ?? items.find((i) => i.id === fokus)?.menu_id
  const dibuka = bangunan.find((b) => b.id === diminta) ?? bangunan[0]
  const tampil = dibuka ? susunTampilan(isiBangunan(lembar, dibuka.id), new Map()).slice(1) : []
  const terisi = (itemId: string) => barisItem(itemId).some(barisTerisi)
  const kurang = new Map<string, number>()
  for (const i of items) if (!terisi(i.id)) kurang.set(i.menu_id, (kurang.get(i.menu_id) ?? 0) + 1)
  const kosongPertama = tampil.find((x) => x.baris.jenis === 'item' && !terisi(x.baris.id))?.baris.id
  const kolom = adaKet ? 9 : 8
  // Satu baris yang bisa dipilih = satu baris hitungan: "<id item>|<urutan>"
  const isiHitung = (itemId: string) => { const b = barisItem(itemId); return b.length ? b : [BARIS_KOSONG] }
  const urut = tampil.flatMap(({ baris: b }) => (b.jenis === 'item' ? isiHitung(b.id).map((_, n) => `${b.id}|${n}`) : []))
  const pecah = (id: string) => { const [itemId, n] = id.split('|'); return { itemId, n: Number(n) } }
  const hapusHitungan = async (semua: string[], kosongkan: () => void) => {
    const ids = semua.filter((id) => !persen(pecah(id).itemId))
    if (!ids.length) return kosongkan()
    if (ids.length > 1 && !await tanya(`Hapus ${ids.length} baris perhitungan? Baru berlaku setelah disimpan.`)) return
    kosongkan()
    const buang = new Set(ids)
    setDraf({ ...draf, ...Object.fromEntries([...new Set(ids.map((id) => pecah(id).itemId))].map((k) => [k, isiHitung(k).filter((_, n) => !buang.has(`${k}|${n}`))])) })
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Backup volume RAB</h1>
        <p className="form-ket w-full order-last">Digunakan untuk: mengisi volume semua pekerjaan di RAB, dengan rumus seperti lembar perhitungan volume di Excel.</p>
        <Link to={`/proyek/${proyekId}/rab${dibuka ? `?tab=${dibuka.id}` : ''}`} id="bk-ke-rab" className="btn btn-sm">Ke RAB</Link>
        {boleh && (
          <button type="button" className="btn btn-primary btn-sm" disabled={proses} onClick={() => void simpan()}>
            {proses ? 'Menyimpan…' : `Simpan perubahan (${kotor.length} item)`}
          </button>
        )}
      </div>
      <details className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        <summary className="cursor-pointer font-semibold">Cara mengisi</summary>
        <ul className="list-disc pl-5 pt-1 space-y-1">
          <li>Ketik perhitungan dengan angka, + − × : dan kurung, mis. <span className="num">6,97 × 8,12 + 0,232 × 3,335</span>.</li>
          <li>Tulisan abu-abu di kolom Perhitungan mengikuti satuannya: m³ = panjang × lebar × tinggi, m² = panjang × lebar, m¹ = panjang.</li>
          <li>Satuan mengikuti analisanya. Kalau tertulis Pilih analisa, klik untuk memilihnya langsung di sini; harga di RAB ikut terisi.</li>
          <li>Tombol + menambah baris di bawahnya; semua baris dijumlahkan. Nama baris terisi otomatis dan bisa diganti, mis. L1 atau P1.</li>
          <li>Untuk besi, isi panjang total dalam meter, lalu pilih ukuran besi atau ketik koefisiennya. Hasilnya dalam kg.</li>
          <li>Volume di RAB selalu diambil dari halaman ini setelah disimpan. Angka dari impor atau tempelan Excel tampil sebagai perhitungan awal dan bisa diganti rumus.</li>
        </ul>
      </details>
      {!rabDraf && <p className="list-row text-sm" role="status">{qR.data.proyek.status_rab === 'draf' ? 'RAB sedang menunggu dicek; backup volume hanya bisa dilihat. Tarik kembali RAB di halaman RAB untuk mengubahnya.' : 'RAB sudah terkunci; backup volume hanya bisa dilihat. Buka kunci RAB dulu untuk mengubahnya.'}</p>}
      <p className="text-sm num text-left"><strong>{sudah}</strong> dari {items.length} pekerjaan sudah ada volumenya</p>
      {pesan && <p className={pesan.ok ? 'text-sm' : 'field-error'} role={pesan.ok ? 'status' : 'alert'}>{pesan.teks}</p>}
      <div className="card panel">
        <TabBangunan lembar={lembar} aktif={dibuka?.id ?? null} kurang={kurang} ketKurang="item belum ada volume" onPilih={keTab} />
        {!tampil.length ? (
          <div className="panel-isi">
            <p className="font-semibold">Belum ada pekerjaan{dibuka && ` di ${dibuka.nama}`}.</p>
            <p className="text-sm">Bangunan dan pekerjaan ditambahkan di halaman RAB, lalu volumenya diisi di sini.</p>
          </div>
        ) : (
          <PilihBaris urut={urut} sebutan="baris" label={(id) => { const { itemId, n } = pecah(id); return `${n ? `baris ${n + 1} ` : ''}${items.find((i) => i.id === itemId)?.uraian ?? ''}` }}
            aksi={(id, kosongkan) => {
              const { itemId, n } = pecah(id)
              const bisaUbah = boleh && !proses && !persen(itemId)
              return aksiAda(bisaUbah && { label: 'Tambah baris perhitungan', jalankan: () => { const x = isiHitung(itemId); setDraf({ ...draf, [itemId]: [...x, { ...BARIS_KOSONG, nama: namaBerikut(x) }] }) } },
                bisaUbah && { label: 'Hapus baris', bahaya: true, mati: n === 0 && isiHitung(itemId).length === 1 && !barisTerisi(isiHitung(itemId)[0]) && 'Barisnya masih kosong', jalankan: () => hapusHitungan([id], kosongkan) })
            }}
            aksiBanyak={(ids, kosongkan) => aksiAda(boleh && !proses && { label: 'Hapus baris', bahaya: true, jalankan: () => hapusHitungan(ids, kosongkan) })}
            salin={{
              kepala: ['No', 'Uraian pekerjaan', 'Nama', 'Perhitungan', 'Koef. besi (kg/m)', 'Hasil', 'Satuan'],
              baris: (id) => { const { itemId, n } = pecah(id); const it = tampil.find((x) => x.baris.id === itemId)!; const b = isiHitung(itemId)[n]; return [it.nomor, it.baris.jenis === 'item' ? it.baris.uraian : '', b.nama, b.rumus, b.koef, hitungBaris(b).nilai, it.baris.jenis === 'item' ? satuanTampil(it.baris.satuan) : ''] },
            }}>
          {(t) => (<>
          <div className="bilah-alat justify-end">{t.tombol()}</div>
          <div className="lembar-gulir">
            <table className="tabel tabel-rupiah lembar-backup" style={{ minWidth: adaKet ? 1000 : 840 }} aria-label="Tabel backup volume">
              <thead>
                <tr>
                  {t.kepala}<th style={{ width: 52 }}>No</th>
                  <th className="kiri kolom-uraian">Uraian pekerjaan</th>
                  <th style={{ width: 76 }}>Nama</th>
                  <th className="kiri" style={{ width: '20%' }}>Perhitungan</th>
                  <th style={{ width: 92 }}>Koef. besi (kg/m)</th>
                  <th style={{ width: 76 }}>Hasil</th>
                  <th style={{ width: 60 }}>Satuan</th>
                  <th style={{ width: 84 }}>Volume</th>
                  {adaKet && <th className="kiri" style={{ width: '12%' }}>Keterangan</th>}
                </tr>
              </thead>
              <tbody>
                {tampil.map(({ baris: b, nomor }) => (b.jenis !== 'item' ? (
                  <tr key={b.id} className="baris-judul" data-tingkat={b.jenis === 'judul' ? b.tingkat : 1}>
                    {t.kotakKosong}<td>{nomor}</td>
                    <th scope="row" colSpan={kolom - 1} className="kiri"><div style={{ paddingLeft: b.jenis === 'judul' ? `${(b.tingkat - 1) * 1.25}rem` : undefined }}>{b.nama}</div></th>
                  </tr>
                ) : (
                  <BarisBackup key={b.id} nomor={nomor} uraian={b.uraian} satuan={b.satuan} baris={barisItem(b.id)} fokus={b.id === fokus} bolehUbah={boleh && b.persen_fisik == null} proses={proses}
                    keterangan={adaKet ? drafKet[b.id] ?? ketServer(b.id) : undefined}
                    pilihan={t} idBaris={(n) => `${b.id}|${n}`}
                    onUbah={(x) => { if (x.length < isiHitung(b.id).length) t.kosongkan(); setDraf({ ...draf, [b.id]: x }) }} onKeterangan={(t) => setDrafKet({ ...drafKet, [b.id]: t })}
                    onPilihAnalisa={boleh && pengaturan ? (jangkar) => { setPesan(null); setAnalisa({ id: b.id, jangkar, isian: jangkar.closest('tr')?.querySelector<HTMLElement>('input[aria-label^="Perhitungan"]') ?? null }) } : undefined} />
                )))}
              </tbody>
            </table>
          </div>
          </>)}
          </PilihBaris>
        )}
      </div>
      {analisa && itemAnalisa && pengaturan && (
        <PilihAnalisaItem key={analisa.id} data={{ ...qR.data, pengaturan }} item={itemAnalisa} jangkar={analisa.jangkar} adaHitungan={terisi(analisa.id)}
          onProses={setProses} onGalat={(teks) => setPesan({ ok: false, teks })} onTutup={tutupAnalisa} />
      )}
    </section>
  )
}
