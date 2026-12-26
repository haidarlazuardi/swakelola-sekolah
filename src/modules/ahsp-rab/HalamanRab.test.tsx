import { harusMengarahkan } from '../../test-arahan'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { apiRab, S, simBaru, type Sim } from '../../../tests/web/sim-server'
import { ToastProvider } from '../../layout/Toast'
import { bisaSimpanDulu, simpanDulu } from '../../lib/penjaga-keluar'
import { HalamanRab } from './HalamanRab'

vi.mock('./api-rab', async () => ({ ...(await import('../../../tests/web/sim-server')).apiRab }))
vi.mock('./api-pustaka', async () => (await import('../../../tests/web/sim-server')).apiPustaka)
vi.mock('../cco/api-backup', async (asli) => ({ ...(await asli<object>()), useBackup: () => ({ data: backup.data }) }))
vi.mock('../tim/useJabatan', async () => ({ useJabatan: (await import('../../../tests/web/sim-server')).apiLain.useJabatan }))
vi.mock('../../auth/useSesi', async () => ({ useSesi: (await import('../../../tests/web/sim-server')).apiLain.useSesi }))
const backup = vi.hoisted(() => ({ data: [] as unknown[] }))

/** Satu bangunan, satu judul: plafon (analisa resmi, 72.250 per m2) × 20, dan papan nama berharga tanpa analisa. */
const ruang = { id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang', judul_draf: [] }
const plafon = { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'aPlafon', uraian: 'Pasang plafon gypsum', satuan: 'm2', volume: '20', harga_manual: null, kelompok: 'Pekerjaan plafon' }
const papan = { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: null, uraian: 'Papan nama', satuan: 'bh', volume: '1', harga_manual: 500_000, kelompok: 'Pekerjaan plafon' }

function siapkan(o: Partial<Sim> = {}) {
  S.sim = simBaru({ menu: [ruang], item: [plafon], ...o })
  S.sim.ahsp.push({ id: 'aCustom', kantor_id: 'k1', pustaka_id: 'pCustom', kode: 'PLF-0001', uraian: 'Pasang plafon GRC', satuan: 'm2', komponen: [{ sumber_daya_id: 'sPekerja', koefisien: '0.5' }] })
  S.sim.pustaka.push({ id: 'pDki', kantor_id: 'k1', nama: 'Jakarta 2026', jenis: 'acuan', dibuat_pada: '' })
  S.sim.ahsp.push({ id: 'aDki', kantor_id: 'k1', pustaka_id: 'pDki', kode: 'D.1', uraian: 'Pasang plafon Jakarta', satuan: 'm2', komponen: [] })
}
async function tampil(url = '/proyek/p1/rab') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <ToastProvider><Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes></ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Rencana Anggaran Biaya' })
}
const log = (fn: string) => S.sim.log.filter((l) => l.fn === fn)
const isi = (uraian: string) => S.sim.item.find((i) => i.uraian === uraian)
const tombol = (name: string | RegExp) => screen.getByRole('button', { name })
async function ketik(label: string, teks: string) {
  await userEvent.click(tombol(label))
  const e = screen.getByRole('textbox', { name: label })
  await userEvent.clear(e)
  await userEvent.type(e, teks)
}

