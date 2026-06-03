import React from 'react';

type BrandWordmarkProps = {
  className?: string;
  titleClassName?: string;
  xClassName?: string;
  subtitleClassName?: string;
  subtitle?: string;
};

export default function BrandWordmark({
  className = '',
  titleClassName = '',
  xClassName = '',
  subtitleClassName = '',
  subtitle = 'HOSTELS',
}: BrandWordmarkProps) {
  const subtitleChars = subtitle.toUpperCase().split('');

  return (
    <div className={`inline-block leading-none ${className}`}>
      <span className="relative inline-block pb-[0.15rem] align-top">
        <span className={`block font-display font-black tracking-tight text-base leading-none ${titleClassName}`}>
          AJI<span className={xClassName}>X</span>
        </span>
        <span
          className={`absolute left-0 top-full block w-full leading-none ${subtitleClassName}`}
        >
          <span className="flex w-full items-center justify-between opacity-35">
            {subtitleChars.map((char, index) => (
              <span key={`${char}-${index}`} className="block font-display font-black text-[0.5rem]">
                {char === ' ' ? '\u00A0' : char}
              </span>
            ))}
          </span>
        </span>
      </span>
    </div>
  );
}
