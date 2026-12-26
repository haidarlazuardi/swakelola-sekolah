// Usulan kurva S yang meniru cara kerja lapangan (murni, tanpa React/Supabase):
// 1. lama kerja dari orang-hari (koefisien upah × volume), bukan dari harga;
// 2. urutan kerja per bangunan, boleh tumpang tindih, dengan jeda beton mengeras dan plesteran kering;
// 3. jumlah orang per hari dibuat serendah mungkin asal selesai tepat waktu, naik di awal dan turun di akhir;
// 4. dari beberapa susunan yang sama-sama memenuhi syarat itu, dipilih yang kurvanya paling mulus.
import type { KategoriMenu } from '../../lib/db-types'
import type { JadwalBaru } from './api-pengawasan'

export const HARI_KERJA = 6

export type Tahap =
  | 'sepanjang' | 'mobdemob' | 'perabot'
  | 'siap' | 'bongkar' | 'tanah' | 'pondasi' | 'sloof' | 'kolom' | 'dinding' | 'balok' | 'rangka_atap' | 'atap' | 'instalasi' | 'utilitas'
  | 'plester' | 'rangka_plafon' | 'plafon' | 'lantai' | 'kusen' | 'lain' | 'cat' | 'pasang' | 'luar' | 'akhir'

/** Urutan aturan penting: yang di atas menang. Dicocokkan ke uraian dulu, lalu ke judul terdalam sampai terluar. */
const ATURAN: [Tahap, RegExp][] = [
  ['mobdemob', /demobilisasi/i],
  ['sepanjang', /\bk3k?\b|smkk|keselamatan|air kerja|listrik kerja|administrasi (kegiatan|proyek|pelaksanaan)|dokumentasi|pelaporan|manaj?emen|management|honor/i],
  ['akhir', /pembersihan akhir|(setelah|sesudah) pekerjaan|testing|commissioning|serah terima/i],
  ['bongkar', /bongkar(?!\s*pasang)|puing/i],
  ['siap', /papan (nama|proyek|informasi|kegiatan)|mobilisasi|bou?wplank|uitzet|pengukuran|direksi|pembersihan|persiapan|pagar sementara/i],
  ['cat', /pengecatan|^(biaya |pekerjaan )?(cat\b|plamir|plamur|meni\b|politur|pelitur)/i],
  ['utilitas', /septic|sept?ictank|resapan|sumur|menara air|\btor[ne]n?\b|toren|tandon|tangki|pompa|bak kontrol/i],
  ['luar', /paving|conblock|saluran|u-?ditch|gorong|taman|halaman|rabat|pagar/i],
  ['perabot', /meja|kursi|lemari|\brak\b|papan tulis|mebel|perabot|ranjang|karpet/i],
  ['atap', /list?\s?plan[kg]|lisplang|talang|bubungan|\bnok\b/i],
  ['rangka_plafon', /(rangka|hollow).*(plafon|langit)/i],
  ['plafon', /plafon|gypsum|langit|list profil/i],
  ['rangka_atap', /kuda|rangka atap|gording|baja ringan|usuk|\breng\b|\bkaso\b|jurai/i],
  ['atap', /genteng|genting|onduline|spandek|bitumen|penutup atap|\batap\b(?!.*beton)/i],
  ['pasang', /penyambungan/i],
  ['instalasi', /instalasi|conduit|\bpipa\b|kabel|\btitik\b|sparing|jaringan/i],
  ['pasang', /lampu|saklar|stop\s?kontak|\bmcb\b|panel|closet|kloset|wastafel|\bk(e)?ran\b|floor drain|urinoir|shower|exhaust|sanitair|sambungan/i],
  ['kusen', /kusen|pintu|jendela|bouvenli?gh?t?|engsel|kunci|kaca|handle|grendel|folding gate|rolling door/i],
  ['plester', /plester|\baci(an)?\b|skim|benangan|waterproof/i],
  ['pondasi', /pond?asi|fondasi|batu (kali|belah|kosong)|a?anstamping|lantai kerja|foot\s?plat|cakar ayam|strauss|urugan (kembali|pasir)|pasir urug/i],
  ['tanah', /galian|urugan|timbunan|pemadatan|\btanah\b/i],
  ['sloof', /sloof/i],
  ['kolom', /kolom/i],
  ['balok', /balok|\bring\b|lintel|latei|\bplat\b|\bpelat\b|\bdak\b|konsol|sopi/i],
  ['lantai', /lantai|keramik|granit|tegel|ubin|plint|vinyl|screed|homogen/i],
  ['dinding', /\bbata\b|batako|hebel|trasram|roster|dinding|partisi|pasangan/i],
  ['cat', /\bcat\b|cat-catan/i],
]
/** Hanya untuk judul: terlalu umum bila dicocokkan ke uraian (mis. "Beton Mutu K-225" di bawah judul Sloof). */
const ATURAN_UMUM: [Tahap, RegExp][] = [['kolom', /beton|struktur|bekisting|pembesian/i], ['instalasi', /listrik|air bersih|air kotor/i], ['pasang', /sanitasi|toilet/i]]

