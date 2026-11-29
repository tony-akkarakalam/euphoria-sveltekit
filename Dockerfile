# EUPHORIA production image for Azure Container Apps (or any container host).
# Build:  docker build -t euphoria .
# Run:    docker run -p 3000:3000 -e ORIGIN=... -e EUPHORIA_ORIGIN=... euphoria
#
# EUPHORIA_BASE (public path prefix) is baked in at build time, matching `npm run build`.

FROM node:24-slim AS build
WORKDIR /app
ARG EUPHORIA_BASE=""
ENV EUPHORIA_BASE=${EUPHORIA_BASE}
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/build ./build
# Kept in the image so `npm run db:migrate -- --apply` can run with the same release.
COPY migrations ./migrations
COPY scripts ./scripts
USER node
EXPOSE 3000
CMD ["node", "build"]
