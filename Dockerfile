# syntax=docker/dockerfile:1

# ---------- Build stage ----------
FROM node:20-alpine AS builder
ARG BUILD_CONFIGURATION=production

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build -- --configuration "$BUILD_CONFIGURATION" --output-hashing all

# ---------- Runtime stage ----------
FROM nginx:1.25-alpine AS runtime

# API upstream used by nginx.conf. Override it per environment; the nginx image
# entrypoint substitutes it before starting.
ENV API_UPSTREAM=http://api:3000
ENV NGINX_RESOLVER=127.0.0.11

COPY --from=builder /app/dist/web/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/templates/default.conf.template

# nginx:alpine ships an unprivileged "nginx" user; the server listens on 8080
# so the container can run as non-root. The "user" directive only applies to the
# super-user master process, so it is dropped to keep the startup log clean.
RUN sed -i '/^user /d' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /etc/nginx/conf.d \
    && touch /var/run/nginx.pid \
    && chown -R nginx:nginx /var/run/nginx.pid

USER nginx

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://127.0.0.1:8080/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
