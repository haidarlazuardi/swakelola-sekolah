// Baca/tulis file .xlsx (ExcelJS). Logika format ada di excel-core.ts.
import type ExcelJS from 'exceljs'
import { KOLOM_TEMPLATE } from './excel-core'
import type { DataRab } from './api-rab'
import { hitungRab } from './ahsp-core'
import { keTeksDb } from './desimal'
import { keBarisRab } from './rab-data'

// ExcelJS besar (±1 MB): dimuat hanya saat dibutuhkan agar aplikasi cepat terbuka di HP
const muatExcel = async () => (await import('exceljs')).default

function nilaiSel(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    if ('result' in v) return (v as ExcelJS.CellFormulaValue).result ?? null
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('')
    if ('text' in v) return (v as ExcelJS.CellHyperlinkValue).text
  }
  return v
}

/** Baris sheet sebagai array nilai (baris 1 = judul). */
export async function bacaSheet(file: File | Blob, namaSheet: string): Promise<unknown[][]> {
  const Excel = await muatExcel()
  const wb = new Excel.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets.find((w) => w.name.trim().toLowerCase() === namaSheet.toLowerCase()) ?? (wb.worksheets.length === 1 ? wb.worksheets[0] : undefined)
  if (!ws) throw new Error(`Sheet ${namaSheet} tidak ditemukan`)
  const rows: unknown[][] = []
  ws.eachRow({ includeEmpty: true }, (row, no) => {
    const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(nilaiSel)
    rows[no - 1] = vals
  })
  return Array.from(rows, (r) => r ?? [])
}

export function unduhBuffer(buf: ArrayBuffer, namaFile: string): void {
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = namaFile
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const CONTOH: Record<keyof typeof KOLOM_TEMPLATE, unknown[]> = {
  SUMBER_DAYA: ['M.01', 'Semen Portland', 'bahan', 'kg', 1300],
  AHSP: ['A.4.4.1', 'Pasangan dinding bata merah 1:4', 'm2', 'M.01', 11.5],
  RAB: ['rehabilitasi', 'Ruang Kelas', 2, 'Ruang', 'A.4.4.1', 'Pasangan dinding bata merah 1:4', 'm2', 12.5, ''],
}

export async function templateXlsx(jenis: keyof typeof KOLOM_TEMPLATE): Promise<ArrayBuffer> {
  const Excel = await muatExcel()
  const wb = new Excel.Workbook()
  const ws = wb.addWorksheet(jenis)
  ws.addRow([...KOLOM_TEMPLATE[jenis]])
  ws.addRow(CONTOH[jenis])
  ws.getRow(1).font = { bold: true }
  ws.columns.forEach((c) => (c.width = 20))
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

export async function unduhTemplate(jenis: keyof typeof KOLOM_TEMPLATE): Promise<void> {
  unduhBuffer(await templateXlsx(jenis), `Template ${jenis.replace('_', ' ')}.xlsx`)
}

const LABEL_KAT: Record<string, string> = { persiapan: 'Persiapan', bangun_baru: 'Bangun baru', rehabilitasi: 'Rehabilitasi', perabot: 'Perabot' }
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX']

/** RAB ke .xlsx: Jumlah = ROUND(Volume×Harga,0), subtotal & total memakai SUM; nilai hasil ikut ditulis. A4 landscape. */
export async function tulisRabXlsx(data: DataRab): Promise<ArrayBuffer> {
  const Excel = await muatExcel()
  const baris = keBarisRab(data.item, data.komponen)
  const hasil = hitungRab(baris)
  const hasilPer = new Map(hasil.baris.map((h) => [h.id, h]))
  const wb = new Excel.Workbook()
  const ws = wb.addWorksheet('RAB')
  ws.columns = [{ width: 6 }, { width: 50 }, { width: 12 }, { width: 10 }, { width: 18 }, { width: 20 }]
  ws.addRow(['RENCANA ANGGARAN BIAYA']).font = { bold: true, size: 13 }
  ws.addRow([data.proyek.nama_sekolah])
  if (data.proyek.status_rab === 'draf') ws.addRow(['DRAF']).font = { bold: true }
  ws.addRow([])
  const kepala = ws.addRow(['No', 'Uraian', 'Volume', 'Satuan', 'Harga Satuan', 'Jumlah'])
  kepala.font = { bold: true }
  const subtotalSel: string[] = []
  ;[...data.menu].sort((a, b) => a.urutan - b.urutan).forEach((m, mi) => {
    ws.addRow([ROMAWI[mi] ?? String(mi + 1), `${LABEL_KAT[m.kategori]} · ${m.nama} (${m.jumlah} ${m.satuan})`]).font = { bold: true }
    const isi = baris.filter((b) => b.menu_id === m.id)
    const awal = ws.rowCount + 1
    isi.forEach((b, n) => {
      const h = hasilPer.get(b.id)!
      const vol = Number(keTeksDb(b.volume))
      const r = ws.addRow([n + 1, b.uraian, vol, b.satuan, h.hargaSatuan === null ? 'Harga belum ada' : Number(h.hargaSatuan), null])
      r.getCell(3).numFmt = Number.isInteger(vol) ? '#,##0' : '#,##0.####'
      r.getCell(6).value = h.hargaSatuan === null
        ? null
        : { formula: `ROUND(C${r.number}*E${r.number},0)`, result: Number(h.jumlah ?? 0n) }
    })
    const akhir = ws.rowCount
    const sub = ws.addRow(['', `Subtotal ${m.nama}`, null, null, null, null])
    sub.getCell(6).value = isi.length
      ? { formula: `SUM(F${awal}:F${akhir})`, result: Number(hasil.perMenu[m.id] ?? 0n) }
      : { formula: '0', result: 0 }
    sub.font = { bold: true }
    subtotalSel.push(`F${sub.number}`)
  })
  const tot = ws.addRow(['', 'TOTAL', null, null, null, null])
  tot.getCell(6).value = { formula: subtotalSel.length ? `SUM(${subtotalSel.join(',')})` : '0', result: Number(hasil.total) }
  tot.font = { bold: true }
  if (!hasil.lengkap) ws.addRow(['', 'Catatan: sebagian harga dasar belum ada, total belum lengkap.']).font = { italic: true }
  ws.getColumn(5).numFmt = '#,##0'
  ws.getColumn(6).numFmt = '#,##0'
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}
