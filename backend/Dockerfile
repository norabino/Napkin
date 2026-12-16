FROM node:20-alpine

# Prisma a besoin d'OpenSSL : sans lui, le moteur de migration ne se charge pas
# ("Could not parse schema engine response") et le conteneur redémarre en boucle.
# poppler-utils (pdftoppm) : aperçu en images des rapports Renpho (src/pdfPreview.ts)
RUN apk add --no-cache openssl poppler-utils

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma

RUN npm install
RUN npx prisma generate

COPY . .

EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
