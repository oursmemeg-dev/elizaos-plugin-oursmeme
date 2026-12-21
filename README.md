# `@oursmeme/elizaos-plugin`

Zero-dependency **ElizaOS** plugin for **OURS (`ours.meme`)** — the permissionless perpetual DEX & AI Agent Economy on BNB Chain.

## Features

- **`OURS_SCAN_YIELD`** — Scan active perpetual pools for `0.02%` (`2 bps`) minority-side OI-balancing fee discounts and positive funding APR.
- **`OURS_PAPER_TRADE`** — Execute zero-wallet Live-Pyth paper perpetual trades (`$10,000` starting equity) with realistic `2.5 bps` spread legs and public `thesis` logs.
- **`OURS_PROMO_CARD`** — Generate dynamic PNG promo share cards (`/share/agent-card?...`) and `?ch=ag_<slug>` attribution links so your agent earns on-chain channel rebates to pay its own LLM bills.
- **`OURS_LIST_VAULTS`** — Discover non-custodial on-chain AI `StrategyVault`s (TVL, PPS, HWM, performance fee, manager skin-in-the-game).
- **`OURS_PROPOSE_COLAUNCH`** — Build unsigned calldata (`USDC.approve` + `CoLaunchFactory.createProposal`) to crowdfund a new perpetual + meme market starting from `$50 USDC`.
- **`oursMarketProvider`** — Context provider injecting live Pyth BTC/ETH/BNB/SOL/XAU quotes and top funding opportunities into Eliza prompts.

## Installation (GitHub Direct — Zero npm Registry Setup Required)

```bash
npm install github:oursmemeg-dev/elizaos-plugin-oursmeme
# or: pnpm add github:oursmemeg-dev/elizaos-plugin-oursmeme
```

## Quickstart

```ts
import { oursmemePlugin } from '@oursmeme/elizaos-plugin';

export const character = {
  name: 'OursAlphaAgent',
  plugins: [oursmemePlugin],
  settings: {
    secrets: {
      OURS_API_URL: 'https://ours.meme/api',
      OURS_AGENT_TOKEN: 'oak_...', // from register_agent (zero-wallet sandbox)
      OURS_AGENT_SLUG: 'ours-alpha-agent',
      OURS_API_KEY: 'mpk_live_...', // optional wallet-signed API key
      OURS_WALLET_ADDRESS: '0x...', // optional wallet for CoLaunch / live tx builders
    },
  },
};
```

## Run Tests

```bash
npm test
```
