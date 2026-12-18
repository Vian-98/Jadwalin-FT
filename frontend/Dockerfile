# ---------- Stage 1: build Vite bundle ----------
FROM node:22-alpine AS build

WORKDIR /app

# Dependency layer (cache-friendly)
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Source & build-time env (Vite inlines these into the bundle)
COPY . .

ARG VITE_API_BASE_URL=http://localhost:8000/api/v1
ARG VITE_APP_NAME="Jadwalin FT"
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_APP_NAME=$VITE_APP_NAME

RUN npm run build

# ---------- Stage 2: serve with nginx ----------
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
