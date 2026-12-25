import type { DefinitionModule, TestDefinition } from './testDefinition';

/** The folder name in a path ending in `/<id>/definition.ts`. */
function folderOf(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 2] ?? '';
}

/**
 * The tests in `modules` (an eager `import.meta.glob` of every `definition.ts` in `src/tests/`), sorted by `order`, then by id.
 * Throws when a definition's `id` is not its folder name, since its address would then open nothing.
 */
export function discoverTests(modules: Readonly<Record<string, DefinitionModule>>): readonly TestDefinition[] {
  return Object.entries(modules)
    .map(([path, module]) => {
      const folder = folderOf(path);
      if (module.definition.id !== folder) {
        throw new Error(`${path}: definition.id is "${module.definition.id}", but it must be the folder name "${folder}".`);
      }
      return module.definition;
    })
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
