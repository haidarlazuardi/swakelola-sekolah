// Alat bantu tes: tombol yang belum bisa jalan harus tetap bisa diklik dan menunjuk isian yang kurang.
import userEvent from '@testing-library/user-event'
import { waitFor } from '@testing-library/react'
import { expect } from 'vitest'

/** Klik `tombol`, lalu pastikan balon arahannya berisi `pesan` dan `isian` disorot. */
export async function harusMengarahkan(tombol: HTMLElement, pesan: string | RegExp, isian?: () => Element | null): Promise<void> {
  expect(tombol).toBeEnabled()
  await userEvent.click(tombol)
  await waitFor(() => expect(document.querySelector('.balon-arahan')).toHaveTextContent(pesan))
  if (isian) expect(isian()).toHaveAttribute('data-perlu')
}
