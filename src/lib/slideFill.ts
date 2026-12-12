const activeAnimations = new WeakMap<HTMLElement, Animation>();

export interface SlideFillOptions {
  immediate?: boolean;
  duration?: number;
}

function getClipPathInset(target: HTMLElement, containerRect: DOMRect): string {
  const rect = target.getBoundingClientRect();
  const top = rect.top - containerRect.top;
  const right = containerRect.right - rect.right;
  const bottom = containerRect.bottom - rect.bottom;
  const left = rect.left - containerRect.left;
  return `inset(${top}px ${right}px ${bottom}px ${left}px round 12px)`;
}

function cancelPreviousAnimation(element: HTMLElement): void {
  const previous = activeAnimations.get(element);
  if (previous) {
    previous.cancel();
    activeAnimations.delete(element);
  }
  if (typeof element.getAnimations === 'function') {
    for (const anim of element.getAnimations()) {
      anim.cancel();
    }
  }
}

export function slideFill(
  fromEl: HTMLElement | null,
  toEl: HTMLElement | null,
  options?: SlideFillOptions
): Animation | void;
export function slideFill(
  overlay: HTMLElement | null,
  from: HTMLElement | null,
  to: HTMLElement | null,
  container: HTMLElement | null,
  options?: SlideFillOptions
): Animation | void;
export function slideFill(
  overlayOrFrom: HTMLElement | null,
  fromOrTo: HTMLElement | null,
  toOrOptions?: HTMLElement | null | SlideFillOptions,
  container?: HTMLElement | null,
  optionsArg?: SlideFillOptions
): Animation | void {
  const isTwoArgCall = toOrOptions === undefined || (toOrOptions !== null && typeof toOrOptions === 'object' && !('getBoundingClientRect' in toOrOptions));

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (isTwoArgCall) {
    const fromEl = overlayOrFrom;
    const toEl = fromOrTo;
    const opts = toOrOptions as SlideFillOptions | undefined;
    if (!fromEl || !toEl) {
      return;
    }

    cancelPreviousAnimation(toEl);
    toEl.style.clipPath = 'inset(0px 0px 0px 0px round 12px)';

    if (prefersReducedMotion || fromEl === toEl || typeof toEl.animate !== 'function') {
      return;
    }

    const f = fromEl.getBoundingClientRect();
    const t = toEl.getBoundingClientRect();
    const top = f.top - t.top;
    const left = f.left - t.left;
    const right = t.right - f.right;
    const bottom = t.bottom - f.bottom;

    const animation = toEl.animate(
      [
        { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 12px)` },
        { clipPath: 'inset(0px 0px 0px 0px round 12px)' },
      ],
      {
        duration: opts?.duration ?? 850,
        easing: 'cubic-bezier(0.455, 0.03, 0.515, 0.955)',
        fill: 'both',
      }
    );

    activeAnimations.set(toEl, animation);

    animation.addEventListener('cancel', () => {
      if (activeAnimations.get(toEl) === animation) {
        activeAnimations.delete(toEl);
      }
    });

    return animation;
  }

  const overlay = overlayOrFrom;
  const from = fromOrTo;
  const to = toOrOptions as HTMLElement | null;
  const opts = optionsArg;

  if (!overlay || !from || !to || !container) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const originClipPath = getClipPathInset(from, containerRect);
  const destinationClipPath = getClipPathInset(to, containerRect);

  cancelPreviousAnimation(overlay);
  overlay.style.clipPath = destinationClipPath;

  if (
    opts?.immediate ||
    prefersReducedMotion ||
    from === to ||
    originClipPath === destinationClipPath ||
    typeof overlay.animate !== 'function'
  ) {
    return;
  }

  const animation = overlay.animate(
    [{ clipPath: originClipPath }, { clipPath: destinationClipPath }],
    {
      duration: opts?.duration ?? 250,
      easing: 'cubic-bezier(0.455, 0.03, 0.515, 0.955)',
      fill: 'forwards',
    }
  );

  activeAnimations.set(overlay, animation);

  animation.addEventListener('cancel', () => {
    if (activeAnimations.get(overlay) === animation) {
      activeAnimations.delete(overlay);
    }
  });

  return animation;
}
