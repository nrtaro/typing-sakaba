import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';
import { dailyConditions, defaultPrep, jstDate, rulesFor } from '../src/core/daily';
import { botPlay } from './bot';
import { checkTurnstile } from '../worker/turnstile';
import { auditRow, type ScoreRow } from '../worker/audit';
import { RULESET, type ScoreSubmission } from '../src/core/ranking';
import worker from '../worker/index';
import { readBoard, submitScore } from '../worker/repository';

// D1で使うSQLを実際のSQLiteで実行する（DB結果を決め打ちするモックではない）。
const opened: DatabaseSync[] = [];
function database() {
  const sqlite = new DatabaseSync(':memory:');
  opened.push(sqlite);
  // 本番と同じく、マイグレーションを番号の順にすべて当てる
  for (const file of readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  class Statement {
    constructor(readonly sql: string, readonly args: (string | number | null)[] = []) {}
    bind(...args: (string | number | null)[]) { return new Statement(this.sql, args); }
    execute() {
      const statement = sqlite.prepare(this.sql);
      const results = statement.all(...this.args);
      return { results, success: true, meta: { changes: Number(sqlite.prepare('SELECT changes() AS n').get()!.n) } };
    }
  }
  const db = {
    prepare: (sql: string) => new Statement(sql),
    async batch(statements: Statement[]) {
      sqlite.exec('BEGIN');
      try { const result = statements.map(s => s.execute()); sqlite.exec('COMMIT'); return result; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  } as unknown as D1Database;
  return { db, sqlite };
}
afterEach(() => { for (const db of opened.splice(0)) db.close(); });
const player = (n: number) => `12345678-1234-4123-8123-${String(n).padStart(12, '0')}`;
function score(n = 1, points = 1000): ScoreSubmission {
  return { date: jstDate(), difficulty: 'normal', name: `店主${n}`, player: player(n), score: points,
    served: 30, maxCombo: 20, angry: 0, accuracy: 1, kps: 5, conds: dailyConditions(jstDate()).map(c => c.id),
    seed: 1, record: '', prep: null, ruleset: RULESET };
}
/** 今日のお題で実際にボットが遊んだ記録（サーバーがやり直して確かめられる本物の記録） */
const plays = new Map<number, ScoreSubmission>();
function realScore(n = 1): ScoreSubmission {
  const cached = plays.get(n);
  if (cached) return { ...cached };
  const date = jstDate();
  const rules = rulesFor(dailyConditions(date), 'normal', date);
  const prep = rules.prepBudget > 0 ? defaultPrep(rules) : null;
  const s = botPlay(100 + n, 'normal', rules, 5, prep);
  const m = s.summary();
  const value: ScoreSubmission = { date, difficulty: 'normal', name: `店主${n}`, player: player(n),
    score: m.score, served: m.served, maxCombo: m.maxCombo, angry: m.angry, accuracy: m.accuracy, kps: m.kps,
    conds: dailyConditions(date).map(c => c.id), seed: 100 + n, record: s.record, prep, ruleset: RULESET };
  plays.set(n, value);
  return { ...value };
}

describe('D1ランキングの保存と順位', () => {
  it('自己ベストだけを保存し、低い記録や同点で名前も書き換えない', async () => {
    const { db } = database();
    await submitScore(db, score(), 'ip', 1000);
    await submitScore(db, { ...score(1, 500), name: '低い記録' }, 'ip', 1001);
    await submitScore(db, { ...score(), name: '同点' }, 'ip', 1002);
    expect(await readBoard(db, jstDate(), 'normal', player(1))).toEqual({ top: [{ rank: 1, name: '店主1', score: 1000 }], me: { rank: 1, score: 1000 }, total: 1 });
    await submitScore(db, { ...score(1, 2000), name: '更新' }, 'ip', 1003);
    expect((await readBoard(db, jstDate(), 'normal', player(1))).top[0]).toEqual({ rank: 1, name: '更新', score: 2000 });
  });
  it('同点は1位、1位、3位とし、上位5人と圏外の自分を返す', async () => {
    const { db } = database();
    for (const [i, points] of [9000, 9000, 8000, 7000, 6000, 5000].entries()) await submitScore(db, score(i + 1, points), 'ip', 1000 + i);
    const board = await readBoard(db, jstDate(), 'normal', player(6));
    expect(board.top.map(s => s.rank)).toEqual([1, 1, 3, 4, 5]);
    expect(board.top.map(s => s.name)).toEqual(['店主1', '店主2', '店主3', '店主4', '店主5']);
    expect(board.me).toEqual({ rank: 6, score: 5000 });
    expect(board.total).toBe(6);
    expect(JSON.stringify(board)).not.toContain(player(1));
  });
  it('日付と難易度を混ぜない', async () => {
    const { db } = database();
    await submitScore(db, score(), 'ip', 1000);
    await submitScore(db, { ...score(), date: '2026-01-01' }, 'ip', 1001);
    await submitScore(db, { ...score(), difficulty: 'hard' }, 'ip', 1002);
    expect((await readBoard(db, jstDate(), 'easy', player(1))).total).toBe(0);
    expect((await readBoard(db, jstDate(), 'normal', player(2))).me).toBeNull();
    expect((await readBoard(db, jstDate(), 'normal', player(1))).total).toBe(1);
  });
  it('同時送信でも同じIPの11回目を拒否する', async () => {
    const { db, sqlite } = database();
    const results = await Promise.allSettled(Array.from({ length: 11 }, (_, i) => submitScore(db, score(i + 1), 'ip', 1000)));
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(10);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM scores').get()!.n).toBe(10);
  });
  it('IPを変えても端末IDで制限し、低い記録も送信回数に含める', async () => {
    const { db } = database();
    for (let i = 0; i < 10; i++) await submitScore(db, score(1, 1000 - i), `ip${i}`, 1000);
    await expect(submitScore(db, score(1, 2000), 'new-ip', 1599)).rejects.toThrow('送信');
    expect((await readBoard(db, jstDate(), 'normal', player(1))).me?.score).toBe(1000);
    await expect(submitScore(db, score(1, 2000), 'new-ip', 1600)).resolves.toEqual({ rank: 1, total: 1 });
  });
});

describe('WorkerのAPI', () => {
  const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://game.example/api/daily/score', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', ...headers }, body: JSON.stringify(body),
  });
  it('記録を受け付け、上位と自分の順位を返し、生のIPを保存しない', async () => {
    const { db, sqlite } = database();
    const env = { DB: db, RANKING_IP_SALT: 'test-only-secret' };
    const sent = realScore();
    const result = await worker.fetch(post(sent), env);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ rank: 1, total: 1 });
    const board = await worker.fetch(new Request(`https://game.example/api/daily/top?date=${jstDate()}&difficulty=normal&player=${player(1)}`), env);
    expect(await board.json()).toEqual({ top: [{ name: '店主1', score: sent.score, rank: 1 }], me: { rank: 1, score: sent.score }, total: 1 });
    const hash = sqlite.prepare('SELECT ip_hash FROM scores').get()!.ip_hash;
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain('192.0.2.1');
    expect(result.headers.get('Cache-Control')).toContain('no-store');
  });
  it('無効な記録を保存しない', async () => {
    const { db } = database();
    const response = await worker.fetch(post({ ...score(), score: 999999 }), { DB: db, RANKING_IP_SALT: 'secret' });
    expect(response.status).toBe(400);
    expect((await readBoard(db, jstDate(), 'normal', null)).total).toBe(0);
  });
  it('遊んだ記録とずれた成績は、やり直して見つけて保存しない', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    const real = realScore();
    for (const bad of [{ score: real.score + 10 }, { served: real.served + 1 }, { seed: real.seed + 1 }, { record: real.record.slice(0, real.record.length >> 1).replace(/\d+$/, '') }]) {
      const response = await worker.fetch(post({ ...real, ...bad }), env);
      expect(response.status).toBe(400);
    }
    expect((await readBoard(db, jstDate(), 'normal', null)).total).toBe(0);
    // やり直しを止めているときは、数字の確認だけで受け付ける（処理時間の逃げ道）
    expect((await worker.fetch(post({ ...real, score: real.score + 10 }), { ...env, RANKING_REPLAY: 'off' })).status).toBe(200);
  });
  it('Turnstile のキーがそろっているときは、確認の印がないと受け付けない', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret', TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET: 'secret' };
    expect((await worker.fetch(post(realScore()), env)).status).toBe(403);
    const config = await worker.fetch(new Request('https://game.example/api/daily/config'), env);
    expect(await config.json()).toEqual({ turnstile: 'site' });
    const off = await worker.fetch(new Request('https://game.example/api/daily/config'), { DB: db, TURNSTILE_SITE_KEY: 'site' });
    expect(await off.json()).toEqual({ turnstile: null });
  });
  it('回数を超えると429を返す', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    for (let i = 0; i < 10; i++) expect((await worker.fetch(post(realScore()), env)).status).toBe(200);
    expect((await worker.fetch(post(realScore()), env)).status).toBe(429);
  });
  it('他のサイトからの送信を拒否する', async () => {
    const { db } = database();
    expect((await worker.fetch(post(score(), { Origin: 'https://other.example' }), { DB: db, RANKING_IP_SALT: 'secret' })).status).toBe(403);
  });
  it('PLiCyのランキング通信にのみCORSを返す', async () => {
    const origin = 'https://html5.plicy.net';
    const url = 'https://game.example/api/daily/score';
    const preflight = (requestOrigin: string) => worker.fetch(new Request(url, {
      method: 'OPTIONS', headers: { Origin: requestOrigin, 'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type' },
    }), {});
    const allowed = await preflight(origin);
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect((await preflight('https://other.example')).headers.has('Access-Control-Allow-Origin')).toBe(false);
    const config = await worker.fetch(new Request('https://game.example/api/daily/config', { headers: { Origin: origin } }), {});
    expect(config.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    const notRanking = await worker.fetch(new Request('https://game.example/api/other', { headers: { Origin: origin } }), {});
    expect(notRanking.headers.has('Access-Control-Allow-Origin')).toBe(false);
  });
  it('PLiCyからの送信は同じ配信元で発行されたランキング用の本人確認を必須にする', async () => {
    const { db } = database();
    const origin = 'https://html5.plicy.net';
    const env = { DB: db, RANKING_IP_SALT: 'test-only', TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET: 'test-only' };
    const headers = { Origin: origin, 'Sec-Fetch-Site': 'cross-site' };
    const send = () => worker.fetch(post({ ...realScore(), turnstile: 'test-token' }, headers), env);
    const siteverify = vi.spyOn(globalThis, 'fetch');
    try {
      siteverify.mockResolvedValueOnce(Response.json({ success: true, action: 'ranking', hostname: 'other.example' }));
      expect((await send()).status).toBe(403);
      siteverify.mockResolvedValueOnce(Response.json({ success: true, action: 'ranking', hostname: 'html5.plicy.net' }));
      const receipt = await send();
      expect(receipt.status).toBe(200);
      expect(receipt.headers.get('Access-Control-Allow-Origin')).toBe(origin);
      expect(await receipt.json()).toEqual({ rank: 1, total: 1 });
      const disabled = await worker.fetch(post(realScore(2), headers), { ...env, TURNSTILE_SECRET: undefined });
      expect(disabled.status).toBe(503);
    } finally {
      siteverify.mockRestore();
    }
  });
  it('本文が大きすぎると拒否する', async () => {
    const { db } = database();
    expect((await worker.fetch(post({ extra: 'x'.repeat(70000) }), { DB: db, RANKING_IP_SALT: 'secret' })).status).toBe(413);
  });
  it('DBや秘密値の準備前は503でゲームに戻れる', async () => {
    expect((await worker.fetch(post(score()), {})).status).toBe(503);
    const { db } = database();
    expect((await worker.fetch(post(score()), { DB: db })).status).toBe(503);
  });
  it('壊れたJSONと不正な検索条件にJSONエラーを返す', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    const bad = new Request('https://game.example/api/daily/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
    expect((await worker.fetch(bad, env)).status).toBe(400);
    expect((await worker.fetch(new Request('https://game.example/api/daily/top?date=2026-02-30&difficulty=normal'), env)).status).toBe(400);
  });
  it('API以外は静的アセットに渡す', async () => {
    const response = await worker.fetch(new Request('https://game.example/'), { ASSETS: { fetch: async () => new Response('static-game') } });
    expect(await response.text()).toBe('static-game');
  });
});

