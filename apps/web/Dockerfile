FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY apps/web/package.json apps/web/
RUN npm install --workspace=@smart-canteen/web --ignore-scripts

COPY apps/web ./apps/web
ARG VITE_API_URL=/api
ARG VITE_SOCKET_URL=
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
RUN npm run build --workspace=@smart-canteen/web

FROM nginx:alpine
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
