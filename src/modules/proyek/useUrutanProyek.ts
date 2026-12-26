// Urutan kartu proyek milik pengguna yang login: tersimpan di akunnya, jadi sama di laptop dan HP.
import { useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { useToast } from '../../layout/Toast'
import { supabase } from '../../lib/supabase'

export function useUrutanProyek() {
  const { pengguna } = useSesi()
  const uid = pengguna?.id
  const kunci = ['urutan-proyek', uid]
  const qc = useQueryClient()
  const { tampilkan } = useToast()
  const antre = useRef<Promise<void>>(Promise.resolve())
  const terakhir = useRef<string[] | null>(null)
  const q = useQuery({
    queryKey: kunci,
    enabled: !!uid,
    // Simpanan di perangkat bisa tertinggal dari geseran terakhir atau dari perangkat lain
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await supabase.from('urutan_proyek').select('urut').eq('pengguna_id', uid!).maybeSingle()
      if (error) throw new Error(error.message)
      return (data?.urut ?? []) as string[]
    },
  })

  /** Layar langsung ikut; disimpan berurutan supaya geseran cepat tidak saling menimpa. */
  function simpan(baru: string[], pesan: string, urungkan = true): void {
    const lama = qc.getQueryData<string[]>(kunci) ?? []
    terakhir.current = baru
    void qc.cancelQueries({ queryKey: kunci })
    qc.setQueryData(kunci, baru)
    antre.current = antre.current.then(async () => {
      try {
        const { error } = await supabase.from('urutan_proyek').upsert({ pengguna_id: uid!, urut: baru }, { onConflict: 'pengguna_id' })
        if (error) throw new Error(error.message)
        // Muat ulang yang berjalan selagi menyimpan bisa membawa urutan lama
        if (terakhir.current === baru) { await qc.cancelQueries({ queryKey: kunci }); qc.setQueryData(kunci, baru) }
        tampilkan({ teks: pesan, durasi: 5000, ...(urungkan ? { aksi: { label: 'Urungkan', jalankan: () => simpan(lama, 'Urutan dikembalikan', false) } } : {}) })
      } catch (e) {
        // Geseran yang lebih baru tidak ikut dibatalkan
        if (terakhir.current === baru) qc.setQueryData(kunci, lama)
        tampilkan({ teks: `Urutan tidak tersimpan: ${e instanceof Error ? e.message : 'coba lagi'}`, durasi: 8000 })
      }
    })
  }
  return { urut: q.data ?? [], siap: !!q.data, simpan }
}
