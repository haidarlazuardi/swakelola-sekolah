// Data buku uang Team Leader (tabel uang_tl dan bucket privat 'uang-tl'; hanya Team Leader, lewat RLS).
import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { supabase } from '../../lib/supabase'
import { pathBerkas, validasiBerkas } from '../dokumen-proyek/berkas-core'
import { siapkanFoto } from '../pengawasan/kompres'
import type { RencanaUang } from './cashflow-core'
import type { IsiUang, UangTl } from './uang-tl-core'

const bucket = () => supabase.storage.from('uang-tl')

/** Bukti uang proyek di folder proyeknya (terbaca Team Leader sekantor), bukti uang pribadi di folder penggunanya. */
async function folderBukti(proyek_id: string | null): Promise<string> {
  if (proyek_id) return proyek_id
  const id = (await supabase.auth.getSession()).data.session?.user.id
  if (!id) throw new Error('Sesi habis. Masuk lagi, lalu simpan ulang.')
  return id
}

export const useUangTl = (aktif: boolean) => useQuery({
  queryKey: ['uang-tl', 'catatan'],
  enabled: aktif,
  queryFn: async () => (await ambilSemua<UangTl>((a, z) => supabase.from('uang_tl').select('*').order('id').range(a, z))).map((u) => ({ ...u, nominal: Number(u.nominal) })),
})

export const useRencanaUang = (aktif: boolean) => useQuery({
  queryKey: ['uang-tl', 'rencana'],
  enabled: aktif,
  queryFn: async () => (await ambilSemua<RencanaUang>((a, z) => supabase.from('uang_tl_rencana').select('*').order('id').range(a, z))).map((r) => ({ ...r, nominal: Number(r.nominal) })),
})

/** Rencana baru boleh beberapa sekaligus (berulang tiap bulan); mengubah selalu satu. */
export async function simpanRencana(isi: IsiUang[], lama: RencanaUang | null): Promise<void> {
  const r = lama ? await supabase.from('uang_tl_rencana').update(isi[0]).eq('id', lama.id).select('id') : await supabase.from('uang_tl_rencana').insert(isi).select('id')
  if (r.error) throw new Error(r.error.message)
  if (!r.data?.length) throw new Error('Tidak tersimpan: rencana ini sudah dihapus')
}
export async function hapusRencana(id: string): Promise<void> {
  const r = await supabase.from('uang_tl_rencana').delete().eq('id', id)
  if (r.error) throw new Error(r.error.message)
}

/** Foto dikecilkan dulu; PDF dan foto yang tidak bisa dibaca peramban diunggah apa adanya. */
async function siapkanBukti(f: File): Promise<{ isi: Blob; nama: string }> {
  if (!f.type.startsWith('image/')) return { isi: f, nama: f.name }
  try {
    const { penuh } = await siapkanFoto(f)
    return { isi: penuh, nama: `${f.name.replace(/\.[^.]+$/, '')}.${penuh.type === 'image/webp' ? 'webp' : 'jpg'}` }
  } catch {
    return { isi: f, nama: f.name }
  }
}

const buang = async (path: string) => {
  const r = await bucket().remove([path])
  if (r.error) console.warn('Bukti tidak terhapus dari storage:', r.error.message)
}

async function unggah(proyek_id: string | null, b: { isi: Blob; nama: string }): Promise<Pick<UangTl, 'bukti_path' | 'bukti_nama'>> {
  const path = pathBerkas(await folderBukti(proyek_id), crypto.randomUUID(), b.nama)
  const u = await bucket().upload(path, b.isi, { contentType: b.isi.type || undefined })
  if (u.error) throw new Error(`Bukti tidak terunggah: ${u.error.message}`)
  return { bukti_path: path, bukti_nama: b.nama.slice(0, 200) }
}

/** bukti: berkas baru, null = lepas bukti yang ada, undefined = biarkan. Berkas lama baru dibuang setelah catatannya tersimpan. */
export async function simpanUang(isi: IsiUang, lama: UangTl | null, bukti?: File | null): Promise<void> {
  let berkas: Pick<UangTl, 'bukti_path' | 'bukti_nama'> | null = bukti === null ? { bukti_path: null, bukti_nama: '' } : null
  if (bukti) {
    const salah = validasiBerkas(bukti)
    if (salah) throw new Error(salah)
    berkas = await unggah(isi.proyek_id, await siapkanBukti(bukti))
  } else if (bukti === undefined && lama?.bukti_path && !lama.proyek_id !== !isi.proyek_id) {
    // Pindah antara proyek dan Lainnya: buktinya ikut pindah folder supaya yang bisa melihatnya ikut berubah
    const b = await bucket().download(lama.bukti_path)
    if (b.error || !b.data) throw new Error('Bukti lama tidak bisa dipindahkan. Periksa koneksi, lalu simpan lagi.')
    berkas = await unggah(isi.proyek_id, { isi: b.data, nama: lama.bukti_nama })
  }
  const data = { ...isi, ...berkas }
  const r = lama ? await supabase.from('uang_tl').update(data).eq('id', lama.id).select('id') : await supabase.from('uang_tl').insert(data).select('id')
  if (r.error || !r.data?.length) {
    if (berkas?.bukti_path) await buang(berkas.bukti_path)
    if (r.error?.code === '23505') throw new Error(isi.email_id ? 'Email ini sudah dicatat' : 'Rencana ini sudah dicatat')
    throw new Error(r.error?.message ?? 'Tidak tersimpan: catatan ini sudah dihapus')
  }
  if (berkas && lama?.bukti_path) await buang(lama.bukti_path)
}

export async function hapusUang(u: UangTl): Promise<void> {
  const r = await supabase.from('uang_tl').delete().eq('id', u.id).select('id')
  if (r.error) throw new Error(r.error.message)
  if (r.data?.length && u.bukti_path) await buang(u.bukti_path)
}

/** Alamat bukti sementara (5 menit). */
export async function urlBukti(path: string): Promise<string> {
  const r = await bucket().createSignedUrl(path, 300)
  if (r.error || !r.data?.signedUrl) throw new Error(r.error?.message ?? 'Bukti tidak bisa dibuka')
  return r.data.signedUrl
}
