import { useEffect, useRef, useState } from "react";

/**
 * WritingPad — a handwriting area that works like paper on a tablet.
 * Draw with a finger or a stylus (pointer events cover both). The pen writes
 * in dark blue, the eraser wipes, Clear empties the pad. The ruled lines are
 * a CSS background, so erasing never wipes the lines. The drawing itself is
 * never graded — it is scratch work, exactly like the margin of a test.
 *
 * The pad is tall by default (360px) for finger writing, and the ⛶ button
 * opens it full-screen — the drawing survives the switch, because resizing
 * the canvas copies the current drawing to an offscreen canvas first and
 * draws it back scaled, instead of wiping it.
 */
export function WritingPad({ label, height = 360 }: { label?: string; height?: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const [expanded, setExpanded] = useState(false);

  // Size the canvas backing store to the element (crisp on retina/tablet
  // screens). Runs on mount, on window resize, and when the pad goes
  // full-screen — the drawing is copied through an offscreen canvas so a
  // resize never wipes it.
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w < 1 || h < 1) return;
      // Save the current drawing synchronously before the resize clears it.
      const off = document.createElement("canvas");
      off.width = canvas.width;
      off.height = canvas.height;
      const offCtx = off.getContext("2d");
      if (offCtx && canvas.width > 0 && canvas.height > 0) offCtx.drawImage(canvas, 0, 0);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (off.width > 0 && off.height > 0) ctx.drawImage(off, 0, 0, w, h);
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, [height, expanded]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const strokeTo = (p: { x: number; y: number }) => {
    const ctx = canvasRef.current!.getContext("2d");
    const last = lastRef.current;
    if (!ctx || !last) return;
    const erasing = toolRef.current === "eraser";
    ctx.save();
    ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over";
    ctx.strokeStyle = erasing ? "#000000" : "#1e3a5f";
    ctx.lineWidth = erasing ? 28 : 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    // A short curve through the midpoint smooths the stroke.
    const mx = (last.x + p.x) / 2;
    const my = (last.y + p.y) / 2;
    ctx.quadraticCurveTo(last.x, last.y, mx, my);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    lastRef.current = p;
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = pos(e);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    strokeTo(pos(e));
  };
  const onUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  return (
    <div className={expanded ? "fixed inset-0 z-50 flex touch-none flex-col bg-[var(--dojo-bg)] p-3" : "w-full"}>
      {label && <div className="mb-1 text-base font-bold text-foreground/70">{label}</div>}
      <div
        ref={wrapRef}
        className={`relative w-full overflow-hidden rounded-xl border-2 border-foreground/20 bg-white ${
          expanded ? "min-h-0 flex-1" : ""
        }`}
        style={
          expanded
            ? {
                backgroundImage:
                  "repeating-linear-gradient(transparent, transparent 31px, rgba(30,58,95,0.18) 31px, rgba(30,58,95,0.18) 32px)",
                backgroundPosition: "0 8px",
              }
            : {
                height,
                backgroundImage:
                  "repeating-linear-gradient(transparent, transparent 31px, rgba(30,58,95,0.18) 31px, rgba(30,58,95,0.18) 32px)",
                backgroundPosition: "0 8px",
              }
        }
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={onUp}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTool("pen")}
          className={`min-h-[44px] rounded-full px-4 py-2 text-base font-black ${
            tool === "pen" ? "bg-[var(--dojo-primary)] text-white" : "bg-white/70 text-foreground/70"
          }`}
        >
          ✏️ Pen
        </button>
        <button
          type="button"
          onClick={() => setTool("eraser")}
          className={`min-h-[44px] rounded-full px-4 py-2 text-base font-black ${
            tool === "eraser" ? "bg-[var(--dojo-primary)] text-white" : "bg-white/70 text-foreground/70"
          }`}
        >
          🧽 Eraser
        </button>
        <button
          type="button"
          onClick={clear}
          className="min-h-[44px] rounded-full bg-white/70 px-4 py-2 text-base font-black text-foreground/70"
        >
          🗑 Clear
        </button>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto min-h-[44px] rounded-full bg-white/70 px-4 py-2 text-base font-black text-foreground/70"
        >
          {expanded ? "✕ Close" : "⛶ Full screen"}
        </button>
      </div>
    </div>
  );
}

/**
 * MarginCanvas — a full-screen drawing layer behind the School Test content
 * (Nov 25 2026, Nurlan's request). On a wide screen (a landscape tablet) the
 * problem card is centered and capped, leaving empty margins on both sides.
 * This canvas fills the whole viewport behind the content, so the child can
 * write in those empty side areas too — the card sits on top and stays fully
 * interactive; only the exposed margins are drawable. A small floating
 * toolbar (bottom-left) switches pen/eraser and clears. Wide screens only —
 * on a phone there are no side margins. The drawing clears when the problem
 * changes (resetKey = problem index). Like the pad, it is never graded.
 *
 * A strip on the right edge is left uncovered (Nov 30 2026): touches there
 * scroll the page instead of drawing, so the test can still be scrolled on
 * the tablet. Dec 1 2026 the strip grew to 48 px with a chunky Mario
 * red-and-blue thumb (Nurlan's pick) that can be dragged to scroll; swipes
 * beside the thumb still scroll natively.
 */
const SCROLL_STRIP = 48; // px of free (scrollable) space on the right edge
const TRACK_PAD = 10; // px inset of the groove from the top/bottom edge

