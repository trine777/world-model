FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS runtime
WORKDIR /app
RUN apk add --no-cache libstdc++
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src ./src
COPY skills ./skills
RUN mkdir -p data

EXPOSE 3001
ENV PORT=3001
ENV NODE_ENV=production

CMD ["npx", "tsx", "src/main.ts"]
