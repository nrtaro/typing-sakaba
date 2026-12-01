// 開発中だけ：ヒットストップの見本（条件ごとの止める長さを、倍率ごとに見比べる）
import { describe, expect, it } from 'vitest';
import { LAB_CASES, labRows } from '../src/ui/hitstopLab';
import { HITSTOP_BASE, HITSTOP_MAX, hitstopFor } from '../src/ui/serveFeel';

describe('ヒットストップの見本', () => {
  it('数字キー 1〜9・0 の10通り。ふつうの1皿から全部のせまで', () => {
    expect(LAB_CASES.map((c) => c.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
    expect(LAB_CASES[0].name).toBe('ふつうの1皿');
    expect(hitstopFor(LAB_CASES[0].ev)).toBeCloseTo(HITSTOP_BASE, 5);
    expect(hitstopFor(LAB_CASES[9].ev)).toBeCloseTo(HITSTOP_MAX, 5);
  });

  it('一覧の長さは、本番の計算 × 倍率（コマと ms）', () => {
    for (const scale of [0, 1, 2]) {
      const rows = labRows(scale);
      rows.forEach((r, i) => {
        const sec = hitstopFor(LAB_CASES[i].ev) * scale;
        expect(r.ms).toBe(Math.round(sec * 1000));
        expect(r.frames).toBeCloseTo(sec * 60, 5);
      });
    }
    expect(labRows(0).every((r) => r.ms === 0)).toBe(true);
  });

  it('見本の皿は、短い順に並んでいる（全部のせ以外）', () => {
    const ms = labRows(1).slice(0, 9).map((r) => r.ms);
    expect(ms[0]).toBeLessThan(ms[ms.length - 1]);
  });
});
