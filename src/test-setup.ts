import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { bersihkanArahan } from './layout/arahkan'

// Balon arahan dipasang langsung di <body>, jadi tidak ikut dibersihkan bersama komponennya
afterEach(() => bersihkanArahan())
