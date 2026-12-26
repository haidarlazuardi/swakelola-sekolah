// Membaca email transaksi bank dan e-wallet jadi satu usulan catatan uang (murni: tanpa jaringan, dites dengan vitest).
// Satu pembaca berbasis label untuk semua bank: tiap email dipecah jadi potongan teks, lalu nilainya dicari di sebelah labelnya.

export interface SumberEmail { id: string; nama: string; /** Alamat persis, atau domain diawali '@'. */ dari: string[]; /** Formatnya sudah dicocokkan dengan contoh email. */ teruji: boolean }
export const SUMBER_EMAIL: SumberEmail[] = [
  { id: 'bca', nama: 'myBCA', dari: ['bca@bca.co.id'], teruji: true },
  { id: 'blu', nama: 'blu by BCA', dari: ['receipts@blubybcadigital.id'], teruji: true },
  { id: 'mandiri', nama: 'Livin by Mandiri', dari: ['noreply.livin@bankmandiri.co.id'], teruji: true },
  { id: 'bri', nama: 'BRImo', dari: ['bankbri@bri.co.id'], teruji: true },
  { id: 'jago', nama: 'Bank Jago', dari: ['noreply@jago.com'], teruji: true },
  { id: 'gopay', nama: 'GoPay', dari: ['no-reply@customers.go-pay.co.id'], teruji: false },
  { id: 'seabank', nama: 'SeaBank', dari: ['@seabank.co.id'], teruji: false },
  { id: 'dana', nama: 'DANA', dari: ['@dana.id'], teruji: false },
  { id: 'shopeepay', nama: 'ShopeePay', dari: ['@shopeepay.co.id'], teruji: false },
]

export interface Email { dari: string; subjek: string; /** Waktu terima, milidetik. */ waktu: number; isi: string; html: boolean }
export interface UsulanUang { jenis: 'masuk' | 'keluar'; nominal: number; tanggal: string; jam: string; uraian: string; pihak: string }
export type HasilBaca =
  | { status: 'ok'; sumber: string; usulan: UsulanUang }
  /** Bukan uang yang bergerak: promo, gagal, pindah kantong. */
  | { status: 'lewati' }
  /** Kelihatannya transaksi, tapi nominalnya tidak terbaca. */
  | { status: 'gagal'; sumber: string; tanggal: string }

export function sumberDari(dari: string): SumberEmail | null {
  const alamat = (/<([^<>]+)>\s*$/.exec(dari)?.[1] ?? dari).trim().toLowerCase()
  return SUMBER_EMAIL.find((s) => s.dari.some((d) => (d.startsWith('@') ? alamat.endsWith(d) || alamat.endsWith(`.${d.slice(1)}`) : alamat === d))) ?? null
}

const ENTITAS: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", bull: '•' }
const entitas = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (asli, k: string) => {
  if (k[0] !== '#') return ENTITAS[k.toLowerCase()] ?? asli
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1))
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' '
})

