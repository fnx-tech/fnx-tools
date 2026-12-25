import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const withSelectorId = '\0with-selector-on-app-react';

// use-sync-external-store/shim/with-selector (used by TanStack's react-store under Fenix's TableView) is CommonJS only;
// even inlined, its require('react') is served natively from the Fenix folder and gets a second React. This stands in
// for it with the same function, written on the app's own React.
const withSelectorOnAppReact = {
  name: 'with-selector-on-app-react',
  enforce: 'pre' as const,
  resolveId: (id: string) => (id === 'use-sync-external-store/shim/with-selector' ? withSelectorId : null),
  load: (id: string) =>
    id === withSelectorId
      ? `import { useSyncExternalStore } from 'react';
export function useSyncExternalStoreWithSelector(subscribe, getSnapshot, getServerSnapshot, selector, isEqual) {
  const cache = useSyncExternalStoreWithSelector.cache ??= new WeakMap();
  const select = (snapshot) => {
    const previous = cache.get(selector);
    if (previous && previous.snapshot === snapshot) return previous.selection;
    const selection = selector(snapshot);
    const kept = previous && isEqual && isEqual(previous.selection, selection) ? previous.selection : selection;
    cache.set(selector, { snapshot, selection: kept });
    return kept;
  };
  return useSyncExternalStore(subscribe, () => select(getSnapshot()), getServerSnapshot ? () => select(getServerSnapshot()) : undefined);
}`
      : null,
};

export default mergeConfig(
  viteConfig,
  defineConfig({
    plugins: [withSelectorOnAppReact],
    define: {
      __TOOL_BUILD__: JSON.stringify({ version: '1.2.3', hash: 'abc1234', time: '2026-12-20T23:30:00+03:00' }),
      __BUILD_YEAR__: 2026,
    },
    // Take the ES builds (module) of Fenix's dependencies; their CJS builds would require react from the Fenix folder.
    resolve: { mainFields: ['module', 'jsnext:main', 'jsnext'] },
    test: {
      environment: 'jsdom',
      // Vitest serves from `/`; the router reads its paths below the app's own base, as in the built app.
      env: { BASE_URL: '/device-tests/' },
      setupFiles: ['./src/test-setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
      // Vitest must bundle the installed Fenix package (not load it natively) so the react alias in vite.config.ts applies to it.
      server: { deps: { inline: [/@fenix\/ui/] } },
    },
  }),
);
