import { useEffect, useState } from 'react';
import { resolveApiUrl } from '@/lib/api';
import { initials } from '@/lib/format';
import { cn } from '@/components/ui';

interface UserAvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export default function UserAvatar({ name, photoUrl, size = 'md', className }: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [photoUrl]);

  const showImg = Boolean(photoUrl && !imgFailed);

  return (
    <span
      className={cn(
        'avatar',
        size === 'sm' && 'avatar-sm',
        size === 'lg' && 'avatar-lg',
        size === 'xl' && 'avatar-xl',
        showImg && 'avatar-has-photo',
        showImg && !imgLoaded && 'skeleton',
        className,
      )}
      title={name}
    >
      {showImg ? (
        <img
          src={resolveApiUrl(photoUrl!)}
          alt={`Foto profil ${name}`}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgFailed(true)}
          className="avatar-img"
          style={{ opacity: imgLoaded ? 1 : 0, transition: 'opacity 180ms ease' }}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
