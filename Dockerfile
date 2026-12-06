# DataPro Admin Panel — image produksi
# Satu proses melayani UI + API di port 8080.
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    DATAPRO_HOST=0.0.0.0 \
    DATAPRO_PORT=8080 \
    DATAPRO_CONFIG_PATH=/app/config/datapro.config.json \
    LOG_FORMAT=json

# Seluruh sources disalin sekaligus supaya `npm ci` mengenali semua workspace
# (apps/*, packages/*, packages/adapters/*).
COPY package.json package-lock.json tsconfig.json ./
COPY apps ./apps
COPY packages ./packages
COPY plugins ./plugins
COPY configs ./configs
COPY scripts ./scripts

RUN npm ci --no-audit --no-fund
RUN npm run build

RUN mkdir -p /app/config /app/storage

EXPOSE 8080

# Tanpa config terpasang: wizard jalan non-interaktif memakai env di atas
# (DATAPRO_HOST/PORT, DATAPRO_CONFIG_PATH, DATAPRO_ADMIN_PASSWORD).
# Dengan config hasil mount: config dilewati otomatis.
CMD ["node", "scripts/start.mjs", "--yes", "--no-install", "--no-build"]
