import fs from 'node:fs';
import path from 'node:path';
import { pageLoaderHtml } from '@fenix/ui/page-loader';
import type { Plugin } from 'vite';
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, RIGHT_TO_LEFT_LANGUAGES, THEME_STORAGE_KEY } from './src/app/firstPaintRules';
import { PAGE_LOADER_ID } from './src/app/pageLoaderId';

const EMPTY_ROOT = '<div id="root"></div>';
const HEAD_END = '</head>';

/** Every language the app offers: one per file in `src/words/`. */
function offeredLanguages(root: string): string[] {
  return fs
    .readdirSync(path.join(root, 'src', 'words'))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length));
}

/**
 * A script that sets the dark class, `lang` and `dir` before the first paint, by the same rules as the theme and language stores:
 * the saved choice, else the system (theme) or the browser's languages (language), else English.
 * Written in old syntax and wrapped in try/catch so a blocked storage or a missing API never stops the page.
 */
export function firstPaintScript(languages: readonly string[]): string {
  return `(function(){try{
var root=document.documentElement,theme=null,saved=null;
try{theme=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});saved=localStorage.getItem(${JSON.stringify(LANGUAGE_STORAGE_KEY)});}catch(e){}
var dark=theme==='dark'||(theme!=='light'&&typeof matchMedia==='function'&&matchMedia('(prefers-color-scheme: dark)').matches);
if(dark)root.classList.add('dark');
var offered=${JSON.stringify(languages)},language=null;
if(saved&&offered.indexOf(saved)>=0)language=saved;
else{var wanted=navigator.languages||[];for(var i=0;i<wanted.length&&!language;i++){var whole=String(wanted[i]).toLowerCase(),base=whole.split('-')[0];if(offered.indexOf(whole)>=0)language=whole;else if(offered.indexOf(base)>=0)language=base;}}
if(!language)language=${JSON.stringify(DEFAULT_LANGUAGE)};
root.lang=language;root.dir=${JSON.stringify(RIGHT_TO_LEFT_LANGUAGES)}.indexOf(language)>=0?'rtl':'ltr';
}catch(e){}})();`;
}

/** Puts Fenix's loader bar inside `#root` of the built page, so the first paint is not blank; main.tsx dismisses it by this id. Also sets the theme and language before that paint. */
export function pageLoader(): Plugin {
  // Vite's project root once resolved; the working folder when the hook is called without Vite (the tests).
  let root = process.cwd();
  return {
    name: 'device-tests-page-loader',
    configResolved(config) {
      root = config.root;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(EMPTY_ROOT)) throw new Error('index.html has no empty #root to put the page loader in.');
        if (!html.includes(HEAD_END)) throw new Error('index.html has no </head> to put the first-paint script in.');
        return html
          .replace(HEAD_END, `<script>${firstPaintScript(offeredLanguages(root))}</script>${HEAD_END}`)
          .replace(EMPTY_ROOT, `<div id="root">${pageLoaderHtml({ id: PAGE_LOADER_ID, animation: 'bar' })}</div>`);
      },
    },
  };
}
