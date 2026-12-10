export type Tema = 'light' | 'dark'
const KUNCI = 'rs-tema'

export function bacaTema(): Tema {
  const tersimpan = localStorage.getItem(KUNCI)
  if (tersimpan === 'light' || tersimpan === 'dark') return tersimpan
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function pasangTema(t: Tema): void {
  document.documentElement.dataset.theme = t
  localStorage.setItem(KUNCI, t)
}
