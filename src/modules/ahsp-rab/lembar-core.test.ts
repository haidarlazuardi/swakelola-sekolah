import { adaSelisih, daftarBangunan, duplikatBangunan, isiBangunan, samakanBangunan, tambahBangunan, tanpaAnalisa, ubahBangunan, bacaPapanKlip, bolehSub, hapusBanyakBaris, hapusBaris, isiBlok, itemDalam, jadikan, namaBaris, keIsiDb, keLembar, larangan, nomorBaru, nomorJadi, normalkan, pindahBaris, selisihDb, susunTampilan, tambahBaris, tempel, terapkanSelisih, ujungJudul, ubahItem, ubahKategori, ubahNama, type IsiRabDb, type Lembar } from './lembar-core'

const m = (id: string, urutan: number, nama: string, judul_draf: string[] = []) => ({ id, urutan, nama, kategori: 'rehabilitasi' as const, jumlah: 1, satuan: 'Ruang', judul_draf })
const it = (id: string, menu_id: string, urutan: number, uraian: string, kelompok = '') => ({ id, menu_id, urutan, uraian, kelompok, satuan: 'm2', volume: '1.0000', ahsp_id: 'a1', harga_manual: null })
const DB: IsiRabDb = {
  menu: [m('m1', 1, 'Kelas 1'), m('m2', 2, 'Toilet')],
  item: [it('i1', 'm1', 1, 'Pasang bata'), it('i2', 'm1', 2, 'Plester dinding'), it('i3', 'm1', 5, 'Kabel', 'Pekerjaan listrik › Instalasi'), it('i4', 'm2', 1, 'Pasang kloset')],
}
/** Bentuk ringkas: bangunan [..], judul #/##, item apa adanya. */
const teks = (l: Lembar) => l.map((b) => (b.jenis === 'ruang' ? `[${b.nama}]` : b.jenis === 'judul' ? `${'#'.repeat(b.tingkat)} ${b.nama}` : b.uraian))
const L = keLembar(DB)
const id = (l: Lembar, t: string) => l[teks(l).indexOf(t)].id

test('RAB dari database menjadi lembar berjenjang dan kembali tanpa perubahan', () => {
  expect(teks(L)).toEqual(['[Kelas 1]', '# Pekerjaan dinding', 'Pasang bata', 'Plester dinding', '# Pekerjaan listrik', '## Instalasi', 'Kabel', '[Toilet]', '# Pekerjaan sanitasi', 'Pasang kloset'])
  expect(adaSelisih(selisihDb(DB, keIsiDb(L, DB)))).toBe(false)
})

test('mengubah satu volume hanya mengirim volume baris itu', () => {
  const u = ubahItem(L, 'i2', { volume: '12.5' })!
  expect(selisihDb(DB, keIsiDb(u.lembar, DB))).toEqual({ menu: [], item: [{ id: 'i2', volume: '12.5' }], hapus_item: [], hapus_menu: [] })
  expect(ubahItem(L, 'i2', { volume: '1' })).toBeNull()
})

test('mengubah uraian tidak memindahkan item ke judul tebakan lain', () => {
  const u = ubahNama(L, 'i1', 'Pasang keramik')!
  expect(teks(u.lembar).slice(0, 4)).toEqual(['[Kelas 1]', '# Pekerjaan dinding', 'Pasang keramik', 'Plester dinding'])
  expect(selisihDb(DB, keIsiDb(u.lembar, DB)).item).toEqual([{ id: 'i1', kelompok: 'Pekerjaan dinding', uraian: 'Pasang keramik' }])
})

test('mengganti nama judul mengganti kelompok semua isinya', () => {
  const u = ubahNama(L, id(L, '# Pekerjaan listrik'), 'Pekerjaan elektrikal')!
  expect(u.fokus).toBe('m1:Pekerjaan elektrikal')
  expect(selisihDb(DB, keIsiDb(u.lembar, DB)).item).toEqual([{ id: 'i3', kelompok: 'Pekerjaan elektrikal › Instalasi' }])
})

test('bangunan baru kosong: item pertama masuk judul tebakan, lalu tetap di judul itu', () => {
  let l = tambahBangunan([], ' Ruang Kelas 1 ', 'management')!.lembar
  expect(l[0]).toMatchObject({ jenis: 'ruang', nama: 'Ruang Kelas 1', kategori: 'management', satuan: 'Ls' })
  l = tambahBaris(l, null, 'Pasang plafon gypsum')!.lembar
  const u = tambahBaris(l, null, 'Papan nama')!
  expect(teks(u.lembar)).toEqual(['[Ruang Kelas 1]', '# Pekerjaan plafon', 'Pasang plafon gypsum', 'Papan nama'])
  expect(u.lembar.find((b) => b.id === u.fokus)).toMatchObject({ uraian: 'Papan nama', volume: '0', ahsp_id: null, harga_manual: 0 })
})

