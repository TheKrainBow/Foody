FROM node:26-alpine AS front
WORKDIR /front
COPY front/package.json front/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY front .
RUN npx tsc --noEmit && npx expo export -p web

FROM nginx:1.27-alpine
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=front /front/dist /usr/share/nginx/html
