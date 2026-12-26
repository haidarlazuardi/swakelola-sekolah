import { aksiCepat, geserDock, indeksAktif, jejakNav, menuDock, pindahProyek, proyekDariPath, tabAktif, tabDockAktif, urutkanDock, judulTab } from './nav-core'

test('id proyek diambil dari rute proyek (bukan /proyek/baru)', () => {
  expect(proyekDariPath('/proyek/abc/harian')).toBe('abc')
  expect(proyekDariPath('/proyek/abc')).toBe('abc')
  expect(proyekDariPath('/proyek/baru')).toBeNull()
  expect(proyekDariPath('/pustaka')).toBeNull()
})

test('tab dock yang aktif mengikuti halaman', () => {
  const t = (s: string) => tabAktif(`/proyek/p1${s}`)
  expect([t(''), t('/info')]).toEqual(['dashboard', 'dashboard'])
  expect([t('/rab'), t('/rab/backup'), t('/cetak/rks')]).toEqual(['rab', 'backup', 'rab'])
  expect([t('/kerusakan'), t('/cetak/kerusakan')]).toEqual(['kerusakan', 'kerusakan'])
  expect([t('/analisa'), t('/analisa/pus1')]).toEqual(['analisa', 'analisa'])
  expect([t('/jadwal'), t('/cetak/kurva-s')]).toEqual(['kurva', 'kurva'])
  expect([t('/harian'), t('/harian/minggu/3'), t('/galeri'), t('/galeri/peta'), t('/cetak/harian/2026-09-01')]).toEqual(['harian', 'mingguan', 'galeri', 'galeri', 'harian'])
  expect([t('/harian?mode=mingguan'), t('/harian?mode=harian'), t('/harian?isi=hari-ini')]).toEqual(['mingguan', 'harian', 'harian'])
  expect([t('/mc0'), t('/cco'), t('/backup'), t('/cetak/cco/c1'), t('/cetak/mc0')]).toEqual(['kontrak', 'kontrak', 'kontrak', 'kontrak', 'kontrak'])
  expect([t('/keuangan'), t('/keuangan/cetak'), t('/kebutuhan'), t('/cetak/kebutuhan')]).toEqual(['keuangan', 'keuangan', 'keuangan', 'keuangan'])
  expect([t('/pbj'), t('/pbj/x'), t('/logistik'), t('/cetak/logistik')]).toEqual(['pbj', 'pbj', 'logistik', 'logistik'])
  expect([t('/laporan'), t('/cetak/sekolah/bast/p2sp'), t('/cetak/mingguan/3')]).toEqual(['cetak', 'cetak', 'cetak'])
  expect(tabAktif('/pustaka')).toBeNull()
  expect(tabAktif('/proyek/p1/halaman-tak-ada')).toBeNull()
})

const label = (o: Parameters<typeof menuDock>[1]) => menuDock('p1', o).map((x) => x.label)
const tujuan = (o: Parameters<typeof menuDock>[1]) =>
  menuDock('p1', o).flatMap((x) => (x.sub ? x.sub.map((s) => s.ke) : [x.ke])).map((k) => k.slice('/proyek/p1'.length))

test('susunan gabungan (Team Leader/tanpa peran): tujuh tab dan semua halaman proyek terjangkau', () => {
  expect(label(undefined)).toEqual(['Dashboard', 'RAB', 'Backup volume', 'Laporan', 'Kontrak', 'Keuangan', 'Cetak'])
  expect(label({ teamLeader: true, jabatan: [] })).toEqual(['Dashboard', 'RAB', 'Backup volume', 'Laporan', 'Kontrak', 'Keuangan', 'Cetak'])
  const t = tujuan(undefined)
  for (const ke of ['', '/rab', '/analisa', '/jadwal', '/kerusakan', '/rab/backup', '/harian', '/galeri', '/mc0', '/backup', '/cco', '/keuangan', '/pbj', '/logistik', '/kebutuhan', '/keuangan/cetak', '/laporan'])
    expect(t).toContain(ke)
  expect(menuDock('p1').find((x) => x.label === 'Dashboard')?.ke).toBe('/proyek/p1')
})

