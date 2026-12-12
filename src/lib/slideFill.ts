const activeAnimations = new WeakMap<HTMLElement, Animation>();

export interface SlideFillOptions {
  immediate?: boolean;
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
  toEl: HTMLElement | null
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
  to?: HTMLElement | null,
  container?: HTMLElement | null,
  options?: SlideFillOptions
): Animation | void {
  const isTwoArgCall = to === undefined && container === undefined;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (isTwoArgCall) {
    const fromEl = overlayOrFrom;
    const toEl = fromOrTo;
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
        duration: 850,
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

  if (!overlay || !from || !to || !container) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const originClipPath = getClipPathInset(from, containerRect);
  const destinationClipPath = getClipPathInset(to, containerRect);

  cancelPreviousAnimation(overlay);
  overlay.style.clipPath = destinationClipPath;

  if (
    options?.immediate ||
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
      duration: 850,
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
