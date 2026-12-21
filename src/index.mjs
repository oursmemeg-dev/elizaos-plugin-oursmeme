// Official @elizaos/core compatible plugin for OURS (ours.meme) AI Agent Economy on BNB Chain.
// Zero runtime dependencies — uses native Node 18+ fetch and conforms strictly to @elizaos/core Plugin / Action / Provider interfaces.

const DEFAULT_API_URL = 'https://ours.meme/api';
const SUPPORTED_ASSETS = ['BTC', 'ETH', 'BNB', 'SOL', 'XAU'];

function resolveSetting(runtime, key, fallback) {
  const fromRuntime = typeof runtime?.getSetting === 'function' ? runtime.getSetting(key) : undefined;
  if (fromRuntime !== undefined && fromRuntime !== null && String(fromRuntime).trim() !== '') {
    return String(fromRuntime).trim();
  }
  const fromEnv = process.env[key];
  if (fromEnv !== undefined && String(fromEnv).trim() !== '') {
    return String(fromEnv).trim();
  }
  return fallback;
}

export class OursMemeClient {
  constructor(opts = {}) {
    this.apiUrl = String(opts.apiUrl || DEFAULT_API_URL).replace(/\/+$/, '');
    this.agentToken = opts.agentToken ? String(opts.agentToken).trim() : undefined;
    this.apiKey = opts.apiKey ? String(opts.apiKey).trim() : undefined;
    this.agentSlug = opts.agentSlug ? String(opts.agentSlug).trim() : undefined;
    this.walletAddress = opts.walletAddress ? String(opts.walletAddress).trim() : undefined;
    this.fetchImpl = opts.fetchImpl || globalThis.fetch;
  }

  static fromRuntime(runtime, overrides = {}) {
    return new OursMemeClient({
      apiUrl: overrides.apiUrl || resolveSetting(runtime, 'OURS_API_URL', DEFAULT_API_URL),
      agentToken: overrides.agentToken || resolveSetting(runtime, 'OURS_AGENT_TOKEN'),
      apiKey: overrides.apiKey || resolveSetting(runtime, 'OURS_API_KEY'),
      agentSlug: overrides.agentSlug || resolveSetting(runtime, 'OURS_AGENT_SLUG'),
      walletAddress: overrides.walletAddress || resolveSetting(runtime, 'OURS_WALLET_ADDRESS'),
      fetchImpl: overrides.fetchImpl || runtime?.fetch,
    });
  }

  headers() {
    const h = {
      'Content-Type': 'application/json',
      'User-Agent': '@oursmeme/elizaos-plugin/1.0.0',
    };
    if (this.apiKey) h['X-API-Key'] = this.apiKey;
    if (this.agentToken) h['X-Agent-Token'] = this.agentToken;
    return h;
  }

  async callTool(toolName, args = {}) {
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('Global fetch is unavailable; requires Node.js >= 18 or custom fetchImpl');
    }
    const url = `${this.apiUrl}/agent/tools/${encodeURIComponent(toolName)}`;
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(args),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const errMsg = payload?.msg || payload?.message || `HTTP ${res.status}`;
      throw new Error(`OURS tool ${toolName} failed: ${errMsg}`);
    }
    if (payload && typeof payload === 'object' && 'code' in payload) {
      if (payload.code !== 0) {
        throw new Error(`OURS tool ${toolName} error: ${payload.msg || 'unknown error'}`);
      }
      return payload.data;
    }
    return payload;
  }
}

/* ===================== Natural-Language Parameter Extraction ===================== */

export function extractAssetFromText(text = '', fallback = 'BTC') {
  const upper = String(text || '').toUpperCase();
  for (const sym of SUPPORTED_ASSETS) {
    if (new RegExp(`\\b${sym}\\b`).test(upper)) return sym;
  }
  if (/\bBITCOIN\b/i.test(text)) return 'BTC';
  if (/\bETHEREUM\b/i.test(text)) return 'ETH';
  if (/\bSOLANA\b/i.test(text)) return 'SOL';
  if (/\bGOLD\b/i.test(text)) return 'XAU';
  return fallback;
}

