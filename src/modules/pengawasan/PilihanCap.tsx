/** Centang "Cap foto kamera"; pilihannya diingat di perangkat ini. */
export function PilihanCap({ nilai, onUbah }: { nilai: boolean; onUbah: (v: boolean) => void }) {
  return (
    <div>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={nilai} onChange={(e) => onUbah(e.target.checked)} /> Cap foto kamera
      </label>
      <p className="form-ket">Cap berisi nama sekolah, waktu, lokasi, dan nama pengawas. Foto dari galeri HP tidak dicap.</p>
    </div>
  )
}
