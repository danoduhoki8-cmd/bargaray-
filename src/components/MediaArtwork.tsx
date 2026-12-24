import React, { useEffect, useState } from 'react';
import { Music, Video } from 'lucide-react';
import { getThumbnailBlob } from '../lib/offlineDb';

interface MediaArtworkProps {
  itemId?: string;
  src?: string;
  alt: string;
  type?: 'audio' | 'video';
  className?: string;
  iconSize?: number;
}

export const MediaArtwork: React.FC<MediaArtworkProps> = ({
  itemId,
  src,
  alt,
  type = 'audio',
  className = '',
  iconSize = 24,
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(src || '');
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setHasError(false);

    const resolve = async () => {
      if (itemId) {
        const cachedBlob = await getThumbnailBlob(itemId);
        if (cachedBlob && active) {
          objectUrl = URL.createObjectURL(cachedBlob);
          setResolvedSrc(objectUrl);
          return;
        }
      }
      if (active) {
        setResolvedSrc(src || '');
      }
    };

    resolve();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [itemId, src]);

  if (!resolvedSrc || hasError) {
    return (
      <div
        className={`flex items-center justify-center bg-[#1C2028] text-[#E5A93C]/80 ${className}`}
        aria-label={alt}
      >
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#23201B] via-[#171A21] to-[#111318]">
          {type === 'video' ? (
            <Video size={iconSize} strokeWidth={1.6} />
          ) : (
            <Music size={iconSize} strokeWidth={1.6} />
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
      loading="lazy"
    />
  );
};
