import { Button } from '@fenix/ui';
import { Download } from 'lucide-react';
import { cameraWords } from './words';

export interface CameraPhotoProps {
  /** An object URL of the PNG, made on the device. */
  url: string;
}

/** The still taken from the preview and a link that saves it as a PNG. */
export function CameraPhoto({ url }: CameraPhotoProps) {
  return (
    <div className="flex flex-col items-start gap-2">
      <img src={url} alt={cameraWords('camera.photo.alt')} className="max-w-full" />
      <Button asChild variant="outline" size="sm" icon={Download}>
        <a href={url} download="camera-photo.png">
          {cameraWords('camera.photo.save')}
        </a>
      </Button>
    </div>
  );
}
