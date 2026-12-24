ARG BUILD_MODE=online
FROM node:22-alpine AS ui-online
WORKDIR /ui
COPY package*.json ./
RUN npm ci
COPY src ./src
COPY tsconfig.json vite.config.ts index.html ./
RUN npm run build

FROM scratch AS ui-offline
COPY dist /ui/dist

FROM ui-${BUILD_MODE} AS ui
FROM python:3.11-slim AS base
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
COPY requirements.txt .
FROM base AS deps-online
RUN pip install --no-cache-dir -r requirements.txt
FROM base AS deps-offline
RUN --mount=type=bind,source=.local/wheels,target=/wheels pip install --no-cache-dir --no-index --find-links=/wheels -r requirements.txt

FROM deps-${BUILD_MODE}
COPY app ./app
COPY tests ./tests
COPY alembic.ini .
COPY migrations ./migrations
COPY --from=ui /ui/dist ./dist
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8011"]
