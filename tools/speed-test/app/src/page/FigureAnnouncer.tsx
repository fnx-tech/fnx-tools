import { useState } from 'react';
import { appWords } from '../app/language/appWords';
import { useLanguage } from '../app/language/useLanguage';
import type { SpeedRun } from '../speed/runState';
import { figureValue, stepText } from './liveWords';
import { figureText, type LiveTarget, liveTarget, resultRows, rowTitle } from './resultFigures';

/**
 * Says each figure once, when its step ends ("Nearby: download, 5.1 Mbps"), so a screen reader is not read every
 * reading. Stays on the page after the run, so the last step's figure is said too.
 */
export function FigureAnnouncer({ run }: { run: SpeedRun }) {
  const { language } = useLanguage();
  const target = liveTarget(run);
  const key = target === null ? null : `${target.rowId}:${run.step}`;
  const [last, setLast] = useState<{ key: string | null; target: LiveTarget | null }>({ key, target });
  const [said, setSaid] = useState('');

  if (last.key !== key) {
    setLast({ key, target });
    const ended = last.target;
    const row = ended === null ? undefined : resultRows(run).find((entry) => entry.id === ended.rowId);
    const value = ended?.figure && row ? figureValue(row.result, ended.figure) : null;
    if (ended?.figure && row && value !== null) {
      setSaid(
        appWords('step.done', {
          step: stepText(ended, rowTitle(row, language)),
          value: figureText(ended.figure === 'delay' ? 'ms' : 'mbps', value),
        }),
      );
    }
  }

  return (
    <p aria-live="polite" className="sr-only">
      {said}
    </p>
  );
}
