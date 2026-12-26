// Memanggil Edge Function; pesan galat dari servernya diteruskan apa adanya.
import { supabase } from './supabase'

export async function panggilFungsi<T = unknown>(fungsi: string, body: Record<string, string | string[]>, gagal: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fungsi, { body })
  if (error) {
    let pesan = gagal
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const b = (await ctx.json().catch(() => null)) as { pesan?: string } | null
      if (b?.pesan) pesan = b.pesan
    }
    throw new Error(pesan)
  }
  return data as T
}