export function tahapItem(i: { uraian: string; kelompok: string; kategori: KategoriMenu }): Tahap {
  if (i.kategori === 'management') return 'sepanjang'
  if (i.kategori === 'perabot') return 'perabot'
  const teks = [i.uraian, ...i.kelompok.split('›').reverse()]
  for (const aturan of [ATURAN, ATURAN_UMUM]) {
    for (const t of teks) { const k = aturan.find(([, r]) => r.test(t.trim())); if (k) return k[0] }
  }
  return i.kategori === 'persiapan' ? 'siap' : i.kategori === 'sanitasi' ? 'utilitas' : 'lain'
}

/**
 * Syarat mulai: [tahap sebelumnya, bagian yang harus sudah selesai, jeda (minggu)].
 * Bagian < 1 = boleh tumpang tindih, tetapi tidak boleh menyalip tahap sebelumnya.
 */
const SYARAT: Partial<Record<Tahap, [Tahap, number, number][]>> = {
  siap: [],
  bongkar: [['siap', 0.5, 0]],
  tanah: [['siap', 1, 0], ['bongkar', 0.7, 0]],
  pondasi: [['tanah', 0.5, 0]],
  sloof: [['pondasi', 0.6, 0]],
  kolom: [['sloof', 0.7, 0.3]],
  dinding: [['sloof', 1, 0.5], ['kolom', 0.4, 0]],
  balok: [['kolom', 0.8, 0], ['dinding', 0.6, 0]],
  rangka_atap: [['balok', 1, 0.5]], // beton ring balok mengeras dulu
  atap: [['rangka_atap', 0.5, 0]],
  utilitas: [['siap', 1, 0], ['bongkar', 1, 0]],
  instalasi: [['dinding', 0.7, 0]],
  lain: [['dinding', 0.5, 0]],
  plester: [['dinding', 0.8, 0], ['instalasi', 0.4, 0], ['atap', 0.5, 0]],
  rangka_plafon: [['atap', 0.8, 0]],
  plafon: [['rangka_plafon', 0.7, 0], ['instalasi', 0.8, 0]],
  lantai: [['plester', 0.8, 0], ['plafon', 0.6, 0]],
  kusen: [['plester', 0.8, 0]],
  cat: [['plester', 0.6, 1], ['plafon', 0.7, 0]], // plesteran dan acian kering dulu
  pasang: [['cat', 0.5, 0], ['lantai', 0.8, 0]],
  luar: [['atap', 0.8, 0]],
  akhir: [['cat', 1, 0], ['pasang', 1, 0], ['lantai', 1, 0], ['kusen', 1, 0], ['luar', 1, 0], ['utilitas', 1, 0], ['lain', 1, 0], ['instalasi', 1, 0]],
}
const URUT = Object.keys(SYARAT) as Tahap[]
/** Jumlah orang yang wajar bekerja bersamaan pada satu tahap di satu bangunan. */
const REGU: Partial<Record<Tahap, number>> = { tanah: 8, pondasi: 8, sloof: 8, kolom: 8, balok: 8, plester: 8, bongkar: 8, instalasi: 3, pasang: 3, kusen: 4, siap: 4 }
const REGU_UMUM = 6

