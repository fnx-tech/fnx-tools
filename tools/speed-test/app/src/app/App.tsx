import '@fenix/ui/look/app-fenix';
import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { SpeedTestPage } from '../page/SpeedTestPage';
import { Frame } from './Frame';
import { useLanguage } from './language/useLanguage';

export function App() {
  const { language } = useLanguage();
  return (
    <FenixAppProvider app="fenix">
      <DeviceCapabilitiesProvider>
        <TooltipProvider delayDuration={200}>
          {/* Word lookups read the language when called, so the frame is drawn anew in the new language. */}
          <Frame key={language}>
            <SpeedTestPage />
          </Frame>
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}