test('susunan per peran: perencana, pengawas, admin melihat pekerjaannya sendiri', () => {
  expect(label({ teamLeader: false, jabatan: ['perencana'] })).toEqual(['Dashboard', 'RAB', 'Backup volume', 'Analisa', 'Kerusakan', 'Kurva S', 'Cetak'])
  const pr = menuDock('p1', { teamLeader: false, jabatan: ['perencana'] })
  expect(pr[1]).toEqual({ tab: 'rab', label: 'RAB', ke: '/proyek/p1/rab' })
  expect(pr[2]).toEqual({ tab: 'backup', label: 'Backup volume', pendek: 'Volume', ke: '/proyek/p1/rab/backup' })
  expect(menuDock('p1', { teamLeader: false, jabatan: ['perencana'] }).find((x) => x.label === 'Kerusakan')?.ke).toBe('/proyek/p1/kerusakan')
  expect(label({ teamLeader: false, jabatan: ['pengawas'] })).toEqual(['Dashboard', 'RAB', 'Harian', 'Mingguan', 'Galeri', 'Kontrak', 'Cetak'])
  const kontrak = menuDock('p1', { teamLeader: false, jabatan: ['pengawas'] }).find((x) => x.label === 'Kontrak')!
  expect(kontrak.sub?.map((s) => s.label)).toEqual(['MC 0%', 'Backup volume', 'CCO / adendum', 'Revisi jadwal'])
  expect(label({ teamLeader: false, jabatan: ['admin'] })).toEqual(['Dashboard', 'Keuangan', 'PBJ', 'Logistik', 'Cetak'])
  expect(tujuan({ teamLeader: false, jabatan: [] })).toEqual(['', '/laporan'])
})

test('dua jabatan: susunan gabungan berisi grup miliknya tanpa label ganda', () => {
  const l = label({ teamLeader: false, jabatan: ['perencana', 'pengawas'] })
  expect(l).toEqual(['Dashboard', 'RAB', 'Backup volume', 'Laporan', 'Kontrak', 'Cetak'])
  expect(new Set(l).size).toBe(l.length)
  expect(tujuan({ teamLeader: false, jabatan: ['perencana', 'admin'] })).toEqual(expect.arrayContaining(['/rab', '/keuangan', '/kebutuhan']))
})

test('intip: menu peran lain tampil dengan tanda lihat saja; menu sendiri tanpa tanda', () => {
  const m = menuDock('p1', { teamLeader: false, jabatan: ['pengawas'], intip: true })
  expect(m.map((x) => x.label)).toEqual(['Dashboard', 'RAB', 'Backup volume', 'Laporan', 'Kontrak', 'Keuangan', 'Cetak'])
  expect(m.find((x) => x.label === 'Laporan')!.sub?.every((s) => !s.lihatSaja)).toBe(true)
  expect(m.find((x) => x.label === 'Keuangan')!.sub?.every((s) => s.lihatSaja)).toBe(true)
  expect(m.find((x) => x.label === 'RAB')!.sub?.filter((s) => !s.lihatSaja).map((s) => s.label)).toEqual(['RAB'])
  expect(label({ teamLeader: false, jabatan: ['pengawas', 'admin'] })).toContain('RAB')
  expect(menuDock('p1', { teamLeader: true, jabatan: [], intip: true }).flatMap((x): { lihatSaja?: boolean }[] => x.sub ?? [x]).some((s) => s.lihatSaja)).toBe(false)
})

test('grup aktif bila salah satu isinya halaman sekarang', () => {
  const gab = menuDock('p1')
  const rab = gab.find((x) => x.label === 'RAB')!
  expect(tabDockAktif(rab, tabAktif('/proyek/p1/analisa'))).toBe(true)
  expect(tabDockAktif(rab, tabAktif('/proyek/p1/jadwal'))).toBe(true)
  const keu = gab.find((x) => x.label === 'Keuangan')!
  expect(tabDockAktif(keu, tabAktif('/proyek/p1/pbj/x'))).toBe(true)
  expect(tabDockAktif(keu, tabAktif('/proyek/p1/rab'))).toBe(false)
})

