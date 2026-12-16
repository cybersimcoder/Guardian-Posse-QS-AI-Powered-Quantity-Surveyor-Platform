import iconSrc from "./assets/jacob-icon-256.png";
import type { JacobIdentityProps } from "./JacobIdentity.types";
export type { JacobIdentityProps } from "./JacobIdentity.types";

export const JACOB_ICON_SRC = iconSrc;

/** Compact Jacob identity mark. Decorative: always place next to visible "Jacob" text. */
export function JacobIdentity({ size = 32, className, "data-testid": testId }: JacobIdentityProps) {
  return (
    <img
      src={iconSrc}
      width={256}
      height={256}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      className={className}
      data-testid={testId ?? "img-jacob-identity"}
      style={{ width: size, height: size, display: "block", flex: "none", objectFit: "contain" }}
    />
  );
}

export default JacobIdentity;
