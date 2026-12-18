"""Serve only the built playground on this device."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys


class LocalFiles(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map,
                          **{".mjs": "text/javascript", ".wasm": "application/wasm"})

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)


if __name__ == "__main__":
    site = Path(__file__).resolve().parent / "dist"
    if not (site / "index.html").is_file():
        sys.exit("Run npm run build before starting the playground.")
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = partial(LocalFiles, directory=str(site))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"RefundSpec Playground on http://127.0.0.1:{port}/", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
