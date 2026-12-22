import React, { useRef, useState } from 'react';

interface TouchJoystickProps {
  onChange: (x: number, y: number) => void;
}

const MAX_RADIUS = 44;

export const TouchJoystick: React.FC<TouchJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromEvent = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onChange(dx / MAX_RADIUS, dy / MAX_RADIUS);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromEvent(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromEvent(e.clientX, e.clientY);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      role="application"
      aria-label="Movement joystick"
      className="pointer-events-auto relative flex h-[124px] w-[124px] touch-none items-center justify-center rounded-full sm:h-[128px] sm:w-[128px]"
      style={{
        background: 'rgba(255, 250, 240, 0.78)',
        border: '3px solid rgba(176, 138, 102, 0.78)',
        boxShadow: '0 6px 0 rgba(121, 85, 62, 0.16), inset 0 4px 10px rgba(121, 85, 62, 0.12)',
      }}
    >
      {/* Directional notches */}
      <span className="absolute top-2.5 h-2 w-2 rounded-full bg-[#c9ae8c]" aria-hidden="true" />
      <span className="absolute bottom-2.5 h-2 w-2 rounded-full bg-[#c9ae8c]" aria-hidden="true" />
      <span className="absolute left-2.5 h-2 w-2 rounded-full bg-[#c9ae8c]" aria-hidden="true" />
      <span className="absolute right-2.5 h-2 w-2 rounded-full bg-[#c9ae8c]" aria-hidden="true" />

      {/* Inner thumb knob */}
      <div
        className="h-14 w-14 rounded-full"
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0) scale(${active ? 1.06 : 1})`,
          transition: active ? 'none' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          background: active
            ? 'linear-gradient(180deg, #ff997d 0%, #f16c4f 100%)'
            : 'linear-gradient(180deg, #fffcf6 0%, #f0e0ca 100%)',
          border: active ? '3px solid #c94e36' : '3px solid #c9ae8c',
          boxShadow: active
            ? '0 4px 0 #b8422b'
            : '0 4px 0 #b69a77',
        }}
      />
    </div>
  );
};