export interface ItemUsulan {
  id: string
  menuId: string
  menuUrutan: number
  urutan: number
  uraian: string
  kelompok: string
  kategori: KategoriMenu
  /** Jumlah harga item (rupiah); hanya untuk menaksir orang-hari item tanpa koefisien upah. */
  nilai: number
  /** Orang-hari dari koefisien upah; null = tidak ada analisanya. */
  orangHari: number | null
}
export interface HasilUsulan {
  jadwal: JadwalBaru[]
  /** Total orang-hari pekerjaan lapangan. */
  orangHari: number
  /** Rata-rata orang per hari tiap minggu. */
  orangPerMinggu: number[]
  /** Item lapangan yang orang-harinya ditaksir dari harga. */
  ditaksir: number
  /** Terisi bila durasi proyek lebih pendek dari kebutuhan urutan kerja yang wajar. */
  mingguWajar: number | null
}

export interface Kegiatan { menu: string; menuUrutan: number; tahap: Tahap; kerja: number; item: { id: string; kerja: number }[]; sisa: number; dahulu: { k: Kegiatan; bagian: number; jeda: number }[] }
interface Simulasi { selesai: boolean; riwayat: number[][] }

/** Taksiran untuk item tanpa koefisien upah bila proyek tidak punya pembanding: ±30% harga adalah upah, ±Rp160 ribu per orang-hari. */
const OH_PER_RUPIAH = 0.3 / 160_000

const tengah = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }

function susunKegiatan(item: (ItemUsulan & { tahap: Tahap; kerja: number })[]): Kegiatan[] {
  const per = new Map<string, Kegiatan>()
  // Galian baru diurug kembali setelah pondasinya terpasang, walau di RAB ditulis lebih dulu
  const urugKembali = (i: ItemUsulan) => Number(/urug\w* kembali/i.test(i.uraian))
  for (const i of [...item].sort((a, b) => a.menuUrutan - b.menuUrutan || urugKembali(a) - urugKembali(b) || a.urutan - b.urutan)) {
    const kunci = `${i.menuId}|${i.tahap}`
    const k = per.get(kunci) ?? { menu: i.menuId, menuUrutan: i.menuUrutan, tahap: i.tahap, kerja: 0, item: [], sisa: 0, dahulu: [] }
    k.kerja += i.kerja
    k.item.push({ id: i.id, kerja: i.kerja })
    per.set(kunci, k)
  }
  // Tahap yang tidak ada di bangunan ini dilompati: syaratnya diteruskan ke tahap sebelumnya lagi.
  const cari = (menu: string, syarat: [Tahap, number, number][]): Kegiatan['dahulu'] => syarat.flatMap(([t, bagian, jeda]) => {
    const k = per.get(`${menu}|${t}`)
    return k ? [{ k, bagian, jeda }] : cari(menu, (SYARAT[t] ?? []).map(([x, b, j]) => [x, Math.max(b, bagian), Math.max(j, jeda)]))
  })
  const semua = [...per.values()].sort((a, b) => a.menuUrutan - b.menuUrutan || URUT.indexOf(a.tahap) - URUT.indexOf(b.tahap))
  for (const k of semua) k.dahulu = cari(k.menu, SYARAT[k.tahap] ?? [])
  return semua
}

