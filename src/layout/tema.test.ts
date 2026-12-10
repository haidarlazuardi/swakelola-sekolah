import { bacaTema, pasangTema } from './tema'

test('pasangTema menyimpan dan memasang data-theme', () => {
  pasangTema('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('rs-tema')).toBe('dark')
  expect(bacaTema()).toBe('dark')
  pasangTema('light')
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(bacaTema()).toBe('light')
})
