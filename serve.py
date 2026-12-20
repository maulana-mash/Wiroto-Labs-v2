import http.client
import http.server
import socketserver
import os
import sys
import webbrowser

PORT = int(os.environ.get("PORT", 8085))
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".json": "application/json",
        ".ogg": "audio/ogg",
        ".woff2": "font/woff2",
        ".glb": "model/gltf-binary",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    socketserver.ThreadingTCPServer.allow_reuse_address = os.name != "nt"
    diagnosis = "--diagnosis" in sys.argv
    try:
        with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler) as httpd:
            url = f"http://127.0.0.1:{httpd.server_address[1]}/index.html"
            if diagnosis:
                url += "?module=ac04"
            elif "--ac" in sys.argv:
                url += "?inspect=ac_compressor"
            print(f"Wiroto Labs aktif di {url}")
            if "--open" in sys.argv:
                webbrowser.open(url)
            httpd.serve_forever()
    except OSError as e:
        # A second launcher should reopen the same local trainer and its saved scores.
        if (diagnosis or "--catalog" in sys.argv) and "--open" in sys.argv:
            connection = http.client.HTTPConnection("127.0.0.1", PORT, timeout=2)
            try:
                connection.request("GET", "/index.html")
                response = connection.getresponse()
                if response.status == 200 and b'id="diagnosis-panel"' in response.read(262144):
                    suffix = "?module=ac04" if diagnosis else ""
                    webbrowser.open(f"http://127.0.0.1:{PORT}/index.html{suffix}")
                    sys.exit(0)
            except (OSError, http.client.HTTPException):
                pass
            finally:
                connection.close()
        print(f"Server tidak bisa berjalan di port {PORT}: {e}")
        sys.exit(1)
