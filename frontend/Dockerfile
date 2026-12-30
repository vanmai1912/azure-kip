# Production image
FROM node:24-slim AS build
WORKDIR /code
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
# Static pages contain the public address, so it is needed while building
ARG SITE_URL
ENV SITE_URL=$SITE_URL
RUN yarn build

FROM node:24-slim
WORKDIR /code
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /code/.next/standalone ./
# Standalone output does not include these two folders
COPY --from=build --chown=node:node /code/.next/static ./.next/static
COPY --from=build --chown=node:node /code/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