test('tombol + hanya untuk pengawas: ambil foto, isi harian hari ini, isi minggu ini', () => {
  expect(aksiCepat({ teamLeader: false, jabatan: ['pengawas'] }, 'p1', 3)).toEqual([
    { label: 'Ambil foto', ke: '/proyek/p1/galeri', kamera: true },
    { label: 'Isi harian hari ini', ke: '/proyek/p1/harian?isi=hari-ini' },
    { label: 'Isi minggu ini', ke: '/proyek/p1/harian/minggu/3' },
  ])
  expect(aksiCepat({ teamLeader: false, jabatan: ['pengawas'] }, 'p1', null)?.map((a) => a.label)).toEqual(['Ambil foto', 'Isi harian hari ini'])
  expect(aksiCepat({ teamLeader: false, jabatan: ['perencana', 'pengawas'] }, 'p1', 2)).toHaveLength(3)
  expect(aksiCepat({ teamLeader: false, jabatan: ['perencana'] }, 'p1', 2)).toBeNull()
  expect(aksiCepat({ teamLeader: false, jabatan: ['admin'] }, 'p1', 2)).toBeNull()
  expect(aksiCepat({ teamLeader: true, jabatan: [] }, 'p1', 2)).toBeNull()
})

test('ganti proyek: tetap di halaman sejenis; halaman dengan id rincian kembali ke halaman induknya', () => {
  expect(pindahProyek('/proyek/a/harian', 'b')).toBe('/proyek/b/harian')
  expect(pindahProyek('/proyek/a', 'b')).toBe('/proyek/b')
  expect(pindahProyek('/proyek/a/pbj/123', 'b')).toBe('/proyek/b/pbj')
  expect(pindahProyek('/proyek/a/keuangan/cetak/kuitansi/t1', 'b')).toBe('/proyek/b/keuangan')
  expect(pindahProyek('/proyek/a/cetak/sekolah/bast/p2sp', 'b')).toBe('/proyek/b/laporan')
  expect(pindahProyek('/proyek/a/cetak/harian/2026-09-01', 'b')).toBe('/proyek/b/harian')
  expect(pindahProyek('/proyek/a/cetak/rab', 'b')).toBe('/proyek/b/rab')
  expect(pindahProyek('/proyek/a/cetak/cco/c1', 'b')).toBe('/proyek/b/cco')
  expect(pindahProyek('/proyek/a/cetak/mc0', 'b')).toBe('/proyek/b/mc0')
  expect(pindahProyek('/proyek/a/dokumen', 'b')).toBe('/proyek/b/dokumen')
  expect(pindahProyek('/proyek/a/riwayat', 'b')).toBe('/proyek/b/riwayat')
  expect(pindahProyek('/proyek/a/analisa/pus1', 'b')).toBe('/proyek/b/analisa')
  expect(pindahProyek('/proyek/a/harian/minggu/3', 'b')).toBe('/proyek/b/harian')
  expect(pindahProyek('/proyek/a/rab/backup', 'b')).toBe('/proyek/b/rab/backup')
  expect(pindahProyek('/pustaka', 'b')).toBe('/proyek/b')
})

test('satu halaman hanya menyalakan satu tab dock: /jadwal di menu gabungan = RAB, di menu pengawas = Kontrak', () => {
  const gab = menuDock('p1', { teamLeader: false, jabatan: ['perencana', 'pengawas'] })
  expect(gab[indeksAktif(gab, tabAktif('/proyek/p1/jadwal'))].label).toBe('RAB')
  const pw = menuDock('p1', { teamLeader: false, jabatan: ['pengawas'] })
  expect(pw[indeksAktif(pw, tabAktif('/proyek/p1/jadwal'))].label).toBe('Kontrak')
  const pr = menuDock('p1', { teamLeader: false, jabatan: ['perencana'] })
  expect(pr[indeksAktif(pr, tabAktif('/proyek/p1/jadwal'))].label).toBe('Kurva S')
  expect(indeksAktif(pr, null)).toBe(-1)
})

