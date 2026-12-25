// The upload targets: reading the logins by field name, and the locks on what a target may send.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnv, readSettings, resolveSource, sharedFolderProblems, TARGETS, targetSettings } from '../../scripts/lib/upload-targets.mjs';

const login = (prefix, extra = {}) => ({
  [`${prefix}HOST`]: 'ftp.example.org',
  [`${prefix}PORT`]: '21',
  [`${prefix}MODE`]: 'explicit',
  [`${prefix}USER`]: 'someone',
  [`${prefix}PASS`]: `pw-${prefix}`,
  [`${prefix}DIR`]: '/site',
  ...extra,
});

const temps = [];
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('parseEnv', () => {
  it('reads NAME=value lines and skips comments and blanks', () => {
    expect(parseEnv('# note\n\nA=1\n  B = two words \r\nC=x=y\n')).toEqual({ A: '1', B: 'two words', C: 'x=y' });
  });
});

describe('readSettings', () => {
  it('reports a missing or bad field by name and never prints its value', () => {
    const vars = parseEnv(
      'LOCAL_FTPS_HOST=h\nLOCAL_FTPS_PORT=21\nLOCAL_FTPS_MODE=banana\nLOCAL_FTPS_USER=u\nLOCAL_FTPS_PASS=secret-local\nLOCAL_FTPS_DIR=/a\n' +
        'HOME_FTPS_HOST=h\nHOME_FTPS_PORT=21\nHOME_FTPS_USER=u\nHOME_FTPS_PASS=secret-home\nHOME_FTPS_DIR=/b\n',
    );
    const messages = [...readSettings('LOCAL_FTPS_', vars).problems, ...readSettings('HOME_FTPS_', vars).problems].join('\n');
    expect(messages).toContain('LOCAL_FTPS_MODE');
    expect(messages).toContain('HOME_FTPS_MODE');
    expect(messages).not.toContain('secret-local');
    expect(messages).not.toContain('secret-home');
    expect(messages).not.toContain('banana');
  });

  it('returns the settings when all six fields are right', () => {
    const { settings, problems } = readSettings('LOCAL_FTPS_', login('LOCAL_FTPS_'));
    expect(problems).toEqual([]);
    expect(settings).toMatchObject({ host: 'ftp.example.org', port: 21, mode: 'explicit', dir: '/site' });
  });

  it('refuses a port that is not a number', () => {
    expect(readSettings('LOCAL_FTPS_', login('LOCAL_FTPS_', { LOCAL_FTPS_PORT: 'x' })).problems.join()).toContain('LOCAL_FTPS_PORT');
  });
});

describe('sharedFolderProblems', () => {
  it('refuses two targets with the same host, user and folder', () => {
    const a = readSettings('LOCAL_FTPS_', login('LOCAL_FTPS_')).settings;
    const b = readSettings('HOME_FTPS_', login('HOME_FTPS_', { HOME_FTPS_DIR: '/site/' })).settings;
    expect(sharedFolderProblems({ local: a, home: b, widgets: null })).toHaveLength(1);
  });

  it('accepts different folders', () => {
    const a = readSettings('LOCAL_FTPS_', login('LOCAL_FTPS_')).settings;
    const b = readSettings('HOME_FTPS_', login('HOME_FTPS_', { HOME_FTPS_DIR: '/other' })).settings;
    expect(sharedFolderProblems({ local: a, home: b })).toEqual([]);
  });
});

describe('targets and sources', () => {
  it('the widgets target never deletes and sends the frame folder by default', () => {
    expect(TARGETS.widgets.neverDelete).toBe(true);
    expect(TARGETS.widgets.source).toMatch(/fnx-home[\\/]frame$/);
    expect(TARGETS.widgets.ignore).toContain('README.md');
  });

  it('a target with no default folder says to pass --from', () => {
    for (const name of ['stats', 'data']) expect(resolveSource(name).problems[0]).toContain('--from');
  });

  it('the home target only sends a folder named dist', () => {
    const root = mkdtempSync(join(tmpdir(), 'fnx-t-'));
    temps.push(root);
    mkdirSync(join(root, 'other'));
    mkdirSync(join(root, 'dist'));
    expect(resolveSource('home', join(root, 'other')).problems.join()).toContain('"dist"');
    expect(resolveSource('home', join(root, 'dist')).problems).toEqual([]);
  });

  it('a missing folder says to build first', () => {
    expect(resolveSource('local', '/nonexistent-fnx-folder').problems.join()).toContain('npm run build');
  });

  it('the home target refuses server and api at the top level', () => {
    expect(TARGETS.home.refuse).toEqual(expect.arrayContaining(['server', 'api', 'widgets']));
  });
});

describe('targets sharing one login', () => {
  const vars = {
    ...login('HOME_FTPS_', { HOME_FTPS_DIR: '/public_html' }),
    ...login('LOCAL_FTPS_', { LOCAL_FTPS_DIR: '/local' }),
    ...login('STATS_FTPS_', { STATS_FTPS_HOST: 'stats.example.org', STATS_FTPS_DIR: '/' }),
    ...login('DATA_FTPS_', { DATA_FTPS_HOST: 'data.example.org', DATA_FTPS_DIR: '/' }),
  };
  const all = (v = vars, targets = TARGETS) => Object.fromEntries(Object.keys(targets).map((n) => [n, targetSettings(n, v, targets).settings]));

  it('home, widgets and api use the one login in three different final folders', () => {
    const settings = all();
    expect(settings.home.dir).toBe('public_html');
    expect(settings.widgets.dir).toBe('public_html/widgets');
    expect(settings.api.dir).toBe('public_html/api');
    expect(settings.widgets.user).toBe(settings.home.user);
    expect(sharedFolderProblems(settings)).toEqual([]);
  });

  it('the login of a target at the root of the host puts the subfolder at the root', () => {
    expect(targetSettings('api', { ...vars, HOME_FTPS_DIR: '/' }).settings.dir).toBe('api');
  });

  it('refuses a login whose own folder already is the widgets folder', () => {
    const settings = all({ ...vars, LOCAL_FTPS_HOST: 'ftp.example.org', LOCAL_FTPS_USER: 'someone', LOCAL_FTPS_DIR: '/public_html/widgets/' });
    expect(sharedFolderProblems(settings).join()).toContain('"widgets"');
  });

  it("refuses a folder inside another target's when the outer one does not refuse its name", () => {
    const targets = { ...TARGETS, home: { ...TARGETS.home, refuse: ['server'] } };
    const problems = sharedFolderProblems(all(vars, targets), targets);
    expect(problems.join()).toContain('"widgets" sits inside the folder of "home"');
    expect(problems.join()).toContain('"api" sits inside the folder of "home"');
  });

  it('stats and data have their own logins and never share a folder with the others', () => {
    expect(TARGETS.stats.prefix).toBe('STATS_FTPS_');
    expect(TARGETS.data.prefix).toBe('DATA_FTPS_');
    expect(TARGETS.api.prefix).toBe('HOME_FTPS_');
  });

  it('a missing field of the shared login is named by the target that needs it', () => {
    const { HOME_FTPS_PASS: _gone, ...rest } = vars;
    expect(targetSettings('widgets', rest).problems.join()).toContain('HOME_FTPS_PASS');
  });
});