test('jadikan judul di tengah: item di bawahnya ikut; judul kosong tetap tersimpan di tempatnya', () => {
  const l = tambahBaris(L, 'i1', 'Pekerjaan plester')!
  const u = jadikan(l.lembar, l.fokus!, 'judul')!
  expect(teks(u.lembar).slice(1, 5)).toEqual(['# Pekerjaan dinding', 'Pasang bata', '# Pekerjaan plester', 'Plester dinding'])
  const a = tambahBaris(L, 'i2', 'Pekerjaan atap')!
  const k = jadikan(a.lembar, a.fokus!, 'judul')!
  expect(teks(k.lembar).slice(3, 6)).toEqual(['Plester dinding', '# Pekerjaan atap', '# Pekerjaan listrik'])
  const db = keIsiDb(k.lembar, DB)
  expect(db.menu[0].judul_draf).toEqual(['Pekerjaan dinding', 'Pekerjaan atap', 'Pekerjaan listrik', 'Pekerjaan listrik › Instalasi'])
  expect(teks(keLembar(db))).toEqual(teks(k.lembar))
  // judul kosong diisi: urutan paksa tidak perlu lagi
  expect(keIsiDb(tambahBaris(k.lembar, k.fokus, 'Genteng')!.lembar, db).menu[0].judul_draf).toEqual([])
})

test('larangan: sub judul perlu judul; bangunan tidak bisa diubah jenisnya', () => {
  expect(larangan(L, id(L, '# Pekerjaan dinding'), 'sub')).toBe('Sub judul perlu judul di atasnya')
  expect(larangan(L, 'i1', 'sub')).toBeNull()
  expect(jadikan(L, 'm1', 'judul')).toBeNull()
})

test('pindah item: dalam judul dan melewati judul; tidak pernah keluar dari bangunannya', () => {
  expect(teks(pindahBaris(L, 'i2', -1)!.lembar).slice(2, 4)).toEqual(['Plester dinding', 'Pasang bata'])
  expect(teks(pindahBaris(L, 'i2', 1)!.lembar).slice(1, 5)).toEqual(['# Pekerjaan dinding', 'Pasang bata', '# Pekerjaan listrik', 'Plester dinding'])
  for (const [i, arah] of [['i4', -1], ['i3', 1], ['i4', 1]] as const) expect(pindahBaris(L, i, arah)).toBeNull()
})

test('item pertama di judul pertama ruang pertama tidak bisa naik lagi', () => {
  expect(pindahBaris(L, 'i1', -1)).toBeNull()
})

test('pindah judul dan ruang membawa isinya', () => {
  const j = pindahBaris(L, id(L, '# Pekerjaan listrik'), -1)!
  expect(teks(j.lembar).slice(0, 6)).toEqual(['[Kelas 1]', '# Pekerjaan listrik', '## Instalasi', 'Kabel', '# Pekerjaan dinding', 'Pasang bata'])
  expect(teks(normalkan(j.lembar))).toEqual(teks(j.lembar))
  expect(pindahBaris(L, id(L, '# Pekerjaan dinding'), -1)).toBeNull()
  const r = pindahBaris(L, 'm1', 1)!
  expect(teks(r.lembar)[0]).toBe('[Toilet]')
  expect(selisihDb(DB, keIsiDb(r.lembar, DB)).menu).toEqual([{ id: 'm1', urutan: 3 }])
})

test('hapus judul/ruang beserta isinya; jumlah isi diketahui untuk konfirmasi', () => {
  expect([isiBlok(L, 'm1'), isiBlok(L, id(L, '# Pekerjaan dinding')), isiBlok(L, 'i1')]).toEqual([3, 2, 0])
  const u = hapusBaris(L, 'm1')!
  expect(selisihDb(DB, keIsiDb(u.lembar, DB))).toEqual({ menu: [], item: [], hapus_item: ['i1', 'i2', 'i3'], hapus_menu: ['m1'] })
})

