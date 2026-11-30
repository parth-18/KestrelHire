FROM node:20-alpine

RUN apk add --no-cache openssl poppler-utils

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN DATABASE_URL=mysql://local:local@127.0.0.1:3306/local npx prisma generate --schema prisma/schema.prisma

EXPOSE 5000
CMD ["npm", "run", "dev"]
