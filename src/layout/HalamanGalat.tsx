// Tampil bila sebuah halaman berhenti karena galat tak terduga, menggantikan layar galat bawaan router.
export function HalamanGalat() {
  return (
    <main className="p-4">
      <div className="card max-w-md mx-auto space-y-3" role="alert">
        <h1 className="text-lg font-semibold">Halaman ini gagal ditampilkan</h1>
        <p className="text-sm">Data yang sudah tersimpan aman. Muat ulang halaman; bila masih gagal, kembali ke daftar proyek.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Muat ulang</button>
          <a href="/proyek" className="btn">Daftar proyek</a>
        </div>
      </div>
    </main>
  )
}