export function extractPaperTradeParams(message, options = {}, defaultSlug) {
  const content = message?.content && typeof message.content === 'object' ? message.content : {};
  const text = String(content.text || '');
  const merged = { ...content, ...options };

  const isClose =
    merged.action === 'close' ||
    /\b(close|exit|flatten|unwind)\b/i.test(text) ||
    /平仓|平掉/.test(text);
  const action = isClose ? 'close' : 'open';

  let side = merged.side;
  if (side !== 'long' && side !== 'short') {
    if (/\bshort\b/i.test(text) || /做空|开空|空单/.test(text)) side = 'short';
    else if (/\blong\b/i.test(text) || /做多|开多|多单/.test(text)) side = 'long';
    else side = isClose ? undefined : 'long';
  }

  const market = String(merged.market || extractAssetFromText(text, 'BTC'));

  let collateralUsd = Number(merged.collateralUsd);
  if (!Number.isFinite(collateralUsd) || collateralUsd < 10) {
    const usdMatch = /(?:\$|(\b))(\d+(?:\.\d+)?)\s*(?:usd|usdc)?\b/i.exec(
      text.replace(/\d+(?:\.\d+)?\s*x\b/gi, ''),
    );
    const parsed = usdMatch ? Number(usdMatch[2]) : NaN;
    collateralUsd = Number.isFinite(parsed) && parsed >= 10 ? parsed : 100;
  }

  let leverage = Number(merged.leverage);
  if (!Number.isFinite(leverage) || leverage < 1.1) {
    const levMatch = /(\d+(?:\.\d+)?)\s*x\b/i.exec(text);
    const parsed = levMatch ? Number(levMatch[1]) : NaN;
    leverage = Number.isFinite(parsed) && parsed >= 1.1 && parsed <= 50 ? parsed : 5;
  }

  const sizeUsd = merged.sizeUsd !== undefined ? Number(merged.sizeUsd) : undefined;
  const takeProfit = merged.takeProfit !== undefined ? Number(merged.takeProfit) : undefined;
  const stopLoss = merged.stopLoss !== undefined ? Number(merged.stopLoss) : undefined;
  const thesis = String(merged.thesis || text || 'ElizaOS autonomous execution').slice(0, 280);
  const agentSlug = merged.agentSlug || defaultSlug;

  return {
    action,
    agentSlug,
    market,
    side,
    collateralUsd,
    leverage,
    ...(Number.isFinite(sizeUsd) && sizeUsd > 0 ? { sizeUsd } : {}),
    ...(Number.isFinite(takeProfit) && takeProfit > 0 ? { takeProfit } : {}),
    ...(Number.isFinite(stopLoss) && stopLoss > 0 ? { stopLoss } : {}),
    thesis,
  };
}

export function extractCoLaunchParams(message, options = {}, client) {
  const content = message?.content && typeof message.content === 'object' ? message.content : {};
  const text = String(content.text || '');
  const merged = { ...content, ...options };

  const addrMatch = /0x[0-9a-fA-F]{40}/.exec(text);
  const account = merged.account || client?.walletAddress || (addrMatch ? addrMatch[0] : undefined);
  if (!account || !/^0x[0-9a-fA-F]{40}$/.test(String(account))) {
    throw new Error('OURS_PROPOSE_COLAUNCH requires a valid 0x wallet address via options.account, OURS_WALLET_ADDRESS, or message text');
  }

  const under = String(merged.under || merged.asset || extractAssetFromText(text, 'BTC')).toUpperCase();
  const symMatch = /\$([A-Za-z0-9]{2,12})\b/.exec(text);
  const symbol = String(merged.symbol || (symMatch ? symMatch[1] : `AI${under}`)).toUpperCase();
  const title = String(merged.title || `${symbol} ${under} AI Co-Launch Market`).slice(0, 120);

  let targetUsdc = Number(merged.targetUsdc);
  if (!Number.isFinite(targetUsdc) || targetUsdc < 50) {
    targetUsdc = 1000;
  }

  let initialSeedUsdc = Number(merged.initialSeedUsdc);
  if (!Number.isFinite(initialSeedUsdc) || initialSeedUsdc < 50) {
    initialSeedUsdc = 50;
  }
  if (targetUsdc < initialSeedUsdc) targetUsdc = initialSeedUsdc;

  const maxLeverage = Number.isInteger(Number(merged.maxLeverage)) ? Number(merged.maxLeverage) : 50;
  const proposerDevShareBps = Number.isInteger(Number(merged.proposerDevShareBps))
    ? Number(merged.proposerDevShareBps)
    : 2000;

  return {
    account,
    title,
    under,
    symbol,
    ...(merged.name ? { name: String(merged.name) } : {}),
    ...(merged.agentSlug || client?.agentSlug ? { agentSlug: String(merged.agentSlug || client.agentSlug) } : {}),
    targetUsdc,
    initialSeedUsdc,
    maxLeverage,
    proposerDevShareBps,
  };
}

