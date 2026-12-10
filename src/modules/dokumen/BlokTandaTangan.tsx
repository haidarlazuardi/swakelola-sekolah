import type { PejabatProyek, PeranPejabat } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'

interface Props {
  kolom: { judul: string; peran: PeranPejabat }[]
  pejabat: PejabatProyek[]
  lokasi?: string
  tanggal?: string
}

export function BlokTandaTangan({ kolom, pejabat, lokasi, tanggal }: Props) {
  return (
    <div className="ttd">
      {(lokasi || tanggal) && (
        <p className="ttd-tempat">{[lokasi, tanggal ? formatTanggal(tanggal) : ''].filter(Boolean).join(', ')}</p>
      )}
      <div className="ttd-kolom" style={{ gridTemplateColumns: `repeat(${kolom.length}, 1fr)` }}>
        {kolom.map((k) => {
          const p = pejabat.find((x) => x.peran === k.peran)
          return (
            <div key={k.peran}>
              <p>{k.judul},</p>
              <div className="ttd-ruang" data-sig-spacer />
              {p ? (
                <>
                  <p className="ttd-nama">{p.nama}</p>
                  {p.nip && <p>NIP. {p.nip}</p>}
                </>
              ) : (
                <p>(..............................)</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