export function MarginCanvas({ resetKey }: { resetKey: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const toolRef = useRef(tool);
  toolRef.current = tool;
  // Scroll position for the cartoon thumb (position + drag mapping).
  const [scroll, setScroll] = useState({ top: 0, height: 0, view: 0 });
  const dragRef = useRef<{ startY: number; startScroll: number } | null>(null);

  useEffect(() => {
    const read = () => {
      const el = document.scrollingElement ?? document.documentElement;
      setScroll({ top: el.scrollTop, height: el.scrollHeight, view: window.innerHeight });
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  // Size the backing store to the viewport; preserve the drawing on resize.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, window.innerWidth - SCROLL_STRIP);
      const h = window.innerHeight;
      const off = document.createElement("canvas");
      off.width = canvas.width;
      off.height = canvas.height;
      const offCtx = off.getContext("2d");
      if (offCtx && canvas.width > 0 && canvas.height > 0) offCtx.drawImage(canvas, 0, 0);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (off.width > 0 && off.height > 0) ctx.drawImage(off, 0, 0, w, h);
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);

  // A new problem starts with clean margins.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [resetKey]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const strokeTo = (p: { x: number; y: number }) => {
    const ctx = canvasRef.current!.getContext("2d");
    const last = lastRef.current;
    if (!ctx || !last) return;
    const erasing = toolRef.current === "eraser";
    ctx.save();
    ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over";
    ctx.strokeStyle = erasing ? "#000000" : "#1e3a5f";
    ctx.lineWidth = erasing ? 28 : 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    const mx = (last.x + p.x) / 2;
    const my = (last.y + p.y) / 2;
    ctx.quadraticCurveTo(last.x, last.y, mx, my);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    lastRef.current = p;
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = pos(e);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    strokeTo(pos(e));
  };
  const onUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Thumb geometry for the cartoon scroll track: the groove is inset by
  // TRACK_PAD; the thumb's height is the visible fraction of the page
  // (at least 56 px so small fingers can grab it), its top the scrolled
  // fraction. Hidden when the page fits without scrolling.
  const scrollable = scroll.height > scroll.view + 1;
  const trackH = Math.max(0, scroll.view - TRACK_PAD * 2);
  const thumbH = scrollable ? Math.min(trackH, Math.max(56, (scroll.view / scroll.height) * trackH)) : 0;
  const thumbTop = scrollable ? TRACK_PAD + (scroll.top / (scroll.height - scroll.view)) * (trackH - thumbH) : 0;

  // Dragging the thumb scrolls the page: finger travel maps onto the
  // scroll range in proportion to the thumb's travel inside the groove.
  const onThumbDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = document.scrollingElement ?? document.documentElement;
    dragRef.current = { startY: e.clientY, startScroll: el.scrollTop };
  };
  const onThumbMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    const el = document.scrollingElement ?? document.documentElement;
    const travel = Math.max(1, trackH - thumbH);
    const range = Math.max(0, el.scrollHeight - window.innerHeight);
    const next = drag.startScroll + (e.clientY - drag.startY) * (range / travel);
    window.scrollTo(0, Math.min(range, Math.max(0, next)));
  };
  const onThumbUp = () => {
    dragRef.current = null;
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className="fixed inset-y-0 left-0 z-0 hidden touch-none md:block"
        style={{ background: "var(--dojo-bg)" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
      />
      {/* Scroll strip: the canvas stops short of the right edge, so a swipe
          here scrolls the page instead of drawing. The Mario red-and-blue
          thumb (Dec 1 2026) can also be grabbed and dragged; the rest of
          the strip stays pointer-events-none so swipes scroll natively. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 right-0 z-20 hidden md:block"
        style={{ width: SCROLL_STRIP }}
      >
        <div
          className="absolute left-1/2 w-4 -translate-x-1/2 rounded-full border-2 border-[#3b82f6] bg-[#bfdbfe]"
          style={{ top: TRACK_PAD, bottom: TRACK_PAD }}
        />
        {scrollable && (
          <div
            className="pointer-events-auto absolute left-1/2 flex w-[34px] -translate-x-1/2 touch-none flex-col items-center justify-center gap-[7px] rounded-full border-[3px] border-[#7f1d1d] bg-[#e52521] shadow-[0_3px_0_#7f1d1d,0_6px_12px_rgba(0,0,0,0.25)]"
            style={{ top: thumbTop, height: thumbH }}
            onPointerDown={onThumbDown}
            onPointerMove={onThumbMove}
            onPointerUp={onThumbUp}
            onPointerCancel={onThumbUp}
          >
            <span className="h-[7px] w-[7px] rounded-full bg-white" />
            <span className="h-[7px] w-[7px] rounded-full bg-white" />
            <span className="h-[7px] w-[7px] rounded-full bg-white" />
          </div>
        )}
      </div>
      <div className="fixed bottom-3 left-3 z-20 hidden gap-2 md:flex">
        <button
          type="button"
          onClick={() => setTool("pen")}
          className={`min-h-[44px] rounded-full px-4 py-2 text-base font-black shadow ${
            tool === "pen" ? "bg-[var(--dojo-primary)] text-white" : "bg-white/70 text-foreground/70"
          }`}
        >
          ✏️ Pen
        </button>
        <button
          type="button"
          onClick={() => setTool("eraser")}
          className={`min-h-[44px] rounded-full px-4 py-2 text-base font-black shadow ${
            tool === "eraser" ? "bg-[var(--dojo-primary)] text-white" : "bg-white/70 text-foreground/70"
          }`}
        >
          🧽 Eraser
        </button>
        <button
          type="button"
          onClick={clear}
          className="min-h-[44px] rounded-full bg-white/70 px-4 py-2 text-base font-black text-foreground/70 shadow"
        >
          🗑 Clear
        </button>
      </div>
    </>
  );
}
