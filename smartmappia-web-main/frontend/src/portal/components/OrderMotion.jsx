import { useEffect, useRef } from 'react';

export function SheetHandle({ onClose }) {
  const start = useRef(null);
  useEffect(() => {
    function escape(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);
  return (
    <div aria-hidden="true" className="sheet-handle"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = event.clientY;
      }}
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={event => {
        if (start.current !== null && event.clientY - start.current > 56) onClose();
        start.current = null;
      }}
    />
  );
}

// Capture the initiating control before a successful mutation closes its sheet.
export function confirmAddition(origin, image) {
  if (!origin || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  requestAnimationFrame(() => {
    const target = document.querySelector('[data-cart-target]');
    if (!target || !target.animate) return;
    const end = target.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'cart-flight';
    dot.setAttribute('aria-hidden', 'true');
    if (image) {
      const thumb = new Image();
      thumb.src = image;
      dot.append(thumb);
    }
    document.body.append(dot);
    const x = origin.left + origin.width / 2;
    const y = origin.top + origin.height / 2;
    const dx = end.left + end.width / 2;
    const dy = end.top + end.height / 2;
    const move = (a,b,s) => 'translate(' + a + 'px,' + b + 'px) scale(' + s + ')';
    const flight = dot.animate([
      { transform: move(x,y,0.75), opacity: 0 },
      { transform: move((x+dx)/2, Math.min(y,dy)-64,1), opacity: 1, offset: .4 },
      { transform: move(dx,dy,.25), opacity: 0 }
    ], { duration: 390, easing: 'ease-out' });
    flight.onfinish = flight.oncancel = () => dot.remove();
  });
}
