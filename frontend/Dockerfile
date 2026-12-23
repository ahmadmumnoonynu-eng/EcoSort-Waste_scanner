FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html app.js style.css logo.svg /usr/share/nginx/html/
COPY fonts/ /usr/share/nginx/html/fonts/
COPY samples/ /usr/share/nginx/html/samples/
COPY photos/ /usr/share/nginx/html/photos/

EXPOSE 80
