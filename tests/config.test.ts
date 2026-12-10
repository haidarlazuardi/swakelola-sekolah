// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('pendaftaran akun publik dimatikan (akun hanya dibuat Team Leader)', () => {
  const teks = readFileSync(new URL('../supabase/config.jsonc', import.meta.url), 'utf8')
  const blokAuth = teks.slice(teks.indexOf('"auth"'))
  expect(blokAuth).toMatch(/"enable_signup":\s*false/)
})
