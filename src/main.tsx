import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { SesiProvider } from './auth/useSesi'
import { bacaTema, pasangTema } from './layout/tema'
import './styles/app.css'

pasangTema(bacaTema())

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
})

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