/** Isi email jadi potongan teks: satu per sel tabel, paragraf, atau baris. */
export function potong(isi: string, html: boolean): string[] {
  const teks = html
    ? isi.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, ' ').replace(/\s+/g, ' ')
      .replace(/<\/?(br|p|div|tr|td|th|table|li|ul|h[1-6])\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
    : isi.replace(/\|/g, '\n').replace(/#{2,}/g, '\n')
  return entitas(teks).split('\n').map((x) => x.replace(/[\s\u200b-\u200d\ufeff]+/g, ' ').trim()).filter((x) => x && x !== ':')
}

const TOTAL = ['Total Bayar', 'Total Payment', 'Total Transaksi', 'Total Pembayaran', 'Total']
const NOMINAL = ['Nominal Transaksi', 'Nominal Transfer', 'Nominal Tujuan', 'Nominal Top-up', 'Nominal Tagihan', 'Jumlah Transfer', 'Transfer Amount', 'Jumlah Transaksi', 'Jumlah Pembayaran', 'Nominal', 'Jumlah', 'Amount', 'Bill Total']
const BIAYA = ['Biaya Transfer', 'Biaya Transaksi', 'Biaya Admin', 'Biaya', 'Fee']
const WAKTU = ['Transaction Date', 'Tanggal Transaksi', 'Tgl & Jam Transaksi', 'Tgl/Jam', 'Waktu Transaksi', 'Tanggal']
const PIHAK = ['Payment to', 'Pembayaran Ke', 'Nama Merchant', 'Beneficiary Name', 'Nama Penerima', 'Nama Tujuan', 'Company/Product Name', 'Nama Perusahaan/Produk', 'Penyedia Jasa', 'Penerima', 'Produk', 'Merchant', 'Tujuan', 'Ke']
const PENGIRIM = ['Nama Pengirim', 'Pengirim', 'Sender Name', 'Dari']
/** Label lain yang harus dikenali supaya tidak tertukar dengan nilai atau dengan label yang lebih pendek. */
const LAIN = ['Status', 'Jam', 'Tujuan Transaksi', 'Lokasi Merchant', 'Merchant Location', 'Merchant PAN', 'Merchant ID', 'Sumber Dana', 'Rekening Sumber', 'Source of Fund', 'Tipe Transaksi', 'Jenis Transaksi',
  'Transaction Type', 'Transfer Type', 'Jenis Transfer', 'Keterangan', 'Remarks', 'Catatan', 'No. Referensi', 'Nomor Referensi', 'Reference No.', 'No. Ref', 'No. Ref blu', 'Beneficiary Account', 'Beneficiary Bank', 'bluRewards', 'Name', 'Description']
const SEMUA = [...TOTAL, ...NOMINAL, ...BIAYA, ...WAKTU, ...PIHAK, ...PENGIRIM, ...LAIN].map((l) => l.toLowerCase()).sort((a, b) => b.length - a.length)
const bersihLabel = (s: string) => s.toLowerCase().replace(/\s*:$/, '')

/** Label yang mengawali potongan ini (yang terpanjang), beserta nilai yang menempel di belakangnya. */
function bacaLabel(p: string): { label: string; nilai: string } | null {
  const k = p.toLowerCase()
  const label = SEMUA.find((l) => bersihLabel(k) === l || k.startsWith(`${l} `) || k.startsWith(`${l}:`))
  return label ? { label, nilai: p.slice(label.length).replace(/^\s*:?\s*/, '') } : null
}

function pencari(p: string[]) {
  const label = p.map(bacaLabel)
  /** Nilai label pertama yang ada; `cocok` menolak nilai yang bukan bentuknya (mis. kata biasa yang kebetulan sama dengan label). */
  return (nama: string[], cocok: (v: string) => boolean = () => true): string => {
    for (const n of nama) {
      const l = n.toLowerCase()
      for (let i = 0; i < p.length; i++) {
        if (label[i]?.label !== l) continue
        if (label[i]!.nilai) { if (cocok(label[i]!.nilai)) return label[i]!.nilai; continue }
        const j = i + 1
        if (j >= p.length || (label[j] && !label[j]!.nilai)) continue
        // Nominal kadang dipecah gaya hurufnya: "Rp" "1.500.000" ",00"
        let v = p[j]
        for (let m = j + 1; m < j + 3 && /^(rp|idr)?[\s\d.,]*$/i.test(v) && /^[\d.,]+$/.test(p[m] ?? ''); m++) v += p[m]
        if (cocok(v)) return v
      }
    }
    return ''
  }
}

/** "IDR 20,000.00", "Rp1.250.000,50", "25.000" → rupiah bulat. Mata uang lain ditolak. */
export function bacaNominal(s: string): number | null {
  const m = /^\s*(?:rp\.?|idr)?\s*(\d[\d.,]*)\s*$/i.exec(s)
  if (!m) return null
  const a = m[1].replace(/[.,]+$/, '')
  const sen = /[.,](\d{2})$/.exec(a)
  const n = Math.round(Number((sen ? a.slice(0, -3) : a).replace(/[.,]/g, '')) + (sen ? Number(sen[1]) / 100 : 0))
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

const BULAN: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 }
const dua = (n: number | string) => String(n).padStart(2, '0')
/** "05 Oct 2026 09:17:32", "3 Okt 2026", "06/11/26 12:34:56" */
export function bacaWaktu(s: string): { tanggal: string; jam: string } | null {
  const m = /\b(\d{1,2})[\s/-]+([a-z]{3,9}|\d{1,2})[\s/-]+(\d{4}|\d{2})\b/i.exec(s)
  if (!m) return null
  const bulan = /\d/.test(m[2]) ? Number(m[2]) : BULAN[m[2].slice(0, 3).toLowerCase()]
  const tahun = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  const d = new Date(Date.UTC(tahun, (bulan ?? 0) - 1, Number(m[1])))
  if (!bulan || d.getUTCMonth() !== bulan - 1 || d.getUTCDate() !== Number(m[1])) return null
  return { tanggal: `${tahun}-${dua(bulan)}-${dua(m[1])}`, jam: bacaJam(s.slice(m.index + m[0].length)) }
}
const bacaJam = (s: string) => { const j = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/.exec(s); return j ? `${dua(j[1])}:${j[2]}` : '' }
const waktuWib = (ms: number) => { const t = new Date(ms + 7 * 3600_000).toISOString(); return { tanggal: t.slice(0, 10), jam: t.slice(11, 16) } }

/** Nama orang atau toko tanpa nomor rekening, nomor kartu, dan nomor HP; "PT PENYEDIA / PRODUK" → produknya. */
export function rapikanPihak(s: string): string {
  return s.replace(/\s*bluDebit.*$/i, '').replace(/\s+[-•]\s+[\d*x][\d*x\s]{3,}.*$/i, '').replace(/[•*]{2,}[\s•*\d]*/g, ' ').replace(/(?:\d[\s-]?){6,}\d?/g, ' ')
    .replace(/^.*\S \/ (?=\S)/, '').replace(/^(\w+?)topup\b/i, '$1').replace(/\s+/g, ' ').replace(/^[\s\-•:]+|[\s\-•:]+$/g, '').slice(0, 120)
}

/** blu menaruh dua pihak bersebelahan tanpa label; sisi pemilik diakhiri "bluAccount". */
function pihakBlu(p: string[], masuk: boolean): string {
  const i = p.findIndex((x) => /bluAccount[\d\s]*$/i.test(x) && !/ kamu/i.test(x))
  if (i < 0) return ''
  if (!masuk) return p[/^[\d\s]+$/.test(p[i + 1] ?? '') ? i + 2 : i + 1] ?? ''
  const awal = /^bluAccount/i.test(p[i]) ? i - 2 : i - 1
  const x = p[awal] ?? ''
  if (/^[“"]|^(rp|idr)?[\s\d.,]+$/i.test(x)) return ''
  return /^(bank|bca|mandiri|bri|bni|btn|jago|seabank|cimb|permata)\b/i.test(x) && awal > 0 && !bacaNominal(p[awal - 1]) ? `${p[awal - 1]} ${x}` : x
}

const LEWATI = /tidak berhasil|gagal|failed|dibatalkan|kontak|kantong|pocket|jadwal|total pengeluaran|promo|cashback|diskon|hadiah|voucher|undian|gratis|\botp\b|kode verifikasi|e-?statement|laporan bulanan/i
const TRANSAKSI = /berhasil|transaksi|transaction|transfer|pembayaran|payment|pembelian|top.?up|withdrawal|tarik tunai|pemindahan dana|notification bri|struk|tagihan|receipt|uang masuk|dana masuk/i

export function bacaEmail(e: Email): HasilBaca {
  const sumber = sumberDari(e.dari)
  if (!sumber || LEWATI.test(e.subjek) || !TRANSAKSI.test(e.subjek)) return { status: 'lewati' }
  const p = potong(e.isi, e.html)
  const teks = p.join(' ')
  const cari = pencari(p)
  const status = cari(['Status'])
  if (status && (!/berhasil|success|sukses/i.test(status) || /pocket|kantong/i.test(status))) return { status: 'lewati' }
  const diterima = waktuWib(e.waktu)
  const ok = (u: UsulanUang): HasilBaca => ({ status: 'ok', sumber: sumber.nama, usulan: u })

  // BRI mengirim pemberitahuan satu kalimat. Yang QRIS sudah punya email rinci sendiri.
  const bri = /Dana (Rp\s?[\d.,]+) (masuk ke|keluar dari) rekening \S+ pada (\S+ \S+?)\.? Ket\.?:\s*(\S*)/i.exec(teks)
  if (sumber.id === 'bri' && bri) {
    if (/^qris/i.test(bri[4])) return { status: 'lewati' }
    const nominal = bacaNominal(bri[1]), masuk = /masuk/i.test(bri[2])
    if (nominal) return ok({ jenis: masuk ? 'masuk' : 'keluar', nominal, ...(bacaWaktu(bri[3]) ?? diterima), uraian: masuk ? 'Uang masuk BRI' : 'Uang keluar BRI', pihak: '' })
  }

  const uang = (v: string) => bacaNominal(v) !== null
  // Struk GoPay menandai totalnya lewat id, bukan label
  const gopay = sumber.id === 'gopay' && e.html ? /id="total_amount_(?:bottom|top)"[^>]*>[\s\S]{0,300}?(Rp\s?\d[\d.,]*)/i.exec(e.isi)?.[1] : undefined
  const pokok = bacaNominal(cari(NOMINAL, uang))
  // Total sudah termasuk biaya dan potongan; tanpa total, biaya ditambahkan ke pokoknya
  const nominal = bacaNominal(gopay ?? '') ?? bacaNominal(cari(TOTAL, uang)) ?? (pokok === null ? null : pokok + (bacaNominal(cari(BIAYA, uang)) ?? 0))
  const w = bacaWaktu(cari(WAKTU, (v) => bacaWaktu(v) !== null)) ?? bacaWaktu(teks)
  const waktu = w ? { tanggal: w.tanggal, jam: w.jam || bacaJam(cari(['Jam'])) } : diterima
  if (nominal === null) return /\b(rp|idr)\.?\s?\d/i.test(teks) ? { status: 'gagal', sumber: sumber.nama, tanggal: waktu.tanggal } : { status: 'lewati' }

  const masuk = /\bmasuk\b|diterima|menerima|received|incoming/i.test(e.subjek)
  const struk = sumber.id === 'gopay' ? /Struk Pembayaran\s+(.{1,60})/i.exec(p.find((x) => /^Struk Pembayaran /i.test(x)) ?? '')?.[1] : undefined
  const pihak = rapikanPihak(struk ?? (sumber.id === 'blu' ? pihakBlu(p, masuk) : cari(masuk ? PENGIRIM : PIHAK, (v) => /[a-z]/i.test(v))))
  const uraian = /withdrawal|tarik tunai/i.test(e.subjek) ? 'Tarik tunai ATM' : /top.?up/i.test(e.subjek) && pihak ? `Top up ${pihak}` : pihak || `Transaksi ${sumber.nama}`
  return ok({ jenis: masuk ? 'masuk' : 'keluar', nominal, ...waktu, uraian, pihak })
}
