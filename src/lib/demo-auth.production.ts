import type { Session } from '@supabase/supabase-js'
import type { DemoAccount, DemoProfile } from './demo-auth-core'

export const DEMO_ACCOUNTS: DemoAccount[] = []

export function isDemoModeEnabled() {
  return false
}

export function getDemoProfiles(): DemoProfile[] {
  return []
}

export function getDemoProfile(userId: string): DemoProfile | null {
  void userId
  return null
}

export function getDemoProfileByEmail(email: string): DemoProfile | null {
  void email
  return null
}

export async function signInDemo(email: string, password: string): Promise<Session | null> {
  void email
  void password
  return null
}

export function getDemoSession(): Session | null {
  return null
}

export function clearDemoSession(): void {
  return
}

export async function updateDemoProfile(userId: string, fullName: string): Promise<void> {
  void userId
  void fullName
  return
}

export async function updateDemoPassword(userId: string, newPassword: string): Promise<void> {
  void userId
  void newPassword
  return
}

export function getDemoAnnouncements() {
  return []
}
