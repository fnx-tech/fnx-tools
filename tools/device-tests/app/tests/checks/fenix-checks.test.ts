import {
  assertClean,
  checkBuiltTranslationKeys,
  checkCitations,
  checkColourLiterals,
  checkCopiedSource,
  checkDecorativeSvg,
  checkDialogScrollers,
  checkEveryCheckRuns,
  checkFixedPixels,
  checkHandBuiltCountdowns,
  checkHandBuiltEmptyStates,
  checkHandBuiltMoney,
  checkHandBuiltOverlays,
  checkHardcodedText,
  checkIframeTitle,
  checkItemOnClick,
  checkLabelledToggles,
  checkLooks,
  checkMainLandmark,
  checkManualMemo,
  checkMissingKeys,
  checkNames,
  checkNativeTitle,
  checkNavMenuParts,
  checkOffScaleSizes,
  checkOwnServiceWorker,
  checkPhysicalSides,
  checkPlaceholderLabel,
  checkPlainLook,
  checkPlainTable,
  checkRawControls,
  checkRtlArrows,
  checkScreenSize,
  checkStackingOrder,
  checkStyleOverride,
  checkTextStyling,
  checkTypeEscapes,
  checkUnknownColourClasses,
  checkUnusedLocaleKeys,
  type Messages,
} from '@fenix/ui/app-checks';
import { describe, it } from 'vitest';

const SCAN = { root: 'src' };
const THIS_FILE = 'tests/checks/fenix-checks.test.ts';
// The app keeps no rules file of its own; the tool's README is the document that defines no rule ids.
const APP_RULES = '../README.md';

const words = import.meta.glob<Messages>('../../src/words/*.json', { eager: true, import: 'default' });
const messages = {
  en: words['../../src/words/en.json'],
  ar: words['../../src/words/ar.json'],
};

// Each test folder's words are read only by that folder's code, so its keys are checked against that folder alone.
const folderWords = import.meta.glob<Messages>('../../src/tests/*/words/*.json', { eager: true, import: 'default' });
const folders = [...new Set(Object.keys(folderWords).flatMap((path) => path.split('/')[4] ?? []))].sort();
const folderMessages = (id: string) => ({
  en: folderWords[`../../src/tests/${id}/words/en.json`],
  ar: folderWords[`../../src/tests/${id}/words/ar.json`],
});

const TEST_PATTERN = 'test-pattern colour: a stuck pixel is cycled through pure primaries';
const COLOUR_EXEMPTIONS = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000'].map((needle) => ({
  file: 'tests/stuck-pixel/flashColours.ts',
  needle,
  reason: TEST_PATTERN,
}));

const SCREEN_INFO = 'screen info shows the screen size; it does not use it for layout';
const SCREEN_SIZE_EXEMPTIONS = ['screen.width', 'screen.height'].map((needle) => ({
  file: 'tests/screen-info/useScreenFacts.ts',
  needle,
  reason: SCREEN_INFO,
}));

describe('Fenix app checks', () => {
  it('has no hard-coded text', () => assertClean(checkHardcodedText(SCAN)));
  it('has every key in English and Arabic', () => assertClean(checkMissingKeys({ messages, languages: ['en', 'ar'] })));
  it('reads every key it has (W6)', () => assertClean(checkUnusedLocaleKeys({ ...SCAN, messages })));
  describe.each(folders)('test folder %s', (id) => {
    const folder = folderMessages(id);
    it('has every key in English and Arabic', () => assertClean(checkMissingKeys({ messages: folder, languages: ['en', 'ar'] })));
    it('reads every key it has (W6)', () => assertClean(checkUnusedLocaleKeys({ root: `src/tests/${id}`, messages: folder })));
  });
  it('writes keys out, never lowered (W5)', () => assertClean(checkBuiltTranslationKeys(SCAN)));
  it('sets layout only on Fenix parts (U2)', () => assertClean(checkStyleOverride(SCAN)));
  it('loads only the looks it uses (A3)', () => assertClean(checkLooks({ ...SCAN, used: { styles: ['soft'] } })));
  it('names files by the rules (F2, F3)', () => assertClean(checkNames(SCAN)));
  it('has no type escapes (T4)', () => assertClean(checkTypeEscapes(SCAN)));
  it('has no manual memo (K5)', () => assertClean(checkManualMemo(SCAN)));
  it('holds no copied Fenix UI source', () => assertClean(checkCopiedSource(SCAN)));
  it('takes colours only from brand roles (B1)', () => assertClean(checkColourLiterals({ ...SCAN, exemptions: COLOUR_EXEMPTIONS })));
  it('uses logical sides (B2)', () => assertClean(checkPhysicalSides(SCAN)));
  it('flips left and right arrows in right to left (B2c)', () => assertClean(checkRtlArrows(SCAN)));
  it('has no fixed pixels (B3)', () => assertClean(checkFixedPixels(SCAN)));
  it('has no hand-picked rem or em sizes (B3)', () => assertClean(checkOffScaleSizes(SCAN)));
  it('sets text through Text (B4)', () => assertClean(checkTextStyling(SCAN)));
  it('has no plain HTML controls (X1)', () => assertClean(checkRawControls(SCAN)));
  it('has no native title tooltips (X1)', () => assertClean(checkNativeTitle(SCAN)));
  it('leaves the one main to the shell (X3)', () => assertClean(checkMainLandmark(SCAN)));
  it('hides or names drawn icons (X6)', () => assertClean(checkDecorativeSvg(SCAN)));
  it('names fields beyond a placeholder (X7)', () => assertClean(checkPlaceholderLabel(SCAN)));
  it('reads screen size from the library (B5)', () => assertClean(checkScreenSize({ ...SCAN, exemptions: SCREEN_SIZE_EXEMPTIONS })));
  it('stacks from named layers (B6)', () => assertClean(checkStackingOrder(SCAN)));
  it('has no unknown colour classes (UI-B1)', () => assertClean(checkUnknownColourClasses(SCAN)));
  it('draws empty and error states with Empty (UI-X20)', () => assertClean(checkHandBuiltEmptyStates(SCAN)));
  it('draws tables with TableView (UI-X1)', () => assertClean(checkPlainTable(SCAN)));
  it('draws the side menu with NavMenu only (UI-X1)', () => assertClean(checkNavMenuParts(SCAN)));
  it('puts every switch and checkbox in a labelled row (UI-X19)', () => assertClean(checkLabelledToggles(SCAN)));
  it('builds no pop-up by hand (UI-X4)', () => assertClean(checkHandBuiltOverlays(SCAN)));
  it('builds no countdown with its own timer (UI-X18)', () => assertClean(checkHandBuiltCountdowns(SCAN)));
  it('writes money only through the money writer (UI-X16)', () => assertClean(checkHandBuiltMoney(SCAN)));
  it('titles every iframe (UI-X5)', () => assertClean(checkIframeTitle(SCAN)));
  it('has no service worker of its own (UI-U1)', () => assertClean(checkOwnServiceWorker({ root: '.' })));
  it('takes corners, shadows and borders from Fenix parts (UI-B7)', () => assertClean(checkPlainLook(SCAN)));
  it('scrolls dialogs with DialogBody (UI-X17)', () => assertClean(checkDialogScrollers(SCAN)));
  it('cites only rule ids that exist (UI-A1)', () => assertClean(checkCitations({ ...SCAN, rulesFiles: [APP_RULES] })));
  it('puts no click handler on a list item (X1)', () => assertClean(checkItemOnClick(SCAN)));
  it('runs every check Fenix ships (UI-A2a)', () => assertClean(checkEveryCheckRuns({ testFile: THIS_FILE })));
});
