import { render, screen } from '@testing-library/react'
import { BlokTandaTangan } from './BlokTandaTangan'

test('nama dan NIP dari pejabat; peran kosong jadi garis titik-titik', () => {
  render(
    <BlokTandaTangan
      lokasi="Wonogiri"
      tanggal="2026-08-14"
      kolom={[{ judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }, { judul: 'Bendahara', peran: 'bendahara' }]}
      pejabat={[{ id: 'j1', proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Wawan, S.Pd.', nip: '123456789' }]}
    />,
  )
  expect(screen.getByText('Wonogiri, 14 Agustus 2026')).toBeInTheDocument()
  expect(screen.getByText('Wawan, S.Pd.')).toBeInTheDocument()
  expect(screen.getByText('NIP. 123456789')).toBeInTheDocument()
  expect(screen.getByText('(..............................)')).toBeInTheDocument()
})
