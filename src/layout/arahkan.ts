// Pengarah isian: tombol yang belum bisa jalan tidak dimatikan. Saat diklik, halaman digulir ke isian yang kurang,
// isian itu disorot, dan balon kecil menyebut apa yang perlu dilakukan. Dibuat langsung di DOM supaya bisa dipanggil
// dari halaman, tabel, maupun dialog tanpa menitipkan state ke semua komponen di antaranya.

type Tujuan = string | Element | null | undefined
export interface OpsiArahkan {
  /** Tombol di dalam balon, untuk syarat yang dibereskan di tempat lain. */
  aksi?: { label: string; jalankan: () => void }
  /** Semua sasaran disorot, tetapi cukup satu yang dibereskan (mis. centang minimal satu foto). */
  salahSatu?: boolean
}

const TANDA = 'data-perlu'
/** Lama menunggu isian yang baru muncul setelah pindah tab atau halaman. */
const TUNGGU = 3000
const LAMA = 12000
const BISA_FOKUS = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]'

let bersihkan: () => void = () => {}
/** Hapus sorotan dan balon yang sedang tampil. */
export const bersihkanArahan = () => bersihkan()

function tampak(el: Element): boolean {
  if (!el.isConnected || el.closest('[hidden]')) return false
  // Isi <details> yang tertutup dianggap ada: lipatannya dibuka sebelum digulir
  for (let x: Element | null = el; x; x = x.parentElement) {
    if (getComputedStyle(x).display === 'none' && !x.closest('details:not([open])')) return false
  }
  return true
}

const semua = (tujuan: Tujuan[]) => [...new Set(tujuan.flatMap((t) => (!t ? [] : typeof t === 'string' ? [...document.querySelectorAll(t)] : [t])))]
const cari = (tujuan: Tujuan[]) => semua(tujuan).filter((x): x is HTMLElement => x instanceof HTMLElement && tampak(x))

/** Isian ada di dalam kartu yang ditutup (KartuLipat, Kotak): buka lewat tombol judulnya, isiannya tampak di bingkai berikutnya. */
function bukaKartu(tujuan: Tujuan[]) {
  const tombol = new Set<HTMLElement>()
  for (const el of semua(tujuan)) {
    for (let k = el.closest('[hidden][id]'); k; k = k.parentElement?.closest('[hidden][id]') ?? null) {
      const t = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(k.id)}"][aria-expanded="false"].judul-lipat`)
      if (t) tombol.add(t)
    }
  }
  tombol.forEach((t) => t.click())
}

const tenang = () => typeof matchMedia === 'function' && !!matchMedia('(prefers-reduced-motion: reduce)')?.matches

/** Bawa pengguna ke isian yang perlu dilengkapi. `tujuan` berupa pemilih CSS atau elemen; semuanya disorot, yang pertama difokus. */
export function arahkan(pesan: string, tujuan: Tujuan | Tujuan[], opsi: OpsiArahkan = {}): void {
  bersihkan()
  const daftar = Array.isArray(tujuan) ? tujuan : [tujuan]
  const mulai = Date.now()
  let bingkai = 0
  let batal = false
  bersihkan = () => { batal = true; cancelAnimationFrame(bingkai) }

  const coba = () => {
    if (batal) return
    const ketemu = cari(daftar)
    if (!ketemu.length) bukaKartu(daftar)
    if (ketemu.length || !daftar.some(Boolean) || Date.now() - mulai > TUNGGU) tampilkan(pesan, ketemu, opsi)
    else bingkai = requestAnimationFrame(coba)
  }
  coba()
}

function tampilkan(pesan: string, sasaran: HTMLElement[], { aksi, salahSatu }: OpsiArahkan) {
  const utama = sasaran.at(0)
  const lepas: (() => void)[] = []
  let bingkai = 0

  const balon = document.createElement('div')
  balon.className = 'balon-arahan'
  balon.id = 'balon-arahan'
  balon.setAttribute('role', 'alert')
  const teks = document.createElement('p')
  teks.textContent = pesan
  balon.append(teks)
  if (aksi) {
    const t = document.createElement('button')
    t.type = 'button'
    t.className = 'btn btn-sm'
    t.textContent = aksi.label
    t.addEventListener('click', () => { selesai(); aksi.jalankan() })
    balon.append(t)
  }

  function selesai() {
    cancelAnimationFrame(bingkai)
    clearTimeout(waktu)
    lepas.forEach((f) => f())
    balon.remove()
    bersihkan = () => {}
  }
  const waktu = setTimeout(selesai, LAMA)
  bersihkan = selesai

  for (const el of sasaran) {
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
    el.setAttribute(TANDA, '')
    // Satu isian beres: sorotannya hilang, yang lain tetap sampai dibereskan juga
    const beres = () => {
      el.removeAttribute(TANDA)
      if (salahSatu || el === utama || !document.querySelector(`[${TANDA}]`)) selesai()
    }
    const acara = ['input', 'change', 'click'] as const
    acara.forEach((a) => el.addEventListener(a, beres))
    lepas.push(() => { el.removeAttribute(TANDA); acara.forEach((a) => el.removeEventListener(a, beres)) })
  }

  document.body.append(balon)
  if (!utama) { balon.classList.add('is-bawah'); return }

  // Popover menutup saat halaman bergulir, jadi isian di dalamnya hanya digulir bila memang belum terlihat
  utama.scrollIntoView?.({ block: utama.closest('.popover') ? 'nearest' : 'center', inline: 'nearest', behavior: tenang() ? 'auto' : 'smooth' })
  const fokus = utama.matches(BISA_FOKUS) ? utama : utama.querySelector<HTMLElement>(BISA_FOKUS)
  if (fokus) {
    fokus.focus({ preventScroll: true })
    if (!fokus.hasAttribute('aria-describedby')) {
      fokus.setAttribute('aria-describedby', balon.id)
      lepas.push(() => { if (fokus.getAttribute('aria-describedby') === balon.id) fokus.removeAttribute('aria-describedby') })
    }
  }

  // Balon mengikuti isiannya selama halaman atau tabel digulir
  const ikuti = () => {
    if (!utama.isConnected) { selesai(); return }
    const r = utama.getBoundingClientRect()
    const b = balon.getBoundingClientRect()
    const muatBawah = r.bottom + 8 + b.height < innerHeight - 8
    const atas = muatBawah ? r.bottom + 8 : r.top - b.height - 8
    const kiri = Math.min(Math.max(8, r.left), Math.max(8, document.documentElement.clientWidth - b.width - 8))
    balon.style.top = `${Math.min(Math.max(8, atas), Math.max(8, innerHeight - b.height - 8))}px`
    balon.style.left = `${kiri}px`
    balon.style.setProperty('--panah', `${Math.min(Math.max(12, r.left + Math.min(r.width / 2, 40) - kiri), Math.max(12, b.width - 20))}px`)
    balon.classList.toggle('is-atas', !muatBawah)
    bingkai = requestAnimationFrame(ikuti)
  }
  ikuti()
}

/** Syarat sebuah tombol, urut sesuai letaknya di form. Mengarahkan ke syarat pertama yang belum terpenuhi; true = semua lengkap. */
export function lengkapDulu(...syarat: [kurang: boolean, pesan: string, tujuan: Tujuan | Tujuan[], opsi?: OpsiArahkan][]): boolean {
  const s = syarat.find(([kurang]) => kurang)
  if (!s) { bersihkanArahan(); return true }
  arahkan(s[1], s[2], s[3])
  return false
}
