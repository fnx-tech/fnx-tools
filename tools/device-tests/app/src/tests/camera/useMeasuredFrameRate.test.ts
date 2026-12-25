import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMeasuredFrameRate } from './useMeasuredFrameRate';

/** A video element whose frames the test delivers by hand. */
function fakeVideo() {
  let waiting: VideoFrameRequestCallback[] = [];
  const element = {
    requestVideoFrameCallback: (callback: VideoFrameRequestCallback) => waiting.push(callback),
    cancelVideoFrameCallback: () => {
      waiting = [];
    },
  } as unknown as HTMLVideoElement;
  return {
    element,
    frame(now: number) {
      const due = waiting;
      waiting = [];
      for (const callback of due) callback(now, {} as VideoFrameCallbackMetadata);
    },
  };
}

describe('useMeasuredFrameRate', () => {
  it('counts from the first frame, so a steady 40 frames per second reads 40 although the stream was set seconds earlier', () => {
    const video = fakeVideo();
    const ref = { current: video.element };
    const stream = {} as MediaStream;
    const { result } = renderHook(() => useMeasuredFrameRate(ref, stream));
    // The stream was set long before the first frame arrives.
    const first = 5000;
    act(() => {
      for (let frame = 0; frame < 40; frame += 1) video.frame(first + frame * 25);
    });
    expect(result.current).toBeNull();
    act(() => video.frame(first + 1000));
    expect(result.current).toBe(40);
  });

  it('shows nothing until a second of frames has passed and nothing without a stream', () => {
    const video = fakeVideo();
    const ref = { current: video.element };
    const { result } = renderHook(() => useMeasuredFrameRate(ref, null));
    act(() => {
      video.frame(0);
      video.frame(2000);
    });
    expect(result.current).toBeNull();
  });
});
