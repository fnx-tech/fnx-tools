import '@fenix/ui/look/app-fenix';
import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { Frame } from './Frame';
import { useLanguage } from './language/useLanguage';
import { registeredTests } from './registry/registeredTests';
import type { TestDefinition } from './registry/testDefinition';

export interface AppProps {
  /** The tests to offer; tests pass fake folders through `discoverTests`. */
  tests?: readonly TestDefinition[];
}

export function App({ tests = registeredTests }: AppProps) {
  const { language } = useLanguage();
  return (
    <FenixAppProvider app="fenix">
      <DeviceCapabilitiesProvider>
        <TooltipProvider delayDuration={200}>
          {/* Word lookups read the language when called, so the frame is drawn anew in the new language. */}
          <Frame key={language} tests={tests} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}
