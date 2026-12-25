import { discoverTests } from './discoverTests';
import type { DefinitionModule } from './testDefinition';

/** Every folder in `src/tests/`: adding a folder adds a test, deleting it removes it. */
export const registeredTests = discoverTests(import.meta.glob<DefinitionModule>('../../tests/*/definition.ts', { eager: true }));
