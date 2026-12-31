import { ApiError } from './errors.ts'

export const PAGE_SIZE = 25
export const MAX_PAGE = 10000
const MAX_PAGE_SIZE = 100

export type Page<T> = { readonly items: readonly T[]; readonly hasMore: boolean }

export function validasiHalaman(page: unknown): number {
  if (typeof page !== 'number' || !Number.isSafeInteger(page) || page < 0 || page > MAX_PAGE) {
    throw new ApiError('invalid_input', 'Halaman tidak valid.')
  }
  return page
}

/** Rentang inklusif untuk `.range()`, berisi satu baris sentinel di luar halaman. */
export function rentangHalaman(page: number, size = PAGE_SIZE): readonly [number, number] {
  const valid = validasiHalaman(page)
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new ApiError('invalid_input', 'Ukuran halaman tidak valid.')
  }
  const from = valid * size
  return [from, from + size]
}

/** Buang baris sentinel dan laporkan apakah masih ada halaman berikutnya. */
export function potongSentinel<T>(rows: readonly T[] | null | undefined, size = PAGE_SIZE): Page<T> {
  const list = rows ?? []
  return { items: list.slice(0, size), hasMore: list.length > size }
}
