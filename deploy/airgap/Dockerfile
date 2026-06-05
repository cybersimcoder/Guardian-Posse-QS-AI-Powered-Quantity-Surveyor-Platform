# Verification Enclave — air-gap image.
#
# Multi-arch (linux/amd64 + linux/arm64) so it runs on commodity x86 servers AND
# on ARM64 Grace-class hardware (e.g. an on-prem NVIDIA "Spark" cluster).
#
# Build CONTEXT must be the repo root (this is a pnpm monorepo):
#   docker build -f deploy/airgap/Dockerfile -t verification-enclave:local .
#
# Air-gap flow: build ONLINE (this stage needs the npm registry), then
#   docker save verification-enclave:local | gzip > enclave.tar.gz
# transfer the tarball to the air-gapped node, and `docker load`. At RUNTIME the
# container performs zero external egress (enforced by the app egress guard AND
# the compose `internal: true` network).
#
# NOTE: pin the base image by digest for reproducible, supply-chain-hardened
# builds, e.g. `FROM node:22-bookworm-slim@sha256:<digest>`. Resolve the digest
# on a connected build host before going to air-gap.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

# ---- dependencies + source ----
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile

# ---- runtime ----
FROM base AS runtime
# Run as a non-root user (CMMC AC / least privilege).
RUN useradd --system --uid 10001 --create-home enclave
COPY --from=build /app /app
RUN chown -R enclave:enclave /app
USER enclave

ENV NODE_ENV=production
ENV ENCLAVE_OFFLINE=1
ENV PORT=8099
EXPOSE 8099

# Liveness probe against the local health endpoint (no external dependency).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+ (process.env.PORT||8099) +'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["pnpm", "--filter", "@workspace/api-server", "run", "enclave"]
