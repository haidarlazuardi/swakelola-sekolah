import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSesi } from './useSesi'

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useSesi()
  const lokasi = useLocation()
  if (status === 'memuat') {
    return <p className="p-6 text-sm" style={{ color: 'var(--text-secondary)' }}>Memuat…</p>
  }
  if (status === 'keluar') return <Navigate to="/masuk" replace state={{ dari: lokasi.pathname }} />
  return <>{children}</>
}
