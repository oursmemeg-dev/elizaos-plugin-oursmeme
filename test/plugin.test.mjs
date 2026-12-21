import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import oursmemePlugin, {
  OursMemeClient,
  createOursmemePlugin,
  extractCoLaunchParams,
  extractPaperTradeParams,
  oursMarketProvider,
} from '../src/index.mjs';

test('oursmemePlugin conforms strictly to @elizaos/core Plugin interface', () => {
  assert.equal(oursmemePlugin.name, '@oursmeme/elizaos-plugin');
  assert.equal(typeof oursmemePlugin.description, 'string');
  assert.ok(oursmemePlugin.description.length > 20);
  assert.deepEqual(
    oursmemePlugin.actions.map((a) => a.name),
    [
      'OURS_SCAN_YIELD',
      'OURS_PAPER_TRADE',
      'OURS_PROMO_CARD',
      'OURS_LIST_VAULTS',
      'OURS_PROPOSE_COLAUNCH',
    ],
  );
  assert.equal(oursmemePlugin.providers.length, 1);
  assert.equal(oursmemePlugin.providers[0], oursMarketProvider);
  assert.deepEqual(oursmemePlugin.evaluators, []);

  for (const action of oursmemePlugin.actions) {
    assert.equal(typeof action.validate, 'function');
    assert.equal(typeof action.handler, 'function');
    assert.ok(Array.isArray(action.similes) && action.similes.length > 0);
    assert.ok(Array.isArray(action.examples) && action.examples.length > 0);
  }
});

test('natural-language parameter extraction parses paper trades and colaunch proposals accurately', () => {
  const openParams = extractPaperTradeParams(
    { content: { text: 'Open a $250 10x short on ETH to capture positive funding' } },
    {},
    'eliza-alpha',
  );
  assert.equal(openParams.action, 'open');
  assert.equal(openParams.market, 'ETH');
  assert.equal(openParams.side, 'short');
  assert.equal(openParams.collateralUsd, 250);
  assert.equal(openParams.leverage, 10);
  assert.equal(openParams.agentSlug, 'eliza-alpha');

  const closeParams = extractPaperTradeParams(
    { content: { text: 'Close my SOL long position now' } },
    {},
    'eliza-alpha',
  );
  assert.equal(closeParams.action, 'close');
  assert.equal(closeParams.market, 'SOL');
  assert.equal(closeParams.side, 'long');

  const colaunchParams = extractCoLaunchParams(
    {
      content: {
        text: 'Propose XAU market $GOLD50 from 0x1111111111111111111111111111111111111111',
      },
    },
    { targetUsdc: 1200, initialSeedUsdc: 60 },
    new OursMemeClient({ agentSlug: 'eliza-alpha' }),
  );
  assert.equal(colaunchParams.account, '0x1111111111111111111111111111111111111111');
  assert.equal(colaunchParams.under, 'XAU');
  assert.equal(colaunchParams.symbol, 'GOLD50');
  assert.equal(colaunchParams.targetUsdc, 1200);
  assert.equal(colaunchParams.initialSeedUsdc, 60);
  assert.equal(colaunchParams.agentSlug, 'eliza-alpha');
});

