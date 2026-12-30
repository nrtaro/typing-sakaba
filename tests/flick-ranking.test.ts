import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';
import { dailyConditions, defaultPrep, jstDate, rulesFor } from '../src/core/daily';
import { withFlick } from '../src/core/flickStyle';
import { inputStyle, ROMAJI_STYLE } from '../src/core/inputStyle';
import { FLICK_RULESET, RECORD_MAX, RULESET, type ScoreSubmission } from '../src/core/ranking';
import { SHOP } from '../src/core/shopConfig';
import { MobileRankingClient } from '../src/mobile/rankingClient';
import { auditRow, type ScoreRow } from '../worker/audit';
import worker from '../worker/index';
import { botPlay } from './bot';
import { flickPlay, PLAYERS } from './flickBot';

const opened: DatabaseSync[] = [];
afterEach(() => { for (const db of opened.splice(0)) db.close(); });
function database() {
  const sqlite = new DatabaseSync(':memory:');
  opened.push(sqlite);
  const seen: string[] = [];
  for (const file of readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  class Statement {
    constructor(readonly sql: string, readonly args: (string | number | null)[] = []) {}
    bind(...args: (string | number | null)[]) { return new Statement(this.sql, args); }
    execute() {
      seen.push(this.sql);
      const results = sqlite.prepare(this.sql).all(...this.args);
      return { results, success: true, meta: { changes: Number(sqlite.prepare('SELECT changes() AS n').get()!.n) } };
    }
  }
  const db = {
    prepare: (sql: string) => new Statement(sql),
    async batch(list: Statement[]) { sqlite.exec('BEGIN'); try { const r = list.map((s) => s.execute()); sqlite.exec('COMMIT'); return r; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
  } as unknown as D1Database;
  const count = (table: string) => Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n);
  return { db, sqlite, count, seen, env: { DB: db, RANKING_IP_SALT: 'test-only' } };
}

const date = jstDate();
const conds = dailyConditions(date);
const rules = rulesFor(conds, 'normal', date);
const prep = rules.prepBudget > 0 ? defaultPrep(rules) : null;
const submission = (s: ReturnType<typeof flickPlay>, seed: number, ruleset: number): ScoreSubmission => {
  const m = s.summary();
  return { date, difficulty: 'normal', name: '店主', player: '12345678-1234-4123-8123-000000000001', score: m.score, served: m.served, maxCombo: m.maxCombo,
    angry: m.angry, accuracy: m.accuracy, kps: m.kps, conds: conds.map((c) => c.id), seed, record: s.record, prep, ruleset };
};
const flick = withFlick(() => submission(flickPlay(7, 'normal', rules, PLAYERS.mid, { prep }), 7, FLICK_RULESET));
const pc = submission(botPlay(7, 'normal', rules, 5, prep), 7, RULESET);
const post = (value: unknown, query = '', path = 'score') => new Request(`https://game.example/api/daily/${path}${query}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
const boards = async (env: object, query = '') => (await worker.fetch(new Request(`https://game.example/api/daily/top?date=${date}&difficulty=normal&player=${pc.player}${query}`), env)).json() as Promise<{ total: number; top: { score: number }[] }>;

describe('スマホ版とPC版のランキングの分離', () => {
  it('同じ端末IDで両方へ送っても、それぞれの表だけに入る', async () => {
    const { env, count } = database();
    expect(await (await worker.fetch(post(flick, '?platform=flick'), env)).json()).toEqual({ rank: 1, total: 1 });
    expect([count('scores'), count('score_requests'), count('scores_flick'), count('score_requests_flick')]).toEqual([0, 0, 1, 1]);
    expect((await boards(env)).total).toBe(0);
    expect((await worker.fetch(post(pc), env)).status).toBe(200);
    expect([count('scores'), count('scores_flick')]).toEqual([1, 1]);
    expect((await boards(env)).top[0].score).toBe(pc.score);
    expect((await boards(env, '&platform=flick')).top[0].score).toBe(flick.score);
  });

  it('行き先を間違えた記録と、知らない行き先は受け付けない', async () => {
    const { env, count } = database();
    expect((await worker.fetch(post(flick), env)).status).toBe(400);
    expect((await worker.fetch(post(pc, '?platform=flick'), env)).status).toBe(400);
    expect((await worker.fetch(post({ ...flick, ruleset: RULESET }), env)).status).toBe(400);
    expect((await worker.fetch(post(flick, '?platform=tablet'), env)).status).toBe(400);
    expect(count('scores') + count('scores_flick')).toBe(0);
  });

  it('やり直して確かめるので、数字を変えた記録は載らない', async () => {
    const { env } = database();
    expect((await worker.fetch(post({ ...flick, score: flick.score + 1 }, '?platform=flick'), env)).status).toBe(400);
  });

  it('飾りの更新も、回数制限も、もう一方に影響しない', async () => {
    const { env, sqlite } = database();
    await worker.fetch(post(flick, '?platform=flick'), env);
    await worker.fetch(post(pc), env);
    const change = { date, player: pc.player, decoration: {}, name: 'あたらしい' };
    expect(await (await worker.fetch(post(change, '?platform=flick', 'decoration'), env)).json()).toEqual({ updated: 1 });
    expect(sqlite.prepare('SELECT name FROM scores').get()!.name).toBe('店主');
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await worker.fetch(post(change, '?platform=flick', 'decoration'), env)).status;
    expect(last).toBe(429);
    expect((await worker.fetch(post(change, '', 'decoration'), env)).status).toBe(200);
  });

  it('PC版の通信では、スマホ版の表に触らない。計算のあとPC版の設定に戻っている', async () => {
    const { env, seen } = database();
    await worker.fetch(post(pc), env);
    await boards(env);
    expect(seen.some((s) => /flick/.test(s))).toBe(false);
    await worker.fetch(post(flick, '?platform=flick'), env);
    expect(inputStyle).toBe(ROMAJI_STYLE);
    expect(SHOP.seats).toBe(8);
  });

  it('手元の点検でも、スマホ版の決まりでやり直す', () => {
    const row = { id: 1, date, difficulty: 'normal', name: '店主', score: flick.score, served: flick.served, max_combo: flick.maxCombo, angry: flick.angry,
      accuracy: flick.accuracy, kps: flick.kps, seed: flick.seed, record: flick.record, prep: prep && JSON.stringify(prep), created_at: 10 } as ScoreRow;
    expect(auditRow(row, 0, 'flick').status).toBe('ok');
    expect(auditRow({ ...row, score: 1 }, 0, 'flick').status).toBe('mismatch');
    expect(auditRow(row, undefined, 'flick').status).toBe('old');
  });

  it('上限いっぱいの記録（かなは3バイト）も、送る大きさの上限に収まる', () => {
    const record = '1あ'.repeat(RECORD_MAX / 2);
    expect(new TextEncoder().encode(JSON.stringify({ ...flick, record })).length).toBeLessThan(65536);
  });

  it('スマホ版の通信には、必ず行き先と版が付く', async () => {
    const calls: [string, string][] = [];
    const board = { top: [], me: null, total: 0 };
    const c = new MobileRankingClient((async (path: string, init?: RequestInit) => {
      calls.push([path, String(init?.body ?? '')]);
      return new Response(JSON.stringify(path.includes('boards') ? { easy: board, normal: board, hard: board } : path.includes('top') ? board : path.includes('config') ? { turnstile: null } : path.includes('decoration') ? { updated: 1 } : { rank: 1, total: 1 }));
    }) as typeof fetch);
    await c.top(date, 'normal', 'x');
    await c.boards(date, 'x');
    await c.config();
    await c.decorate(date, 'x', { titleFront: null, titleLink: null, titleBack: null, plate: null });
    await c.submit(pc);
    expect(calls).toHaveLength(5);
    expect(calls.every(([p]) => new URL(p, 'https://x').searchParams.get('platform') === 'flick')).toBe(true);
    expect(JSON.parse(calls[4][1]).ruleset).toBe(FLICK_RULESET);
  });
});
