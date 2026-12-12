import React, { useEffect, useRef, useState } from 'react';

export interface AnimatedNumberProps {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  duration = 900,
  prefix = '',
  suffix = '',
  minimumFractionDigits,
  maximumFractionDigits,
  className,
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? safeTarget : 0
  );
  const currentRef = useRef<number>(prefersReducedMotion() ? safeTarget : 0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const startValue = currentRef.current;
    if (startValue === safeTarget) {
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    let startTime: number | null = null;

    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const step = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp;
      }
      const elapsed = timestamp - startTime;
      const progress = duration > 0 ? Math.min(1, elapsed / duration) : 1;
      const eased = easeOutCubic(progress);
      const nextValue =
        progress >= 1 ? safeTarget : startValue + (safeTarget - startValue) * eased;

      currentRef.current = nextValue;
      setDisplayValue(nextValue);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);

    return () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [safeTarget, duration]);

  const isDone = displayValue === safeTarget;
  const resolvedMinDigits =
    minimumFractionDigits !== undefined
      ? minimumFractionDigits
      : Number.isInteger(safeTarget)
        ? 0
        : undefined;
  const resolvedMaxDigits =
    maximumFractionDigits !== undefined
      ? maximumFractionDigits
      : Number.isInteger(safeTarget)
        ? 0
        : 1;

  const formatted = isDone
    ? safeTarget.toLocaleString(
        'pt-BR',
        minimumFractionDigits !== undefined || maximumFractionDigits !== undefined
          ? {
              minimumFractionDigits: resolvedMinDigits,
              maximumFractionDigits: resolvedMaxDigits,
            }
          : undefined
      )
    : (resolvedMaxDigits === 0 ? Math.round(displayValue) : displayValue).toLocaleString(
        'pt-BR',
        {
          minimumFractionDigits: resolvedMinDigits ?? 0,
          maximumFractionDigits: resolvedMaxDigits ?? 0,
        }
      );

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