test('breadcrumb: jejak dari semua proyek sampai halaman sekarang', () => {
  expect(jejakNav('/proyek/p1', 'SDN 1')).toEqual([{ label: 'Semua proyek', ke: '/proyek' }, { label: 'SDN 1' }])
  expect(jejakNav('/proyek/p1/rab', 'SDN 1')).toEqual([{ label: 'Semua proyek', ke: '/proyek' }, { label: 'SDN 1', ke: '/proyek/p1' }, { label: 'RAB' }])
  expect(jejakNav('/proyek/p1/rab/backup', 'SDN 1')).toEqual([
    { label: 'Semua proyek', ke: '/proyek' }, { label: 'SDN 1', ke: '/proyek/p1' }, { label: 'RAB', ke: '/proyek/p1/rab' }, { label: 'Backup volume rencana' },
  ])
  expect(jejakNav('/proyek/p1/harian/minggu/3', 'SDN 1').slice(2)).toEqual([{ label: 'Laporan mingguan', ke: '/proyek/p1/harian?mode=mingguan' }, { label: 'Minggu 3' }])
  expect(jejakNav('/proyek/p1/harian?mode=mingguan', 'SDN 1').slice(2)).toEqual([{ label: 'Laporan mingguan' }])
  expect(jejakNav('/proyek/p1/cetak/kurva-s', 'SDN 1').slice(2)).toEqual([{ label: 'Cetak', ke: '/proyek/p1/laporan' }, { label: 'Kurva S' }])
  expect(jejakNav('/proyek/p1/pbj/x9', 'SDN 1').slice(2)).toEqual([{ label: 'PBJ', ke: '/proyek/p1/pbj' }, { label: 'Rincian' }])
  expect(jejakNav('/pustaka', 'SDN 1')).toEqual([])
})

test('urutan pilihan: geser tab, tab baru tetap di belakang tetangganya, tab peran lain tetap diingat', () => {
  const m = menuDock('p1', { teamLeader: false, jabatan: ['perencana'] })
  const tab = (x: typeof m) => x.map((t) => t.tab)
  expect(urutkanDock(m, [])).toEqual(m)
  const u = geserDock(m, 'analisa', -1, ['pbj'])
  expect(u).toEqual(['dashboard', 'rab', 'analisa', 'backup', 'kerusakan', 'kurva', 'cetak', 'pbj'])
  expect(tab(urutkanDock(m, u))).toEqual(['dashboard', 'rab', 'analisa', 'backup', 'kerusakan', 'kurva', 'cetak'])
  expect(tab(urutkanDock(m, ['cetak', 'dashboard', 'rab', 'analisa', 'kerusakan', 'kurva']))).toEqual(['cetak', 'dashboard', 'rab', 'backup', 'analisa', 'kerusakan', 'kurva'])
  expect(geserDock(m, 'dashboard', -1, [])).toEqual(tab(m))
})

test('judul tab: halaman, sekolah, aplikasi', () => {
  expect(judulTab('/proyek/p1/rab', 'SDN 1')).toBe('RAB · SDN 1 · Revitalisasi Sekolah')
  expect(judulTab('/proyek/p1', 'SDN 1')).toBe('Dashboard · SDN 1 · Revitalisasi Sekolah')
  expect(judulTab('/proyek/p1/harian/minggu/6', 'SDN 1')).toBe('Minggu 6, Laporan mingguan · SDN 1 · Revitalisasi Sekolah')
  expect(judulTab('/', undefined)).toBe('Beranda · Revitalisasi Sekolah')
  expect(judulTab('/proyek', undefined)).toBe('Semua proyek · Revitalisasi Sekolah')
})
