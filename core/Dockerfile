FROM python:3.13-slim
RUN useradd -m ks && mkdir /data && chown ks /data
COPY . /app
RUN pip install --no-cache-dir "/app[server]"
USER ks
VOLUME /data
EXPOSE 8100
HEALTHCHECK CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8100/.well-known/kinshield.json', timeout=3)"
CMD ["kinshield", "serve", "--host", "0.0.0.0", "--dir", "/data"]
