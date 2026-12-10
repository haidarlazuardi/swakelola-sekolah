import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { SesiProvider } from './auth/useSesi'
import { buatQueryClient, pasangSimpanOffline } from './lib/simpan-offline'
import { bacaTema, pasangTema } from './layout/tema'
import './styles/app.css'

pasangTema(bacaTema())

const queryClient = buatQueryClient()
// Proyek, jabatan, dan menu RAB tetap tersedia saat aplikasi dibuka tanpa sinyal (foto bisa diambil offline).
pasangSimpanOffline(queryClient, window.localStorage)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SesiProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </SesiProvider>
    </QueryClientProvider>
  </StrictMode>,
)
