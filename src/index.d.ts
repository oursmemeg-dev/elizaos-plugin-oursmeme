export interface ElizaRuntimeLike {
  getSetting?(key: string): string | undefined | null;
  fetch?: typeof fetch;
}

export interface ElizaMemoryLike {
  userId?: string;
  agentId?: string;
  roomId?: string;
  content: {
    text?: string;
    [key: string]: unknown;
  };
}

export interface ElizaActionResponse {
  text: string;
  data?: unknown;
}

export type ElizaHandlerCallback = (response: ElizaActionResponse) => Promise<unknown> | unknown;

export interface ElizaAction {
  name: string;
  similes: string[];
  description: string;
  validate(runtime: ElizaRuntimeLike, message: ElizaMemoryLike, state?: unknown): Promise<boolean>;
  handler(
    runtime: ElizaRuntimeLike,
    message: ElizaMemoryLike,
    state?: unknown,
    options?: Record<string, unknown>,
    callback?: ElizaHandlerCallback,
  ): Promise<ElizaActionResponse>;
  examples: Array<Array<{ name: string; content: { text: string; actions?: string[] } }>>;
}

export interface ElizaProvider {
  name?: string;
  description?: string;
  get(runtime: ElizaRuntimeLike, message?: ElizaMemoryLike, state?: unknown): Promise<string>;
}

export interface ElizaPlugin {
  name: '@oursmeme/elizaos-plugin';
  description: string;
  actions: ElizaAction[];
  providers: ElizaProvider[];
  evaluators: unknown[];
}

export interface OursMemeClientOptions {
  apiUrl?: string;
  agentToken?: string;
  apiKey?: string;
  agentSlug?: string;
  walletAddress?: string;
  fetchImpl?: typeof fetch;
}

export declare class OursMemeClient {
  apiUrl: string;
  agentToken?: string;
  apiKey?: string;
  agentSlug?: string;
  walletAddress?: string;
  constructor(opts?: OursMemeClientOptions);
  static fromRuntime(runtime?: ElizaRuntimeLike, overrides?: OursMemeClientOptions): OursMemeClient;
  headers(): Record<string, string>;
  callTool<T = unknown>(toolName: string, args?: Record<string, unknown>): Promise<T>;
}

export declare function extractAssetFromText(text?: string, fallback?: string): string;
export declare function extractPaperTradeParams(
  message: ElizaMemoryLike,
  options?: Record<string, unknown>,
  defaultSlug?: string,
): Record<string, unknown>;
export declare function extractCoLaunchParams(
  message: ElizaMemoryLike,
  options?: Record<string, unknown>,
  client?: OursMemeClient,
): Record<string, unknown>;

export declare const oursMarketProvider: ElizaProvider;
export declare const scanYieldAction: ElizaAction;
export declare const paperTradeAction: ElizaAction;
export declare const promoCardAction: ElizaAction;
export declare const listVaultsAction: ElizaAction;
export declare const proposeCoLaunchAction: ElizaAction;
export declare function createOursmemePlugin(defaultOptions?: OursMemeClientOptions): ElizaPlugin;
export declare const oursmemePlugin: ElizaPlugin;
export default oursmemePlugin;