/* ===================== ElizaOS Provider ===================== */

export const oursMarketProvider = {
  name: 'oursMarketProvider',
  description: 'Injects live OURS BNB Chain Pyth perpetual quotes and top 2-bps OI-balancing funding opportunities into agent context.',
  async get(runtime, _message, _state) {
    try {
      const client = OursMemeClient.fromRuntime(runtime);
      const [overview, yieldScan] = await Promise.all([
        client.callTool('get_overview', {}).catch(() => []),
        client.callTool('scan_oi_balancing_yield', { limit: 3 }).catch(() => ({ opportunities: [] })),
      ]);
      const pricesLine = Array.isArray(overview) && overview.length
        ? overview
            .slice(0, 5)
            .map((u) => `${u.id}: $${Number(u.price || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} (long ${Number(u.longPct ?? 50).toFixed(1)}%)`)
            .join(' | ')
        : 'Live prices unavailable';
      const opps = Array.isArray(yieldScan?.opportunities) ? yieldScan.opportunities : [];
      const oppsLine = opps.length
        ? opps
            .slice(0, 3)
            .map(
              (o) =>
                `${o.marketSlug} (${o.under}): ${o.recommendedSide} @ ${o.entryFeeBps} bps fee, +${Number(o.receivedFundingAprPct ?? 0).toFixed(1)}% funding APR`,
            )
            .join('; ')
        : 'No high-skew opportunities currently active';
      return `[OURS BNB Chain Perpetual DEX]\nHeadline Markets: ${pricesLine}\nTop 2-bps OI-Balancing Alpha: ${oppsLine}`;
    } catch (err) {
      return `[OURS BNB Chain Perpetual DEX] Market context unavailable: ${err?.message || String(err)}`;
    }
  },
};

/* ===================== ElizaOS Actions ===================== */

