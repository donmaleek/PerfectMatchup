# Builds the Expo web app and serves it, plus the public website, with Caddy (automatic HTTPS).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
ARG SITE_URL
# The web app calls the API on its own domain; only the website link is baked in.
ENV EXPO_PUBLIC_SITE_URL=$SITE_URL
RUN npx expo export --platform web --output-dir dist

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY site/ /srv/site/
COPY --from=build /app/dist /srv/app
