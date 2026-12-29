FROM node:22-alpine
WORKDIR /app

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_MEDIA_PY_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_MEDIA_PY_URL=${NEXT_PUBLIC_MEDIA_PY_URL}
ENV NODE_ENV=production

COPY package.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN npm install --workspace=apps/web --workspace=packages/shared

COPY apps/web ./apps/web
COPY packages/shared ./packages/shared

RUN npm --workspace=apps/web run build

WORKDIR /app/apps/web
EXPOSE 3000
CMD ["npm", "run", "start"]
