import {
  calculateRecoveryRate,
  calculateScore,
  getFit,
  getReasonLabel,
} from './data'
import type { PaymentRecord } from './types'

type CsvRow = Record<string, string | undefined>

const failedStatuses = new Set([
  'failed',
  'past_due',
  'unpaid',
  'open',
  'requires_payment_method',
])

const normalizeKey = (key: string) =>
  key.trim().toLowerCase().replace(/[\s-]+/g, '_')

const normalizedRow = (row: CsvRow) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      normalizeKey(key),
      String(value ?? '').trim(),
    ]),
  )

const first = (row: Record<string, string>, keys: string[]) => {
  for (const key of keys) {
    if (row[key]) return row[key]
  }
  return ''
}

const parseAmount = (row: Record<string, string>) => {
  const dollarKeys = ['amount_usd', 'amount_dollars', 'invoice_total_usd']
  const minorKeys = ['amount_due', 'amount', 'total', 'invoice_total']
  const dollarValue = first(row, dollarKeys)
  const raw = dollarValue || first(row, minorKeys)
  const numeric = Number(raw.replace(/[$€£,\s]/g, ''))
  if (!Number.isFinite(numeric) || numeric <= 0) return 0
  return dollarValue ? numeric : numeric / 100
}

const parseDate = (value: string) => {
  const parsed = new Date(value)
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()

  const unix = Number(value)
  if (Number.isFinite(unix) && unix > 0) {
    const timestamp = unix > 10_000_000_000 ? unix : unix * 1000
    return new Date(timestamp).toISOString()
  }
  return new Date().toISOString()
}

const parseAttempts = (row: Record<string, string>) => {
  const attempts = Number(
    first(row, ['attempt_count', 'attempts', 'retry_count']),
  )
  return Number.isFinite(attempts) && attempts > 0
    ? Math.round(attempts)
    : 1
}

const toRecord = (
  raw: CsvRow,
  index: number,
): PaymentRecord | undefined => {
  const row = normalizedRow(raw)
  const status = first(row, [
    'status',
    'payment_status',
    'invoice_status',
  ]).toLowerCase()

  if (status && !failedStatuses.has(status)) return undefined

  const amount = parseAmount(row)
  if (!amount) return undefined

  const customer = first(row, [
    'customer_name',
    'name',
    'customer',
    'billing_name',
  ])
  const company =
    first(row, ['company', 'company_name', 'account_name']) ||
    customer ||
    'Unknown account'
  const email = first(row, [
    'customer_email',
    'email',
    'billing_email',
    'receipt_email',
  ])
  const reason =
    first(row, [
      'failure_code',
      'decline_code',
      'failure_reason',
      'reason',
    ]) || 'card_declined'
  const failedAt = parseDate(
    first(row, ['failed_at', 'created', 'date', 'attempted_at']),
  )
  const attempts = parseAttempts(row)
  const score = calculateScore(reason, attempts, amount, failedAt)

  return {
    id:
      first(row, ['invoice_id', 'id', 'payment_intent_id', 'charge_id']) ||
      `imported_${index + 1}`,
    customer: customer || email.split('@')[0] || 'Customer',
    company,
    email,
    amount,
    currency: first(row, ['currency'])?.toUpperCase() || 'USD',
    failedAt,
    reason,
    reasonLabel: getReasonLabel(reason),
    attempts,
    plan: first(row, ['plan', 'product', 'subscription', 'tier']) || 'Plan',
    score,
    recoveryRate: calculateRecoveryRate(reason, attempts),
    fit: getFit(score),
    status: 'ready',
  }
}

export const normalizeCsvRows = (rows: CsvRow[]) => {
  const records = rows
    .map(toRecord)
    .filter((record): record is PaymentRecord => Boolean(record))

  return {
    records,
    skipped: rows.length - records.length,
  }
}
