import { type RefObject, useEffect, useState } from 'react';

export interface DrawnSize {
  width: number;
  height: number;
}

/**
 * The picture size as the video element draws it, upright on a phone held upright; null until the first frame is
 * known. Follows rotation and size changes of the stream, and starts again for each new `stream`.
 */
export function useDrawnSize(video: RefObject<HTMLVideoElement | null>, stream: MediaStream | null): DrawnSize | null {
  const [size, setSize] = useState<DrawnSize | null>(null);

  useEffect(() => {
    const element = video.current;
    if (stream === null || element === null) return;
    const read = () => {
      const { videoWidth, videoHeight } = element;
      if (videoWidth === 0 || videoHeight === 0) return;
      setSize((old) =>
        old !== null && old.width === videoWidth && old.height === videoHeight ? old : { width: videoWidth, height: videoHeight },
      );
    };
    read();
    element.addEventListener('loadedmetadata', read);
    element.addEventListener('resize', read);
    return () => {
      element.removeEventListener('loadedmetadata', read);
      element.removeEventListener('resize', read);
      setSize(null);
    };
  }, [video, stream]);

  return size;
}