test('hapus banyak: judul beserta isinya tidak dihitung dobel, bangunan dan baris lain tetap', () => {
  const judul = id(L, '# Pekerjaan dinding')
  expect(itemDalam(L, [judul, 'i1', 'i3'])).toEqual(['i1', 'i2', 'i3'])
  expect(selisihDb(DB, keIsiDb(hapusBanyakBaris(L, [judul, 'i1'])!.lembar, DB)).hapus_item).toEqual(['i1', 'i2'])
  const semua = hapusBanyakBaris(L, ['m2', 'i1', 'i3', 'tidak-ada'])!
  expect(selisihDb(DB, keIsiDb(semua.lembar, DB))).toMatchObject({ hapus_item: ['i1', 'i3'], hapus_menu: [] })
  expect(hapusBanyakBaris(L, ['m1'])).toBeNull()
})

test('urungkan hapus = menyimpan kembali baris dengan id yang sama', () => {
  const db = keIsiDb(hapusBaris(L, 'i1')!.lembar, DB)
  expect(selisihDb(db, keIsiDb(L, db)).item).toContainEqual(expect.objectContaining({ baru: true, id: 'i1', uraian: 'Pasang bata', urutan: 1 }))
})

test('urungkan hanya membalik perubahannya sendiri; tambahan orang lain tetap ada', () => {
  const sesudah = keIsiDb(hapusBaris(L, 'm1')!.lembar, DB)
  const orangLain = { ...sesudah, item: [...sesudah.item, it('i9', 'm2', 2, 'Pasang kran')] }
  const balik = terapkanSelisih(orangLain, selisihDb(sesudah, DB))
  expect(balik.item.map((i) => i.id).sort()).toEqual(['i1', 'i2', 'i3', 'i4', 'i9'])
  expect(teks(keLembar({ ...balik, item: balik.item.filter((i) => i.id !== 'i9') }))).toEqual(teks(L))
})

test('nomor dan jumlah harga tiap tingkat', () => {
  const t = susunTampilan(L, new Map([['i1', 100n], ['i2', 20n], ['i3', 3n], ['i4', 5n]]))
  expect(t.map((x) => `${x.nomor}=${x.jumlah}`)).toEqual(['A=123', 'I=120', '1=100', '2=20', 'II=3', 'a=3', '1=3', 'B=5', 'I=5', '1=5'])
  expect(t.at(-1)!.ruang).toBe('m2')
})

test('tempel di baris sisipan masuk tepat di bawah baris itu', () => {
  expect(teks(tempel(L, null, [['Baru 1'], ['Baru 2']], 'i1')!.lembar).slice(2, 6)).toEqual(['Pasang bata', 'Baru 1', 'Baru 2', 'Plester dinding'])
})

test('tempel dari Excel di baris kosong: nomor dikenali, baris tanpa satuan dan volume jadi judul, harga diabaikan', () => {
  const sel = bacaPapanKlip('I\tPekerjaan plafon\t\t\t\r\nA\tRuang tengah\r\n1\tPasang plafon\tm2\t48,5\t72.500\r\n2\t"Lisplang ""GRC"""\t36\tm1\r\n')
  const u = tempel(L, null, sel)!
  expect(teks(u.lembar).slice(-4)).toEqual(['# Pekerjaan plafon', '## Ruang tengah', 'Pasang plafon', 'Lisplang "GRC"'])
  expect(u.lembar.slice(-2)).toMatchObject([{ satuan: 'm2', volume: '48.5', harga_manual: 0 }, { satuan: 'm1', volume: '36' }])
  expect(u).toMatchObject({ baris: 4, dilewati: 0 })
})

test('tempel satu kolom nama = semua item; menempel di item yang ada mengganti uraian, volumenya tetap', () => {
  expect(teks(tempel(L, null, bacaPapanKlip('Saklar\nStop kontak'))!.lembar).slice(-2)).toEqual(['Saklar', 'Stop kontak'])
  const v = tempel(L, 'i2', [['Bata ringan', 'm2', '5'], ['Plester halus', '', '6,5'], ['Lebih', '', '']])!
  const item = (i: string) => v.lembar.find((b) => b.id === i)
  expect(item('i2')).toMatchObject({ uraian: 'Bata ringan', volume: '1' })
  expect(item('i3')).toMatchObject({ uraian: 'Plester halus', volume: '1' })
  expect(v).toMatchObject({ dilewati: 1, volumeLama: true })
})

test('tempel ke RAB kosong selalu punya ruang', () => {
  expect(teks(tempel([], null, [['Pasang bata', 'm2', '3']])!.lembar)).toEqual(['[Pekerjaan]', '# Pekerjaan dinding', 'Pasang bata'])
})

