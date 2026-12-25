import type { HTMLAttributes } from 'react';
import { cn } from '@/components/ui';
import { useGeser } from '@/lib/gerak';

/** Pembungkus tombol pilihan dengan penanda yang mengalir ke pilihan aktif. */
export default function Geser({ as: Tag = 'div', className, ...rest }: HTMLAttributes<HTMLElement> & { as?: 'div' | 'nav' }) {
  const ref = useGeser<HTMLDivElement>();
  return <Tag ref={ref} className={cn('geser', className)} {...rest} />;
}
