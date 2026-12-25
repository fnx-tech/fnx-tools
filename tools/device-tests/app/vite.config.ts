import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fenixUi } from '@fenix/ui/vite';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import { pageLoader } from './pageLoaderPlugin';
import { readBuildInfo } from './src/app/about/readBuildInfo';

const appModules = fileURLToPath(new URL('./node_modules/', import.meta.url));
// The tool's own folder (tool.json, icon.svg) is the app's parent.
const toolFolder = fileURLToPath(new URL('../', import.meta.url));
const fenixRoot = fs.realpathSync(`${appModules}@fenix/ui`);

// @fenix/ui is linked to its folder (file:), and its dist resolves react from the Fenix folder's own node_modules.
// The alias sends every react, react-dom and react/jsx-runtime import to this app's copy, so React is loaded once.
export default defineConfig({
  // The site serves the tool under /device-tests/; the router reads its paths below this base.
  base: '/device-tests/',
  define: {
    __TOOL_BUILD__: JSON.stringify(readBuildInfo(toolFolder)),
    __BUILD_YEAR__: new Date().getUTCFullYear(),
  },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), fenixUi(), tailwindcss(), pageLoader()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: { react: `${appModules}react`, 'react-dom': `${appModules}react-dom` },
  },
  // Fenix is not pre-bundled, so the dev server serves its dist as it is and a rebuild there shows at once.
  optimizeDeps: { exclude: ['@fenix/ui'] },
  // The linked Fenix folder sits outside the app root, so the dev server must be allowed to serve its fonts.
  server: {
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), fenixRoot, toolFolder] },
  },
});
