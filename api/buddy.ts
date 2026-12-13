// Vercel Function: POST /api/buddy. The AI money buddy for questions the offline brain can't answer.
// SECURITY: LLM01/LLM10 (Endpoint Hardening) | Level B (Moderate), adapted for an app without
// accounts | pattern: token_budget_limiter | applied by: llm-secure-patterns v1.0.0 / LLM Endpoint
// Hardening | 2026-12-13. Gap: no sign-in exists, so limits are per IP and per instance; the hard
// spend cap is an AI Gateway budget on the project.
import Anthropic from '@anthropic-ai/sdk';
import { getVercelOidcToken } from '@vercel/oidc';
import { BUDDY_LIMITS } from '../src/lib/buddyTypes.js';
import { answer, Limiter, parseRequest } from '../src/server/buddy.js';

const client = new Anthropic({
  baseURL: 'https://ai-gateway.vercel.sh',
  // AI Gateway: a key for local runs, otherwise the deployment's own OIDC token (no key to manage)
  apiKey: async () => process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken()),
  timeout: 25_000,
  maxRetries: 1,
});
const limiter = new Limiter();

// The Android app serves the same pages from https://localhost inside its WebView.
const APP_ORIGIN = 'https://localhost';
const cors = { 'access-control-allow-origin': APP_ORIGIN, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/** SECURITY: only the app's own pages (the site itself, or the Android app) may call this. */
function allowed(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin) return true;
  if (origin === APP_ORIGIN) return true;
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function OPTIONS(request: Request) {
  if (request.headers.get('origin') !== APP_ORIGIN) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: cors });
}

export async function POST(request: Request) {
  const h = request.headers.get('origin') === APP_ORIGIN ? cors : {};
  if (!allowed(request)) return json({ error: 'bad' }, 403, h);
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json({ error: 'bad' }, 415, h);

  // SECURITY: LLM10 input cap before parsing
  const raw = await request.text();
  if (raw.length > BUDDY_LIMITS.bodyBytes) return json({ error: 'bad' }, 413, h);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'bad' }, 400, h);
  }
  const req = parseRequest(body);
  if (typeof req === 'string') return json({ error: 'bad' }, 400, h);

  // SECURITY: LLM10 request, token and instance budgets
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim();
  const wait = limiter.check(ip);
  if (wait !== null) return json({ error: 'busy', retryAfter: wait }, 429, { ...h, 'retry-after': String(wait) });

  const started = Date.now();
  try {
    const out = await answer(client, req);
    limiter.record(ip, out.tokens);
    // SECURITY: log sizes and outcome only, never the question or the numbers
    console.log(JSON.stringify({ buddy: out.status, tokens: out.tokens, ms: Date.now() - started, reason: out.reason }));
    return json(out.body, out.status, h);
  } catch (e) {
    console.error(JSON.stringify({ buddy: 500, error: (e as Error).name, ms: Date.now() - started }));
    return json({ error: 'off' }, 503, h);
  }
}

export function GET() {
  return json({ error: 'bad' }, 405, { allow: 'POST' });
}