test('end-to-end execution of all 5 ElizaOS actions and oursMarketProvider against local HTTP server', async (t) => {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const toolName = (req.url || '').split('/agent/tools/')[1] || '';
      requests.push({ toolName, headers: req.headers, body });
      res.writeHead(200, { 'Content-Type': 'application/json' });

      if (toolName === 'get_overview') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: [{ id: 'BTC', price: 96500, longPct: 67.2 }],
          }),
        );
        return;
      }
      if (toolName === 'scan_oi_balancing_yield') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: {
              opportunities: [
                {
                  marketSlug: 'btc-official',
                  under: 'BTC',
                  recommendedSide: 'short',
                  entryFeeBps: 2,
                  receivedFundingAprPct: 42.5,
                  longPct: 67.2,
                },
              ],
            },
          }),
        );
        return;
      }
      if (toolName === 'paper_open_position') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: {
              trade: { execPrice: 96480.25, feeBps: 2 },
              account: { equityUsd: 9999.6 },
            },
          }),
        );
        return;
      }
      if (toolName === 'generate_promo_card') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: {
              kind: body.kind,
              shareText: 'AI Survival Coverage: 145%',
              imageUrl: 'https://ours.meme/share/agent-card?kind=bills&agent=eliza-bot',
              targetUrl: 'https://ours.meme/?ch=ag_eliza-bot',
            },
          }),
        );
        return;
      }
      if (toolName === 'list_strategy_vaults') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: {
              factoryAddress: '0x0000000000000000000000000000000000000501',
              stats: { totalVaults: 1, totalTvlUsd: 18500, avgPerformanceFeeBps: 1000 },
              items: [
                {
                  vault: '0x0000000000000000000000000000000000000601',
                  name: 'Eliza Funding Vault',
                  symbol: 'EFV',
                  tvlUsd: 18500,
                  pricePerShare: 1.12,
                  highWaterMark: 1.12,
                  performanceFeeBps: 1000,
                },
              ],
            },
          }),
        );
        return;
      }
      if (toolName === 'build_create_colaunch') {
        res.end(
          JSON.stringify({
            code: 0,
            msg: 'success',
            data: {
              launchParamsHash: '0x' + 'cd'.repeat(32),
              steps: [
                { step: 1, to: '0x0000000000000000000000000000000000000001', data: '0x095ea7b3', value: '0' },
                { step: 2, to: '0x0000000000000000000000000000000000000502', data: '0x12345678', value: '0' },
              ],
            },
          }),
        );
        return;
      }
      res.end(JSON.stringify({ code: 0, msg: 'success', data: {} }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const port = server.address().port;

  const settings = {
    OURS_API_URL: `http://127.0.0.1:${port}/api`,
    OURS_AGENT_TOKEN: 'oak_' + 'aa'.repeat(24),
    OURS_API_KEY: 'mpk_test_12345',
    OURS_AGENT_SLUG: 'eliza-bot',
    OURS_WALLET_ADDRESS: '0x1111111111111111111111111111111111111111',
  };
  const runtime = {
    getSetting: (k) => settings[k],
  };

  const plugin = createOursmemePlugin();

  // 1. Provider context
  const providerCtx = await oursMarketProvider.get(runtime);
  assert.match(providerCtx, /Headline Markets: BTC: \$96,500/);
  assert.match(providerCtx, /btc-official \(BTC\): short @ 2 bps fee/);

  // 2. OURS_SCAN_YIELD
  const scanAction = plugin.actions.find((a) => a.name === 'OURS_SCAN_YIELD');
  assert.equal(await scanAction.validate(runtime, { content: { text: 'scan yield' } }), true);
  let cbPayload = null;
  const scanRes = await scanAction.handler(
    runtime,
    { content: { text: 'Scan BTC funding yield' } },
    {},
    {},
    (r) => {
      cbPayload = r;
    },
  );
  assert.match(scanRes.text, /42\.50%/);
  assert.equal(cbPayload.text, scanRes.text);

  // 3. OURS_PAPER_TRADE
  const tradeAction = plugin.actions.find((a) => a.name === 'OURS_PAPER_TRADE');
  const tradeRes = await tradeAction.handler(
    runtime,
    { content: { text: 'Open $150 5x short on BTC' } },
    {},
    {},
  );
  assert.match(tradeRes.text, /Opened OURS SHORT paper position on BTC: \$150 x 5x/);

  // 4. OURS_PROMO_CARD
  const cardAction = plugin.actions.find((a) => a.name === 'OURS_PROMO_CARD');
  const cardRes = await cardAction.handler(
    runtime,
    { content: { text: 'Share our AI bills coverage card' } },
    {},
    {},
  );
  assert.match(cardRes.text, /ch=ag_eliza-bot/);

  // 5. OURS_LIST_VAULTS
  const vaultsAction = plugin.actions.find((a) => a.name === 'OURS_LIST_VAULTS');
  const vaultsRes = await vaultsAction.handler(runtime, { content: { text: 'list vaults' } }, {}, {});
  assert.match(vaultsRes.text, /Eliza Funding Vault \(\$EFV\)/);

  // 6. OURS_PROPOSE_COLAUNCH
  const colaunchAction = plugin.actions.find((a) => a.name === 'OURS_PROPOSE_COLAUNCH');
  assert.equal(await colaunchAction.validate(runtime, { content: { text: 'propose' } }), true);
  const colaunchRes = await colaunchAction.handler(
    runtime,
    { content: { text: 'Propose BTC market $ELIZABTC' } },
    {},
    { targetUsdc: 800, initialSeedUsdc: 50 },
  );
  assert.match(colaunchRes.text, /2 unsigned tx step\(s\) ready/);

  // Verify auth headers forwarded
  const paperReq = requests.find((r) => r.toolName === 'paper_open_position');
  assert.equal(paperReq.headers['x-agent-token'], settings.OURS_AGENT_TOKEN);
  assert.equal(paperReq.headers['x-api-key'], settings.OURS_API_KEY);
});
