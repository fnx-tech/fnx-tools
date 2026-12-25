import { Field, FieldDescription, FieldLabel, Input } from '@fenix/ui';
import type { InputEvent, Ref } from 'react';
import { useId } from 'react';
import { keyboardWords } from './words';

export interface TapToTypeProps {
  inputRef: Ref<HTMLInputElement>;
  onTyped: (text: string) => void;
}

const MAX_KEPT = 20;

/** Opens a phone's on-screen keyboard, which only a focused text field does; what is typed lights the keys. */
export function TapToType({ inputRef, onTyped }: TapToTypeProps) {
  const handleInput = (event: InputEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const { inputType } = event.nativeEvent;
    const data = 'data' in event.nativeEvent ? event.nativeEvent.data : null;
    if (inputType?.startsWith('deleteContent')) onTyped('\b');
    else if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') onTyped('\n');
    else onTyped(typeof data === 'string' ? data : field.value.slice(-1));
    if (field.value.length > MAX_KEPT && !event.nativeEvent.isComposing) field.value = '';
  };
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{keyboardWords('keyboard.tap.label')}</FieldLabel>
      <Input id={id} ref={inputRef} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} onInput={handleInput} />
      <FieldDescription>{keyboardWords('keyboard.tap.help')}</FieldDescription>
    </Field>
  );
}
