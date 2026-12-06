# Static site: nginx serves the files as-is. The browser fetches the NOAA/NASA data itself.
FROM nginx:1.30-alpine

COPY index.html app.js style.css favicon.svg /usr/share/nginx/html/

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
