FROM node:20-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fonts-noto-core \
    fonts-noto-extra \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev \
    && npx --prefix server playwright install --with-deps chromium \
    && chmod -R a+rX /ms-playwright

COPY server ./server
COPY samples ./samples
RUN mkdir -p server/outputs && chmod -R 777 /app/server/outputs

ENV NODE_ENV=production
EXPOSE 7860 4000

CMD ["node", "server/src/index.js"]
