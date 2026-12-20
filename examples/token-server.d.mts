export interface TokenServerAddress {
  port: number;
  address?: string;
  family?: string;
}

export interface TokenServerInstance {
  listen(port: number, hostname?: string, listeningListener?: () => void): this;
  address(): TokenServerAddress | string | null;
  close(callback?: (err?: Error) => void): this;
}

export const ALLOWED_API_HOSTS: Set<string>;
export function isAllowedOrigin(origin: string): boolean;
export function resolveTargetHost(requestedHost: unknown, defaultHost?: string): string;
export function clampTtlSeconds(rawTtl: unknown, defaultTtl?: number): number;
export function maskSecretInError(text: unknown, apiKey?: string): string;

export interface CreateTokenServerOptions {
  apiKey: string;
  apiHost?: string;
  defaultTtlSeconds?: number;
  fetchImpl?: typeof fetch;
}

export function createTokenServer(options: CreateTokenServerOptions): TokenServerInstance;
