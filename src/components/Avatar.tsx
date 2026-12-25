import { useEffect, useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

function isSafeImageSrc(src?: string): src is string {
  if (!src) return false;
  return src.startsWith('/src/assets/images/') || src.startsWith('https://');
}

export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials = (name || 'U')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const safeSrc = isSafeImageSrc(src) ? src : undefined;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center font-display font-semibold text-[var(--text-primary)] select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {safeSrc && !failed ? (
        <img
          src={safeSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover grayscale contrast-110"
        />
      ) : (
        <span>{initials || 'CK'}</span>
      )}
    </div>
  );
}
