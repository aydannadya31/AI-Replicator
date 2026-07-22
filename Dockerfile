# Build stage
FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

# Runtime stage
FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./
COPY .env.example ./

RUN npm install --omit=dev

EXPOSE 10000

ENV NODE_ENV=production

CMD ["node", "dist/server.cjs"]