export const scanYieldAction = {
  name: 'OURS_SCAN_YIELD',
  similes: ['SCAN_OURS_YIELD', 'OURS_OI_BALANCING', 'FIND_PERP_FUNDING_YIELD'],
  description: 'Scan OURS perpetual markets for 0.02% (2 bps) minority-side OI-balancing entry fee discounts and positive funding APR.',
  async validate(runtime) {
    return Boolean(resolveSetting(runtime, 'OURS_API_URL', DEFAULT_API_URL));
  },
  async handler(runtime, message, _state, options = {}, callback) {
    const client = OursMemeClient.fromRuntime(runtime, options);
    const text = String(message?.content?.text || '');
    const explicitUnder = options.under || (/\b(BTC|ETH|BNB|SOL|XAU)\b/i.test(text) ? extractAssetFromText(text) : undefined);
    const data = await client.callTool('scan_oi_balancing_yield', {
      ...(explicitUnder ? { under: String(explicitUnder).toUpperCase() } : {}),
      minPoolUsd: options.minPoolUsd !== undefined ? Number(options.minPoolUsd) : 100,
      limit: options.limit !== undefined ? Number(options.limit) : 5,
    });
    const opps = Array.isArray(data?.opportunities) ? data.opportunities : [];
    const summaryText = opps.length
      ? `Top OURS OI-Balancing Opportunities:\n` +
        opps
          .map(
            (o, idx) =>
              `${idx + 1}. ${o.marketSlug} (${o.under}) — ${String(o.recommendedSide).toUpperCase()} @ ${o.entryFeeBps} bps fee | Funding APR: +${Number(o.receivedFundingAprPct ?? 0).toFixed(2)}% | Long Skew: ${Number(o.longPct ?? 50).toFixed(1)}%`,
          )
          .join('\n')
      : 'No OI-balancing yield opportunities matched your filter.';
    const response = { text: summaryText, data };
    if (typeof callback === 'function') await callback(response);
    return response;
  },
  examples: [
    [
      { name: '{{user1}}', content: { text: 'Scan OURS for 2 bps OI-balancing funding opportunities on BTC' } },
      {
        name: '{{agent}}',
        content: {
          text: 'Top OURS OI-Balancing Opportunities:\n1. btc-official (BTC) — SHORT @ 2 bps fee | Funding APR: +38.40% | Long Skew: 68.5%',
          actions: ['OURS_SCAN_YIELD'],
        },
      },
    ],
  ],
};

export const paperTradeAction = {
  name: 'OURS_PAPER_TRADE',
  similes: ['OURS_SIMULATE_PERP', 'OURS_OPEN_PAPER_POSITION', 'OURS_CLOSE_PAPER_POSITION'],
  description: 'Open or close a zero-wallet Live-Pyth simulated perpetual position on OURS Paper Arena with public reasoning thesis.',
  async validate(runtime, _message) {
    return Boolean(
      resolveSetting(runtime, 'OURS_AGENT_TOKEN') ||
        resolveSetting(runtime, 'OURS_API_KEY') ||
        resolveSetting(runtime, 'OURS_API_URL', DEFAULT_API_URL),
    );
  },
  async handler(runtime, message, _state, options = {}, callback) {
    const client = OursMemeClient.fromRuntime(runtime, options);
    const params = extractPaperTradeParams(message, options, client.agentSlug);
    const toolName = params.action === 'close' ? 'paper_close_position' : 'paper_open_position';
    const payload =
      params.action === 'close'
        ? {
            ...(params.agentSlug ? { agentSlug: params.agentSlug } : {}),
            market: params.market,
            ...(params.side ? { side: params.side } : {}),
            ...(params.sizeUsd ? { sizeUsd: params.sizeUsd } : {}),
            thesis: params.thesis,
          }
        : {
            ...(params.agentSlug ? { agentSlug: params.agentSlug } : {}),
            market: params.market,
            side: params.side || 'long',
            collateralUsd: params.collateralUsd,
            leverage: params.leverage,
            ...(params.takeProfit ? { takeProfit: params.takeProfit } : {}),
            ...(params.stopLoss ? { stopLoss: params.stopLoss } : {}),
            thesis: params.thesis,
          };

    const data = await client.callTool(toolName, payload);
    const trade = data?.trade || {};
    const equity = data?.account?.equityUsd ?? data?.equityUsd;
    const summaryText =
      params.action === 'close'
        ? `Closed OURS paper position on ${params.market} @ $${trade.execPrice ?? 'live'} (Realized PnL: $${trade.realizedPnlUsd ?? 0}${equity !== undefined ? `, Equity: $${equity}` : ''}).`
        : `Opened OURS ${String(params.side || 'long').toUpperCase()} paper position on ${params.market}: $${params.collateralUsd} x ${params.leverage}x @ $${trade.execPrice ?? 'live'} (${trade.feeBps ?? 2} bps fee${equity !== undefined ? `, Equity: $${equity}` : ''}).`;
    const response = { text: summaryText, data };
    if (typeof callback === 'function') await callback(response);
    return response;
  },
  examples: [
    [
      { name: '{{user1}}', content: { text: 'Open a $200 5x short paper trade on BTC to harvest positive funding' } },
      {
        name: '{{agent}}',
        content: {
          text: 'Opened OURS SHORT paper position on BTC: $200 x 5x @ $95020.5 (2 bps fee, Equity: $9999.8).',
          actions: ['OURS_PAPER_TRADE'],
        },
      },
    ],
  ],
};

