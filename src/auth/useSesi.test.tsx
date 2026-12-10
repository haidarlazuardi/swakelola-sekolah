import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { SesiProvider, useSesi } from './useSesi'

type Cb = (e: string, s: unknown) => void
const h = vi.hoisted(() => ({
  session: null as unknown,
  hasil: { data: null as unknown, error: null as unknown },
  cb: null as null | ((e: string, s: unknown) => void),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: h.session } }),
      onAuthStateChange: (cb: Cb) => {
        h.cb = cb
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: () => Promise.resolve({}),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(h.hasil) }) }) }),
  },
}))

const baris = { id: 'u1', kantor_id: 'k1', nama: 'Haidar', email: 'h@x.id', team_leader: true, aktif: true, dibuat_pada: '' }
const sesi = (id: string) => ({ user: { id } })

function Lihat() {
  const s = useSesi()
  return <p>{s.status}:{s.pengguna?.nama ?? '-'}</p>
}

function tampil(qc = new QueryClient()) {
  render(<QueryClientProvider client={qc}><SesiProvider><Lihat /></SesiProvider></QueryClientProvider>)
  return qc
}

const kirim = async (e: string, s: unknown) => {
  await act(async () => {
    h.cb!(e, s)
    await new Promise((r) => setTimeout(r, 10))
  })
}

beforeEach(() => {
  localStorage.clear()
  h.session = sesi('u1')
  h.hasil = { data: baris, error: null }
})

test('gangguan jaringan saat token diperbarui tidak mengeluarkan pengguna', async () => {
  tampil()
  await waitFor(() => expect(screen.getByText('masuk:Haidar')).toBeInTheDocument())
  h.hasil = { data: null, error: { message: 'Failed to fetch' } }
  await kirim('TOKEN_REFRESHED', sesi('u1'))
  expect(screen.getByText('masuk:Haidar')).toBeInTheDocument()
})

test('membuka aplikasi tanpa sinyal memakai data akun terakhir', async () => {
  tampil()
  await waitFor(() => expect(screen.getByText('masuk:Haidar')).toBeInTheDocument())
  // buka ulang aplikasi, kali ini offline
  document.body.innerHTML = ''
  h.hasil = { data: null, error: { message: 'Failed to fetch' } }
  tampil()
  await waitFor(() => expect(screen.getByText('masuk:Haidar')).toBeInTheDocument())
})

test('keluar atau ganti pengguna mengosongkan cache data', async () => {
  const qc = tampil()
  await waitFor(() => expect(screen.getByText('masuk:Haidar')).toBeInTheDocument())
  qc.setQueryData(['proyek'], [{ id: 'rahasia' }])
  await kirim('SIGNED_OUT', null)
  expect(qc.getQueryData(['proyek'])).toBeUndefined()
  qc.setQueryData(['proyek'], [{ id: 'rahasia' }])
  h.hasil = { data: { ...baris, id: 'u2', nama: 'Rina' }, error: null }
  await kirim('SIGNED_IN', sesi('u2'))
  expect(qc.getQueryData(['proyek'])).toBeUndefined()
})

test('keluar menghapus data akun tersimpan', async () => {
  tampil()
  await waitFor(() => expect(screen.getByText('masuk:Haidar')).toBeInTheDocument())
  await kirim('SIGNED_OUT', null)
  expect(screen.getByText('keluar:-')).toBeInTheDocument()
  expect(localStorage.getItem('rs-pengguna')).toBeNull()
})
