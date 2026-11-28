import type { ImgHTMLAttributes } from 'react';

type KelyaniMarkProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height'> & {
  /** Historical width of the 3:2 wordmark; the emblem tile keeps the same height (size × 2/3). */
  size?: number;
};

/** KELYANI emblem only (no wordmark): chocolate mark on transparent background. */
export default function KelyaniMark({ size = 120, className, ...props }: KelyaniMarkProps) {
  const side = Math.round(size * 2 / 3);
  return (
    <img
      src="/kelyani-emblem-chocolat.png"
      alt="KELYANI"
      width={side}
      height={side}
      className={className}
      style={{
        width: side,
        height: side,
        objectFit: 'contain',
        flexShrink: 0,
        display: 'block',
        ...props.style,
      }}
      {...props}
    />
  );
}
