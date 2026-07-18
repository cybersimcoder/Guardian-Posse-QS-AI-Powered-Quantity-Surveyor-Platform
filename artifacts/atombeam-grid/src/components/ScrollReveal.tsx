/**
 * ScrollReveal — spring-driven entrance animation triggered when the element
 * enters the viewport. Wraps any children; supports staggered child reveals
 * via the `stagger` prop.
 *
 * Usage:
 *   <ScrollReveal>
 *     <SomeSection />
 *   </ScrollReveal>
 *
 *   <ScrollReveal stagger className="grid grid-cols-3 gap-4">
 *     <Card /><Card /><Card />
 *   </ScrollReveal>
 */
import { useRef, useEffect, useState, type ReactNode, type CSSProperties } from "react";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Delay before animation fires (ms). Default 0. */
  delay?: number;
  /** Stagger each direct child with an incrementing delay. */
  stagger?: boolean;
  /** Stagger interval in ms. Default 80. */
  staggerMs?: number;
  /** Direction the element slides in from. Default "up". */
  from?: "up" | "down" | "left" | "right" | "none";
  /** Distance in px. Default 28. */
  distance?: number;
  /** Trigger threshold (0–1). Default 0.12. */
  threshold?: number;
}

function directionTranslate(from: ScrollRevealProps["from"], distance: number) {
  switch (from) {
    case "up":    return `translateY(${distance}px)`;
    case "down":  return `translateY(-${distance}px)`;
    case "left":  return `translateX(${distance}px)`;
    case "right": return `translateX(-${distance}px)`;
    default:      return "none";
  }
}

export function ScrollReveal({
  children,
  className,
  style,
  delay = 0,
  stagger = false,
  staggerMs = 80,
  from = "up",
  distance = 28,
  threshold = 0.12,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); ob.disconnect(); } },
      { threshold },
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [threshold]);

  if (stagger) {
    return (
      <div ref={ref} className={className} style={style}>
        {Array.isArray(children)
          ? children.map((child, i) => (
              <div
                key={i}
                style={{
                  transition: `opacity 0.55s cubic-bezier(.22,1,.36,1) ${delay + i * staggerMs}ms, transform 0.55s cubic-bezier(.22,1,.36,1) ${delay + i * staggerMs}ms`,
                  opacity: visible ? 1 : 0,
                  transform: visible ? "none" : directionTranslate(from, distance),
                }}
              >
                {child}
              </div>
            ))
          : children}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={className}
      style={{
        ...style,
        transition: `opacity 0.55s cubic-bezier(.22,1,.36,1) ${delay}ms, transform 0.55s cubic-bezier(.22,1,.36,1) ${delay}ms`,
        opacity: visible ? 1 : 0,
        transform: visible ? "none" : directionTranslate(from, distance),
      }}
    >
      {children}
    </div>
  );
}
