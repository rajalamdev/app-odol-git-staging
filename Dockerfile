# Simple two-stage build for Nuxt 3 app
FROM node:20-alpine AS build
WORKDIR /app

# Install dependencies using package-lock for reproducibility
COPY package*.json ./
RUN npm ci

# Build the app
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:20-alpine
WORKDIR /app

# Copy runtime files and deps
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.output ./.output

EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
