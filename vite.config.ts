import { defineConfig, type Plugin } from 'vite';
import { developmentApiProxy } from './scripts/devProxy.ts';

/**
 * 本体（PC版・スマホ版）を、端末に合う方だけ最初から読み始める。
 * 入口がどちらを開くか決めてから読むと、往復1回分おそくなるため。判定は src/ui/deviceNotice.ts の isTouchOnly と同じ条件
 */
function preloadBody(): Plugin {
  const TOUCH = '(pointer: coarse) and (not (any-pointer: fine))';
  const targets = [['/src/desktop.ts', `not all and ${TOUCH}`], ['/src/mobile/main.ts', TOUCH]] as const;
  return {
    name: 'preload-body',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle, chunk }) {
        if (!bundle || !chunk) return;
        const all = (name: string, seen = new Set<string>()) => {
          const c = bundle[name];
          if (seen.has(name) || c?.type !== 'chunk') return seen;
          seen.add(name);
          c.imports.forEach((n) => all(n, seen));
          return seen;
        };
        const first = all(chunk.fileName);
        const [pc, flick] = targets.map(([id]) => {
          const c = Object.values(bundle).find((x) => x.type === 'chunk' && x.facadeModuleId?.replaceAll('\\', '/').endsWith(id));
          return c ? [...all(c.fileName)].filter((n) => !first.has(n)) : [];
        });
        const link = (href: string, media?: string) => ({ tag: 'link', injectTo: 'head' as const, attrs: { rel: 'modulepreload', crossorigin: true, href: `./${href}`, ...(media ? { media } : {}) } });
        return [
          ...pc.filter((n) => flick.includes(n)).map((n) => link(n)),
          ...pc.filter((n) => !flick.includes(n)).map((n) => link(n, targets[0][1])),
          ...flick.filter((n) => !pc.includes(n)).map((n) => link(n, targets[1][1])),
        ];
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preloadBody()],
  server: {
    port: 5280, strictPort: true,
    proxy: { '/api': developmentApiProxy() },
  },
});
