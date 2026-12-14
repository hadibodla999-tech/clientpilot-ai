"use client";
import { useRef } from "react";

// Drag to spin; hovering tilts it toward the pointer.
export default function Gyro({ size }: { size?: string }) {
  const rig = useRef<HTMLDivElement>(null);
  const s = useRef({ bx: -18, by: 24, ox: 0, oy: 0, last: null as [number, number] | null });

  function apply() {
    const { bx, by, ox, oy } = s.current;
    rig.current?.style.setProperty("--rx", `${bx + ox}deg`);
    rig.current?.style.setProperty("--ry", `${by + oy}deg`);
  }

  return (
    <div
      className="stage"
      style={size ? { "--size": size } as React.CSSProperties : undefined}
      role="img"
      aria-label="Interactive 3D gyroscope. Drag to rotate."
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        s.current.last = [e.clientX, e.clientY];
        rig.current?.classList.add("drag");
      }}
      onPointerMove={(e) => {
        const st = s.current;
        if (st.last) {
          st.by += (e.clientX - st.last[0]) * 0.6;
          st.bx -= (e.clientY - st.last[1]) * 0.6;
          st.last = [e.clientX, e.clientY];
        } else {
          const r = e.currentTarget.getBoundingClientRect();
          st.oy = ((e.clientX - r.left) / r.width - 0.5) * 24;
          st.ox = -((e.clientY - r.top) / r.height - 0.5) * 16;
        }
        apply();
      }}
      onPointerUp={() => {
        s.current.last = null;
        rig.current?.classList.remove("drag");
      }}
      onPointerLeave={() => {
        s.current.ox = s.current.oy = 0;
        apply();
      }}
    >
      <div ref={rig} className="rig">
        <div className="ring ring-a" />
        <div className="ring ring-b" />
        <div className="ring ring-c" />
      </div>
      <div className="core" />
    </div>
  );
}