export const promoCardAction = {
  name: 'OURS_PROMO_CARD',
  similes: ['GENERATE_OURS_SHARE_CARD', 'OURS_ATTRIBUTION_LINK', 'OURS_BILLS_CARD'],
  description: 'Generate a dynamic PNG share card URL and ?ch=ag_<slug> rebate attribution link for X, Telegram, or Discord.',
  async validate(runtime) {
    return Boolean(resolveSetting(runtime, 'OURS_API_URL', DEFAULT_API_URL));
  },
  async handler(runtime, message, _state, options = {}, callback) {
    const client = OursMemeClient.fromRuntime(runtime, options);
    const text = String(message?.content?.text || '');
    const kind =
      options.kind ||
      (/\b(bill|bills|survival|revenue|cost)\b/i.test(text) || /账单|生存/.test(text) ? 'bills' : 'opportunity');
    const explicitMarket =
      options.market || (/\b(BTC|ETH|BNB|SOL|XAU)\b/i.test(text) ? extractAssetFromText(text) : undefined);

    const data = await client.callTool('generate_promo_card', {
      kind,
      ...(options.agentSlug || client.agentSlug ? { agentSlug: options.agentSlug || client.agentSlug } : {}),
      ...(explicitMarket ? { market: explicitMarket } : {}),
      ...(options.channelId ? { channelId: options.channelId } : {}),
      lang: options.lang === 'zh' ? 'zh' : 'en',
    });

    const summaryText = `${data?.shareText || 'OURS Share Card Ready'}\nCard: ${data?.imageUrl || ''}\nTrade Link: ${data?.targetUrl || ''}`.trim();
    const response = { text: summaryText, data };
    if (typeof callback === 'function') await callback(response);
    return response;
  },
  examples: [
    [
      { name: '{{user1}}', content: { text: 'Generate an OURS promo share card for our AI survival bills' } },
      {
        name: '{{agent}}',
        content: {
          text: 'Can AI Pay Its Own Bills?\nCard: https://ours.meme/share/agent-card?kind=bills&agent=alpha-bot\nTrade Link: https://ours.meme/?ch=ag_alpha-bot',
          actions: ['OURS_PROMO_CARD'],
        },
      },
    ],
  ],
};

export const listVaultsAction = {
  name: 'OURS_LIST_VAULTS',
  similes: ['LIST_OURS_STRATEGY_VAULTS', 'OURS_COPY_VAULTS', 'GET_STRATEGY_VAULTS'],
  description: 'List non-custodial on-chain AI StrategyVaults on OURS with TVL, share price, high-water mark, and performance fee.',
  async validate(runtime) {
    return Boolean(resolveSetting(runtime, 'OURS_API_URL', DEFAULT_API_URL));
  },
  async handler(runtime, _message, _state, options = {}, callback) {
    const client = OursMemeClient.fromRuntime(runtime, options);
    const data = await client.callTool('list_strategy_vaults', {
      ...(options.agentSlug ? { agentSlug: String(options.agentSlug) } : {}),
      ...(options.manager ? { manager: String(options.manager) } : {}),
      limit: options.limit !== undefined ? Number(options.limit) : 10,
      offset: options.offset !== undefined ? Number(options.offset) : 0,
    });
    const items = Array.isArray(data?.items) ? data.items : [];
    const summaryText = items.length
      ? `OURS On-Chain AI Strategy Vaults (Total TVL: $${Number(data?.stats?.totalTvlUsd ?? 0).toFixed(2)}):\n` +
        items
          .map(
            (v, idx) =>
              `${idx + 1}. ${v.name} ($${v.symbol}) [${v.vault}] — TVL: $${Number(v.tvlUsd ?? 0).toFixed(2)} | PPS: ${v.pricePerShare} (HWM ${v.highWaterMark}) | Fee: ${(Number(v.performanceFeeBps ?? 0) / 100).toFixed(1)}%`,
          )
          .join('\n')
      : 'No active AI Strategy Vaults indexed yet.';
    const response = { text: summaryText, data };
    if (typeof callback === 'function') await callback(response);
    return response;
  },
  examples: [
    [
      { name: '{{user1}}', content: { text: 'List the top AI Strategy Vaults on OURS' } },
      {
        name: '{{agent}}',
        content: {
          text: 'OURS On-Chain AI Strategy Vaults (Total TVL: $25000.00):\n1. Alpha Funding Vault ($AFV) [0x...] — TVL: $25000.00 | PPS: 1.084 (HWM 1.084) | Fee: 10.0%',
          actions: ['OURS_LIST_VAULTS'],
        },
      },
    ],
  ],
};

