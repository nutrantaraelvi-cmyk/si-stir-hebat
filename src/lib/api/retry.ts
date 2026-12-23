import { ApiError, normalisasiError } from './errors.ts'

const JEDA_DASAR = [300, 900, 2700, 5000, 5000] as const
const JITTER = 0.2

export type OpsiRetry = {
  /** Jumlah pengulangan setelah percobaan pertama, 0-5. Bawaan 2. */
  readonly retries?: number
  readonly signal?: AbortSignal
  readonly sleep?: (ms: number) => Promise<void>
  readonly random?: () => number
}

const tidur = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

/**
 * Ulangi operasi hanya untuk galat yang `retryable` (jaringan, timeout, server, rate limit).
 * Pakai untuk baca, atau tulis yang idempoten (ID dari klien / expectedRevision). Jangan untuk mutasi lain.
 */
export async function denganRetry<T>(operasi: (attempt: number) => Promise<T>, opsi: OpsiRetry = {}): Promise<T> {
  const retries = opsi.retries ?? 2
  if (!Number.isSafeInteger(retries) || retries < 0 || retries > JEDA_DASAR.length) {
    throw new ApiError('invalid_input', 'Jumlah pengulangan tidak valid.')
  }
  const sleep = opsi.sleep ?? tidur
  const random = opsi.random ?? Math.random

  for (let attempt = 0; ; attempt += 1) {
    if (opsi.signal?.aborted) throw new ApiError('aborted')
    try {
      return await operasi(attempt)
    } catch (error) {
      const apiError = opsi.signal?.aborted ? new ApiError('aborted', undefined, { cause: error }) : normalisasiError(error)
      if (!apiError.retryable || attempt >= retries) throw apiError
      const jeda = JEDA_DASAR[attempt] * (1 + (random() * 2 - 1) * JITTER)
      await sleep(Math.round(jeda))
    }
  }
}
