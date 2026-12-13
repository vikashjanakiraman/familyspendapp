FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV FAMILYSPEND_DB_PATH=/data/familyspend.db
ENV FAMILYSPEND_UPLOAD_DIR=/data/uploads/receipts

VOLUME ["/data"]
EXPOSE 3000

CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
