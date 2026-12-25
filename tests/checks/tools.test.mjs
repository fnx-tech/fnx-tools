// Every tool folder must hold a valid, complete tool.json. Failures name the rule and the fix.
import { describe, expect, it } from 'vitest';
import { loadTools } from '../../scripts/lib/tools.mjs';

const all = loadTools();

describe('tools', () => {
  it('finds at least one tool (a check that scans nothing proves nothing)', () => {
    expect(all.length).toBeGreaterThan(0);
  });

  it.each(all.map((t) => [t.folder, t]))('%s has a valid tool.json', (_folder, t) => {
    expect(t.problems).toEqual([]);
  });

  it('every id is used once', () => {
    const ids = all.map((t) => t.tool?.id).filter(Boolean);
    const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(twice, `Ids used twice: ${twice.join(', ')}. Each tool needs its own id.`).toEqual([]);
  });
});
