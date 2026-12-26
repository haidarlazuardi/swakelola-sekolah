// Bicara dengan Google untuk connector Gmail: izin, token, dan mengambil email dari pengirim yang terdaftar saja.
import { bacaEmail, SUMBER_EMAIL, sumberDari, type Email, type HasilBaca } from './baca-email.ts'

export const IZIN = 'https://www.googleapis.com/auth/gmail.readonly'
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'
const TOKEN = 'https://oauth2.googleapis.com/token'
const MAKS_EMAIL = 1000
type Ambil = typeof fetch
export interface Kunci { id: string; rahasia: string }

/** Pesannya aman ditampilkan ke pengguna. */
export class GalatGmail extends Error {
  constructor(pesan: string, /** Izin sudah tidak berlaku: harus dihubungkan ulang. */ readonly putus = false) { super(pesan) }
}

const enkode = new TextEncoder()
const b64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const dariB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
/** Kunci turunan dari rahasia Google: disimpan di luar database, dan mengganti rahasianya berarti menghubungkan ulang. */
const turunan = async (rahasia: string, guna: string) => crypto.subtle.digest('SHA-256', enkode.encode(`${guna}:${rahasia}`))

export async function sandikan(teks: string, rahasia: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', await turunan(rahasia, 'gmail-token'), 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return `${b64(iv)}.${b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enkode.encode(teks))))}`
}
export async function bukaSandi(sandi: string, rahasia: string): Promise<string> {
  const [iv, isi] = sandi.split('.')
  const k = await crypto.subtle.importKey('raw', await turunan(rahasia, 'gmail-token'), 'AES-GCM', false, ['decrypt'])
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dariB64(iv) }, k, dariB64(isi))) }
  catch { throw new GalatGmail('Gmail perlu dihubungkan ulang.', true) }
}

