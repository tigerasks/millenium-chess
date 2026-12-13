export type OrnamentKind = 'zigzag' | 'papyrus' | 'lotus';

/** A decorative band (see styles/ornaments.css); hidden from assistive technology. */
export function ornament(kind: OrnamentKind, className = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = `ornament-${kind} ${className}`.trim();
  el.setAttribute('aria-hidden', 'true');
  if (kind === 'lotus') {
    const flower = document.createElement('span');
    flower.className = 'ornament-lotus__flower';
    el.append(flower);
  }
  return el;
}
