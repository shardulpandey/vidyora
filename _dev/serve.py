"""No-cache static server for local development (not shipped).
Usage: python _dev/serve.py [port] [root]   (defaults: 5173, project folder)
"""
import functools
import pathlib
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256  # default is 5: parallel headless runs overflow it and get ERR_CONNECTION_REFUSED


port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
root = sys.argv[2] if len(sys.argv) > 2 else str(pathlib.Path(__file__).resolve().parent.parent)
Server(('127.0.0.1', port), functools.partial(NoCache, directory=root)).serve_forever()
