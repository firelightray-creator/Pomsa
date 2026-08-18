import type { PaymentRecord, RecoveryStatus, RiskLevel } from './types'

const DAY = 86_400_000

const dateDaysAgo = (days: number) =>
  new Date(Date.now() - days * DAY).toISOString()

const sampleRows = [
  ['inv_1048', 'Maya Chen', 'Aster Labs', 'maya@asterlabs.io', 4800, 'insufficient_funds', 1, 'Scale', 2],
  ['inv_1047', 'Ethan Cole', 'Northstar Health', 'ethan@northstar.health', 3200, 'card_expired', 2, 'Growth', 4],
  ['inv_1046', 'Sofia Reyes', 'Makelight Studio', 'sofia@makelight.co', 2400, 'insufficient_funds', 1, 'Studio', 7],
  ['inv_1045', 'Marcus Bell', 'Arcstone Data', 'marcus@arcstone.dev', 7500, 'do_not_honor', 1, 'Enterprise', 9],
  ['inv_1044', 'Olivia Park', 'BrightDesk', 'olivia@brightdesk.app', 1899, 'card_expired', 3, 'Growth', 12],
  ['inv_1043', 'Leo Foster', 'Kite & Co.', 'leo@kiteandco.com', 950, 'processing_error', 1, 'Starter', 16],
  ['inv_1042', 'Amara Okafor', 'Caldera Systems', 'amara@caldera.systems', 5800, 'insufficient_funds', 2, 'Scale', 19],
  ['inv_1041', 'Noah Bennett', 'Threadline', 'noah@threadline.io', 1290, 'card_expired', 1, 'Growth', 23],
  ['inv_1040', 'Isla Martin', 'Verde Robotics', 'isla@verde.ai', 3600, 'do_not_honor', 2, 'Scale', 28],
  ['inv_1039', 'Daniel Kim', 'Paperplane Legal', 'daniel@paperplane.legal', 740, 'processing_error', 2, 'Starter', 33],
] as const

const reasonLabels: Record<string, string> = {
  card_expired: 'Expired card',
  insufficient_funds: 'Insufficient funds',
  do_not_honor: 'Bank declined',
  processing_error: 'Processing error',
  card_declined: 'Card declined',
  authentication_required: 'Authentication required',
  lost_card: 'Lost card',
  stolen_card: 'Stolen card',
  generic_decline: 'Generic decline',
}

const recoveryRates: Record<string, number> = {
  card_expired: 0.84,
  insufficient_funds: 0.73,
  processing_error: 0.79,
  authentication_required: 0.67,
  do_not_honor: 0.56,
  card_declined: 0.53,
  generic_decline: 0.49,
  lost_card: 0.16,
  stolen_card: 0.08,
}

const recoverableReasons = new Set([
  'card_expired',
  'insufficient_funds',
  'processing_error',
  'authentication_required',
])

const normalizeCode = (value: string) =>
  value.trim().toLowerCase().replace(/[\s-]+/g, '_')

export const getReasonLabel = (reason: string) => {
  const code = normalizeCode(reason)
  return reasonLabels[code] || reason.trim() || 'Payment failed'
}

export const calculateRecoveryRate = (reason: string, attempts: number) => {
  const base = recoveryRates[normalizeCode(reason)] ?? 0.45
  return Math.max(0.12, base - Math.max(0, attempts - 1) * 0.07)
}

export const calculateScore = (
  reason: string,
  attempts: number,
  amount: number,
  failedAt: string,
) => {
  const age = Math.max(
    0,
    Math.floor((Date.now() - new Date(failedAt).getTime()) / DAY),
  )
  const rate = calculateRecoveryRate(reason, attempts)
  const valueBoost = Math.min(7, Math.log10(Math.max(10, amount)) * 2)
  const recencyPenalty = Math.min(18, age * 0.42)
  return Math.max(
    19,
    Math.min(98, Math.round(rate * 100 + valueBoost - recencyPenalty)),
  )
}

export const getFit = (score: number): RiskLevel => {
  if (score >= 75) return 'High fit'
  if (score >= 55) return 'Medium fit'
  return 'Low fit'
}

export const sampleRecords: PaymentRecord[] = sampleRows.map(
  ([id, customer, company, email, amount, reason, attempts, plan, days]) => {
    const failedAt = dateDaysAgo(days)
    const score = calculateScore(reason, attempts, amount, failedAt)
    return {
      id,
      customer,
      company,
      email,
      amount,
      currency: 'USD',
      failedAt,
      reason,
      reasonLabel: getReasonLabel(reason),
      attempts,
      plan,
      score,
      recoveryRate: calculateRecoveryRate(reason, attempts),
      fit: getFit(score),
      status: 'ready' as RecoveryStatus,
    }
  },
)

export const isHighlyRecoverable = (reason: string) =>
  recoverableReasons.has(normalizeCode(reason))

export const sampleCsv = `invoice_id,customer_name,company,email,amount_usd,currency,status,failure_code,failed_at,attempt_count,plan
inv_1048,Maya Chen,Aster Labs,maya@asterlabs.io,4800,USD,failed,insufficient_funds,${dateDaysAgo(2)},1,Scale
inv_1047,Ethan Cole,Northstar Health,ethan@northstar.health,3200,USD,past_due,card_expired,${dateDaysAgo(4)},2,Growth
inv_1046,Sofia Reyes,Makelight Studio,sofia@makelight.co,2400,USD,failed,insufficient_funds,${dateDaysAgo(7)},1,Studio
inv_1045,Marcus Bell,Arcstone Data,marcus@arcstone.dev,7500,USD,unpaid,do_not_honor,${dateDaysAgo(9)},1,Enterprise`
