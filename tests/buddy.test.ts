import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import { AppDB, readSnapshot } from '../src/lib/db';
import { loadDemo } from '../src/lib/demo';
import { predict } from '../src/lib/predict';
import { ask } from '../src/lib/chat';
import { buddyContext } from '../src/lib/buddy';
import { parseSpoken } from '../src/lib/spoken';
import { answer, cleanReply, contextText, Limiter, MAX_OUTPUT_TOKENS, MODEL, parseRequest, toMessages } from '../src/server/buddy';
import type { BuddyRequest } from '../src/lib/buddyTypes';

const NOW = '2026-12-13';

async function demoCtx() {
  const d = new AppDB(`buddy${Math.random()}`);
  await d.open();
  await loadDemo(d, NOW);
  const s = await readSnapshot(d);
  return { s, ctx: buddyContext(s, predict(s, '2026-12', NOW), NOW) };
}

describe('money buddy: what leaves the phone', () => {
  it('sends totals only, never merchants or people', async () => {
    const { ctx } = await demoCtx();
    const sent = JSON.stringify(ctx);
    expect(ctx.locked).toBe(true);
    expect(ctx.month).toBe('December 2026');
    expect(ctx.daysLeft).toBe(19);
    expect(ctx.cats.food.spent).toBeGreaterThan(0);
    for (const name of ['Sharma Tapri', 'Swiggy', 'Aman', 'Priya', 'Rahul']) expect(sent).not.toContain(name);
  });

  it('hands questions the offline brain can’t answer to the buddy', async () => {
    const { s } = await demoCtx();
    expect(ask('Kitna bacha hai is mahine?', s, NOW).fallback).toBe(true);
    expect(ask('How can I save ₹2,000 for Goa?', s, NOW).fallback).toBe(true);
    expect(ask('Can I afford ₹1,500 shoes?', s, NOW).fallback).toBeUndefined();
    expect(ask('How much is left?', s, NOW).fallback).toBeUndefined();
  });
});