/** Pilihan susunan yang sama-sama wajar: bangunan serentak atau bergiliran, regu finishing biasa atau ditambah. */
interface Susunan { giliran: boolean; finishing: number }
const SUSUNAN: Susunan[] = [1, 1.5, 2].flatMap((finishing) => [{ giliran: false, finishing }, { giliran: true, finishing }])
const FINISHING: Tahap[] = ['plester', 'rangka_plafon', 'plafon', 'lantai', 'kusen', 'cat']

/** `longgar` 1 = regu dan jeda wajar; makin kecil makin banyak orang per tahap dan makin pendek jedanya (proyek sangat pendek). */
function simulasi(keg: Kegiatan[], langkah: number, hariPerLangkah: number, orang: number, longgar: number, susunan: Susunan = SUSUNAN[0]): Simulasi {
  const hari = langkah * hariPerLangkah
  const regu = keg.map((k) => Math.max(REGU[k.tahap] ?? REGU_UMUM, k.kerja / (hari * 0.15)) * (FINISHING.includes(k.tahap) ? susunan.finishing : 1) / Math.max(longgar, 0.01))
  // Prioritas: yang ekor pekerjaannya paling panjang didahulukan
  const sesudah = new Map<Kegiatan, number>()
  for (let i = keg.length - 1; i >= 0; i--) {
    const k = keg[i]
    k.sisa = k.kerja / regu[i] + (sesudah.get(k) ?? 0)
    for (const d of k.dahulu) sesudah.set(d.k, Math.max(sesudah.get(d.k) ?? 0, k.sisa * d.bagian + d.jeda * HARI_KERJA * longgar))
  }
  const indeks = new Map(keg.map((k, i) => [k, i]))
  const maju = keg.map(() => 0)
  const riwayat: number[][] = keg.map(() => [0])
  let belum = keg.length
  for (let t = 1; t <= langkah && belum > 0; t++) {
    const p = t / langkah
    const bentuk = p < 0.2 ? 0.35 + 0.65 * (p / 0.2) : p > 0.75 ? 1 - 0.65 * ((p - 0.75) / 0.25) : 1
    let ada = orang * bentuk * hariPerLangkah
    const urut = keg.map((_, i) => i).filter((i) => maju[i] < keg[i].kerja)
      .sort((a, b) => Number(maju[b] > 0) - Number(maju[a] > 0) || (susunan.giliran ? keg[a].menuUrutan - keg[b].menuUrutan : 0) || keg[b].sisa - keg[a].sisa || a - b)
    for (const i of urut) {
      if (ada <= 1e-9) break
      const k = keg[i]
      let batas = 1
      for (const d of k.dahulu) {
        const j = indeks.get(d.k)!
        const lalu = Math.max(0, t - 1 - Math.round((d.jeda * HARI_KERJA * longgar) / hariPerLangkah))
        const f = riwayat[j][Math.min(lalu, riwayat[j].length - 1)] / d.k.kerja
        batas = Math.min(batas, f >= 1 - 1e-9 ? 1 : d.bagian >= 1 ? 0 : Math.max(0, (f - d.bagian) / (1 - d.bagian)))
      }
      const kerja = Math.min(k.kerja * batas - maju[i], regu[i] * hariPerLangkah, ada)
      if (kerja <= 0) continue
      maju[i] = maju[i] + kerja >= k.kerja - 1e-9 ? k.kerja : maju[i] + kerja
      ada -= kerja
      if (maju[i] === k.kerja) belum--
    }
    for (let i = 0; i < keg.length; i++) riwayat[i].push(maju[i])
  }
  return { selesai: belum === 0, riwayat }
}

const langkahUntuk = (n: number) => { const langkah = Math.max(n * HARI_KERJA, 60); const per = Math.ceil(langkah / n); return { langkah: per * n, per, hari: HARI_KERJA / per } }
const muat = (keg: Kegiatan[], n: number, longgar: number) => { const l = langkahUntuk(n); return simulasi(keg, l.langkah, l.hari, 1e12, longgar).selesai }

