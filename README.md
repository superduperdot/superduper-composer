# Super Duper Composer

IFTTT/Zapier-style workflow automation for the [Brale API](https://docs.brale.xyz). Deploy on Cloudflare, compose workflows for money movement — swaps, payouts, transfers, balance management, and more.

## Quick Start

```bash
pnpm install
cp .dev.vars.example .dev.vars
# Edit .dev.vars with your ENCRYPTION_KEY

pnpm dev
```

Open [http://localhost:3001](http://localhost:3001) and complete the setup flow (admin passphrase + first Brale API connection).

## Architecture

- **Next.js 16** App Router on Cloudflare Workers via `@opennextjs/cloudflare`
- **Cloudflare D1** for persistence (Drizzle ORM)
- **Cloudflare Workflows V2** for durable execution
- **Brale API** for stablecoin operations (transfers, swaps, payouts)
- **React 19** + **Tailwind CSS v4** + **shadcn/ui** components

## Key Concepts

### The Value Layer

Workflows operate on two dimensions from [The Value Layer](https://docs.brale.xyz):

- **ValueType** — what moves (SBC, USDC, USDT, USD, etc.)
- **TransferType** — how it moves (solana, base, ethereum, wire, ach_credit, etc.)

Every transfer specifies a `(ValueType, TransferType)` pair for both source and destination.

### Workflow Composer

The three-panel visual editor lets users build workflows step-by-step:

| Step Type | Purpose |
|-----------|---------|
| **WHEN** | Trigger — wallet received funds, fiat deposit, cron schedule, webhook, manual |
| **IF** | Condition gate — continue only if a field matches a threshold |
| **WAIT** | Pause execution for a duration |
| **SEND** | Transfer funds between wallets, to bank accounts, or external addresses |
| **SWAP** | Convert between value types or cross-chain (burn & mint) |
| **SPLIT** | Distribute funds across multiple destinations by percentage |
| **APPROVE** | Pause for manual human approval |
| **NOTIFY** | Send a webhook or email notification |
| **LOG** | Record a log entry |

### Step Inheritance

Downstream steps auto-inherit configuration from upstream steps:

1. `connectionId` flows from the trigger
2. `sourceWalletId` flows from the trigger's wallet or the previous step's destination
3. `transferType` is inferred from the source wallet's supported chains
4. `valueType` flows from the trigger's filter or the previous step's output

Pass-through steps (IF, WAIT, APPROVE, LOG, NOTIFY) don't change the flowing context.

### Validation

The composer validates workflows in real-time:

- Required fields per step type (connection, wallets, amounts, destinations)
- Split percentages must sum to 100%
- Visual indicators on step cards (red border + error count badge)
- Header shows "Ready" or issue count
- Test/Activate buttons disabled until all issues resolved

### Environment Scoping

- Transfer type dropdowns only show chains matching the API key's environment (testnet vs mainnet)
- Wallet dropdowns filter by `addressType` (internal for sources/triggers, both for destinations)
- Destination wallets filtered by `transferType` compatibility
- Test payloads auto-derive correct `ValueType` per environment (SBC for testnet, USDC for mainnet)

## Templates

11 pre-built workflow templates covering common patterns:

| Template | Pattern |
|----------|---------|
| Auto Payout | Wallet received → bank payout |
| Auto Swap | Wallet received → swap value types |
| Swap and Payout | Swap → then payout |
| Split Settlement | Split incoming funds across multiple destinations |
| Delayed Payout | Wait → then transfer |
| Treasury Sweep | Condition → sweep excess to treasury |
| Approval Payout | Condition → approval → transfer |
| Timed Payment | Scheduled single transfer |
| Webhook-to-Payment | External webhook → log + transfer |
| Fiat Deposit Auto-Mint | Fiat deposit → mint stablecoins |
| Cross-Connection Sweep | Sequential transfers across chains |

## Testing

Two test suites validate the engine against real Brale testnet APIs:

```bash
# Test all 11 templates + bonus complex workflow (13 tests)
bash scripts/test-templates.sh

# Test individual step types and configurations (12 tests)
bash scripts/test-workflows.sh
```

Both suites create real workflows, configure them with testnet IDs, execute via the `/api/workflows/[id]/test-run` endpoint, and verify status + detailed event logs.

## Deploy to Cloudflare

```bash
# Create D1 database
wrangler d1 create composer-db
# Update wrangler.toml with database_id

# Set secrets
wrangler secret put ENCRYPTION_KEY

# Deploy
pnpm deploy
```

## Project Structure

```
src/
├── app/
│   ├── (auth)/                    # Login + setup flows
│   ├── (dashboard)/               # Main app pages
│   │   ├── workflows/[id]/        # Visual workflow editor
│   │   ├── wallets/               # Wallet address management
│   │   ├── runs/                  # Workflow run history
│   │   └── ...
│   └── api/                       # API routes
│       ├── workflows/             # CRUD + test-run + activate
│       ├── webhooks/              # Brale webhook receiver
│       ├── resources/             # Wallet/bank/deposit lookups
│       └── accounts/              # Connection management + sync
├── components/
│   ├── composer/                  # Workflow editor UI
│   │   ├── canvas.tsx             # Step layout with validation dots
│   │   ├── step-card.tsx          # Individual step card
│   │   ├── step-config.tsx        # Right panel config forms
│   │   ├── step-palette.tsx       # Left panel step picker
│   │   ├── workflow-header.tsx    # Header with readiness indicator
│   │   └── run-drawer.tsx         # Test run output drawer
│   └── ui/                        # shadcn/ui primitives
├── lib/
│   ├── brale/                     # Brale API client + sync + resolution
│   ├── workflow/                  # Engine + types + validation + inheritance
│   │   ├── engine.ts              # Core execution with rich logging
│   │   ├── config-bridge.ts       # UI → engine definition mapping
│   │   ├── inherit.ts             # Step inheritance logic
│   │   ├── validate.ts            # Real-time workflow validation
│   │   ├── templates.ts           # 11 engine templates
│   │   ├── triggers.ts            # Webhook → workflow matching
│   │   └── types.ts               # Type definitions
│   ├── db/                        # Drizzle schema + queries
│   └── auth/                      # Session + crypto
└── workflows/
    └── composer-engine.ts         # Cloudflare Workflow binding
scripts/
├── test-templates.sh              # Template test suite (13 tests)
└── test-workflows.sh              # Step-type test suite (12 tests)
```

## License

MIT
