import { harusMengarahkan } from '../../test-arahan'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { S, simBaru } from '../../../tests/web/sim-server'
import { JendelaAnalisa } from './JendelaAnalisa'

vi.mock('./api-pustaka', async () => (await import('../../../tests/web/sim-server')).apiPustaka)

function tampil(uraianAwal = 'Lisplang GRC', kodeCustom: string[] = []) {
  const onSimpan = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <JendelaAnalisa uraianAwal={uraianAwal} daerah="Kota Bogor" tahun={2026} pustakaAcuan="pJabar" kodeCustom={kodeCustom} contoh={S.sim.ahsp as never} onSimpan={onSimpan} onTutup={vi.fn()} />
    </QueryClientProvider>,
  )
  return { onSimpan }
}
const simpan = () => userEvent.click(screen.getByRole('button', { name: 'Simpan dan pakai di RAB' }))
const analisa = (kode: string) => S.sim.ahsp.find((a) => a.kode === kode)

beforeEach(() => { S.sim = simBaru({}) })

test('tidak ada yang mirip: mulai kosong dengan tenaga kerja disiapkan; yang koefisiennya kosong tidak ikut disimpan', async () => {
  const { onSimpan } = tampil()
  expect(await screen.findByLabelText('Koefisien Tukang kayu')).toHaveValue('')
  expect(screen.getByLabelText('Kategori pekerjaan')).toHaveValue('Pekerjaan atap')
  await userEvent.selectOptions(screen.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(screen.getByLabelText('Koefisien Pekerja'), '0,1')
  expect(screen.getByTestId('analisa-D')).toHaveTextContent('10.000,00')
  await simpan()
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  expect(analisa('ATP-0001')!.komponen).toEqual([{ sumber_daya_id: 'sPekerja', koefisien: '0.1' }])
})

test('kode mengikuti kategori yang dipilih, tidak bisa diketik', async () => {
  tampil('Lisplang GRC', ['BTN-0001', 'BTN-0004'])
  expect(screen.getByText('ATP-0001')).toBeInTheDocument()
  await userEvent.selectOptions(screen.getByLabelText('Kategori pekerjaan'), 'Pekerjaan beton')
  expect(screen.getByText('BTN-0005')).toBeInTheDocument()
  expect(screen.queryByLabelText('Kode')).toBeNull()
})

test('komponen yang sudah ada tidak digandakan', async () => {
  tampil()
  await screen.findByLabelText('Koefisien Pekerja')
  await userEvent.type(screen.getByLabelText('Cari tenaga kerja'), 'pekerja{Enter}')
  expect(screen.getAllByLabelText('Koefisien Pekerja')).toHaveLength(1)
})

test('bahan yang belum ada disimpan dulu dengan kode SDK, lalu dipakai analisanya', async () => {
  const { onSimpan } = tampil()
  await screen.findByLabelText('Koefisien Pekerja')
  await userEvent.selectOptions(screen.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(screen.getByLabelText('Cari material'), 'Sekrup GRC')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah "Sekrup GRC" sebagai material baru' }))
  await userEvent.selectOptions(screen.getByLabelText('Satuan material baru'), 'bh')
  await userEvent.type(screen.getByLabelText('Koefisien Sekrup GRC'), '8')
  // Harga dasar bahan baru wajib diisi
  expect(screen.getByText('Isi harga dasarnya')).toBeInTheDocument()
  await harusMengarahkan(screen.getByRole('button', { name: 'Simpan dan pakai di RAB' }), 'Isi harga dasarnya dulu', () => screen.getByLabelText('Harga dasar Sekrup GRC'))
  expect(onSimpan).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Harga dasar Sekrup GRC'), '300')
  await simpan()
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  const sekrup = S.sim.sumberDaya.find((s) => s.kode === 'SDK-0001')!
  expect(sekrup).toMatchObject({ nama: 'Sekrup GRC', satuan: 'bh', pustaka_id: 'pCustom' })
  expect(S.sim.harga.find((h) => h.sumber_daya_id === sekrup.id)).toMatchObject({ daerah: 'Kota Bogor', tahun: 2026, harga: 300 })
  expect(analisa('ATP-0001')!.komponen).toEqual([{ sumber_daya_id: sekrup.id, koefisien: '8' }])
})

test('kode sudah dipakai orang lain sejak halaman dibuka: naik ke nomor berikutnya, tidak menimpa', async () => {
  S.sim.ahsp.push({ id: 'aLain', kantor_id: 'k1', pustaka_id: 'pCustom', kode: 'ATP-0001', uraian: 'Talang seng', satuan: 'm1', komponen: [] })
  const { onSimpan } = tampil('Lisplang GRC', [])
  await screen.findByLabelText('Koefisien Pekerja')
  await userEvent.selectOptions(screen.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(screen.getByLabelText('Koefisien Pekerja'), '0,1')
  await simpan()
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  expect(analisa('ATP-0001')!.uraian).toBe('Talang seng')
  expect(analisa('ATP-0002')!.uraian).toBe('Lisplang GRC')
})

test('harga dasar yang belum ada diketik di sini dan tersimpan untuk daerah dan tahun ini', async () => {
  S.sim.harga = S.sim.harga.filter((h) => h.sumber_daya_id !== 'sPekerja')
  const { onSimpan } = tampil()
  await screen.findByLabelText('Koefisien Pekerja')
  await userEvent.selectOptions(screen.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(screen.getByLabelText('Koefisien Pekerja'), '0,5')
  expect(screen.getByText(/Ada harga dasar yang belum diisi/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Harga dasar Pekerja'), '120000')
  expect(within(screen.getByRole('table', { name: 'Isi analisa' })).getByTestId('analisa-F')).toHaveTextContent('60.000,00')
  await simpan()
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  expect(S.sim.harga.find((h) => h.sumber_daya_id === 'sPekerja')).toMatchObject({ daerah: 'Kota Bogor', tahun: 2026, harga: 120_000 })
})

test('material baru yang mirip dengan yang ada: ditawari yang ada, dan belum bisa disimpan sebelum dipastikan', async () => {
  S.sim.sumberDaya.push({ id: 'sSemen', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'M.0100', nama: 'Semen Portland', jenis: 'bahan', satuan: 'kg' })
  S.sim.harga.push({ sumber_daya_id: 'sSemen', daerah: 'Kota Bogor', tahun: 2026, harga: 1500 })
  tampil()
  await screen.findByLabelText('Koefisien Pekerja')
  await userEvent.selectOptions(screen.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(screen.getByLabelText('Cari material'), 'semen')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah "semen" sebagai material baru' }))
  await userEvent.selectOptions(screen.getByLabelText('Satuan material baru'), 'kg')
  await userEvent.type(screen.getByLabelText('Koefisien semen'), '2')
  await userEvent.type(screen.getByLabelText('Harga dasar semen'), '1400')
  const tombol = screen.getByRole('button', { name: 'Simpan dan pakai di RAB' })
  await harusMengarahkan(tombol, /Sudah ada yang mirip/)
  await userEvent.click(screen.getByRole('button', { name: 'Tetap buat baru' }))
  await userEvent.type(screen.getByLabelText('Nama material baru'), ' portlan')
  await harusMengarahkan(tombol, /Sudah ada yang mirip/)
  await userEvent.click(screen.getByRole('button', { name: 'Semen Portland (kg)' }))
  expect(screen.getByLabelText('Koefisien Semen Portland')).toHaveValue('2')
  expect(screen.getByTestId('analisa-D')).toHaveTextContent('3.000,00')
})
