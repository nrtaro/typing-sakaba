// PC版（キーボード）とスマホ版（フリック）の記録を分ける。
// 何も指定がなければ PC版で、SQL も計算も今までとまったく同じものを使う。
import type { D1Database } from '@cloudflare/workers-types';
import { withFlick } from '../src/core/flickStyle';

export type Platform = 'pc' | 'flick';

/** 送信・読み取りの宛先。知らない名前は null（PC版の表へ入れてしまわないように、受け付けない） */
export function readPlatform(url: URL): Platform | null {
  const v = url.searchParams.get('platform');
  return v === null ? 'pc' : v === 'flick' ? 'flick' : null;
}

/** スマホ版では、表の名前だけをスマホ版のものへ替えたデータベースを渡す */
export function databaseFor(db: D1Database, platform: Platform): D1Database {
  if (platform === 'pc') return db;
  return {
    prepare: (sql: string) => db.prepare(sql.replace(/\b(scores|score_requests)\b/g, '$1_flick')),
    batch: (statements: Parameters<D1Database['batch']>[0]) => db.batch(statements),
  } as unknown as D1Database;
}

/** その版の調整値と入力方式で計算する。途中で待たない（同期の）計算だけを渡す */
export function rulesOf<T>(platform: Platform, run: () => T): T {
  return platform === 'flick' ? withFlick(run) : run();
}
