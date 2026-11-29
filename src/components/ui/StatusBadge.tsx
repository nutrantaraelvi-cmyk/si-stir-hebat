import type { ReactNode } from 'react'
import './StatusBadge.css'

export type StatusTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info'

export function StatusBadge({ tone = 'neutral', children }: { tone?: StatusTone; children: ReactNode }) {
  return <span className={tone === 'neutral' ? 'status-badge' : `status-badge status-badge--${tone}`}>{children}</span>
}
