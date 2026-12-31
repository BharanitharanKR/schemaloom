FROM node:22-alpine
WORKDIR /app
COPY . .
RUN node scripts/link-workspaces.mjs
EXPOSE 4530
ENV HOST=0.0.0.0
ENV PORT=4530
CMD ["node", "--conditions=development", "apps/server/src/index.ts"]
