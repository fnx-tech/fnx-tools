import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { BuildInfo } from './buildInfo';

/** Turns `git log -1 --format=%h%x09%cI` output into the hash and the commit time; anything else gives nulls. */
export function parseBuildInfo(version: string, gitOutput: string | null): BuildInfo {
  const [hash, time] = (gitOutput ?? '').trim().split('\t');
  return hash && time ? { version, hash, time } : { version, hash: null, time: null };
}

function gitLastCommit(folder: string): string | null {
  try {
    return execFileSync('git', ['log', '-1', '--format=%h%x09%cI', '--', folder], {
      cwd: folder,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/** The version from the tool's `tool.json` and the last commit of the tool's folder. Git trouble never fails the build. */
export function readBuildInfo(toolFolder: string, lastCommit: (folder: string) => string | null = gitLastCommit): BuildInfo {
  const { version } = JSON.parse(fs.readFileSync(path.join(toolFolder, 'tool.json'), 'utf-8')) as { version?: unknown };
  if (typeof version !== 'string' || !version) throw new Error(`${toolFolder}/tool.json has no version`);
  return parseBuildInfo(version, lastCommit(toolFolder));
}