/** Bagian per minggu → isian jadwal: potongan kecil (<8%) digabung ke tetangga, dibulatkan ke persen penuh. */
export function rapikanPorsi(id: string, bagian: number[]): JadwalBaru {
  let isi = bagian.map((v, i) => ({ m: i + 1, v })).filter((x) => x.v > 1e-9)
  while (isi.length > 1) {
    const kecil = isi.reduce((a, b) => (b.v < a.v ? b : a))
    if (kecil.v >= 0.08) break
    const i = isi.indexOf(kecil)
    const ke = i === 0 ? isi[1] : i === isi.length - 1 ? isi[i - 1] : isi[i - 1].v > isi[i + 1].v ? isi[i - 1] : isi[i + 1]
    ke.v += kecil.v
    isi = isi.filter((x) => x !== kecil)
  }
  const minggu = isi.map((x) => x.m)
  const rata = 1 / isi.length
  if (isi.every((x) => Math.abs(x.v - rata) <= rata * 0.25)) return { rab_item_id: id, minggu, porsi: null }
  const porsi = isi.map((x) => Math.round(x.v * 100))
  porsi[porsi.indexOf(Math.max(...porsi))] += 100 - porsi.reduce((s, x) => s + x, 0)
  return { rab_item_id: id, minggu, porsi }
}

const rentang = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/** Item dikelompokkan jadi kegiatan (bangunan × tahap) lengkap dengan kebutuhan tenaga dan syarat mulainya. */
export function siapkanKegiatan(item: ItemUsulan[]) {
  const bertahap = item.map((i) => ({ ...i, tahap: tahapItem(i) }))
  const lapangan = bertahap.filter((i) => SYARAT[i.tahap])
  // Orang-hari item tanpa koefisien upah: pembanding orang-hari per rupiah dari tahap yang sama, lalu seluruh proyek.
  const rasio = lapangan.filter((i) => (i.orangHari ?? 0) > 0 && i.nilai > 0).map((i) => ({ tahap: i.tahap, r: i.orangHari! / i.nilai }))
  const rasioUmum = rasio.length >= 5 ? tengah(rasio.map((x) => x.r)) : OH_PER_RUPIAH
  const rasioTahap = (t: Tahap) => { const xs = rasio.filter((x) => x.tahap === t).map((x) => x.r); return xs.length ? tengah(xs) : rasioUmum }
  const kerja = (i: (typeof lapangan)[number]) => Math.max(0.05, i.orangHari ?? Math.max(0, i.nilai) * rasioTahap(i.tahap))
  return { bertahap, lapangan, keg: susunKegiatan(lapangan.map((i) => ({ ...i, kerja: kerja(i) }))) }
}

