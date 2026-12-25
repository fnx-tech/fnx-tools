/** What the build knows about this tool: its version and the last commit that touched its folder. Hash and time are null without git or a commit. */
export interface BuildInfo {
  version: string;
  hash: string | null;
  time: string | null;
}

// Defined by vite.config.ts (the build) and vitest.config.ts (fixed test values).
declare const __TOOL_BUILD__: BuildInfo;

declare const __BUILD_YEAR__: number;

export const buildInfo: BuildInfo = __TOOL_BUILD__;

export const BUILD_YEAR: number = __BUILD_YEAR__;
