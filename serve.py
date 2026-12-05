# Serves the app at http://localhost:8000 (or the port given) like `python -m http.server`, but tells the browser to
# check every file for changes, so that after a `git pull` it never runs a mix of old and new code.
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
handler = partial(NoCache, directory=str(Path(__file__).resolve().parent))
print(f'Serving on http://localhost:{port}')
ThreadingHTTPServer(('', port), handler).serve_forever()
