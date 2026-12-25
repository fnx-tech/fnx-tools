# The image that serves group 1 (browser tools): nginx with dist/ and the per-tool settings the build wrote.
# Build after `npm run build`: npm run image (or docker build -f docker/Dockerfile -t fnx-tools .)
FROM nginx:1.30-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/
