import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dot,
  FieldGroup,
  FieldLegend,
  FieldSet,
  Row,
  Separator,
  Stack,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  useDeviceCapabilities,
} from '@fenix/ui';
import { useEffect, useRef, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { definition } from './definition';
import { KeyboardDrawing } from './KeyboardDrawing';
import { KeyPhrase } from './KeyPhrase';
import { KeyReadout } from './KeyReadout';
import { LAYOUT_IDS, LAYOUTS, type LayoutId } from './layouts';
import { TapToType } from './TapToType';
import { useKeyboardTest } from './useKeyboardTest';
import { useLayoutMap } from './useLayoutMap';
import { keyboardWords } from './words';

/** Each sentence about keys the browser never receives, with the key names it draws as key caps. */
const SYSTEM_KEYS: readonly { wordKey: string; keys: Readonly<Record<string, readonly string[]>> }[] = [
  { wordKey: 'keyboard.system.fn', keys: { fn: ['Fn'] } },
  { wordKey: 'keyboard.system.os', keys: { 'alt-tab': ['Alt', 'Tab'], 'print-screen': ['Print Screen'] } },
  { wordKey: 'keyboard.system.browser', keys: { 'ctrl-w': ['Ctrl', 'W'], 'ctrl-t': ['Ctrl', 'T'], 'ctrl-n': ['Ctrl', 'N'] } },
  { wordKey: 'keyboard.system.media', keys: {} },
];

function isLayoutId(value: string): value is LayoutId {
  return LAYOUT_IDS.some((id) => id === value);
}

/** Press every key: a key that never lights is faulty. */
export function KeyboardPage() {
  const { isMobileLayout, isTouchDevice } = useDeviceCapabilities();
  // Null until the visitor picks; phones and small tablets fit the shorter laptop drawing at a readable size.
  const [chosen, setLayoutId] = useState<LayoutId | null>(null);
  const layoutId = chosen ?? (isMobileLayout ? 'laptop' : 'full');
  const characters = useLayoutMap();
  const test = useKeyboardTest(characters);
  const drawingRef = useRef<HTMLElement>(null);
  const tapRef = useRef<HTMLInputElement>(null);
  const showTapField = isTouchDevice && !test.hardware;

  // Focus leaves Start, which is replaced by Stop: Enter and Space on it would stop the test instead of being recorded. On the tap field it keeps the on-screen keyboard open.
  useEffect(() => {
    if (test.running) (showTapField ? tapRef.current : drawingRef.current)?.focus();
  }, [test.running, showTapField]);

  return (
    <Stack gap="md">
      <Card>
        {test.running ? (
          <>
            <CardHeader
              actions={
                <Row gap="sm">
                  <Button type="button" variant="outline" onClick={test.reset}>
                    {keyboardWords('keyboard.reset')}
                  </Button>
                  <Button type="button" variant="outline" onClick={test.stop}>
                    {appWords('shared.stop')}
                  </Button>
                </Row>
              }
            >
              <CardTitle>
                <Row gap="sm">
                  <Dot tone="success" />
                  {keyboardWords('keyboard.testing')}
                </Row>
              </CardTitle>
              <CardDescription>{keyboardWords('keyboard.active')}</CardDescription>
            </CardHeader>
            <CardContent>
              {showTapField ? <TapToType inputRef={tapRef} onTyped={test.typed} /> : null}
              <section ref={drawingRef} tabIndex={-1} aria-label={keyboardWords('keyboard.drawing.label')} className="outline-none">
                <KeyboardDrawing layout={LAYOUTS[layoutId]} characters={characters} held={test.held} pressed={test.pressed} />
              </section>
              <Row gap="md" data-testid="keyboard-legend">
                <Row gap="sm">
                  <Dot shape="square" size="md" tone="info" />
                  <Text size="sm">{keyboardWords('keyboard.legend.held')}</Text>
                </Row>
                <Row gap="sm">
                  <Dot shape="square" size="md" tone="success" />
                  <Text size="sm">{keyboardWords('keyboard.legend.pressed')}</Text>
                </Row>
              </Row>
              <Separator />
              <KeyReadout last={test.last} pressedCount={test.pressed.size} />
            </CardContent>
          </>
        ) : (
          <CardContent>
            <TestStartPanel
              icon={definition.icon}
              title={keyboardWords('keyboard.start.title')}
              description={keyboardWords('keyboard.start.body')}
              onStart={test.start}
            />
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{keyboardWords('keyboard.setup.title')}</CardTitle>
          <CardDescription>{keyboardWords('keyboard.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <FieldSet>
              <FieldLegend variant="label">{keyboardWords('keyboard.layout.label')}</FieldLegend>
              <ToggleGroup
                type="single"
                variant="outline"
                value={layoutId}
                aria-label={keyboardWords('keyboard.layout.label')}
                onValueChange={(next) => {
                  if (isLayoutId(next)) setLayoutId(next);
                }}
              >
                {LAYOUT_IDS.map((id) => (
                  <ToggleGroupItem key={id} value={id}>
                    {keyboardWords(`keyboard.layout.${id}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
          </FieldGroup>
          <Separator />
          <Text as="p" weight="medium">
            {keyboardWords('keyboard.system.title')}
          </Text>
          <ul className="flex list-inside list-disc flex-col gap-1">
            {SYSTEM_KEYS.map(({ wordKey, keys }) => (
              <Text as="li" key={wordKey}>
                <KeyPhrase words={keyboardWords} wordKey={wordKey} keys={keys} />
              </Text>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Stack>
  );
}
