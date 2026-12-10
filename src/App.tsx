import { Route, Routes } from 'react-router-dom'
import { AuthGate } from './auth/AuthGate'
import { HalamanMasuk } from './auth/HalamanMasuk'
import { AppShell } from './layout/AppShell'

function BelumAda({ judul }: { judul: string }) {
  return <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{judul}</p>
}

export default function App() {
  return (
    <Routes>
      <Route path="/masuk" element={<HalamanMasuk />} />
      <Route
        path="*"
        element={
          <AuthGate>
            <AppShell>
              <Routes>
                <Route path="/" element={<BelumAda judul="Daftar proyek" />} />
                <Route path="*" element={<BelumAda judul="Halaman tidak ditemukan." />} />
              </Routes>
            </AppShell>
          </AuthGate>
        }
      />
    </Routes>
  )
}
