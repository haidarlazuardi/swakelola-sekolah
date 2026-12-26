// Membuat akun anggota (murni): saran username, kata sandi yang mudah diketik, dan pesan untuk dikirim.
import type { Jabatan } from '../../lib/db-types'
import { LABEL_JABATAN } from './akses-core'

/** "Budi Santoso" → "budi"; kalau sudah dipakai "budisantoso", lalu "budi2", "budi3", … Kosong bila namanya tidak punya huruf latin. */
export function saranUsername(nama: string, dipakai: ReadonlySet<string>): string {
  const kata = nama.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).map((k) => k.replace(/[^a-z0-9]/g, '')).filter(Boolean)
  const calon = kata.map((_, i) => kata.slice(0, i + 1).join('').slice(0, 30)).filter((c) => c.length >= 3)
  if (!calon.length) return ''
  const bebas = calon.find((c) => !dipakai.has(c))
  if (bebas) return bebas
  let n = 2
  while (dipakai.has(`${calon[0].slice(0, 26)}${n}`)) n++
  return `${calon[0].slice(0, 26)}${n}`
}

const BENDA = ['atap', 'bata', 'batu', 'besi', 'buku', 'cat', 'daun', 'genteng', 'gunung', 'jalan', 'jendela', 'kapur', 'kayu', 'kebun', 'keramik', 'kursi', 'laut', 'lampu', 'lantai', 'meja', 'pagar', 'paku', 'papan', 'pasir', 'pena', 'pintu', 'pohon', 'rumah', 'sawah', 'semen', 'sungai', 'taman']
const SIFAT = ['baru', 'besar', 'biru', 'bulat', 'cepat', 'cerah', 'dingin', 'emas', 'hangat', 'hijau', 'indah', 'jauh', 'kecil', 'kokoh', 'kuat', 'kuning', 'lebar', 'lurus', 'merah', 'muda', 'panjang', 'perak', 'putih', 'rapi', 'ringan', 'rata', 'segar', 'teduh', 'tebal', 'terang', 'tinggi', 'ungu']
/** Angka acak aman 0..n-1 (n jauh di bawah 2^32, jadi sisa baginya tidak berarti). */
const acak = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
/** Contoh: "bata-kuning-48271". Mudah didikte dan diketik di HP. */
export const sandiAcak = () => `${BENDA[acak(BENDA.length)]}-${SIFAT[acak(SIFAT.length)]}-${10000 + acak(90000)}`

/** Alamat web yang bisa dibuka anggota; saat dijalankan di PC sendiri memakai alamat web yang aktif. */
export const alamatWeb = (l: Pick<Location, 'hostname' | 'origin'>) =>
  /^(localhost|127\.|10\.|192\.168\.)/.test(l.hostname) ? 'https://swakelola-sekolah.pages.dev' : l.origin

export function pesanAkun(i: { nama: string; username: string; sandi: string; web: string; jabatan?: Jabatan; sekolah?: string[] }): string {
  const baru = !!i.jabatan
  return [
    baru ? `Halo ${i.nama}, akun Revitalisasi Sekolah sudah siap.` : `Halo ${i.nama}, ini kata sandi baru untuk Revitalisasi Sekolah. Yang lama sudah tidak berlaku.`,
    '',
    `Buka: ${i.web}`, `Username: ${i.username}`, `Kata sandi: ${i.sandi}`,
    ...(i.jabatan ? ['', `Peran: ${LABEL_JABATAN[i.jabatan]}`] : []),
    ...(i.sekolah?.length ? [`Sekolah: ${i.sekolah.join(', ')}`] : []),
    '',
    'Setelah masuk, silakan ganti kata sandi lewat menu Ganti kata sandi.',
  ].join('\n')
}
