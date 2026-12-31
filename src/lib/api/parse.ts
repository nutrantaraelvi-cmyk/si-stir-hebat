import { ApiError } from './errors.ts'

function tidakValid(label: string): ApiError {
  return new ApiError('invalid_response', `${label} tidak valid.`)
}

export function bacaRecord(value: unknown, label: string): Readonly<Record<string, unknown>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw tidakValid(label)
  return value as Record<string, unknown>
}

export function bacaArray(value: unknown, label: string, max = Number.MAX_SAFE_INTEGER): readonly unknown[] {
  if (!Array.isArray(value) || value.length > max) throw tidakValid(label)
  return value
}

export function bacaString(value: unknown, label: string): string {
  if (typeof value !== 'string') throw tidakValid(label)
  return value
}

/** Bilangan bulat aman >= 0, misal jumlah pada ringkasan. */
export function bacaJumlah(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw tidakValid(label)
  return value
}

export function bacaPilihan<T extends string>(value: unknown, pilihan: readonly T[], label: string): T {
  if (typeof value !== 'string' || !(pilihan as readonly string[]).includes(value)) throw tidakValid(label)
  return value as T
}