describe('money buddy: server checks', () => {
  const ok = { messages: [{ role: 'user', text: 'kitna bacha hai?' }], ctx: {} };

  it('accepts a normal question and clamps the numbers', () => {
    const r = parseRequest({ ...ok, ctx: { locked: true, free: 1e12, day: 99, month: 'December 2026', goals: [{ name: '<b>Goa</b> trip', saved: 10, target: -5 }] } }) as BuddyRequest;
    expect(typeof r).toBe('object');
    expect(r.ctx.free).toBe(10_000_000);
    expect(r.ctx.day).toBe(31);
    expect(r.ctx.goals[0]).toEqual({ name: 'b Goa /b trip', saved: 10, target: 0, monthly: 0 });
  });

  it('refuses bad requests', () => {
    expect(parseRequest(null)).toBeTypeOf('string');
    expect(parseRequest({ messages: [] })).toBeTypeOf('string');
    expect(parseRequest({ messages: [{ role: 'system', text: 'hi' }] })).toBeTypeOf('string');
    expect(parseRequest({ messages: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'yo' }] })).toBeTypeOf('string');
    expect(parseRequest({ messages: Array(41).fill({ role: 'user', text: 'x' }) })).toBeTypeOf('string');
  });

  it('cuts long turns and keeps only the last few', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `q${i} ${'x'.repeat(900)}` }));
    const r = parseRequest({ messages: many, ctx: {} }) as BuddyRequest;
    expect(r.messages[0].role).toBe('user');
    expect(r.messages.length).toBeLessThanOrEqual(6);
    expect(r.messages.every((m) => m.text.length <= 400)).toBe(true);
  });

  it('puts the numbers before the latest question, as data', async () => {
    const { ctx } = await demoCtx();
    const msgs = toMessages({ messages: [{ role: 'user', text: 'Where is my money going?' }], ctx });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].content).toMatch(/^<numbers>\n[\s\S]*Still free to spend: ₹[\d,]+[\s\S]*<\/numbers>\n\nWhere is my money going\?$/);
    expect(contextText({ ...ctx, locked: false })).toMatch(/not locked/);
  });

  it('turns markdown into plain text', () => {
    expect(cleanReply('## Plan\n**Save** ₹100 a day\n- skip one Swiggy\n\n\n\nDone')).toBe('Plan\nSave ₹100 a day\n• skip one Swiggy\n\nDone');
  });

  it('rate-limits each caller and the whole instance', () => {
    const l = new Limiter({ perTenMinutes: 2, perDay: 3, tokensPerHour: 1000, instanceTokensPerHour: 5000 });
    const t = 1_000_000;
    expect(l.check('a', t)).toBeNull();
    expect(l.check('a', t + 1)).toBeNull();
    expect(l.check('a', t + 2)).toBeGreaterThan(0); // 2 in 10 minutes
    expect(l.check('a', t + 600_001)).toBeNull();
    expect(l.check('a', t + 1_200_002)).toBeGreaterThan(0); // 3 a day
    l.record('b', 1200, t);
    expect(l.check('b', t + 5)).toBeGreaterThan(0); // token budget
    l.record('c', 5000, t);
    expect(l.check('d', t + 5)).toBe(600); // circuit breaker
  });

  it('asks Claude Opus 5.5 with capped output and returns plain text', async () => {
    let sent: Record<string, unknown> = {};
    const fake = {
      messages: {
        create: async (p: Record<string, unknown>) => {
          sent = p;
          return { stop_reason: 'end_turn', usage: { input_tokens: 700, output_tokens: 90 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '**Bhai**, ₹2,100 bacha hai.' }] };
        },
      },
    } as unknown as Anthropic;
    const out = await answer(fake, { messages: [{ role: 'user', text: 'kitna bacha hai?' }], ctx: parseRequest(ok) instanceof Object ? (parseRequest(ok) as BuddyRequest).ctx : ({} as never) });
    expect(sent.model).toBe(MODEL);
    expect(sent.max_tokens).toBe(MAX_OUTPUT_TOKENS);
    expect(sent.output_config).toEqual({ effort: 'low' });
    expect(out).toEqual({ body: { text: 'Bhai, ₹2,100 bacha hai.' }, status: 200, tokens: 790 });
  });

  it('turns a refusal or a gateway error into a code the app can handle', async () => {
    const req = parseRequest(ok) as BuddyRequest;
    const refusing = { messages: { create: async () => ({ stop_reason: 'refusal', usage: { input_tokens: 5, output_tokens: 0 }, content: [] }) } } as unknown as Anthropic;
    expect((await answer(refusing, req)).body).toEqual({ error: 'declined' });
    const limited = { messages: { create: async () => { throw new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers()); } } } as unknown as Anthropic;
    expect(await answer(limited, req)).toMatchObject({ body: { error: 'busy' }, status: 429 });
    const broke = { messages: { create: async () => { throw new Anthropic.PaymentRequiredError(402, undefined, 'no credits', new Headers()); } } } as unknown as Anthropic;
    expect(await answer(broke, req)).toMatchObject({ body: { error: 'off' }, status: 503 });
  });
});

describe('spoken quick-add', () => {
  it.each([
    ['chai 20', 20, 'Chai'],
    ['paid 250 at Swiggy', 250, 'Swiggy'],
    ['auto ke 80 rupees diye', 80, 'Auto'],
    ['₹1,499 Myntra shoes', 1499, 'Myntra Shoes'],
    ['चाय 20', 20, 'Chai'],
    ['चाय २० रुपये', 20, 'Chai'],
    ['two hundred and fifty for movie', 250, 'Movie'],
    ['fifteen hundred rent', 1500, 'Rent'],
    ['2k shoes', 2000, 'Shoes'],
  ])('“%s” → ₹%d %s', (said, amount, merchant) => {
    expect(parseSpoken(said)).toEqual({ amount, merchant });
  });

  it('needs an amount', () => {
    expect(parseSpoken('chai at the canteen')).toBeNull();
  });
});
