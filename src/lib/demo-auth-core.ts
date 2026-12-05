import type { Session } from '@supabase/supabase-js'

export type DemoRole = 'administrator' | 'principal' | 'teacher' | 'student' | 'parent'

/** Akun benih demo. `password` hanya dipakai sebagai masukan hash, tidak pernah disimpan. */
export type DemoAccount = {
  id: string
  email: string
  password: string
  full_name: string
  role: DemoRole
}

/** Profil demo yang boleh dibaca UI: tanpa kata sandi maupun hash. */
export type DemoProfile = Omit<DemoAccount, 'password'>

type StoredDemoAccount = DemoProfile & { password_hash: string }

export type DemoStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export type DemoAnnouncement = {
  id: string
  title: string
  body: string
  status: 'published' | 'draft'
  created_at: string
}

const SESSION_KEY = 'si-stir-hebat-demo-session'
const PROFILE_KEY = 'si-stir-hebat-demo-profiles'
const HASH_SCHEME = 'pbkdf2-sha256'
const HASH_ITERATIONS = 100_000

function toBase64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashDemoPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, HASH_ITERATIONS)
  return `${HASH_SCHEME}$${HASH_ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`
}

export async function verifyDemoPassword(password: string, stored: string) {
  const [scheme, rounds, salt, hash] = stored.split('$')
  const iterations = Number(rounds)
  if (scheme !== HASH_SCHEME || !Number.isInteger(iterations) || iterations < 1 || !salt || !hash) return false
  try {
    const expected = fromBase64(hash)
    const actual = await derive(password, fromBase64(salt), iterations)
    if (actual.length !== expected.length) return false
    let diff = 0
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i]
    return diff === 0
  } catch {
    return false
  }
}

function toProfile({ id, email, full_name, role }: DemoProfile): DemoProfile {
  return { id, email, full_name, role }
}

export function createDemoAuth(enabled: boolean, storage: DemoStorage | undefined, accounts: DemoAccount[], announcements: DemoAnnouncement[]) {
  let memory: StoredDemoAccount[] | null = null

  // Bentuk mentah: akun tersimpan (ber-hash), akun lama yang masih berisi kata sandi polos, atau benih.
  function readRaw(): Array<Partial<DemoAccount & StoredDemoAccount> & DemoProfile> {
    if (!storage) return memory ?? accounts
    try {
      const raw = storage.getItem(PROFILE_KEY)
      if (!raw) return accounts
      const parsed = JSON.parse(raw) as Array<Partial<DemoAccount & StoredDemoAccount> & DemoProfile>
      return Array.isArray(parsed) && parsed.length ? parsed : accounts
    } catch {
      return accounts
    }
  }

  function writeAccounts(next: StoredDemoAccount[]) {
    const clean = next.map(({ password_hash, ...profile }) => ({ ...toProfile(profile), password_hash }))
    if (storage) storage.setItem(PROFILE_KEY, JSON.stringify(clean))
    else memory = clean
  }

  // Memastikan setiap akun hanya membawa hash; kata sandi polos (benih/data lama) di-hash lalu dibuang.
  async function loadAccounts(): Promise<StoredDemoAccount[]> {
    const raw = readRaw()
    let changed = !storage?.getItem(PROFILE_KEY) && !memory
    const next = await Promise.all(raw.map(async (item) => {
      if (typeof item.password_hash === 'string' && !('password' in item)) return item as StoredDemoAccount
      changed = true
      const password_hash = typeof item.password_hash === 'string' ? item.password_hash : await hashDemoPassword(item.password ?? '')
      return { ...toProfile(item), password_hash }
    }))
    if (changed) writeAccounts(next)
    return next
  }

  function getDemoProfiles(): DemoProfile[] {
    return enabled ? readRaw().map(toProfile) : []
  }

  function getDemoProfile(userId: string) {
    if (!enabled) return null
    return getDemoProfiles().find((account) => account.id === userId) ?? null
  }

  function getDemoProfileByEmail(email: string) {
    if (!enabled) return null
    const normalized = email.trim().toLowerCase()
    return getDemoProfiles().find((account) => account.email.toLowerCase() === normalized) ?? null
  }

  function buildSession(account: DemoProfile): Session {
    return {
      access_token: `demo-access-${account.id}`,
      refresh_token: `demo-refresh-${account.id}`,
      expires_in: 3600,
      expires_at: Math.floor((Date.now() + 60 * 60 * 1000) / 1000),
      token_type: 'bearer',
      user: {
        id: account.id,
        email: account.email,
        app_metadata: {},
        user_metadata: { full_name: account.full_name, role: account.role },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
        role: 'authenticated',
      },
    }
  }

  async function signInDemo(email: string, password: string): Promise<Session | null> {
    if (!enabled) return null
    const normalized = email.trim().toLowerCase()
    const account = (await loadAccounts()).find((item) => item.email.toLowerCase() === normalized)
    if (!account || !(await verifyDemoPassword(password, account.password_hash))) return null
    storage?.setItem(SESSION_KEY, JSON.stringify({ userId: account.id }))
    return buildSession(account)
  }

  function getDemoSession(): Session | null {
    if (!enabled || !storage) return null
    const saved = storage.getItem(SESSION_KEY)
    if (!saved) return null

    try {
      const parsed = JSON.parse(saved) as { userId?: string }
      const account = parsed.userId ? getDemoProfile(parsed.userId) : null
      return account ? buildSession(account) : null
    } catch {
      return null
    }
  }

  function clearDemoSession() {
    if (!enabled || !storage) return
    storage.removeItem(SESSION_KEY)
  }

  async function updateDemoProfile(userId: string, fullName: string) {
    if (!enabled) return
    const accounts = await loadAccounts()
    writeAccounts(accounts.map((account) => account.id === userId ? { ...account, full_name: fullName } : account))
  }

  async function updateDemoPassword(userId: string, newPassword: string) {
    if (!enabled) return
    const accounts = await loadAccounts()
    const password_hash = await hashDemoPassword(newPassword)
    writeAccounts(accounts.map((account) => account.id === userId ? { ...account, password_hash } : account))
  }

  function getDemoAnnouncements() {
    return enabled ? announcements : []
  }

  return {
    getDemoProfiles,
    getDemoProfile,
    getDemoProfileByEmail,
    signInDemo,
    getDemoSession,
    clearDemoSession,
    updateDemoProfile,
    updateDemoPassword,
    getDemoAnnouncements,
  }
}
