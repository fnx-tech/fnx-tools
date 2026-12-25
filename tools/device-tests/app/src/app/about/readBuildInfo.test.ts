import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseBuildInfo, readBuildInfo } from './readBuildInfo';

describe('parseBuildInfo', () => {
  it('reads the hash and the time from git output', () => {
    expect(parseBuildInfo('0.2.0', 'abc1234\t2026-12-20T10:00:00+00:00\n')).toEqual({
      version: '0.2.0',
      hash: 'abc1234',
      time: '2026-12-20T10:00:00+00:00',
    });
  });

  it('gives nulls for empty output (a folder with no commit)', () => {
    expect(parseBuildInfo('0.2.0', '')).toEqual({ version: '0.2.0', hash: null, time: null });
    expect(parseBuildInfo('0.2.0', '\n')).toEqual({ version: '0.2.0', hash: null, time: null });
  });

  it('gives nulls when git failed', () => {
    expect(parseBuildInfo('0.2.0', null)).toEqual({ version: '0.2.0', hash: null, time: null });
  });

  it('gives nulls for output without a time', () => {
    expect(parseBuildInfo('0.2.0', 'abc1234')).toEqual({ version: '0.2.0', hash: null, time: null });
  });
});

describe('readBuildInfo', () => {
  function toolFolder(toolJson: string): string {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'build-info-'));
    fs.writeFileSync(path.join(folder, 'tool.json'), toolJson, 'utf-8');
    return folder;
  }

  it('takes the version from tool.json and the commit from git', () => {
    const folder = toolFolder('{"version":"3.1.4"}');
    expect(readBuildInfo(folder, () => 'f00ba12\t2026-01-02T03:04:05+00:00')).toEqual({
      version: '3.1.4',
      hash: 'f00ba12',
      time: '2026-01-02T03:04:05+00:00',
    });
  });

  it('keeps the version when git has nothing', () => {
    expect(readBuildInfo(toolFolder('{"version":"3.1.4"}'), () => null)).toEqual({
      version: '3.1.4',
      hash: null,
      time: null,
    });
  });

  it('runs real git on a folder outside any repository without failing', () => {
    expect(readBuildInfo(toolFolder('{"version":"3.1.4"}')).version).toBe('3.1.4');
  });

  it('fails when tool.json has no version', () => {
    expect(() => readBuildInfo(toolFolder('{}'), () => null)).toThrow(/no version/);
  });
});
