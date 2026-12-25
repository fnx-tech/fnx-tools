import { Button, Stack, Text } from '@fenix/ui';
import type { Channel } from './tonePlayer';
import { speakersWords } from './words';

const CHANNELS: readonly Channel[] = ['left', 'right', 'both'];

const CHANNEL_KEYS: Record<Channel, string> = {
  left: 'speakers.left',
  right: 'speakers.right',
  both: 'speakers.both',
};

export interface ChannelButtonsProps {
  /** The channel whose tone is playing, or `null`. */
  playing: Channel | null;
  /** Whether the first button is the next thing to do: true while nothing in the card plays. */
  offerFirst: boolean;
  onPlay: (channel: Channel) => void;
  onStop: () => void;
}

/** Left, Right and Both, always in that order from left to right: they name physical channels, not reading sides. */
export function ChannelButtons({ playing, offerFirst, onPlay, onStop }: ChannelButtonsProps) {
  return (
    <Stack gap="sm">
      <Text weight="medium">{speakersWords('speakers.channels.title')}</Text>
      <Text size="sm" tone="muted">
        {speakersWords('speakers.channels.help')}
      </Text>
      <div dir="ltr" className="flex flex-wrap gap-2">
        {CHANNELS.map((channel) => (
          <Button
            key={channel}
            type="button"
            variant={playing === channel || (offerFirst && channel === CHANNELS[0]) ? 'default' : 'outline'}
            aria-pressed={playing === channel}
            onClick={() => (playing === channel ? onStop() : onPlay(channel))}
          >
            {speakersWords(CHANNEL_KEYS[channel])}
          </Button>
        ))}
      </div>
      <Text role="status" size="sm" tone="muted">
        {playing === null ? '' : speakersWords('speakers.playing', { channel: speakersWords(CHANNEL_KEYS[playing]) })}
      </Text>
    </Stack>
  );
}
