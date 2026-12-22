FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 8083
CMD ["sh","-c","node scripts/migrate.js && node src/server.js"]