export function usulanJadwal(item: ItemUsulan[], nMinggu: number): HasilUsulan {
  const n = Math.max(1, Math.floor(nMinggu))
  const { bertahap, lapangan, keg } = siapkanKegiatan(item)
  const total = keg.reduce((s, k) => s + k.kerja, 0)

  const hasil = new Map<string, JadwalBaru>()
  const orangPerMinggu = new Array<number>(n).fill(0)
  let mingguWajar: number | null = null
  if (keg.length) {
    const { langkah, per, hari } = langkahUntuk(n)
    const longgar = [1, 0.75, 0.5, 0.25, 0].find((s) => muat(keg, n, s)) ?? 0
    if (longgar < 1) { mingguWajar = n + 1; while (mingguWajar < 104 && !muat(keg, mingguWajar, 1)) mingguWajar++ }
    const nilaiPer = new Map(lapangan.map((i) => [i.id, Math.max(0, i.nilai)]))
    const nilaiTotal = Math.max(1, lapangan.reduce((x, i) => x + nilaiPer.get(i.id)!, 0))
    /** Bagian tiap item per minggu, orang per hari, dan seberapa jauh kurvanya dari bentuk S yang mulus. */
    const uraikan = (s: Simulasi) => {
      const bagian = new Map<string, number[]>()
      const orang = new Array<number>(n).fill(0)
      const uang = new Array<number>(n).fill(0)
      keg.forEach((k, ik) => {
        const r = s.riwayat[ik]
        const batas = Array.from({ length: n + 1 }, (_, m) => (m <= 0 ? 0 : m >= n ? k.kerja : r[Math.min(m * per, r.length - 1)]))
        for (let m = 1; m <= n; m++) orang[m - 1] += (batas[m] - batas[m - 1]) / HARI_KERJA
        let a = 0
        for (const i of k.item) {
          const b = a + i.kerja
          const isi = rentang(1, n).map((m) => Math.max(0, Math.min(b, batas[m]) - Math.max(a, batas[m - 1])) / i.kerja)
          isi.forEach((v, m) => { uang[m] += (v * nilaiPer.get(i.id)!) / nilaiTotal })
          bagian.set(i.id, isi)
          a = b
        }
      })
      let kum = 0
      const jauh = uang.reduce((x, v, m) => { const t = (m + 1) / n; kum += v; return x + (kum - (t + 3 * t * t - 2 * t ** 3) / 2) ** 2 }, 0) / n
      return { bagian, orang, nilai: Math.sqrt(jauh) }
    }
    // Tiap susunan memakai orang per hari paling sedikit yang masih selesai tepat waktu; tambahan orang dihitung sebagai kekurangan
    const calon = SUSUNAN.flatMap((susunan) => {
      let orang = total / (n * HARI_KERJA)
      let s = simulasi(keg, langkah, hari, orang, longgar, susunan)
      for (let i = 0; i < 80 && !s.selesai; i++) { orang *= 1.06; s = simulasi(keg, langkah, hari, orang, longgar, susunan) }
      return s.selesai ? [uraikan(s)] : []
    })
    if (!calon.length) calon.push(uraikan(simulasi(keg, langkah, hari, 1e12, longgar)))
    const puncak = (c: (typeof calon)[number]) => Math.max(...c.orang)
    const terendah = Math.min(...calon.map(puncak))
    const skor = (c: (typeof calon)[number]) => c.nilai + 0.1 * (puncak(c) / terendah - 1)
    const pilih = calon.reduce((a, b) => (skor(b) < skor(a) - 1e-9 ? b : a))
    pilih.orang.forEach((v, m) => { orangPerMinggu[m] = v })
    for (const [id, bagian] of pilih.bagian) hasil.set(id, rapikanPorsi(id, bagian))
  }
  const akhir = rentang(Math.max(1, n - Math.max(2, Math.round(n * 0.15)) + 1), n)
  return {
    jadwal: bertahap.map((i) => hasil.get(i.id) ?? {
      rab_item_id: i.id, porsi: null,
      minggu: i.tahap === 'perabot' ? akhir : i.tahap === 'mobdemob' ? [...new Set([1, n])] : rentang(1, n),
    }),
    orangHari: total,
    orangPerMinggu,
    ditaksir: lapangan.filter((i) => i.orangHari === null).length,
    mingguWajar,
  }
}

/** Orang-hari per item dari komponen upah (koefisien × volume); item tanpa upah tidak ikut. */
export function orangHariItem(item: { id: string; volume: number }[], komponen: { rab_item_id: string; jenis: string; satuan: string; koefisien: number | string }[]): Map<string, number> {
  const per = new Map<string, number>()
  for (const k of komponen) {
    if (k.jenis !== 'upah') continue
    // Upah per jam: 7 jam kerja = 1 orang-hari
    per.set(k.rab_item_id, (per.get(k.rab_item_id) ?? 0) + Number(k.koefisien) / (/jam|\boj\b/i.test(k.satuan) ? 7 : 1))
  }
  return new Map(item.flatMap((i) => { const x = per.get(i.id); return x ? [[i.id, x * i.volume] as const] : [] }))
}