const kunciTanda = async (rahasia: string) => crypto.subtle.importKey('raw', await turunan(rahasia, 'gmail-state'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
/** Tanda pengenal permintaan izin: hanya berlaku untuk pengguna yang memintanya, 10 menit. */
export async function buatState(pengguna: string, rahasia: string, kini: number): Promise<string> {
  const isi = b64(enkode.encode(`${pengguna}|${kini + 600_000}|${crypto.randomUUID()}`))
  return `${isi}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', await kunciTanda(rahasia), enkode.encode(isi))))}`
}
export async function stateSah(state: string, pengguna: string, rahasia: string, kini: number): Promise<boolean> {
  try {
    const [isi, tanda] = state.split('.')
    if (!await crypto.subtle.verify('HMAC', await kunciTanda(rahasia), dariB64(tanda), enkode.encode(isi))) return false
    const [u, habis] = new TextDecoder().decode(dariB64(isi)).split('|')
    return u === pengguna && Number(habis) > kini
  } catch { return false }
}

export function alamatIzin(k: Kunci, kembali: string, state: string): string {
  // prompt=consent: tanpa ini Google tidak memberi refresh token saat dihubungkan untuk kedua kalinya
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: k.id, redirect_uri: kembali, response_type: 'code', scope: IZIN, access_type: 'offline', prompt: 'consent', state })}`
}

async function mintaToken(k: Kunci, isi: Record<string, string>, ambil: Ambil) {
  const r = await ambil(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: k.id, client_secret: k.rahasia, ...isi }) })
  const b = await r.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; scope?: string; error?: string }
  if (!r.ok || !b.access_token) {
    console.error('Token Google ditolak:', r.status, b.error)
    if (b.error === 'invalid_grant') throw new GalatGmail('Izin Gmail sudah berakhir atau dicabut. Hubungkan ulang.', true)
    throw new GalatGmail('Google sedang tidak bisa dihubungi. Coba lagi nanti.')
  }
  return b
}

export async function tukarKode(k: Kunci, kode: string, kembali: string, ambil: Ambil = fetch): Promise<{ akses: string; segar: string }> {
  const b = await mintaToken(k, { grant_type: 'authorization_code', code: kode, redirect_uri: kembali }, ambil)
  if (!b.scope?.split(' ').includes(IZIN) || !b.refresh_token) throw new GalatGmail('Izin membaca Gmail belum dicentang. Hubungkan lagi, lalu centang izinnya.')
  return { akses: b.access_token!, segar: b.refresh_token }
}
export const tokenAkses = async (k: Kunci, segar: string, ambil: Ambil = fetch) => (await mintaToken(k, { grant_type: 'refresh_token', refresh_token: segar }, ambil)).access_token!
export async function cabutIzin(segar: string, ambil: Ambil = fetch): Promise<void> {
  const r = await ambil('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: segar }) })
  if (!r.ok) console.warn('Izin Google tidak tercabut:', r.status)
}

async function gmail<T>(jalur: string, akses: string, ambil: Ambil): Promise<T> {
  const r = await ambil(`${GMAIL}${jalur}`, { headers: { Authorization: `Bearer ${akses}` } })
  if (r.ok) return await r.json() as T
  console.error('Gmail menolak:', r.status, (await r.text()).slice(0, 300))
  throw new GalatGmail('Gmail sedang tidak bisa dibaca. Coba lagi nanti.')
}
export const alamatGmail = async (akses: string, ambil: Ambil = fetch) => (await gmail<{ emailAddress: string }>('/profile', akses, ambil)).emailAddress

export const pencarian = (sejak: number) => `from:(${SUMBER_EMAIL.flatMap((s) => s.dari.map((d) => d.replace(/^@/, ''))).join(' OR ')}) after:${Math.floor(sejak / 1000)}`

export async function daftarEmail(akses: string, sejak: number, ambil: Ambil = fetch): Promise<string[]> {
  const id: string[] = []
  let halaman = ''
  do {
    const b = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${new URLSearchParams({ q: pencarian(sejak), maxResults: '500', ...(halaman ? { pageToken: halaman } : {}) })}`, akses, ambil)
    id.push(...(b.messages ?? []).map((m) => m.id))
    halaman = b.nextPageToken ?? ''
  } while (halaman && id.length < MAKS_EMAIL)
  return id.slice(0, MAKS_EMAIL)
}

interface Bagian { mimeType?: string; body?: { data?: string }; parts?: Bagian[] }
interface Pesan { internalDate: string; payload: Bagian & { headers?: { name: string; value: string }[] } }
const cariBagian = (b: Bagian, mime: string): string | null => {
  if (b.mimeType === mime && b.body?.data) return new TextDecoder().decode(dariB64(b.body.data))
  for (const x of b.parts ?? []) { const h = cariBagian(x, mime); if (h !== null) return h }
  return null
}

export function uraikanPesan(m: Pesan): Email | null {
  const kepala = (n: string) => (m.payload.headers ?? []).filter((h) => h.name.toLowerCase() === n).map((h) => h.value)
  const dari = kepala('from')[0] ?? ''
  // Pengirimnya diperiksa ulang di sini; email yang mengaku-aku bank gagal di pemeriksaan DMARC Google
  if (!sumberDari(dari) || /\bdmarc=fail\b/i.test(kepala('authentication-results')[0] ?? '')) return null
  const html = cariBagian(m.payload, 'text/html')
  return { dari, subjek: kepala('subject')[0] ?? '', waktu: Number(m.internalDate), isi: html ?? cariBagian(m.payload, 'text/plain') ?? '', html: html !== null }
}

export async function bacaPesan(akses: string, id: string, ambil: Ambil = fetch): Promise<{ id: string; subjek: string; hasil: HasilBaca }> {
  const e = uraikanPesan(await gmail<Pesan>(`/messages/${encodeURIComponent(id)}?format=full`, akses, ambil))
  return { id, subjek: e?.subjek ?? '', hasil: e ? bacaEmail(e) : { status: 'lewati' } }
}