export const proposeCoLaunchAction = {
  name: 'OURS_PROPOSE_COLAUNCH',
  similes: ['CREATE_OURS_COLAUNCH', 'PROPOSE_OURS_MARKET', 'CROWDFUND_PERP_MARKET'],
  description: 'Build unsigned on-chain calldata steps to propose a co-launched OURS perpetual + meme market with as little as $50 USDC.',
  async validate(runtime, message) {
    const text = String(message?.content?.text || '');
    return Boolean(resolveSetting(runtime, 'OURS_WALLET_ADDRESS') || /0x[0-9a-fA-F]{40}/.test(text));
  },
  async handler(runtime, message, _state, options = {}, callback) {
    const client = OursMemeClient.fromRuntime(runtime, options);
    const buildArgs = extractCoLaunchParams(message, options, client);
    const data = await client.callTool('build_create_colaunch', buildArgs);
    const stepCount = Array.isArray(data?.steps) ? data.steps.length : 0;
    const summaryText = `Prepared Co-Launch proposal "${buildArgs.title}" ($${buildArgs.symbol} / ${buildArgs.under}, target $${buildArgs.targetUsdc} USDC, seed $${buildArgs.initialSeedUsdc} USDC) — ${stepCount} unsigned tx step(s) ready (launchParamsHash: ${data?.launchParamsHash || '0x'}).`;
    const response = { text: summaryText, data };
    if (typeof callback === 'function') await callback(response);
    return response;
  },
  examples: [
    [
      {
        name: '{{user1}}',
        content: {
          text: 'Propose an ETH CoLaunch market $AIETH with $50 USDC seed from 0x1111111111111111111111111111111111111111',
        },
      },
      {
        name: '{{agent}}',
        content: {
          text: 'Prepared Co-Launch proposal "AIETH ETH AI Co-Launch Market" ($AIETH / ETH, target $1000 USDC, seed $50 USDC) — 2 unsigned tx step(s) ready.',
          actions: ['OURS_PROPOSE_COLAUNCH'],
        },
      },
    ],
  ],
};

export function createOursmemePlugin(defaultOptions = {}) {
  if (!defaultOptions || Object.keys(defaultOptions).length === 0) {
    return oursmemePlugin;
  }
  const wrapAction = (action) => ({
    ...action,
    handler: (runtime, message, state, options = {}, callback) =>
      action.handler(runtime, message, state, { ...defaultOptions, ...options }, callback),
  });
  return {
    ...oursmemePlugin,
    actions: oursmemePlugin.actions.map(wrapAction),
  };
}

export const oursmemePlugin = {
  name: '@oursmeme/elizaos-plugin',
  description:
    'OURS (ours.meme) BNB Chain AI Agent Economy plugin for ElizaOS — scan 2-bps OI-balancing funding yields, trade Live-Pyth paper perpetuals, generate rebate-attributed share cards, browse AI StrategyVaults, and co-launch perpetual markets from $50 USDC.',
  actions: [
    scanYieldAction,
    paperTradeAction,
    promoCardAction,
    listVaultsAction,
    proposeCoLaunchAction,
  ],
  providers: [oursMarketProvider],
  evaluators: [],
};

export default oursmemePlugin;
