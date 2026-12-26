import { bacaEmail, bacaNominal, bacaWaktu, rapikanPihak, sumberDari, type Email } from './baca-email'
import { bacaPesan, buatState, bukaSandi, daftarEmail, pencarian, sandikan, stateSah, tokenAkses, tukarKode, IZIN } from './google'

// Bentuk emailnya nyata; nama, nomor, dan nominalnya karangan.
const E = (dari: string, subjek: string, isi: string, html = false): Email => ({ dari, subjek, isi, html, waktu: Date.UTC(2026, 11, 26, 18, 0) })
const usul = (e: Email) => { const h = bacaEmail(e); return h.status === 'ok' ? h.usulan : h.status }
const LIVIN = 'Livin <noreply.livin@bankmandiri.co.id>', BLU = 'receipts@blubybcadigital.id', BRI = 'Bank BRI <bankbri@bri.co.id>'

test('myBCA: tabel Inggris dan Indonesia, biaya transfer ikut dihitung', () => {
  expect(usul(E('BCA <bca@bca.co.id>', 'Internet Transaction Journal', '| Status | : | Successful |\n| Transaction Date | : | 05 Oct 2026 09:17:32 |\n| Payment to | : | TOKO MAJU |\n| Total Payment | : | IDR 25,500.00 |')))
    .toEqual({ jenis: 'keluar', nominal: 25_500, tanggal: '2026-10-05', jam: '09:17', uraian: 'TOKO MAJU', pihak: 'TOKO MAJU' })
  expect(usul(E('bca@bca.co.id', 'Internet Transaction Journal', 'Status : Berhasil\nTanggal Transaksi : 05 Agu 2026 10:00:00\nNama Penerima : SITI\nNominal Tujuan : IDR 1,000,000.00\nBiaya : IDR 2,500.00'))).toMatchObject({ nominal: 1_002_500, tanggal: '2026-08-05', pihak: 'SITI' })
  expect(usul(E('bca@bca.co.id', 'Internet Transaction Journal', 'Status : Failed\nTotal Payment : IDR 10,000.00'))).toBe('lewati')
})
test('Livin: label dan nilai di sel HTML terpisah, top up e-wallet, yang gagal dilewati', () => {
  const html = '<style>.a{}</style><table><tr><td><p>Penerima</p><h4>WARUNG BU TINI</h4><p>BOGOR - ID</p></td></tr><tr><td>Tanggal</td><td>2 Okt 2026</td></tr><tr><td>Jam</td><td>09:23:59 WIB</td></tr><tr><td>Nominal Transaksi</td><td>Rp&nbsp;21.500,00</td></tr></table>'
  expect(usul(E(LIVIN, 'Pembayaran Berhasil!', html, true))).toMatchObject({ nominal: 21_500, tanggal: '2026-10-02', jam: '09:23', pihak: 'WARUNG BU TINI' })
  expect(usul(E(LIVIN, 'Top-up Berhasil', 'Penyedia Jasa#### Danatopup ****1357\nTanggal | 26 Agu 2026\nNominal Top-up | Rp 200.000,00\nBiaya Transaksi | Rp 1.000,00\nTotal Transaksi | Rp 201.000,00'))).toMatchObject({ nominal: 201_000, uraian: 'Top up Dana' })
  expect(usul(E(LIVIN, 'Pembayaran Tidak Berhasil', html, true))).toBe('lewati')
})
test('blu: pihak tanpa label, nominal terpecah, dan uang masuk', () => {
  expect(usul(E(BLU, 'Transaksimu Pakai blu Berhasil', '<div>Nominal</div><p>Rp</p><p>100.000</p><p>,00</p><p>Budi bluAccount</p><p>ANDI BCA 5295 0000 01</p><p>Biaya Admin</p><p>Rp2.500,00</p><p>bluRewards</p><p>-Rp2.500,00</p><p>Total</p><p>Rp100.000,00</p><p>Tgl &amp; Jam Transaksi</p><p>27 Sep 2026 00:37:21 WIB</p>', true)))
    .toMatchObject({ jenis: 'keluar', nominal: 100_000, tanggal: '2026-09-27', jam: '00:37', pihak: 'ANDI BCA' })
  expect(usul(E(BLU, 'Info Transaksi Masuk ke blu Kamu', 'Nominal Transfer\nRp1.000.000,00\n“Honor”\nRINA BCA\nBudi bluAccount 0012 3456 7890\nTgl & Jam Transaksi\n01 Okt 2026 21:25:07 WIB'))).toMatchObject({ jenis: 'masuk', nominal: 1_000_000, pihak: 'RINA BCA' })
})
test('BRI satu kalimat dan GoPay; QRIS BRI tidak dobel, promo dan ringkasan dilewati', () => {
  const k = (x: string, ket: string) => E(BRI, 'Notification BRI', `Dana Rp 75.000,00 ${x} rekening ***1234 pada 05/11/26 11:21:31. Ket.: ${ket}`)
  expect(usul(k('masuk ke', 'BFST1'))).toMatchObject({ jenis: 'masuk', nominal: 75_000, tanggal: '2026-11-05', jam: '11:21' })
  expect(usul(k('keluar dari', 'QRISRNS1'))).toBe('lewati')
  const GP = 'no-reply@customers.go-pay.co.id'
  expect(usul(E(GP, 'Riwayat transaksi tagihan GoPay', '<p>Struk Pembayaran PLN Token</p><p>27 Sep 2026, 07:33</p><td id="total_amount_bottom"><strong>Rp102.500</strong></td>', true))).toMatchObject({ nominal: 102_500, tanggal: '2026-09-27', uraian: 'PLN Token' })
  expect(usul(E(GP, 'Ini total pengeluaranmu di September', 'Pengeluaran -Rp100.000'))).toBe('lewati')
  expect(usul(E('info@seabank.co.id', 'Promo transfer gratis', 'Rp 0'))).toBe('lewati')
})
test('format yang belum dikenal ditandai tidak terbaca, bukan hilang; pengirim palsu ditolak', () => {
  expect(bacaEmail(E('SeaBank <alerts@mail.seabank.co.id>', 'Notifikasi Transaksi', 'Anda mengirim Rp 50.000 ke Andi'))).toEqual({ status: 'gagal', sumber: 'SeaBank', tanggal: '2026-12-27' })
  expect(sumberDari('"bca@bca.co.id" <a@jahat.com>')).toBeNull()
  expect(sumberDari('a@bca.co.id.jahat.com')).toBeNull()
  expect(sumberDari('x@palsudana.id')).toBeNull()
})
test('nominal, tanggal, dan nama', () => {
  expect(['IDR 20,000.00', 'Rp1.250.000,50', '25.000', 'USD 23,97', 'Rp0', 'abc'].map(bacaNominal)).toEqual([20_000, 1_250_001, 25_000, null, null, null])
  expect(bacaWaktu('31 Feb 2026')).toBeNull()
  expect(rapikanPihak('SITI AMINAH Bank Mandiri - 1310000000001')).toBe('SITI AMINAH Bank Mandiri')
  expect(rapikanPihak('CONTOH PT / AYOMAKAN')).toBe('AYOMAKAN')
})

