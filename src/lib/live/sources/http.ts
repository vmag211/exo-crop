// Shared HTTP helpers for every live data fetcher.
// Server-side only by intent (no browser code imports this), but it uses nothing but the
// global fetch, so it has no framework dependency and compiles to plain CommonJS for smoke tests.

import type { Source } from "../../types";

/** A generic client id. Public services ask for one; it carries no person's name or contact. */
export const USER_AGENT = "ExoCrop/1.0 (NASA Space Apps 2026 demo)";

export type SourceErrorCode = "timeout" | "http" | "parse" | "tls" | "network";

/** Why a service call failed, in one of five buckets. The message is a short plain sentence. */
export class SourceError extends Error {
  code: SourceErrorCode;
  status?: number;
  timeoutMs?: number;
  constructor(code: SourceErrorCode, message: string, extra: { status?: number; timeoutMs?: number } = {}) {
    super(message);
    this.name = "SourceError";
    this.code = code;
    this.status = extra.status;
    this.timeoutMs = extra.timeoutMs;
  }
}

export type FetchOptions = {
  timeoutMs: number;
  method?: "GET" | "POST";
  body?: string;
  headers?: Record<string, string>;
  /** Optional outer deadline shared by several calls (a whole-lookup budget); the call stops when it fires. */
  signal?: AbortSignal;
};

/** Result of one source: data plus where it came from, or the plain reason it is missing. */
export type Fetched<T> = { ok: true; data: T; source: Source } | { ok: false; source: Source; reason: string };

const TLS_HINTS = [
  "SELF_SIGNED_CERT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT",
  "CERT_",
  "ERR_TLS",
  "ERR_SSL",
  "DEPTH_ZERO_SELF_SIGNED",
  "HOSTNAME_MISMATCH",
  "ERR_CERT",
];

function causeText(err: unknown): string {
  const parts: string[] = [];
  let cur: unknown = err;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur instanceof Error) {
      parts.push(cur.message);
      const code = (cur as { code?: unknown }).code;
      if (typeof code === "string") parts.push(code);
      cur = (cur as { cause?: unknown }).cause;
    } else {
      parts.push(String(cur));
      break;
    }
  }
  return parts.join(" ");
}

function classify(err: unknown, timeoutMs: number): SourceError {
  if (err instanceof SourceError) return err;
  const name = (err as { name?: unknown } | null)?.name;
  if (name === "TimeoutError" || name === "AbortError") {
    return new SourceError("timeout", `The service did not answer within ${Math.round(timeoutMs / 1000)} s.`, { timeoutMs });
  }
  const text = causeText(err);
  if (TLS_HINTS.some((hint) => text.includes(hint))) {
    return new SourceError("tls", "The service's security certificate could not be verified.");
  }
  return new SourceError("network", "The service could not be reached.");
}

async function request(url: string, opts: FetchOptions, accept: string): Promise<string> {
  const timeoutMs = opts.timeoutMs;
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      body: opts.body,
      headers: { "user-agent": USER_AGENT, accept, ...opts.headers },
      signal,
      // No cache option on purpose: with Cache Components a fetch is live unless it runs inside a "use cache"
      // scope, and the caller decides how long to cache the finished analysis there.
    });
  } catch (err) {
    throw classify(err, timeoutMs);
  }
  if (!res.ok) {
    // Drain the body so the connection is released; ignore errors.
    try {
      await res.arrayBuffer();
    } catch {
      /* ignore */
    }
    throw new SourceError("http", `The service answered with an error (HTTP ${res.status}).`, { status: res.status });
  }
  try {
    return await res.text();
  } catch (err) {
    throw classify(err, timeoutMs);
  }
}

/** GET or POST a URL and parse the body as JSON. Throws SourceError on timeout, non-2xx, bad JSON or network trouble. */
export async function fetchJson(url: string, opts: FetchOptions): Promise<unknown> {
  const text = await request(url, opts, "application/json");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SourceError("parse", "The service answered with something that is not JSON.");
  }
}

/** GET or POST a URL and return the body as text. Same errors as fetchJson, without the JSON step. */
export async function fetchText(url: string, opts: FetchOptions): Promise<string> {
  return request(url, opts, "text/plain, text/xml, application/json, */*");
}

/** One plain sentence for a failed call, such as "NASA POWER did not answer within 15 s." */
export function describeFailure(err: unknown, label: string): string {
  if (!(err instanceof SourceError)) return `${label} could not be read.`;
  switch (err.code) {
    case "timeout":
      return err.timeoutMs ? `${label} did not answer within ${Math.round(err.timeoutMs / 1000)} s.` : `${label} did not answer in time.`;
    case "http":
      return `${label} answered with an error${err.status ? ` (HTTP ${err.status})` : ""}.`;
    case "parse":
      return `${label} answered with something that could not be read.`;
    case "tls":
      return `${label} could not be reached securely: its certificate did not verify.`;
    default:
      return `${label} could not be reached.`;
  }
}

/**
 * Run one source lookup and never throw.
 * `run` returns the data, or null when the service answered but has nothing for this place.
 * One console.warn per failed source, with the reason.
 */
export async function settle<T>(source: Source, run: () => Promise<T | null>, label: string): Promise<Fetched<T>> {
  try {
    const data = await run();
    if (data === null || data === undefined) {
      return { ok: false, source, reason: `${label} has no data for this place.` };
    }
    return { ok: true, data, source };
  } catch (err) {
    const reason = describeFailure(err, label);
    console.warn(`[live] ${reason}`);
    return { ok: false, source, reason };
  }
}

/** A failed result, without a network call (bad input, outside coverage). */
export function unavailable<T>(source: Source, reason: string): Fetched<T> {
  return { ok: false, source, reason };
}

/** True for a usable latitude and longitude. */
export function validPoint(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
