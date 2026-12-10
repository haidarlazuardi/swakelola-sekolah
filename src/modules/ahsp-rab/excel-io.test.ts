// @vitest-environment node
import ExcelJS from 'exceljs'
import { templateXlsx, tulisRabXlsx } from './excel-io'
import { KOLOM_TEMPLATE } from './excel-core'
import { dataRabContoh } from './rab-uji'
import type { DataRab } from './api-rab'

async function buka(buf: ArrayBuffer) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf)
  return wb
}

test('template RAB berisi judul kolom KOLOM_TEMPLATE.RAB', async () => {
  const ws = (await buka(await templateXlsx('RAB'))).getWorksheet('RAB')!
  expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([...KOLOM_TEMPLATE.RAB])
})

test('tulisRabXlsx menulis rumus jumlah, subtotal, total dengan nilai sama dengan hitungRab', async () => {
  const data = dataRabContoh({ lumpsum: true }) as unknown as DataRab
  const ws = (await buka(await tulisRabXlsx(data))).getWorksheet('RAB')!
  const sel: { alamat: string; rumus?: string; hasil: unknown }[] = []
  ws.eachRow((row) => row.eachCell((c) => {
    const v = c.value as ExcelJS.CellFormulaValue
    if (v && typeof v === 'object' && 'formula' in v) sel.push({ alamat: c.address, rumus: v.formula, hasil: v.result })
  }))
  const jumlahBata = sel.find((s) => /^ROUND\(C\d+\*E\d+,0\)$/.test(s.rumus!) && s.hasil === 1573563)
  expect(jumlahBata).toBeDefined()
  const subtotal = sel.find((s) => s.rumus!.startsWith('SUM(') && s.hasil === 2773563)
  expect(subtotal).toBeDefined()
  const total = sel.filter((s) => s.hasil === 2773563)
  expect(total.length).toBeGreaterThanOrEqual(2)
  expect(ws.pageSetup.paperSize).toBe(9)
  expect(ws.pageSetup.orientation).toBe('landscape')
})

const teksSemua = (ws: ExcelJS.Worksheet) => {
  const t: string[] = []
  ws.eachRow((row) => row.eachCell((c) => { if (typeof c.value === 'string') t.push(c.value) }))
  return t
}

test('ekspor RAB draf dengan harga kosong: tanda DRAF, "Harga belum ada", dan catatan total belum lengkap', async () => {
  const data = dataRabContoh({ tanpaHarga: 'M.PASIR' }) as unknown as DataRab
  const t = teksSemua((await buka(await tulisRabXlsx(data))).getWorksheet('RAB')!)
  expect(t).toContain('DRAF')
  expect(t).toContain('Harga belum ada')
  expect(t).toContain('Catatan: sebagian harga dasar belum ada, total belum lengkap.')
})

test('ekspor RAB disahkan dan lengkap tanpa tanda DRAF maupun catatan', async () => {
  const data = dataRabContoh({ status: 'disahkan' }) as unknown as DataRab
  const t = teksSemua((await buka(await tulisRabXlsx(data))).getWorksheet('RAB')!)
  expect(t).not.toContain('DRAF')
  expect(t.some((x) => x.includes('belum'))).toBe(false)
})

test('format volume: bilangan bulat tanpa titik, pecahan sampai 4 desimal', async () => {
  const data = dataRabContoh({ lumpsum: true }) as unknown as DataRab
  const ws = (await buka(await tulisRabXlsx(data))).getWorksheet('RAB')!
  const fmt: Record<string, string> = {}
  ws.eachRow((row) => { const c = row.getCell(3); if (typeof c.value === 'number') fmt[String(c.value)] = c.numFmt })
  expect(fmt['12.5']).toBe('#,##0.####')
  expect(fmt['1']).toBe('#,##0')
})
