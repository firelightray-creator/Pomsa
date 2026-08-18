import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Copy,
  CreditCard,
  Download,
  FileSpreadsheet,
  Filter,
  Gauge,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  Menu,
  MoreHorizontal,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  Users,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import Papa from 'papaparse'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { normalizeCsvRows } from './csv'
import { isHighlyRecoverable, sampleCsv, sampleRecords } from './data'
import type {
  PaymentRecord,
  RevenuePoint,
  RiskLevel,
  WorkspaceView,
} from './types'

const money = (value: number, currency = 'USD', compact = false) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value)

const dateLabel = (date: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(date))

const relativeDate = (date: string) => {
  const days = Math.max(
    0,
    Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000),
  )
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

const buildTrend = (records: PaymentRecord[]): RevenuePoint[] => {
  const now = Date.now()
  return Array.from({ length: 6 }, (_, index) => {
    const weeksAgo = 5 - index
    const end = now - weeksAgo * 7 * 86_400_000
    const start = end - 7 * 86_400_000
    const weekRecords = records.filter((record) => {
      const time = new Date(record.failedAt).getTime()
      return time > start && time <= end
    })
    return {
      label: new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
      }).format(new Date(end)),
      failed: weekRecords.reduce((sum, record) => sum + record.amount, 0),
      expected: weekRecords.reduce(
        (sum, record) => sum + record.amount * record.recoveryRate,
        0,
      ),
    }
  })
}

const logoMark = (
  <span className="logo-mark" aria-hidden="true">
    <span />
    <span />
    <span />
  </span>
)

function StatusBadge({ record }: { record: PaymentRecord }) {
  if (record.status === 'recovered') {
    return (
      <span className="status-badge recovered">
        <CheckCircle2 size={13} /> Recovered
      </span>
    )
  }
  if (record.status === 'contacted') {
    return (
      <span className="status-badge contacted">
        <Send size={12} /> Contacted
      </span>
    )
  }
  return (
    <span
      className={`fit-badge ${record.fit.toLowerCase().replace(' ', '-')}`}
    >
      <span />
      {record.fit}
    </span>
  )
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  accent,
}: {
  label: string
  value: string
  detail: string
  icon: ReactNode
  accent?: boolean
}) {
  return (
    <article className={`metric-card${accent ? ' metric-accent' : ''}`}>
      <div className="metric-heading">
        <span>{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  )
}

function MiniAvatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
  return <span className="avatar">{initials}</span>
}

