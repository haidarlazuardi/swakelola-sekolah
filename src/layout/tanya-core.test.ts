import { susunTanya } from './tanya-core'

test('tombol memakai kata kerja pertanyaan; hapus dan buang ditandai berbahaya', () => {
  expect(susunTanya('Hapus "Pasir"? Tidak bisa dikembalikan.')).toEqual({ judul: 'Hapus "Pasir"?', ket: 'Tidak bisa dikembalikan.', ya: 'Hapus', batal: 'Batal', bahaya: true })
  expect(susunTanya('Buka kunci RAB? Status kembali ke Draf.')).toMatchObject({ ya: 'Buka kunci', bahaya: false })
  expect(susunTanya('Perubahan belum disimpan. Tutup form?')).toMatchObject({ judul: 'Perubahan belum disimpan. Tutup form?', ket: '', ya: 'Lanjut' })
  expect(susunTanya('Tutup form? Isian hilang.')).toMatchObject({ judul: 'Tutup form?', ya: 'Tutup' })
  expect(susunTanya('Nonaktifkan Budi?', { ya: 'Nonaktifkan', bahaya: true })).toMatchObject({ ya: 'Nonaktifkan', bahaya: true })
})
