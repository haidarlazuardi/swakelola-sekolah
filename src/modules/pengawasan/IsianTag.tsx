import type { RabItem, RabMenu, TahapFoto } from '../../lib/db-types'
import type { TagFoto } from './antrean-foto'
import { LABEL_TAHAP, URUTAN_TAHAP } from './foto-core'

/** Arah 1–6 hanya bermakna untuk foto dokumentasi tahap (0%, 50%, 100%). */
export const PAKAI_ARAH: Record<TahapFoto, boolean> = { nol: true, progres: false, lima_puluh: true, seratus: true }

export function IsianTag({ awalan, nilai, ubah, menu, item }: {
  awalan: string
  nilai: TagFoto
  ubah: (t: TagFoto) => void
  menu: RabMenu[]
  item: Pick<RabItem, 'id' | 'menu_id' | 'uraian'>[]
}) {
  const itemMenu = item.filter((i) => i.menu_id === nilai.menu_id)
  const id = (n: string) => `${awalan}-${n}`
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor={id('tahap')}>Tahap</label>
        <select id={id('tahap')} className="input" value={nilai.tahap}
          onChange={(e) => {
            const tahap = e.target.value as TahapFoto
            ubah({ ...nilai, tahap, arah: PAKAI_ARAH[tahap] ? nilai.arah : null })
          }}>
          {URUTAN_TAHAP.map((t) => <option key={t} value={t}>{LABEL_TAHAP[t]}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={id('menu')}>Menu</label>
        <select id={id('menu')} className="input" value={nilai.menu_id ?? ''}
          onChange={(e) => ubah({ ...nilai, menu_id: e.target.value || null, rab_item_id: null })}>
          <option value="">Umum (tanpa menu)</option>
          {menu.map((m) => <option key={m.id} value={m.id}>{m.nama}</option>)}
        </select>
      </div>
      {nilai.menu_id && itemMenu.length > 0 && (
        <div>
          <label className="label" htmlFor={id('item')}>Item pekerjaan</label>
          <select id={id('item')} className="input" value={nilai.rab_item_id ?? ''}
            onChange={(e) => ubah({ ...nilai, rab_item_id: e.target.value || null })}>
            <option value="">Tidak spesifik</option>
            {itemMenu.map((i) => <option key={i.id} value={i.id}>{i.uraian}</option>)}
          </select>
        </div>
      )}
      {PAKAI_ARAH[nilai.tahap] && (
        <div>
          <label className="label" htmlFor={id('arah')}>Arah</label>
          <select id={id('arah')} className="input" value={nilai.arah ?? ''}
            onChange={(e) => ubah({ ...nilai, arah: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Tidak ditentukan</option>
            {[1, 2, 3, 4, 5, 6].map((a) => <option key={a} value={a}>Arah {a}</option>)}
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <label className="label" htmlFor={id('ket')}>Keterangan</label>
        <input id={id('ket')} className="input" value={nilai.keterangan} onChange={(e) => ubah({ ...nilai, keterangan: e.target.value })} />
      </div>
    </div>
  )
}