function AccountsTable({
  records,
  onSelect,
  limit,
}: {
  records: PaymentRecord[]
  onSelect: (record: PaymentRecord) => void
  limit?: number
}) {
  const visible = limit ? records.slice(0, limit) : records
  return (
    <div className="table-scroll">
      <table className="accounts-table">
        <thead>
          <tr>
            <th>Account</th>
            <th>Failed amount</th>
            <th>Failure reason</th>
            <th>Recovery score</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {visible.map((record) => (
            <tr key={record.id} onClick={() => onSelect(record)}>
              <td>
                <div className="account-cell">
                  <MiniAvatar name={record.company} />
                  <span>
                    <strong>{record.company}</strong>
                    <small>{record.email || 'No email provided'}</small>
                  </span>
                </div>
              </td>
              <td>
                <strong>{money(record.amount, record.currency)}</strong>
                <small className="table-sub">{relativeDate(record.failedAt)}</small>
              </td>
              <td>
                <span className="reason-label">{record.reasonLabel}</span>
              </td>
              <td>
                <div className="score-cell">
                  <span className="score-track">
                    <span style={{ width: `${record.score}%` }} />
                  </span>
                  <strong>{record.score}</strong>
                </div>
              </td>
              <td>
                <StatusBadge record={record} />
              </td>
              <td>
                <button className="icon-button small" aria-label="Open account">
                  <MoreHorizontal size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!visible.length && (
        <div className="empty-state">
          <Inbox size={28} />
          <strong>No accounts match these filters</strong>
          <span>Try another search or recovery score.</span>
        </div>
      )}
    </div>
  )
}

function Overview({
  records,
  onSelect,
  onUpload,
  onSeeAll,
}: {
  records: PaymentRecord[]
  onSelect: (record: PaymentRecord) => void
  onUpload: () => void
  onSeeAll: () => void
}) {
  const active = records.filter((record) => record.status !== 'recovered')
  const total = active.reduce((sum, record) => sum + record.amount, 0)
  const expected = active.reduce(
    (sum, record) => sum + record.amount * record.recoveryRate,
    0,
  )
  const recovered = records
    .filter((record) => record.status === 'recovered')
    .reduce((sum, record) => sum + record.amount, 0)
  const highFit = active.filter((record) => record.fit === 'High fit').length
  const trend = buildTrend(records)
  const ranked = [...active].sort((a, b) => b.score - a.score)
  const maxReasonCount = Math.max(
    1,
    ...Object.values(
      active.reduce<Record<string, number>>((counts, record) => {
        counts[record.reasonLabel] = (counts[record.reasonLabel] ?? 0) + 1
        return counts
      }, {}),
    ),
  )
  const reasons = Object.entries(
    active.reduce<Record<string, number>>((counts, record) => {
      counts[record.reasonLabel] = (counts[record.reasonLabel] ?? 0) + 1
      return counts
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)

  return (
    <>
      <section className="page-heading">
        <div>
          <span className="eyebrow">Revenue command center</span>
          <h1>Good afternoon, Ruslan</h1>
          <p>Here is where your recoverable revenue stands today.</p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={onUpload}>
            <Upload size={16} /> Import payments
          </button>
          <button
            className="button primary"
            onClick={() => ranked[0] && onSelect(ranked[0])}
            disabled={!ranked.length}
          >
            Start recovery run <ArrowRight size={16} />
          </button>
        </div>
      </section>

      <section className="metrics-grid">
        <MetricCard
          label="Recoverable revenue"
          value={money(total, 'USD', true)}
          detail={`${active.length} failed payments detected`}
          icon={<CircleDollarSign size={18} />}
          accent
        />
        <MetricCard
          label="Expected recovery"
          value={money(expected, 'USD', true)}
          detail={`${total ? Math.round((expected / total) * 100) : 0}% probability-weighted`}
          icon={<Target size={18} />}
        />
        <MetricCard
          label="High-fit accounts"
          value={String(highFit)}
          detail="Best accounts to contact first"
          icon={<Users size={18} />}
        />
        <MetricCard
          label="Recovered this run"
          value={money(recovered, 'USD', true)}
          detail={
            recovered
              ? 'Marked paid in this workspace'
              : 'Ready for your first recovery'
          }
          icon={<BadgeCheck size={18} />}
        />
      </section>

      <section className="overview-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>Revenue leakage</h2>
              <p>Failed versus expected-to-recover revenue</p>
            </div>
            <button className="period-button">
              Last 6 weeks <ChevronDown size={14} />
            </button>
          </div>
          <div className="chart-legend">
            <span><i className="legend-dot failed" /> Failed</span>
            <span><i className="legend-dot expected" /> Expected recovery</span>
          </div>
          <div className="revenue-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="failedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#183f33" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#183f33" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expectedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c9f35b" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#c9f35b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e8e9e4" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#7a817d', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#7a817d', fontSize: 11 }} tickFormatter={(value) => money(Number(value), 'USD', true)} />
                <Tooltip
                  cursor={{ stroke: '#bcc1ba', strokeDasharray: '4 4' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #dfe2dc', boxShadow: '0 12px 30px rgba(21, 41, 34, .10)' }}
                  formatter={(value) => money(Number(value ?? 0))}
                />
                <Area type="monotone" dataKey="failed" stroke="#183f33" strokeWidth={2.2} fill="url(#failedFill)" />
                <Area type="monotone" dataKey="expected" stroke="#91b829" strokeWidth={2.2} fill="url(#expectedFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel action-panel">
          <div className="action-glow" />
          <span className="action-icon"><WandSparkles size={19} /></span>
          <span className="eyebrow light">Recommended next move</span>
          <h2>Recover {money(expected, 'USD', true)} with a focused run</h2>
          <p>
            Start with {highFit || 'your highest-scoring'} accounts. Their
            failure signals indicate the strongest chance of recovery.
          </p>
          <div className="action-stats">
            <span><strong>{Math.min(3, highFit || active.length)}</strong> accounts</span>
            <span><strong>12 min</strong> setup</span>
          </div>
          <button
            className="button lime full"
            onClick={() => ranked[0] && onSelect(ranked[0])}
            disabled={!ranked.length}
          >
            Review suggested run <ArrowRight size={16} />
          </button>
        </article>
      </section>

      <section className="bottom-grid">
        <article className="panel account-panel">
          <div className="panel-heading">
            <div>
              <h2>Priority accounts</h2>
              <p>Ranked by recovery likelihood and value</p>
            </div>
            <button className="text-button" onClick={onSeeAll}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          <AccountsTable records={ranked} onSelect={onSelect} limit={5} />
        </article>

        <article className="panel reason-panel">
          <div className="panel-heading">
            <div>
              <h2>Failure signals</h2>
              <p>What is driving leakage</p>
            </div>
            <Activity size={18} />
          </div>
          <div className="reason-list">
            {reasons.map(([reason, count]) => (
              <div className="reason-row" key={reason}>
                <div>
                  <span>{reason}</span>
                  <strong>{count}</strong>
                </div>
                <span className="reason-track">
                  <span style={{ width: `${(count / maxReasonCount) * 100}%` }} />
                </span>
              </div>
            ))}
          </div>
          <div className="signal-note">
            <Zap size={17} />
            <p>
              <strong>
                {active.filter((record) => isHighlyRecoverable(record.reason)).length}{' '}
                payments
              </strong>{' '}
              show highly recoverable failure signals.
            </p>
          </div>
        </article>
      </section>
    </>
  )
}

function AccountsView({
  records,
  onSelect,
  onUpload,
}: {
  records: PaymentRecord[]
  onSelect: (record: PaymentRecord) => void
  onUpload: () => void
}) {
  const [query, setQuery] = useState('')
  const [fit, setFit] = useState<'All' | RiskLevel>('All')
  const filtered = records
    .filter((record) => {
      const text = `${record.company} ${record.customer} ${record.email}`.toLowerCase()
      return text.includes(query.toLowerCase())
    })
    .filter((record) => fit === 'All' || record.fit === fit)
    .sort((a, b) => b.score - a.score)

  return (
    <>
      <section className="page-heading compact">
        <div>
          <span className="eyebrow">Recovery pipeline</span>
          <h1>Accounts</h1>
          <p>Prioritize, contact, and track every failed payment.</p>
        </div>
        <button className="button primary" onClick={onUpload}>
          <Upload size={16} /> Import payments
        </button>
      </section>
      <section className="panel accounts-view">
        <div className="table-toolbar">
          <label className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search account or email"
            />
          </label>
          <div className="filter-group">
            <Filter size={15} />
            {(['All', 'High fit', 'Medium fit', 'Low fit'] as const).map(
              (option) => (
                <button
                  className={fit === option ? 'active' : ''}
                  key={option}
                  onClick={() => setFit(option)}
                >
                  {option}
                </button>
              ),
            )}
          </div>
        </div>
        <AccountsTable records={filtered} onSelect={onSelect} />
      </section>
    </>
  )
}

function PlaybooksView({
  records,
  onSelect,
}: {
  records: PaymentRecord[]
  onSelect: (record: PaymentRecord) => void
}) {
  const playbooks = [
    {
      title: 'Card expired',
      description: 'A helpful card-update sequence with a low-friction first touch.',
      icon: <CreditCard size={20} />,
      steps: ['Friendly heads-up', 'Update reminder', 'Final notice'],
      count: records.filter((record) => record.reason === 'card_expired').length,
      rate: '84%',
      tone: 'lime',
    },
    {
      title: 'Insufficient funds',
      description: 'Time retries around likely cash-flow windows without pressure.',
      icon: <Clock3 size={20} />,
      steps: ['Payment alert', 'Smart retry', 'Plan options'],
      count: records.filter((record) => record.reason === 'insufficient_funds').length,
      rate: '73%',
      tone: 'mint',
    },
    {
      title: 'Bank declined',
      description: 'Prompt a different payment method and surface a human contact.',
      icon: <ShieldCheck size={20} />,
      steps: ['Private alert', 'Alternative method', 'Account owner task'],
      count: records.filter((record) => record.reason === 'do_not_honor').length,
      rate: '56%',
      tone: 'sand',
    },
  ]

  return (
    <>
      <section className="page-heading compact">
        <div>
          <span className="eyebrow">Recovery automation</span>
          <h1>Playbooks</h1>
          <p>Use the right message and retry timing for every failure signal.</p>
        </div>
        <button
          className="button primary"
          onClick={() => records[0] && onSelect(records[0])}
          disabled={!records.length}
        >
          <Sparkles size={16} /> Preview a message
        </button>
      </section>
      <section className="playbook-grid">
        {playbooks.map((playbook) => (
          <article className="panel playbook-card" key={playbook.title}>
            <div className={`playbook-icon ${playbook.tone}`}>{playbook.icon}</div>
            <span className="playbook-count">{playbook.count} accounts</span>
            <h2>{playbook.title}</h2>
            <p>{playbook.description}</p>
            <div className="step-list">
              {playbook.steps.map((step, index) => (
                <div key={step}>
                  <span>{index + 1}</span>
                  {step}
                  {index < playbook.steps.length - 1 && <i />}
                </div>
              ))}
            </div>
            <footer>
              <span>Expected recovery</span>
              <strong>{playbook.rate}</strong>
            </footer>
          </article>
        ))}
      </section>
      <section className="panel benchmark-banner">
        <div className="benchmark-icon"><Gauge size={24} /></div>
        <div>
          <span className="eyebrow">Benchmark</span>
          <h2>Your portfolio can recover more</h2>
          <p>
            Pomsa estimates a {Math.round(records.reduce((sum, record) => sum + record.recoveryRate, 0) / Math.max(1, records.length) * 100)}% blended recovery rate based on your payment signals.
          </p>
        </div>
        <div className="benchmark-value">
          <strong>{money(records.reduce((sum, record) => sum + record.amount * record.recoveryRate, 0), 'USD', true)}</strong>
          <span>estimated opportunity</span>
        </div>
      </section>
    </>
  )
}

function UploadModal({
  onClose,
  onImport,
}: {
  onClose: () => void
  onImport: (records: PaymentRecord[], skipped: number, filename: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [parsing, setParsing] = useState(false)

  const processFile = (file?: File) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a CSV export.')
      return
    }
    setError('')
    setParsing(true)
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const normalized = normalizeCsvRows(result.data)
        setParsing(false)
        if (!normalized.records.length) {
          setError(
            'No failed payments found. Check that the file includes amount and status columns.',
          )
          return
        }
        onImport(normalized.records, normalized.skipped, file.name)
      },
      error: () => {
        setParsing(false)
        setError('We could not read this file. Please export it again as CSV.')
      },
    })
  }

  const downloadSample = () => {
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'pomsa-sample-payments.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal upload-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <span className="modal-icon"><FileSpreadsheet size={22} /></span>
        <span className="eyebrow">Private by design</span>
        <h2 id="upload-title">Find recoverable revenue</h2>
        <p className="modal-intro">
          Import a Stripe invoice or payment export. Analysis happens in your
          browser—your customer data is never uploaded.
        </p>
        <div
          className={`drop-zone${dragging ? ' dragging' : ''}`}
          onDragEnter={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            processFile(event.dataTransfer.files[0])
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => processFile(event.target.files?.[0])}
          />
          <span className="drop-icon"><Upload size={21} /></span>
          <strong>{parsing ? 'Analyzing payments…' : 'Drop your CSV here'}</strong>
          <span>or</span>
          <button
            className="button secondary"
            onClick={() => inputRef.current?.click()}
            disabled={parsing}
          >
            Browse files
          </button>
          <small>Supports Stripe invoice and payment exports up to 10 MB</small>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-footer">
          <span><LockKeyhole size={14} /> Local browser processing</span>
          <button className="text-button" onClick={downloadSample}>
            <Download size={14} /> Download sample CSV
          </button>
        </div>
      </section>
    </div>
  )
}

function AccountDrawer({
  record,
  onClose,
  onStatus,
}: {
  record: PaymentRecord
  onClose: () => void
  onStatus: (id: string, status: PaymentRecord['status']) => void
}) {
  const [copied, setCopied] = useState(false)
  const firstName = record.customer.split(' ')[0]
  const message = `Subject: Quick payment update for ${record.company}

Hi ${firstName},

Just a quick heads-up: the ${money(record.amount, record.currency)} payment for your ${record.plan} plan didn’t go through (${record.reasonLabel.toLowerCase()}).

Your account is still active. Could you update your payment method when you have a moment? If anything looks wrong, reply here and I’ll help sort it out.

Thanks,
The billing team`

  const copyMessage = async () => {
    await navigator.clipboard.writeText(message)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={onClose}>
      <aside
        className="account-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <span>Recovery brief</span>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="drawer-account">
          <MiniAvatar name={record.company} />
          <div>
            <h2 id="drawer-title">{record.company}</h2>
            <span>{record.customer} · {record.email || 'No email'}</span>
          </div>
          <span className="score-ring">{record.score}</span>
        </div>
        <div className="drawer-amount">
          <span>Recoverable balance</span>
          <strong>{money(record.amount, record.currency)}</strong>
          <small>{record.plan} · Failed {dateLabel(record.failedAt)}</small>
        </div>
        <div className="signal-grid">
          <div>
            <span>Signal</span>
            <strong>{record.reasonLabel}</strong>
          </div>
          <div>
            <span>Attempts</span>
            <strong>{record.attempts}</strong>
          </div>
          <div>
            <span>Expected recovery</span>
            <strong>{Math.round(record.recoveryRate * 100)}%</strong>
          </div>
        </div>
        <section className="message-section">
          <div className="message-heading">
            <div>
              <span className="eyebrow">Suggested first touch</span>
              <h3>Helpful payment reminder</h3>
            </div>
            <span className="ai-label"><Sparkles size={12} /> Personalized</span>
          </div>
          <pre>{message}</pre>
          <button className="copy-button" onClick={copyMessage}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copied' : 'Copy message'}
          </button>
        </section>
        <div className="timeline">
          <h3>Recommended sequence</h3>
          <div className="timeline-step active">
            <span><Mail size={14} /></span>
            <div><strong>Send helpful reminder</strong><small>Today · Email</small></div>
          </div>
          <div className="timeline-step">
            <span>2</span>
            <div><strong>Retry payment</strong><small>In 2 days · Stripe</small></div>
          </div>
          <div className="timeline-step">
            <span>3</span>
            <div><strong>Offer personal help</strong><small>In 5 days · Email</small></div>
          </div>
        </div>
        <footer className="drawer-actions">
          {record.status !== 'recovered' && (
            <>
              <button
                className="button secondary"
                onClick={() => onStatus(record.id, 'recovered')}
              >
                <CheckCircle2 size={16} /> Mark recovered
              </button>
              <button
                className="button primary"
                onClick={() => onStatus(record.id, 'contacted')}
              >
                <Send size={16} /> Mark contacted
              </button>
            </>
          )}
          {record.status === 'recovered' && (
            <div className="success-banner">
              <CheckCircle2 size={18} />
              This payment is marked as recovered.
            </div>
          )}
        </footer>
      </aside>
    </div>
  )
}

function App() {
  const [view, setView] = useState<WorkspaceView>('overview')
  const [records, setRecords] = useState<PaymentRecord[]>(sampleRecords)
  const [selectedId, setSelectedId] = useState<string>()
  const [showUpload, setShowUpload] = useState(false)
  const [showMobileNav, setShowMobileNav] = useState(false)
  const [toast, setToast] = useState('')
  const [source, setSource] = useState('Stripe demo data')
  const selected = useMemo(
    () => records.find((record) => record.id === selectedId),
    [records, selectedId],
  )

  const handleImport = (
    imported: PaymentRecord[],
    skipped: number,
    filename: string,
  ) => {
    setRecords(imported)
    setSource(filename)
    setShowUpload(false)
    setView('overview')
    setToast(
      `Found ${imported.length} failed payments${skipped ? ` · skipped ${skipped} other rows` : ''}`,
    )
    window.setTimeout(() => setToast(''), 3500)
  }

  const updateStatus = (
    id: string,
    status: PaymentRecord['status'],
  ) => {
    setRecords((current) =>
      current.map((record) =>
        record.id === id ? { ...record, status } : record,
      ),
    )
    setToast(
      status === 'recovered'
        ? 'Revenue marked as recovered'
        : 'Account moved to contacted',
    )
    window.setTimeout(() => setToast(''), 2500)
    if (status === 'recovered') setSelectedId(undefined)
  }

  const navItems: {
    id: WorkspaceView
    label: string
    icon: ReactNode
  }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'accounts', label: 'Accounts', icon: <Users size={17} /> },
    { id: 'playbooks', label: 'Playbooks', icon: <BookOpen size={17} /> },
  ]

  const navigate = (next: WorkspaceView) => {
    setView(next)
    setShowMobileNav(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar${showMobileNav ? ' mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <a className="logo" href="#" onClick={() => navigate('overview')}>
            {logoMark}
            <span>pomsa</span>
          </a>
          <button
            className="mobile-close"
            onClick={() => setShowMobileNav(false)}
            aria-label="Close navigation"
          >
            <X size={19} />
          </button>
        </div>
        <div className="workspace-switcher">
          <span className="workspace-avatar">A</span>
          <span><strong>Acme workspace</strong><small>Revenue team</small></span>
          <ChevronDown size={14} />
        </div>
        <nav>
          <span className="nav-label">Workspace</span>
          {navItems.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? 'active' : ''}
              onClick={() => navigate(item.id)}
            >
              {item.icon} {item.label}
              {item.id === 'accounts' && <small>{records.length}</small>}
            </button>
          ))}
          <span className="nav-label second">Manage</span>
          <button onClick={() => setShowUpload(true)}>
            <FileSpreadsheet size={17} /> Data sources
            <i className="connected-dot" />
          </button>
          <button onClick={() => setToast('Team invites are ready for your production backend.')}>
            <Users size={17} /> Team
          </button>
          <button onClick={() => setToast('Settings are available in the production plan.')}>
            <Settings size={17} /> Settings
          </button>
        </nav>
        <div className="sidebar-offer">
          <span><Sparkles size={14} /> Founding plan</span>
          <strong>Recover your first $10k</strong>
          <p>14-day pilot · then $149/mo</p>
          <button onClick={() => navigate('playbooks')}>
            See recovery plan <ArrowRight size={13} />
          </button>
        </div>
        <div className="sidebar-user">
          <span className="avatar user-avatar">R</span>
          <span><strong>Ruslan</strong><small>Workspace owner</small></span>
          <MoreHorizontal size={16} />
        </div>
      </aside>
      {showMobileNav && (
        <button
          className="mobile-overlay"
          onClick={() => setShowMobileNav(false)}
          aria-label="Close navigation"
        />
      )}

      <div className="main-shell">
        <header className="topbar">
          <button
            className="mobile-menu"
            onClick={() => setShowMobileNav(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <div className="source-status">
            <span className="source-logo"><CreditCard size={15} /></span>
            <span>
              <strong>{source}</strong>
              <small><i /> Analysis ready</small>
            </span>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="Help" onClick={() => setToast('Import a Stripe CSV to analyze your own payment data.')}>
              <HelpCircle size={18} />
            </button>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setToast('No new notifications')}>
              <Bell size={18} />
              <i />
            </button>
            <span className="topbar-divider" />
            <span className="secure-pill"><ShieldCheck size={14} /> Data stays local</span>
          </div>
        </header>

        <main>
          {view === 'overview' && (
            <Overview
              records={records}
              onSelect={(record) => setSelectedId(record.id)}
              onUpload={() => setShowUpload(true)}
              onSeeAll={() => navigate('accounts')}
            />
          )}
          {view === 'accounts' && (
            <AccountsView
              records={records}
              onSelect={(record) => setSelectedId(record.id)}
              onUpload={() => setShowUpload(true)}
            />
          )}
          {view === 'playbooks' && (
            <PlaybooksView
              records={records}
              onSelect={(record) => setSelectedId(record.id)}
            />
          )}
        </main>
      </div>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onImport={handleImport}
        />
      )}
      {selected && (
        <AccountDrawer
          record={selected}
          onClose={() => setSelectedId(undefined)}
          onStatus={updateStatus}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} /> {toast}
        </div>
      )}
    </div>
  )
}

export default App
