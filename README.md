# Pomsa

Pomsa is a local-first revenue recovery workspace for subscription businesses.
It turns failed Stripe payments into a prioritized account list, expected
recovery forecast, and personalized outreach playbooks.

## Why this can be sold

- It is tied to measurable ROI: recovered revenue rather than generic analytics.
- The first version needs no Stripe permissions; prospects can audit a CSV safely.
- A practical founding offer is `$149/month + 5% of recovered revenue`.
- The CSV audit can be used as the free lead magnet for founder-led sales.

## Run locally

```bash
npm install
npm run dev
```

Production checks:

```bash
npm run lint
npm run build
```

## CSV support

Pomsa accepts common Stripe invoice/payment export fields. The most useful
columns are:

```text
invoice_id, customer_name, company, email, amount, currency, status,
failure_code, failed_at, attempt_count, plan
```

Stripe's raw `amount`, `amount_due`, and `total` values are treated as minor
currency units. Use `amount_usd` or `amount_dollars` for dollar values.

All parsing and analysis happens in the browser. The current MVP does not send
customer data to a server.

## Production roadmap

1. Stripe Connect and webhook ingestion
2. Auth, teams, and encrypted persistence
3. Transactional email provider integration
4. Hosted payment-update pages
5. Recovery attribution and usage-based billing