describe('menambah di akhir isi judul', () => {
  // [Kelas 1] # dinding (bata, plester) # listrik ## Instalasi (Kabel) [Toilet] # … (kloset)
  test('tiap judul berisi item atau kosong punya ujung; judul yang hanya berisi sub judul dan bagian terakhir tidak', () => {
    expect([...ujungJudul(L)].map(([akhir, k]) => [akhir, k.nama])).toEqual([['i2', 'Pekerjaan dinding'], ['i3', 'Instalasi']])
    const kosong = tambahBaris(L, 'i2', 'Pekerjaan atap', 'judul')!
    expect(ujungJudul(kosong.lembar).get(kosong.fokus!)).toMatchObject({ nama: 'Pekerjaan atap' })
    expect(ujungJudul([]).size).toBe(0)
  })

  test('item masuk ke judul itu; sub judul menjadi bagiannya', () => {
    expect(teks(tambahBaris(L, 'i2', 'Acian')!.lembar).slice(1, 5)).toEqual(['# Pekerjaan dinding', 'Pasang bata', 'Plester dinding', 'Acian'])
    const u = tambahBaris(L, 'i2', 'Finishing', 'sub')!
    expect(teks(u.lembar).slice(3, 6)).toEqual(['Plester dinding', '## Finishing', '# Pekerjaan listrik'])
    expect(u.lembar.find((b) => b.id === u.fokus)).toMatchObject({ nama: 'Finishing' })
  })

  test('judul baru tidak merebut sub judul yang sudah ada', () => {
    const l = tambahBaris(L, id(L, '# Pekerjaan listrik'), 'Panel')!.lembar
    const panel = id(l, 'Panel')
    expect(teks(tambahBaris(l, panel, 'Pekerjaan atap', 'judul')!.lembar).slice(4, 9)).toEqual(['# Pekerjaan listrik', 'Panel', '## Instalasi', 'Kabel', '# Pekerjaan atap'])
  })

  test('di antara dua item, judul baru mengambil item di bawahnya', () => {
    expect(teks(tambahBaris(L, 'i1', 'Plesteran', 'judul')!.lembar).slice(1, 5)).toEqual(['# Pekerjaan dinding', 'Pasang bata', '# Plesteran', 'Plester dinding'])
  })

  test('sub judul hanya bila ada judul di bangunannya', () => {
    expect(bolehSub(L, 'i2')).toBe(true)
    expect(bolehSub(L, 'm2')).toBe(false)
    expect(bolehSub(tambahBangunan(L, 'Kelas 3', 'rehabilitasi')!.lembar, null)).toBe(false)
  })

  test('tempelan berisi item lalu judul: item masuk judul itu, judulnya tidak merebut isi lain', () => {
    const l = tambahBaris(L, id(L, '# Pekerjaan listrik'), 'Panel')!.lembar
    const u = tempel(l, null, [['Saklar', 'bh', '2'], ['Pekerjaan atap', '', ''], ['Genteng', 'm2', '10']], id(l, 'Panel'))!
    expect(teks(u.lembar).slice(4, 11)).toEqual(['# Pekerjaan listrik', 'Panel', 'Saklar', '## Instalasi', 'Kabel', '# Pekerjaan atap', 'Genteng'])
  })
})

test('ganti kategori ruang: satuan bawaan ikut, jumlah dan satuan yang ditentukan sendiri tetap', () => {
  expect(ubahKategori(L, 'm1', 'persiapan')!.lembar[0]).toMatchObject({ kategori: 'persiapan', jumlah: 1, satuan: 'Ls' })
  const impor = keLembar({ menu: [{ ...m('m1', 1, 'Kelas'), jumlah: 3, satuan: 'Lokal' }], item: [] })
  expect(ubahKategori(impor, 'm1', 'bangun_baru')!.lembar[0]).toMatchObject({ kategori: 'bangun_baru', jumlah: 3, satuan: 'Lokal' })
  expect(ubahKategori(L, 'm1', 'rehabilitasi')).toBeNull()
})

