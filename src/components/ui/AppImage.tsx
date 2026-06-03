'use client';

import React, { useCallback, useEffect, useMemo, useState, memo } from 'react';
import Image from 'next/image';

interface AppImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  quality?: number;
  placeholder?: 'blur' | 'empty';
  blurDataURL?: string;
  fill?: boolean;
  sizes?: string;
  onClick?: () => void;
  fallbackSrc?: string;
  loading?: 'lazy' | 'eager';
  unoptimized?: boolean;
  [key: string]: any;
}

const AppImage = memo(function AppImage({
  src,
  alt,
  width,
  height,
  className = '',
  priority = false,
  quality = 80,
  placeholder = 'empty',
  blurDataURL,
  fill = false,
  sizes,
  onClick,
  fallbackSrc = '/assets/images/no_image.png',
  loading = 'lazy',
  unoptimized = false,
  ...props
}: AppImageProps) {
  const [imageSrc, setImageSrc] = useState(src);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setImageSrc(src);
    setIsLoading(true);
    setHasError(false);
  }, [src]);

  const isExternalUrl = useMemo(
    () => typeof imageSrc === 'string' && imageSrc.startsWith('http'),
    [imageSrc]
  );

  const handleError = useCallback(() => {
    if (!hasError && imageSrc !== fallbackSrc) {
      setImageSrc(fallbackSrc);
      setHasError(true);
    }
    setIsLoading(false);
  }, [hasError, imageSrc, fallbackSrc]);

  const handleLoad = useCallback(() => {
    setIsLoading(false);
    setHasError(false);
  }, []);

  const imageClassName = useMemo(() => {
    const classes = [className];
    if (isLoading) {
      classes.push('bg-gray-200');
    }
    if (onClick) {
      classes.push('cursor-pointer hover:opacity-90 transition-opacity duration-200');
    }
    return classes.filter(Boolean).join(' ');
  }, [className, isLoading, onClick]);

  // External sources scroll smoother with native img in this UI than Next Image.
  if (isExternalUrl) {
    if (fill) {
      return (
        <div className="relative" style={{ width: '100%', height: '100%' }}>
          <img
            src={imageSrc}
            alt={alt}
            loading={priority ? 'eager' : loading}
            fetchPriority={priority ? 'high' : 'low'}
            decoding="async"
            onError={handleError}
            onLoad={handleLoad}
            onClick={onClick}
            className={`${imageClassName} w-full h-full object-cover`}
            {...props}
          />
        </div>
      );
    }

    return (
      <img
        src={imageSrc}
        alt={alt}
        width={width || 400}
        height={height || 300}
        loading={priority ? 'eager' : loading}
        fetchPriority={priority ? 'high' : 'low'}
        decoding="async"
        onError={handleError}
        onLoad={handleLoad}
        onClick={onClick}
        className={imageClassName}
        {...props}
      />
    );
  }

  const imageProps: any = {
    src: imageSrc,
    alt,
    className: imageClassName,
    quality,
    placeholder,
    unoptimized,
    onError: handleError,
    onLoad: handleLoad,
    onClick,
  };

  if (priority) {
    imageProps.priority = true;
  } else {
    imageProps.loading = loading;
  }

  if (blurDataURL && placeholder === 'blur') {
    imageProps.blurDataURL = blurDataURL;
  }

  if (fill) {
    return (
      <div className="relative" style={{ width: '100%', height: '100%' }}>
        <Image
          {...imageProps}
          fill
          sizes={sizes || '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw'}
          style={{ objectFit: 'cover' }}
          {...props}
        />
      </div>
    );
  }

  return (
    <Image
      {...imageProps}
      width={width || 400}
      height={height || 300}
      sizes={sizes}
      {...props}
    />
  );
});

AppImage.displayName = 'AppImage';

export default AppImage;
