import type { KeyboardEvent } from 'react'

/** Panah kiri/kanan memindahkan fokus antar tab di dalam wadahnya (dipasang di onKeyDown). */
export function panahTab(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  const xs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const i = xs.indexOf(e.target as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  xs[(i + (e.key === 'ArrowRight' ? 1 : -1) + xs.length) % xs.length].focus()
}