describe('Turnstile の確認', () => {
  const ok = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
  it('Cloudflare が成功と答えたときだけ通す', async () => {
    expect(await checkTurnstile('s', 'token', '192.0.2.1', ok({ success: true, action: 'ranking' }))).toBe(true);
    expect(await checkTurnstile('s', 'token', null, ok({ success: false }))).toBe(false);
    expect(await checkTurnstile('s', 'token', null, ok({ success: true, action: 'login' }))).toBe(false);
    expect(await checkTurnstile('s', '', null, ok({ success: true }))).toBe(false);
    expect(await checkTurnstile('s', 'token', null, (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe('記録を残して、あとから手元で確かめる', () => {
  const post = (body: unknown) => new Request('https://game.example/api/daily/score', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.9' }, body: JSON.stringify(body),
  });
  const rows = (sqlite: DatabaseSync) => sqlite.prepare('SELECT * FROM scores ORDER BY id').all() as unknown as ScoreRow[];

  it('遊んだ記録を自己ベストと一緒に残し、本物は「一致」、書き換えた成績は「一致しない」', async () => {
    const { db, sqlite } = database();
    // 無料プランの設定（やり直しなし）で受け付けたものを、あとから確かめる
    const env = { DB: db, RANKING_IP_SALT: 'secret', RANKING_REPLAY: 'off' };
    const real = realScore(1);
    expect((await worker.fetch(post(real), env)).status).toBe(200);
    expect((await worker.fetch(post({ ...realScore(2), score: realScore(2).score + 30 }), env)).status).toBe(200);
    const [a, b] = rows(sqlite);
    expect(a).toMatchObject({ seed: real.seed, record: real.record, prep: real.prep ? JSON.stringify(real.prep) : null });
    expect(auditRow(a, 0).status).toBe('ok');
    expect(auditRow(b, 0)).toMatchObject({ status: 'mismatch', reason: '遊んだ記録と成績が一致しませんでした' });
  });

  it('段階6より前の記録は「記録なし」。低い記録では、残した記録を書き換えない', async () => {
    const { db, sqlite } = database();
    await submitScore(db, { ...score(1, 500), seed: 9, record: '5a' }, 'ip', 1000);
    await submitScore(db, { ...score(1, 300), seed: 8, record: '7b' }, 'ip', 1001);
    expect(rows(sqlite)[0]).toMatchObject({ score: 500, seed: 9, record: '5a' });
    sqlite.exec('UPDATE scores SET seed = NULL, record = NULL');
    expect(auditRow(rows(sqlite)[0], 0).status).toBe('noRecord');
  });
});

describe('3つの難易度の順位表をまとめて読む', () => {
  it('難易度ごとの上位・自分の順位・人数を1回で返す', async () => {
    const { db } = database();
    await submitScore(db, score(1, 900), 'ip', 1000);
    await submitScore(db, { ...score(2, 700), difficulty: 'hard' }, 'ip', 1001);
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    const res = await worker.fetch(new Request(`https://game.example/api/daily/boards?date=${jstDate()}&player=${player(1)}`), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      easy: { top: [], me: null, total: 0 },
      normal: { top: [{ name: '店主1', score: 900, rank: 1 }], me: { rank: 1, score: 900 }, total: 1 },
      hard: { top: [{ name: '店主2', score: 700, rank: 1 }], me: null, total: 1 },
    });
    expect((await worker.fetch(new Request('https://game.example/api/daily/boards?date=2026-02-30'), env)).status).toBe(400);
    expect((await worker.fetch(new Request(`https://game.example/api/daily/boards?date=${jstDate()}`), {})).status).toBe(503);
  });
});

describe('ランキングの飾り（段階6）', () => {
  const deco = { titleFront: 'f-nonbiri', titleLink: 'no', titleBack: 'b-minarai', plate: 'p-kinari' };
  it('自己ベストと一緒に飾りを残し、上位で返す。下がった再送信でも飾りだけは最新にする', async () => {
    const { db } = database();
    await submitScore(db, { ...score(1, 1000), decoration: deco }, 'ip', 1000);
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0]).toEqual({ rank: 1, name: '店主1', score: 1000, decoration: deco });
    // 段階C：自己ベストを超えない送信でも、飾りは最新にする（点数と名前はそのまま）
    await submitScore(db, { ...score(1, 500), name: '別名', decoration: { ...deco, plate: 'p-sorairo' } }, 'ip', 1001);
    const after = (await readBoard(db, jstDate(), 'normal', null)).top[0];
    expect(after).toMatchObject({ name: '店主1', score: 1000 });
    expect(after.decoration?.plate).toBe('p-sorairo');
  });
  it('飾りのない行は decoration を付けない', async () => {
    const { db } = database();
    await submitScore(db, score(2, 800), 'ip', 1000);
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0]).toEqual({ rank: 1, name: '店主2', score: 800 });
  });
});

describe('飾りだけを更新する送り口（段階C）', () => {
  const deco = { titleFront: 'f-nonbiri', titleLink: 'no', titleBack: 'b-minarai', plate: 'p-kinari' };
  const send = (body: unknown, headers: Record<string, string> = {}) => new Request('https://game.example/api/daily/decoration', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.9', ...headers }, body: JSON.stringify(body),
  });
  it('今日の自分の記録（全難易度）の飾りだけを書き換え、点数は変えない', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    await submitScore(db, score(1, 1000), 'ip', 1000);
    await submitScore(db, { ...score(1, 700), difficulty: 'hard' }, 'ip', 1001);
    await submitScore(db, score(2, 900), 'ip', 1002);
    const res = await worker.fetch(send({ date: jstDate(), player: player(1), decoration: deco }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ updated: 2 });
    const normal = (await readBoard(db, jstDate(), 'normal', null)).top;
    expect(normal.find((r) => r.name === '店主1')).toEqual({ rank: 1, name: '店主1', score: 1000, decoration: deco });
    expect(normal.find((r) => r.name === '店主2')!.decoration).toBeUndefined();
  });
  it('まだ送っていなければ 0 件。知らない飾りは捨てる', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    expect(await (await worker.fetch(send({ date: jstDate(), player: player(3), decoration: deco }), env)).json()).toEqual({ updated: 0 });
    await submitScore(db, score(3, 100), 'ip', 1000);
    await worker.fetch(send({ date: jstDate(), player: player(3), decoration: { ...deco, plate: 'p-zzz', titleFront: 'f-zzz' } }), env);
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0].decoration).toBeUndefined();
  });
  it('日付・端末の情報・送り元を確かめ、回数を制限する', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    expect((await worker.fetch(send({ date: '2020-01-01', player: player(1), decoration: deco }), env)).status).toBe(400);
    expect((await worker.fetch(send({ date: jstDate(), player: 'x', decoration: deco }), env)).status).toBe(400);
    expect((await worker.fetch(send({ date: jstDate(), player: player(1), decoration: deco }, { Origin: 'https://evil.example' }), env)).status).toBe(403);
    expect((await worker.fetch(new Request('https://game.example/api/daily/decoration'), env)).status).toBe(405);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await worker.fetch(send({ date: jstDate(), player: player(4), decoration: deco }), env)).status;
    expect(last).toBe(429);
  });
});

