import type { LucideIcon } from 'lucide-react';
import type { ComponentType, LazyExoticComponent } from 'react';
import type { WordLookup } from '../language/folderWords';

/** The groups the device check lists tests under, in the order it shows them. */
export const TEST_GROUPS = ['screen', 'input', 'sound-camera', 'sensors-location', 'device'] as const;
export type TestGroup = (typeof TEST_GROUPS)[number];

/** What an automatic check can settle; `needs-you` means only a person on the test's own page can. */
export type AutoCheckResult = 'works' | 'does-not-work' | 'permission-refused' | 'not-supported' | 'needs-you' | 'seen';

export interface AutoCheckOutcome {
  result: AutoCheckResult;
  /** The main fact in a few words, already in the reader's language; absent when there is none. */
  reading?: string;
}

export interface TryNow {
  /** Key in the test's own words for the button. */
  labelKey: string;
  /** False when the browser refused to do it. */
  run: () => boolean;
  /** Ends what `run` started; called when the device check page is left. */
  stop?: () => void;
}

/** What `src/tests/<id>/definition.ts` exports as `definition`. */
export interface TestDefinition {
  /** The folder name; the test's address is `/device-tests/<id>`. */
  id: string;
  /** The place in the menu and in the device check; lower comes first. */
  order: number;
  icon: LucideIcon;
  /** Keys in the folder's own words. */
  titleKey: string;
  summaryKey: string;
  /** The line under the page title; a page without one draws its own opening text. */
  introKey?: string;
  /** The folder's words, from `folderWords`. */
  words: WordLookup;
  /** `wide` gives a page whose drawing needs room the frame's wider content width. */
  width?: 'wide';
  /** Where the device check lists the test; a test without one, or with a group the check does not know, is listed last. */
  group?: TestGroup;
  /** Settles the test without a person. It raises permission prompts, so it runs only when the visitor asks. Absent: only a person can judge. */
  autoCheck?: () => Promise<AutoCheckOutcome>;
  /** A quick try the device check offers on a row that needs the person; it runs inside the tap, as vibration needs. */
  tryNow?: TryNow;
  /** The test page, loaded when it is opened (`lazy`). */
  Page: LazyExoticComponent<ComponentType>;
}

/** One `definition.ts` module, as `import.meta.glob` returns it. */
export interface DefinitionModule {
  definition: TestDefinition;
}
