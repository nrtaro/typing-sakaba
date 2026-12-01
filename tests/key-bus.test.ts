// 打鍵の音は、ほかの効果音で押しつぶされない（全体のリミッターを通さずに出す）
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/save';
import { Sound } from '../src/ui/audio';

afterEach(() => vi.unstubAllGlobals());

it('打鍵の音の出口は、リミッターを通らずにスピーカーへつながる', () => {
  const nodes: { kind: string; to: unknown[] }[] = [];
  const node = (kind: string) => {
    const n = { kind, to: [] as unknown[], gain: { value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() }, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {},
      connect(t: unknown) { n.to.push(t); return t; } };
    nodes.push(n);
    return n;
  };
  const destination = { kind: 'destination' };
  const context = {
    state: 'running', sampleRate: 100, currentTime: 0, destination,
    createGain: () => node('gain'), createDynamicsCompressor: () => node('limiter'),
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  };
  vi.stubGlobal('window', { AudioContext: class { constructor() { return context; } } });
  const sound = new Sound({ ...DEFAULT_SETTINGS });
  sound.unlock();
  const keyBus = (sound as unknown as { keyBus: { to: unknown[] } }).keyBus;
  // keyBus → (出口) → destination で、limiter を経由しない
  const reach = (from: { to?: unknown[] }, seen = new Set<unknown>()): unknown[] => (from.to ?? []).flatMap((t) => (seen.has(t) ? [] : (seen.add(t), [t, ...reach(t as { to?: unknown[] }, seen)])));
  const path = reach(keyBus);
  expect(path).toContain(destination);
  expect(path.some((n) => (n as { kind?: string }).kind === 'limiter')).toBe(false);
});
