import { useState } from 'react'
import { bacaTema, pasangTema, type Tema } from './tema'

export function TemaToggle() {
  const [tema, setTema] = useState<Tema>(bacaTema)
  const lawan: Tema = tema === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className="btn btn-ghost btn-icon" aria-label={tema === 'dark' ? 'Mode terang' : 'Mode gelap'}
      onClick={() => { pasangTema(lawan); setTema(lawan) }}>
      {tema === 'dark' ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
      )}
    </button>
  )
}
