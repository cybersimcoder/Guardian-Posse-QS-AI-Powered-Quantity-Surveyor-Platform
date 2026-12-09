import introduceSrc from "./assets/jacob-introduce.webp";
import waveSrc from "./assets/jacob-wave.webp";
import nuclearSrc from "./assets/jacob-nuclear.webp";

export type JacobPose = "introduce" | "wave" | "nuclear";

const SOURCES: Record<JacobPose, { src: string; w: number; h: number }> = {
  introduce: { src: introduceSrc, w: 451, h: 766 },
  wave: { src: waveSrc, w: 294, h: 544 },
  nuclear: { src: nuclearSrc, w: 396, h: 700 },
};

const CSS = `
@keyframes jacob-arrive{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
@keyframes jacob-settle{0%{transform:rotate(0)}40%{transform:rotate(-2.5deg)}70%{transform:rotate(1.2deg)}100%{transform:rotate(0)}}
.jacob-char{position:relative;display:inline-block;line-height:0}
.jacob-char img{display:block;width:100%;height:auto;user-select:none;-webkit-user-drag:none}
.jacob-char[data-animate="true"]{animation:jacob-arrive .7s cubic-bezier(.2,.8,.2,1) both}
.jacob-char[data-animate="true"] img{transform-origin:50% 95%;animation:jacob-settle 1.4s ease-in-out .7s 1 both}
.jacob-char-shadow{position:absolute;left:18%;right:18%;bottom:-4px;height:14px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,20,30,.45),transparent)}
@media (prefers-reduced-motion: reduce){.jacob-char[data-animate="true"],.jacob-char[data-animate="true"] img{animation:none}}
`;

export interface JacobCharacterProps {
  pose?: JacobPose;
  /** Rendered width in px (height follows aspect ratio). */
  size?: number;
  /** Accessible description. Pass "" to mark decorative. */
  alt?: string;
  animate?: boolean;
  loading?: "eager" | "lazy";
  shadow?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function JacobCharacter({
  pose = "introduce",
  size = 220,
  alt,
  animate = true,
  loading = "lazy",
  shadow = true,
  className,
  "data-testid": testId,
}: JacobCharacterProps) {
  const s = SOURCES[pose];
  const label = alt ?? (pose === "nuclear"
    ? "Jacob in yellow workwear and a Guardian Posse vest"
    : pose === "wave"
    ? "Jacob, the Guardian Posse desktop companion, waving hello"
    : "Jacob, the Guardian Posse desktop companion, gesturing as he introduces himself");
  return (
    <span className={`jacob-char ${className ?? ""}`} style={{ width: size, maxWidth: "100%" }} data-animate={animate ? "true" : "false"} data-testid={testId ?? `img-jacob-${pose}`}>
      <style>{CSS}</style>
      {shadow && <span className="jacob-char-shadow" aria-hidden="true" />}
      <img src={s.src} width={s.w} height={s.h} alt={label} loading={loading} decoding="async" draggable={false} style={{ position: "relative" }} />
    </span>
  );
}

export default JacobCharacter;
