export type RecoveryStatus = 'ready' | 'contacted' | 'recovered'
export type RiskLevel = 'High fit' | 'Medium fit' | 'Low fit'

export interface PaymentRecord {
  id: string
  customer: string
  company: string
  email: string
  amount: number
  currency: string
  failedAt: string
  reason: string
  reasonLabel: string
  attempts: number
  plan: string
  score: number
  recoveryRate: number
  fit: RiskLevel
  status: RecoveryStatus
}

export type WorkspaceView = 'overview' | 'accounts' | 'playbooks'

export interface RevenuePoint {
  label: string
  failed: number
  expected: number
}
