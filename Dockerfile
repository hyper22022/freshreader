FROM node:22-alpine
LABEL org.opencontainers.image.title="FreshReader"
WORKDIR /app
COPY server.js i18n.js index.html app.js account.js qr.js styles.css sw.js manifest.webmanifest ./
COPY icons ./icons
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/app/data NODE_ENV=production
RUN mkdir -p /app/data && chown node:node /app/data
USER node
VOLUME /app/data
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/auth/status >/dev/null || exit 1
CMD ["node", "server.js"]
