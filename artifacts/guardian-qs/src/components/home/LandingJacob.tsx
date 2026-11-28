import jacobArtwork from "@/assets/jacob-nuclear-landing.png";

/** Landing-only artwork; shared and native Jacob appearances stay unchanged. */
export function LandingJacob({
  size,
  alt = "Jacob, the Guardian Posse desktop companion, in yellow-and-navy workwear, gesturing hello",
  "data-testid": testId,
}: {
  size: number;
  alt?: string;
  "data-testid"?: string;
}) {
  return (
    <span
      data-testid={testId}
      style={{ display: "inline-block", width: size, maxWidth: "100%", lineHeight: 0 }}
    >
      <img
        src={jacobArtwork}
        alt={alt}
        width={478}
        height={845}
        loading="lazy"
        decoding="async"
        draggable={false}
        style={{ display: "block", width: "100%", height: "auto" }}
      />
    </span>
  );
}