beforeEach(() => {
  siapkan()
  backup.data = []
  localStorage.clear()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('tabel', () => {
  test('kolom sesuai format: Rp hanya di kepala, angka lengkap dengan koma, tanpa kolom jenis', async () => {
    await tampil()
    const t = await screen.findByRole('table', { name: 'Tabel RAB' })
    expect(within(t).getAllByRole('columnheader').map((x) => x.textContent)).toEqual(['No', 'Uraian pekerjaan', 'Satuan', 'Volume', 'Harga Satuan (Rp)', 'Jumlah Harga (Rp)'])
    const baris = within(t).getByRole('row', { name: 'Pasang plafon gypsum' })
    expect(within(baris).getByText('m²')).toBeInTheDocument()
    expect(within(baris).getByText('20,00')).toBeInTheDocument()
    expect(within(baris).getByText('72.250,00')).toBeInTheDocument()
    expect(within(baris).getByText('1.445.000,00')).toBeInTheDocument()
    expect(baris).not.toHaveTextContent('Rp')
    expect(screen.getByTestId('subtotal-m1')).toHaveTextContent('1.445.000,00')
    expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.445.000,00')
  })

  test('kode analisa tersembunyi sampai saklarnya dinyalakan, dan pilihannya diingat', async () => {
    await tampil()
    expect(screen.queryByText('A.4.4')).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Tampilkan kode analisa' }))
    expect(screen.getByRole('columnheader', { name: 'Kode' })).toBeInTheDocument()
    expect(screen.getByText('A.4.4')).toBeInTheDocument()
    cleanup()
    await tampil()
    expect(await screen.findByText('A.4.4')).toBeInTheDocument()
  })

  test('panah berpindah sel, mengetik langsung mengganti isi sel', async () => {
    await tampil()
    tombol('Uraian Pasang plafon gypsum').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('link', { name: 'Volume Pasang plafon gypsum dari backup volume' })).toHaveFocus()
    await userEvent.keyboard('3')
    expect(screen.getByText(/Volume diisi di backup volume/)).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}Plafon baru{Enter}')
    await waitFor(() => expect(isi('Plafon baru')).toMatchObject({ id: 'i1', volume: '20' }))
  })

  test('baris kosong di bawah: ketik uraian lalu Enter menambah item, siap mengetik lagi; Tab pindah ke harga satuan', async () => {
    await tampil()
    await userEvent.type(screen.getByLabelText('Uraian baris baru'), 'List plafon{Enter}')
    expect(screen.getByLabelText('Uraian baris baru')).toHaveFocus()
    await waitFor(() => expect(isi('List plafon')).toMatchObject({ menu_id: 'm1', kelompok: 'Pekerjaan plafon', ahsp_id: null, harga_manual: 0, volume: '0' }))
    await userEvent.type(screen.getByLabelText('Uraian baris baru'), 'Cat plafon{Tab}')
    expect(tombol('Harga satuan Cat plafon')).toHaveFocus()
    expect(within(screen.getByRole('row', { name: 'Cat plafon' })).getByText('Pilih analisa')).toBeInTheDocument()
  })

  test('RAB kosong: tambah bangunan lewat popup nama dan kategori, tabnya langsung terbuka dan siap diisi', async () => {
    siapkan({ menu: [], item: [] })
    await tampil()
    expect(screen.queryByLabelText('Uraian baris baru')).toBeNull()
    await userEvent.click(tombol('Tambah bangunan'))
    const d = screen.getByRole('dialog', { name: 'Tambah bangunan' })
    await userEvent.click(within(d).getByRole('button', { name: 'Tambah' }))
    expect(within(d).getByText('Nama bangunan wajib diisi')).toBeInTheDocument()
    await userEvent.type(within(d).getByLabelText('Nama bangunan'), 'Meja kursi')
    expect(within(d).getAllByRole('option').map((o) => o.textContent)).toEqual(['Rehabilitasi', 'Bangunan baru', 'Sanitasi', 'Management', 'Mebeler'])
    await userEvent.selectOptions(within(d).getByLabelText('Kategori'), 'Mebeler')
    await userEvent.click(within(d).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(S.sim.menu).toHaveLength(1))
    expect(S.sim.menu[0]).toMatchObject({ nama: 'Meja kursi', kategori: 'perabot', jumlah: 1, satuan: 'Paket' })
    expect(screen.getByRole('tab', { name: /Meja kursi/ })).toHaveAttribute('aria-selected', 'true')
    await userEvent.type(screen.getByLabelText('Uraian baris baru'), 'Kursi siswa{Enter}')
    await waitFor(() => expect(isi('Kursi siswa')).toMatchObject({ menu_id: S.sim.menu[0].id }))
  })

  test('tempel banyak baris dari Excel lalu Urungkan', async () => {
    await tampil()
    fireEvent.paste(screen.getByLabelText('Uraian baris baru'), { clipboardData: { getData: () => 'Rangka hollow\tm2\t12,5\nCat plafon\tm2\t30' } })
    await waitFor(() => expect(isi('Cat plafon')).toMatchObject({ volume: '30', satuan: 'm2' }))
    expect(isi('Rangka hollow')).toMatchObject({ volume: '12.5' })
    expect(log('simpanLembarRab')).toHaveLength(1)
    await userEvent.click(tombol('Urungkan'))
    await waitFor(() => expect(S.sim.item).toHaveLength(1))
  })

  test('Ctrl+Z mengembalikan uraian lama', async () => {
    await tampil()
    await ketik('Uraian Pasang plafon gypsum', 'Plafon PVC{Enter}')
    await waitFor(() => expect(isi('Plafon PVC')).toBeDefined())
    tombol('Uraian Plafon PVC').focus()
    await userEvent.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(isi('Pasang plafon gypsum')).toBeDefined())
  })

  test('gagal menyimpan: ketikan tetap di layar dan bisa disimpan lagi', async () => {
    await tampil()
    const api = await import('./api-rab')
    vi.spyOn(api, 'simpanLembarRab').mockRejectedValueOnce(new Error('Sinyal putus')).mockRejectedValueOnce(new Error('Sinyal putus'))
    await ketik('Uraian Pasang plafon gypsum', 'Plafon PVC{Enter}')
    expect(await screen.findByText('Perubahan terakhir belum tersimpan')).toBeInTheDocument()
    expect(tombol('Uraian Plafon PVC')).toHaveTextContent('Plafon PVC')
    await harusMengarahkan(tombol('Minta dicek'), /belum tersimpan/, () => tombol('Coba simpan lagi'))
    await userEvent.click(tombol('Coba simpan lagi'))
    await waitFor(() => expect(isi('Plafon PVC')).toBeDefined())
    expect(screen.queryByText('Sinyal putus')).toBeNull()
  })

  test('volume tidak bisa diketik di RAB; selnya menaut ke pekerjaan itu di backup volume', async () => {
    await tampil()
    expect(screen.queryByRole('button', { name: 'Volume Pasang plafon gypsum' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Volume Pasang plafon gypsum dari backup volume' })).toHaveAttribute('href', '/proyek/p1/rab/backup?tab=m1#i1')
  })
})

describe('baris kosong di akhir tiap judul', () => {
  const cat = { ...papan, id: 'i3', urutan: 3, uraian: 'Cat dinding', kelompok: 'Pekerjaan cat' }
  beforeEach(() => siapkan({ item: [plafon, papan, cat] }))

  test('Enter dari item terakhir turun ke baris kosong judulnya; item baru masuk judul itu dan siap mengetik lagi', async () => {
    await tampil()
    const kosong = () => screen.getByLabelText('Uraian baris baru di Pekerjaan plafon')
    await ketik('Uraian Papan nama', 'Papan proyek{Enter}')
    expect(kosong()).toHaveFocus()
    await userEvent.keyboard('List plafon{Enter}')
    expect(kosong()).toHaveFocus()
    await waitFor(() => expect(isi('List plafon')).toMatchObject({ kelompok: 'Pekerjaan plafon' }))
    await userEvent.keyboard('{ArrowDown}')
    expect(tombol('Uraian Pekerjaan cat')).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(tombol('Uraian List plafon')).toHaveFocus()
  })

  test('jenis dipilih sebelum mengetik: judul baru dibuat lalu kursor siap mengisi itemnya', async () => {
    await tampil()
    const jenis = screen.getByLabelText('Jenis baris baru di Pekerjaan plafon')
    expect([...jenis.querySelectorAll('option')].map((o) => o.textContent!.split(',')[0])).toEqual(['II  Judul', 'a  Sub judul', '3  Item'])
    const baris = jenis.closest('tr')!
    await userEvent.selectOptions(jenis, 'sub')
    expect(baris).toHaveClass('baris-judul')
    expect(baris).toHaveAttribute('data-tingkat', '2')
    await userEvent.selectOptions(jenis, 'judul')
    expect(baris).toHaveAttribute('data-tingkat', '1')
    expect(within(baris).getByText('II')).toBeVisible()
    expect(screen.getByPlaceholderText(/^Ketik nama judul/)).toHaveFocus()
    await userEvent.keyboard('Pekerjaan lantai{Enter}')
    const baru = await screen.findByLabelText('Uraian baris baru di Pekerjaan lantai')
    expect(baru).toHaveFocus()
    expect(screen.getByLabelText('Jenis baris baru di Pekerjaan lantai')).toHaveValue('item')
    await userEvent.keyboard('Pasang keramik{Enter}')
    await waitFor(() => expect(isi('Pasang keramik')).toMatchObject({ kelompok: 'Pekerjaan lantai' }))
    expect(isi('Cat dinding')).toMatchObject({ kelompok: 'Pekerjaan cat' })
  })

  test('pindah ke pilihan jenis tidak menyimpan ketikan; keluar dari baris menyimpannya; Esc mengembalikan jenis', async () => {
    await tampil()
    const uraian = screen.getByLabelText('Uraian baris baru')
    const jenis = screen.getByLabelText('Jenis baris baru')
    await userEvent.type(uraian, 'Pekerjaan taman')
    expect(within(jenis).queryByRole('option', { name: 'Ruang' })).toBeNull()
    await userEvent.selectOptions(jenis, 'judul')
    expect(log('simpanLembarRab')).toHaveLength(0)
    await userEvent.click(screen.getByRole('heading', { name: 'Rencana Anggaran Biaya' }))
    await waitFor(() => expect(S.sim.menu[0].judul_draf).toContain('Pekerjaan taman'))
    await userEvent.selectOptions(jenis, 'judul')
    await userEvent.keyboard('{Escape}')
    expect(jenis).toHaveValue('item')
    expect(jenis.closest('tr')).not.toHaveClass('baris-judul')
  })

  test('sisipan di tengah tetap di tengah', async () => {
    await tampil()
    await userEvent.click(tombol('Menu baris 1 Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sisipkan baris di bawah' }))
    await userEvent.type(screen.getByLabelText('Uraian baris sisipan'), 'Rangka{Enter}{Escape}')
    await waitFor(() => expect(isi('Rangka')).toMatchObject({ urutan: 2 }))
    expect(screen.queryByLabelText('Uraian baris sisipan')).toBeNull()
  })
})

describe('menu baris', () => {
  test('sisip, jadikan judul, lalu hapus dengan konfirmasi', async () => {
    await tampil()
    await userEvent.click(tombol('Menu baris 1 Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sisipkan baris di bawah' }))
    // Baris terakhir: langsung memakai baris kosong yang sudah ada di bawahnya
    expect(screen.queryByLabelText('Uraian baris sisipan')).toBeNull()
    expect(screen.getByLabelText('Uraian baris baru')).toHaveFocus()
    await userEvent.keyboard('Pekerjaan cat{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: /^Menu baris 2 Pekerjaan cat/ }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: /^Judul/ }))
    await waitFor(() => expect(S.sim.menu[0].judul_draf).toEqual(['Pekerjaan plafon', 'Pekerjaan cat']))
    expect(isi('Pekerjaan cat')).toBeUndefined()

    ;(window.confirm as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
    await userEvent.click(tombol('Menu baris 1 Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('menuitem', { name: /Hapus/ }))
    expect(window.confirm).toHaveBeenLastCalledWith('Hapus "Pasang plafon gypsum" dari RAB?')
    expect(isi('Pasang plafon gypsum')).toBeDefined()
    await userEvent.click(tombol('Menu baris 1 Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('menuitem', { name: /Hapus/ }))
    await waitFor(() => expect(S.sim.item).toHaveLength(0))
  })

})

describe('tab bangunan', () => {
  const kelas2 = { ...ruang, id: 'm2', urutan: 2, nama: 'Ruang Kelas 2' }
  const keramik = { ...plafon, id: 'i9', menu_id: 'm2', uraian: 'Pasang keramik', volume: '1', kelompok: 'Pekerjaan lantai' }
  const bukaMenu = async (nama: string, aksi: string) => {
    fireEvent.contextMenu(screen.getByRole('tab', { name: new RegExp(nama) }))
    await userEvent.click(within(screen.getByRole('menu', { name: `Menu ${nama}` })).getByRole('menuitem', { name: aksi }))
  }
  beforeEach(() => siapkan({ menu: [ruang, kelas2], item: [plafon, keramik] }))

  test('tiap tab hanya berisi bangunannya, nomor mulai dari I lagi, total tetap gabungan', async () => {
    await tampil()
    expect(screen.queryByText('Pasang keramik')).toBeNull()
    expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.517.250,00')
    await userEvent.click(screen.getByRole('tab', { name: /Ruang Kelas 2/ }))
    expect(screen.queryByText('Pasang plafon gypsum')).toBeNull()
    expect(within(screen.getByRole('row', { name: 'Pekerjaan lantai' })).getByText('I')).toBeInTheDocument()
    expect(screen.getByTestId('subtotal-m2')).toHaveTextContent('72.250,00')
    expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.517.250,00')
  })

  test('klik kanan: duplikat membuka salinannya, dan bisa diurungkan', async () => {
    await tampil()
    await bukaMenu('Ruang Kelas 1', 'Duplikat')
    await waitFor(() => expect(S.sim.menu).toHaveLength(3))
    expect(S.sim.item.filter((i) => i.uraian === 'Pasang plafon gypsum').map((i) => i.volume)).toEqual(['20', '20'])
    await userEvent.click(tombol('Urungkan'))
    await waitFor(() => expect(S.sim.menu).toHaveLength(2))
    expect(S.sim.item).toHaveLength(2)
  })

  test('ganti nama dan kategori; hapus hanya setelah dikonfirmasi', async () => {
    await tampil()
    await userEvent.click(tombol('Menu Ruang Kelas 1'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Ganti nama atau kategori' }))
    const d = screen.getByRole('dialog', { name: 'Ganti nama atau kategori' })
    await userEvent.clear(within(d).getByLabelText('Nama bangunan'))
    await userEvent.type(within(d).getByLabelText('Nama bangunan'), 'Toilet')
    await userEvent.selectOptions(within(d).getByLabelText('Kategori'), 'Bangunan baru')
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(S.sim.menu.find((m) => m.id === 'm1')).toMatchObject({ nama: 'Toilet', kategori: 'bangun_baru' }))
    ;(window.confirm as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
    await bukaMenu('Toilet', 'Hapus')
    expect(window.confirm).toHaveBeenLastCalledWith('Hapus Toilet beserta 1 item di dalamnya?')
    expect(S.sim.menu).toHaveLength(2)
    await bukaMenu('Toilet', 'Hapus')
    await waitFor(() => expect(S.sim.menu.map((m) => m.id)).toEqual(['m2']))
    expect(screen.getByRole('tab', { name: /Ruang Kelas 2/ })).toHaveAttribute('aria-selected', 'true')
  })

  test('samakan dengan tab lain: jelas apa yang diganti, disalin setelah disetujui', async () => {
    await tampil('/proyek/p1/rab?tab=m2')
    await bukaMenu('Ruang Kelas 2', 'Samakan dengan tab lain')
    const d = screen.getByRole('dialog', { name: 'Samakan Ruang Kelas 2' })
    expect(within(d).getByText(/1 item di Ruang Kelas 2 diganti dengan salinan dari Ruang Kelas 1/)).toBeInTheDocument()
    expect(S.sim.item.some((i) => i.uraian === 'Pasang keramik')).toBe(true)
    await userEvent.click(within(d).getByRole('button', { name: 'Samakan' }))
    await waitFor(() => expect(S.sim.item.filter((i) => i.menu_id === 'm2').map((i) => i.uraian)).toEqual(['Pasang plafon gypsum']))
    expect(S.sim.item.filter((i) => i.menu_id === 'm1')).toHaveLength(1)
  })

  test('database lama: Management dan Sanitasi belum bisa dipilih dan saklar TKDN tidak ada', async () => {
    delete S.sim.pengaturan!.tkdn_aktif
    await tampil()
    expect(screen.queryByRole('switch', { name: 'Tampilkan TKDN' })).toBeNull()
    await userEvent.click(tombol('Tambah bangunan'))
    expect(screen.getByRole('option', { name: 'Management' })).toBeDisabled()
    expect(screen.getByRole('option', { name: 'Mebeler' })).toBeEnabled()
    expect(screen.getByText(/setelah database diperbarui/)).toBeInTheDocument()
  })
})

describe('TKDN', () => {
  test('tersembunyi sampai dinyalakan; nilainya muncul tanpa mengubah harga', async () => {
    for (const s of S.sim.sumberDaya) s.tkdn_persen = s.id === 'sPekerja' ? '100' : '50'
    await tampil()
    expect(screen.queryByRole('columnheader', { name: 'TKDN (%)' })).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Tampilkan TKDN' }))
    expect(await screen.findByRole('columnheader', { name: 'TKDN (%)' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Jumlah TKDN (Rp)' })).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: 'Pasang plafon gypsum' })).queryByText('Belum diisi')).toBeNull()
    expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.445.000,00')
  })

  test('yang belum diisi ditulis belum diisi, bukan 0', async () => {
    S.sim.pengaturan!.tkdn_aktif = true
    await tampil()
    expect(within(screen.getByRole('row', { name: 'Pasang plafon gypsum' })).getByText('Belum diisi')).toBeInTheDocument()
  })
})

describe('harga satuan dari analisa', () => {
  test('klik harga satuan: resmi atau custom dulu, lalu cari; hanya kumpulan pilihan proyek', async () => {
    siapkan({ item: [plafon, papan] })
    await tampil()
    await userEvent.click(tombol('Harga satuan Papan nama'))
    const d = screen.getByRole('dialog', { name: 'Pilih analisa' })
    expect(within(d).queryByRole('textbox')).toBeNull()
    await userEvent.click(within(d).getByRole('button', { name: /Analisa resmi/ }))
    await userEvent.type(within(d).getByRole('combobox'), 'plafon')
    expect(within(d).getAllByRole('option')).toHaveLength(1)
    expect(within(d).getByRole('option', { name: /Pasang plafon gypsum/ })).toHaveTextContent('72.250,00')
    await userEvent.click(within(d).getByRole('button', { name: 'Kembali' }))
    await userEvent.click(within(d).getByRole('button', { name: /Analisa custom/ }))
    await userEvent.type(within(d).getByRole('combobox'), 'plafon{Enter}')
    // Nama yang diketik tetap; satuan dan harga mengikuti analisa
    await waitFor(() => expect(isi('Papan nama')).toMatchObject({ ahsp_id: 'aCustom', satuan: 'm2', harga_manual: null }))
    expect(await within(screen.getByRole('row', { name: 'Papan nama' })).findAllByText('50.000,00')).toHaveLength(2)
  })

  test('harga lumpsum diketik tanpa analisa: satuan jadi Ls dan tidak menahan Minta dicek', async () => {
    siapkan({ item: [plafon, { ...papan, harga_manual: 0 }] })
    await tampil()
    await userEvent.click(tombol('Harga satuan Papan nama'))
    const d = screen.getByRole('dialog', { name: 'Pilih analisa' })
    await userEvent.click(within(d).getByRole('button', { name: /Harga lumpsum/ }))
    await userEvent.click(within(d).getByRole('button', { name: 'Pakai harga ini' }))
    expect(within(d).getByText('Isi harga lebih dari 0')).toBeInTheDocument()
    await userEvent.type(within(d).getByLabelText('Harga untuk 1 Ls'), '450000')
    await userEvent.click(within(d).getByRole('button', { name: 'Pakai harga ini' }))
    await waitFor(() => expect(isi('Papan nama')).toMatchObject({ satuan: 'Ls', ahsp_id: null, harga_manual: 450_000 }))
    expect(screen.queryByText('Pilih analisa')).toBeNull()
    await waitFor(() => expect(tombol('Minta dicek')).toBeEnabled())
  })

  test('mebeler: harga per bh diketik langsung, satuannya tetap', async () => {
    siapkan({ menu: [{ ...ruang, kategori: 'perabot', nama: 'Mebeler' }], item: [{ ...papan, uraian: 'Kursi siswa', volume: '30', harga_manual: 0 }] })
    await tampil()
    expect(screen.getByText('1 item belum ada harga')).toBeInTheDocument()
    await harusMengarahkan(tombol('Minta dicek'), 'Isi harga untuk 1 pekerjaan ini dulu.')
    await userEvent.click(tombol('Harga satuan Kursi siswa'))
    const d = screen.getByRole('dialog', { name: 'Pilih analisa' })
    await userEvent.click(within(d).getByRole('button', { name: /Harga mebeler/ }))
    await userEvent.type(within(d).getByLabelText('Harga per bh'), '510700')
    await userEvent.click(within(d).getByRole('button', { name: 'Pakai harga ini' }))
    await waitFor(() => expect(isi('Kursi siswa')).toMatchObject({ satuan: 'bh', volume: '30', harga_manual: 510_700 }))
    expect(screen.getByTestId('total-rab')).toHaveTextContent('15.321.000,00')
    await waitFor(() => expect(tombol('Minta dicek')).toBeEnabled())
  })

  test('Management berisi tiga biaya persen; persennya bisa diubah dan rupiahnya mengikuti biaya fisik', async () => {
    siapkan()
    await tampil()
    await userEvent.click(tombol('Tambah bangunan'))
    const t = screen.getByRole('dialog', { name: 'Tambah bangunan' })
    await userEvent.type(within(t).getByLabelText('Nama bangunan'), 'Management')
    await userEvent.selectOptions(within(t).getByLabelText('Kategori'), 'Management')
    await userEvent.click(within(t).getByRole('button', { name: 'Tambah' }))
    // Biaya fisik 1.445.000 × 2,28% bawaan
    const baris = await screen.findByRole('row', { name: 'Perencanaan' })
    expect(within(baris).getAllByText('32.946,00')).toHaveLength(2)
    expect(within(baris).getByText('2,28% biaya fisik')).toBeInTheDocument()
    expect(within(baris).queryByRole('link')).toBeNull()
    await userEvent.click(tombol('Harga satuan Perencanaan'))
    const d = screen.getByRole('dialog', { name: 'Pilih analisa' })
    const persen = within(d).getByLabelText('Persen (%)')
    expect(persen).toHaveValue('2,28')
    await userEvent.clear(persen)
    await userEvent.type(persen, '101{Enter}')
    expect(within(d).getByText('Isi angka lebih dari 0 sampai 100')).toBeInTheDocument()
    await userEvent.clear(persen)
    await userEvent.type(persen, '2,07{Enter}')
    await waitFor(() => expect(isi('Perencanaan')).toMatchObject({ persen_fisik: '2.07', satuan: 'Ls' }))
    expect(within(screen.getByRole('row', { name: 'Perencanaan' })).getAllByText('29.912,00')).toHaveLength(2)
    await waitFor(() => expect(tombol('Minta dicek')).toBeEnabled())
    // Biaya fisik berubah: rupiahnya ikut
    await userEvent.click(screen.getByRole('tab', { name: /Ruang Kelas 1/ }))
    await userEvent.click(tombol('Menu baris 1 Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('menuitem', { name: /Hapus/ }))
    await waitFor(() => expect(isi('Pasang plafon gypsum')).toBeUndefined())
    expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 0,00')
  })

  test('item berharga tanpa analisa (hasil impor) tetap dihitung tapi ditandai, dan ditunjuk Minta dicek', async () => {
    siapkan({ item: [plafon, papan] })
    await tampil()
    const baris = screen.getByRole('row', { name: 'Papan nama' })
    expect(within(baris).getByText('Pilih analisa')).toBeInTheDocument()
    expect(within(baris).getAllByText('500.000,00')).toHaveLength(2)
    expect(screen.getByText('1 item belum ada analisa')).toBeInTheDocument()
    await harusMengarahkan(tombol('Minta dicek'), 'Pilih analisa untuk 1 pekerjaan ini dulu.', () => within(baris).getByText('Pilih analisa').closest('[data-harga]'))
    expect(document.querySelectorAll('[data-perlu]')).toHaveLength(1)
  })

  test('Minta dicek pindah ke bangunan lain bila pekerjaan yang kurang ada di sana', async () => {
    siapkan({ menu: [ruang, { ...ruang, id: 'm2', urutan: 2, nama: 'Ruang Kelas 2' }], item: [plafon, { ...papan, menu_id: 'm2' }] })
    await tampil()
    expect(screen.queryByRole('row', { name: 'Papan nama' })).toBeNull()
    await harusMengarahkan(tombol('Minta dicek'), 'Pilih analisa untuk 1 pekerjaan ini dulu.')
    expect(within(screen.getByRole('row', { name: 'Papan nama' })).getByText('Pilih analisa').closest('[data-harga]')).toHaveAttribute('data-perlu')
  })

  test('buat analisa baru: disalin dari yang mirip, kode otomatis dari kategori, langsung terpakai di baris', async () => {
    siapkan({ item: [{ ...papan, uraian: 'Plafon gypsum tahan air', harga_manual: 0 }] })
    await tampil()
    await userEvent.click(tombol('Harga satuan Plafon gypsum tahan air'))
    await userEvent.click(screen.getByRole('button', { name: /Analisa custom/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Buat analisa baru' }))
    const d = screen.getByRole('dialog', { name: 'Analisa baru' })
    expect(await within(d).findByText('Disalin dari A.4.4 Pasang plafon gypsum')).toBeInTheDocument()
    expect(within(d).queryByLabelText('Kode')).toBeNull()
    expect(within(d).getByText('PLF-0002')).toBeInTheDocument()
    expect(within(d).getByTestId('analisa-F')).toHaveTextContent('72.250,00')
    const k = within(d).getByLabelText('Koefisien Papan gypsum')
    await userEvent.clear(k)
    await userEvent.type(k, '0,4')
    expect(within(d).getByTestId('analisa-F')).toHaveTextContent('77.000,00')
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan dan pakai di RAB' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const baru = S.sim.ahsp.find((a) => a.kode === 'PLF-0002')!
    expect(baru).toMatchObject({ pustaka_id: 'pCustom', uraian: 'Plafon gypsum tahan air' })
    expect(S.sim.ahsp.find((a) => a.id === 'aPlafon')!.komponen[2].koefisien).toBe('0.35')
    await waitFor(() => expect(isi('Plafon gypsum tahan air')).toMatchObject({ ahsp_id: baru.id, satuan: 'm2' }))
  })

  test('harga satuan di RAB sama dengan harga satuan analisa, termasuk overhead dan keuntungan', async () => {
    Object.assign(S.sim.ahsp.find((a) => a.id === 'aPlafon')!, { overhead_persen: 10 })
    await tampil()
    // 72.250 + 10%
    expect(within(screen.getByRole('row', { name: 'Pasang plafon gypsum' })).getByText('79.475,00')).toBeInTheDocument()
  })

  test('rincian analisa bisa dilihat dari harga satuan', async () => {
    await tampil()
    await userEvent.click(tombol('Harga satuan Pasang plafon gypsum'))
    await userEvent.click(screen.getByRole('button', { name: 'Lihat rincian' }))
    const d = screen.getByRole('dialog', { name: 'Analisa Pasang plafon gypsum' })
    expect(within(d).getByText('Analisa resmi')).toBeInTheDocument()
    expect(within(d).getByRole('row', { name: /Papan gypsum/ })).toHaveTextContent('33.250,00')
  })

  test('harga dasar yang belum ada disebut di barisnya', async () => {
    S.sim.harga = S.sim.harga.filter((h) => h.sumber_daya_id !== 'sGypsum')
    await tampil()
    expect(screen.getByText('Harga belum ada: M.30')).toBeInTheDocument()
    expect(screen.getByTestId('nilai-kontrak')).toHaveTextContent('Belum lengkap')
  })
})

describe('pengaturan harga', () => {
  test('tanpa pengaturan: memilih daerah, tahun, dan analisa resmi dulu; daerah terisi otomatis', async () => {
    siapkan({ pengaturan: null })
    await tampil()
    await waitFor(() => expect(screen.getByLabelText('Daerah harga dasar')).toHaveValue('Kota Bogor'))
    expect(screen.queryByTestId('total-rab')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Minta dicek' })).toBeNull()
    await userEvent.selectOptions(screen.getByLabelText('Analisa resmi'), 'pDki')
    await userEvent.click(tombol('Simpan'))
    await waitFor(() => expect(S.sim.pengaturan).toMatchObject({ daerah: 'Kota Bogor', tahun: 2026, pustaka_id: 'pDki' }))
  })

  test('daerah bisa diganti selama draf, tidak setelah dikirim', async () => {
    await tampil()
    await userEvent.click(tombol('Ubah harga dasar daerah'))
    const e = screen.getByLabelText('Daerah harga dasar')
    await userEvent.clear(e)
    await userEvent.type(e, 'Kab. Bogor')
    await userEvent.click(tombol('Simpan'))
    await waitFor(() => expect(S.sim.pengaturan!.daerah).toBe('Kab. Bogor'))
    cleanup()
    S.sim.proyek.rab_diajukan_pada = '2026-12-23T03:00:00Z'
    await tampil()
    expect(screen.queryByRole('button', { name: 'Ubah harga dasar daerah' })).toBeNull()
  })
})

test('satu tombol Impor Excel, dan Ekspor muncul setelah ada isi', async () => {
  await tampil()
  expect(screen.getAllByRole('button', { name: /Impor/ })).toHaveLength(1)
  expect(tombol('Ekspor')).toBeInTheDocument()
  cleanup()
  siapkan({ menu: [], item: [] })
  await tampil()
  expect(tombol('Impor Excel')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ekspor' })).toBeNull()
})

test('tab Rekap dan kembali ke bangunan', async () => {
  await tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'Rekap' }))
  expect(screen.getByRole('table', { name: 'Rekapitulasi RAB' })).toBeInTheDocument()
  expect(screen.queryByRole('table', { name: 'Tabel RAB' })).toBeNull()
  await userEvent.click(screen.getByRole('tab', { name: /Ruang Kelas 1/ }))
  expect(screen.getByRole('table', { name: 'Tabel RAB' })).toBeInTheDocument()
})

test('tanpa hak ubah: hanya baca, tanpa baris isian', async () => {
  siapkan({ peran: ['pengawas'] })
  await tampil()
  expect(screen.queryByRole('button', { name: /^(Volume|Uraian|Menu baris)/ })).toBeNull()
  expect(screen.queryByLabelText('Uraian baris baru')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Impor Excel' })).toBeNull()
  expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.445.000,00')
  expect(screen.getByText(/RAB masih disusun perencana/)).toBeInTheDocument()
  cleanup()
  siapkan({ peran: ['pengawas'], menu: [], item: [] })
  await tampil()
  expect(screen.getByText('RAB belum diisi perencana.')).toBeInTheDocument()
})

test('nilai kontrak mengikuti total RAB (PPN, dibulatkan) selama draf; tidak dikirim bila sudah sama atau tidak lagi draf', async () => {
  S.sim.pengaturan!.ppn_aktif = true
  await tampil()
  expect(screen.getByTestId('nilai-kontrak')).toHaveTextContent('Rp 1.603.000,00')
  await waitFor(() => expect(log('sinkronNilaiKontrak').map((l) => l.arg)).toEqual([1_603_000]), { timeout: 3000 })
  cleanup()
  for (const u of [{}, { nilai_bantuan: 5, status_rab: 'disahkan' as const }]) {
    Object.assign(S.sim.proyek, u)
    await tampil()
    await new Promise((r) => setTimeout(r, 1000))
    expect(log('sinkronNilaiKontrak')).toHaveLength(1)
    cleanup()
  }
})

test('galat memuat ditampilkan', async () => {
  vi.spyOn(await import('./api-rab'), 'useRab').mockReturnValue({ isLoading: false, data: undefined } as unknown as ReturnType<typeof apiRab.useRab> as never)
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/rab']}><Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes></MemoryRouter></QueryClientProvider>)
  expect(screen.getByRole('alert')).toHaveTextContent('RAB tidak bisa dimuat.')
})

describe('klik kanan dan pilih banyak', () => {
  const baris = (n: string) => screen.getByRole('row', { name: n })

  test('klik kanan di sel mana pun membuka menu baris RAB', async () => {
    await tampil()
    fireEvent.contextMenu(within(baris('Pasang plafon gypsum')).getByText('1.445.000,00'), { clientX: 300, clientY: 200 })
    const menu = screen.getByRole('menu', { name: 'Menu baris' })
    expect(within(menu).getByRole('menuitem', { name: 'Sisipkan baris di bawah' })).toBeInTheDocument()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Hapus baris' }))
    await waitFor(() => expect(isi('Pasang plafon gypsum')).toBeUndefined())
  })

  test('Ctrl + klik dua item lalu hapus sekaligus; bisa diurungkan', async () => {
    siapkan({ item: [plafon, papan] })
    await tampil()
    fireEvent.click(tombol('Uraian Pasang plafon gypsum'), { ctrlKey: true })
    fireEvent.click(tombol('Uraian Papan nama'), { ctrlKey: true })
    expect(screen.queryByRole('textbox', { name: 'Uraian Papan nama' })).toBeNull()
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Hapus' }))
    expect(window.confirm).toHaveBeenCalledWith('Hapus 2 baris dari RAB?')
    await waitFor(() => expect(S.sim.item).toHaveLength(0))
    await userEvent.click(screen.getByRole('button', { name: 'Urungkan' }))
    await waitFor(() => expect(S.sim.item).toHaveLength(2))
  })

  test('RAB terkunci: tidak ada hapus, salin tetap bisa', async () => {
    siapkan({ proyek: { ...S.sim.proyek, status_rab: 'disahkan' } })
    await tampil()
    fireEvent.click(within(baris('Pasang plafon gypsum')).getByText('m²'), { ctrlKey: true })
    const bilah = screen.getByRole('toolbar')
    expect(within(bilah).queryByRole('button', { name: 'Hapus' })).toBeNull()
    expect(within(bilah).getByRole('button', { name: 'Salin' })).toBeInTheDocument()
    fireEvent.contextMenu(within(baris('Pasang plafon gypsum')).getByText('m²'))
    expect(screen.getByRole('menuitem', { name: 'Lihat analisa' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Hapus baris' })).toBeNull()
  })
})

test('Simpan sebelum pindah halaman: penyimpanan yang gagal dicoba lagi sampai masuk', async () => {
  await tampil()
  S.sim.proyek.status_rab = 'disahkan'
  await ketik('Uraian Pasang plafon gypsum', 'Plafon baru{Enter}')
  expect(await screen.findByText('Perubahan terakhir belum tersimpan')).toBeInTheDocument()
  expect(bisaSimpanDulu()).toBe(true)
  let ok: boolean | undefined
  await act(async () => { ok = await simpanDulu() })
  expect(ok).toBe(false)
  S.sim.proyek.status_rab = 'draf'
  await act(async () => { ok = await simpanDulu() })
  expect(ok).toBe(true)
  expect(isi('Plafon baru')).toBeTruthy()
})