describe('飾りと一緒に名前も替える（反映）', () => {
  const deco = { titleFront: null, titleLink: null, titleBack: null, plate: 'p-kinari' };
  const send = (body: unknown) => new Request('https://game.example/api/daily/decoration', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.10' }, body: JSON.stringify(body),
  });
  it('名前を送ると、今日の自分の記録の名前も替わる（点数はそのまま）', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    await submitScore(db, score(1, 1000), 'ip', 1000);
    const res = await worker.fetch(send({ date: jstDate(), player: player(1), decoration: deco, name: ' 新しい名前 ' }), env);
    expect(await res.json()).toEqual({ updated: 1 });
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0]).toMatchObject({ name: '新しい名前', score: 1000 });
  });
  it('名前を送らなければ名前はそのまま。使えない名前は受け付けない', async () => {
    const { db } = database();
    const env = { DB: db, RANKING_IP_SALT: 'secret' };
    await submitScore(db, score(2, 900), 'ip', 1000);
    await worker.fetch(send({ date: jstDate(), player: player(2), decoration: deco }), env);
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0].name).toBe('店主2');
    const bad = await worker.fetch(send({ date: jstDate(), player: player(2), decoration: deco, name: 'あ'.repeat(11) }), env);
    expect(bad.status).toBe(400);
    expect((await readBoard(db, jstDate(), 'normal', null)).top[0].name).toBe('店主2');
  });
});