describe('bangunan (tab)', () => {
  test('isi satu bangunan saja, dengan baris bangunannya di depan', () => {
    expect(teks(isiBangunan(L, 'm2'))).toEqual(['[Toilet]', '# Pekerjaan sanitasi', 'Pasang kloset'])
    expect(daftarBangunan(L).map((b) => b.nama)).toEqual(['Kelas 1', 'Toilet'])
    expect(isiBangunan(L, 'tidak-ada')).toEqual([])
  })

  test('duplikat: salinan tepat di kanan aslinya, semua id baru, aslinya tidak berubah', () => {
    const u = duplikatBangunan(L, 'm1')!
    const xs = daftarBangunan(u.lembar)
    expect(xs.map((b) => b.id).indexOf(u.fokus!)).toBe(1)
    expect(xs[1].nama).toBe('Kelas 2')
    expect(teks(isiBangunan(u.lembar, u.fokus!)).slice(1)).toEqual(teks(isiBangunan(L, 'm1')).slice(1))
    const s = selisihDb(DB, keIsiDb(u.lembar, DB))
    expect(s.item.filter((i) => 'baru' in i && i.baru)).toHaveLength(3)
    expect(s.hapus_item).toEqual([])
  })

  test('samakan: isi tujuan diganti salinan sumber, nama dan kategorinya tetap', () => {
    const u = samakanBangunan(L, 'm2', 'm1')!
    expect(teks(isiBangunan(u.lembar, 'm2'))).toEqual(['[Toilet]', ...teks(isiBangunan(L, 'm1')).slice(1)])
    expect(teks(isiBangunan(u.lembar, 'm1'))).toEqual(teks(isiBangunan(L, 'm1')))
    expect(selisihDb(DB, keIsiDb(u.lembar, DB)).hapus_item).toEqual(['i4'])
    expect(samakanBangunan(L, 'm1', 'm1')).toBeNull()
  })

  test('ganti nama dan kategori sekaligus; tanpa perubahan = tidak ada yang disimpan', () => {
    expect(ubahBangunan(L, 'm1', 'Sanitasi', 'sanitasi')!.lembar[0]).toMatchObject({ nama: 'Sanitasi', kategori: 'sanitasi', satuan: 'Ls' })
    expect(ubahBangunan(L, 'm1', 'Kelas 1', 'rehabilitasi')).toBeNull()
  })

  test('hanya lumpsum berharga yang boleh tanpa analisa', () => {
    const x = (satuan: string, harga_manual: number | null, ahsp_id: string | null = null) => tanpaAnalisa({ ahsp_id, satuan, harga_manual }, 'rehabilitasi')
    expect([x('Ls', 5), x('paket', 5), x('Lump Sum', 5), x('m2', null, 'a')]).toEqual([false, false, false, false])
    expect([x('Ls', 0), x('m2', 5), x('bh', null)]).toEqual([true, true, true])
  })

  test('mebeler boleh berharga ketik per buah, dan biaya persen tidak butuh analisa', () => {
    expect([tanpaAnalisa({ ahsp_id: null, satuan: 'bh', harga_manual: 5 }, 'perabot'), tanpaAnalisa({ ahsp_id: null, satuan: 'bh', harga_manual: 0 }, 'perabot')]).toEqual([false, true])
    expect(tanpaAnalisa({ ahsp_id: null, satuan: 'Ls', harga_manual: 0, persen_fisik: '2.07' }, 'management')).toBe(false)
  })

  test('bangunan Management baru berisi tiga biaya persen; kategori lain kosong', () => {
    const persen = { perencanaan: 2.07, pengawasan: 2.43, pengelolaan: 2.59 }
    const u = tambahBangunan(L, 'Management', 'management', persen)!
    expect(isiBangunan(u.lembar, u.fokus!).slice(1).map((b) => (b.jenis === 'item' ? [b.uraian, b.satuan, b.volume, b.persen_fisik] : namaBaris(b))))
      .toEqual(['Biaya manajemen', ['Perencanaan', 'Ls', '1', '2.07'], ['Pengawasan', 'Ls', '1', '2.43'], ['Pengelolaan', 'Ls', '1', '2.59']])
    const m = tambahBangunan(L, 'Mebeler', 'perabot', persen)!
    expect(isiBangunan(m.lembar, m.fokus!)).toHaveLength(1)
  })
})

test('nomor yang ditawarkan sebelum mengetik sama dengan nomor yang didapat', () => {
  const nomor = (l: Lembar, id: string | null) => susunTampilan(l, new Map()).find((x) => x.baris.id === id)?.nomor
  const kosong: Lembar = L.filter((b) => b.jenis === 'ruang').slice(0, 1)
  expect(nomorBaru(kosong, null)).toEqual({ judul: 'I', sub: '', item: '1' })
  for (const b of L) for (const ke of ['judul', 'sub', 'item'] as const) {
    const n = nomorBaru(L, b.id)[ke]
    if (!n) { expect(ke).toBe('sub'); continue }
    const u = tambahBaris(L, b.id, 'Pekerjaan lain', ke)!
    expect(n).toBe(nomor(u.lembar, u.fokus))
  }
  const item = L.find((b) => b.jenis === 'item')!
  const j = jadikan(L, item.id, 'judul')!
  expect(nomorJadi(L, item.id, 'judul')).toBe(nomor(j.lembar, j.fokus))
})
