FROM node:20-alpine

WORKDIR /app

# Copy built production files
COPY dist/ ./dist/
COPY package.json ./
COPY .env.example ./

# Install only production dependencies
RUN npm install --omit=dev

EXPOSE 10000

ENV NODE_ENV=production

CMD ["node", "dist/server.cjs"]
