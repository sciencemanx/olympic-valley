"""Local static preview. Serve only the compiled public tree."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Preview(ThreadingHTTPServer):
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 20

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    server = Preview(("127.0.0.1", 8878), partial(Handler, directory="dist"))
    print("Olympic Valley at http://127.0.0.1:8878/", flush=True)
    server.serve_forever()
