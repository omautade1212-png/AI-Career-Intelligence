import { motion, useReducedMotion } from 'motion/react';
import { EASE_OUT_EXPO } from './MotionPrimitives';

export const OFFICIAL_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-11-24_at_12.40.44_PM_042842fb.jpeg';

interface BrandLogoProps {
  size?: 'header' | 'footer';
  className?: string;
}

export function BrandLogo({ size = 'header', className = '' }: BrandLogoProps) {
  const prefersReduced = useReducedMotion();

  const sizeClasses =
    size === 'header'
      ? 'h-9 w-9 sm:h-10 sm:w-10'
      : 'h-7 w-7 sm:h-8 sm:w-8';

  const pixelDimension = size === 'header' ? 40 : 32;

  return (
    <motion.img
      src={OFFICIAL_LOGO_SRC}
      alt="AI Career Intelligence logo"
      width={pixelDimension}
      height={pixelDimension}
      decoding="async"
      initial={prefersReduced ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.45, ease: EASE_OUT_EXPO }
      }
      className={`${sizeClasses} shrink-0 object-contain select-none ${className}`}
    />
  );
}
