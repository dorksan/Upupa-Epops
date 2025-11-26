FROM alpine:3.22.1
WORKDIR /app
COPY . .
RUN apk add --update nodejs npm
RUN npm install
RUN npm run build
EXPOSE 8080
CMD ["node", "server.js"]