const K = { id: 'id', rahasia: 'r' }
const jawab = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
test('token tersandi dan state hanya sah untuk pemintanya', async () => {
  const s = await sandikan('token-rahasia', 'r')
  expect(s).not.toContain('token-rahasia')
  expect(await bukaSandi(s, 'r')).toBe('token-rahasia')
  await expect(bukaSandi(s, 'lain')).rejects.toMatchObject({ putus: true })
  const st = await buatState('u1', 'r', 1000)
  expect([await stateSah(st, 'u1', 'r', 2000), await stateSah(st, 'u2', 'r', 2000), await stateSah(st, 'u1', 'r', 700_000), await stateSah(st, 'u1', 'x', 2000), await stateSah('acak', 'u1', 'r', 2000)]).toEqual([true, false, false, false, false])
})
test('izin yang tidak dicentang ditolak; izin yang dicabut minta dihubungkan ulang', async () => {
  await expect(tukarKode(K, 'k', 'x', async () => jawab({ access_token: 'a', refresh_token: 'b', scope: 'openid' }))).rejects.toThrow(/belum dicentang/)
  expect(await tukarKode(K, 'k', 'x', async () => jawab({ access_token: 'a', refresh_token: 'b', scope: IZIN }))).toEqual({ akses: 'a', segar: 'b' })
  await expect(tokenAkses(K, 's', async () => jawab({ error: 'invalid_grant' }, 400))).rejects.toMatchObject({ putus: true })
})
test('daftar email mengikuti halaman dan hanya mencari pengirim terdaftar; isi diambil dari bagian HTML', async () => {
  expect(pencarian(5000)).toMatch(/^from:\(bca@bca\.co\.id OR .*seabank\.co\.id.*\) after:5$/)
  const url: string[] = []
  expect(await daftarEmail('a', 0, async (u) => { url.push(String(u)); return jawab(url.length === 1 ? { messages: [{ id: '1' }], nextPageToken: 'n' } : { messages: [{ id: '2' }] }) })).toEqual(['1', '2'])
  expect(url[1]).toContain('pageToken=n')
  const data = btoa('<p>Status</p><p>Berhasil</p><p>Total Bayar</p><p>IDR 5,000.00</p>')
  const pesan = (auth: string) => async () => jawab({ internalDate: '1798000000000', payload: { mimeType: 'multipart/alternative', headers: [{ name: 'From', value: 'bca@bca.co.id' }, { name: 'Subject', value: 'Internet Transaction Journal' }, { name: 'Authentication-Results', value: auth }], parts: [{ mimeType: 'text/plain', body: { data: btoa('x') } }, { mimeType: 'text/html', body: { data } }] } })
  expect((await bacaPesan('a', '9', pesan('dmarc=pass'))).hasil).toMatchObject({ status: 'ok', usulan: { nominal: 5000, uraian: 'Transaksi myBCA' } })
  expect((await bacaPesan('a', '9', pesan('dmarc=fail'))).hasil).toEqual({ status: 'lewati' })
})
