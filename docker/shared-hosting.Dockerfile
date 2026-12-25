# Test only: Apache set up like typical shared hosting (.htaccess allowed, rewrite, headers and deflate on),
# to check that dist/ works there too. npm run serve starts it on port 7798.
FROM httpd:2.4-alpine
RUN sed -i \
    -e 's/^#LoadModule rewrite_module/LoadModule rewrite_module/' \
    -e 's/^#LoadModule headers_module/LoadModule headers_module/' \
    -e 's/^#LoadModule deflate_module/LoadModule deflate_module/' \
    -e 's/AllowOverride None/AllowOverride All/g' \
    conf/httpd.conf
# the temporary index of built tools at /tools/ (npm run serve mounts dev/ at /srv/dev)
COPY dev-index.apache.conf conf/extra/dev-index.conf
RUN echo 'Include conf/extra/dev-index.conf' >> conf/httpd.conf
