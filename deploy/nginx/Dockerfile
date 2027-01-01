FROM node:26-alpine AS front
WORKDIR /front
COPY front/package.json front/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY front .
RUN npx tsc --noEmit && npx expo export -p web
# The service worker keeps every file of this build.
RUN cd dist && files=$(find _expo/static assets -type f | sort | sed "s|.*|'/&'|" | paste -sd, -) \
  && version=$( (cat index.html sw.js; echo "$files") | sha256sum | cut -c1-12) \
  && sed -i "s|/\*FILES\*/|$files|; s|/\*VERSION\*/|$version|" sw.js

FROM nginx:1.27-alpine
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=front /front/dist /usr/share/nginx/html
