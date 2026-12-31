FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
# deploy.sh checks files out readable only by root; the app runs as `node` and must read them.
RUN chmod -R a+rX /app
USER node
CMD ["node", "src/server.js"]
