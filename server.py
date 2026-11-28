"""Lokaler Server für die Wunschliste.

Starten:   python server.py
Im Browser: http://localhost:8000

Liefert die Seite aus und speichert neue/gelöschte Wünsche in data/wishes.json.
Der Server lauscht nur auf 127.0.0.1, ist also nicht im Netzwerk erreichbar.
"""
import json
import os
import threading
import uuid
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, unquote

PORT = int(os.environ.get("PORT", 8000))
BASE = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE, "data", "wishes.json")
API_PREFIX = "/api/wishes"
LOCK = threading.Lock()
MAX_LEN = {"name": 120, "link": 500, "description": 1000}


def read_wishes():
    try:
        with open(DATA_FILE, encoding="utf-8-sig") as f:
            return json.load(f).get("wishes", [])
    except FileNotFoundError:
        return []


def write_wishes(wishes):
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"wishes": wishes}, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, DATA_FILE)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE, **kwargs)

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _path(self):
        return urlparse(self.path).path

    def do_GET(self):
        if self._path().startswith(API_PREFIX):
            with LOCK:
                self._json(200, {"wishes": read_wishes()})
            return
        # Keine versteckten Dateien (z. B. .git) und keine Python-Quellen ausliefern.
        parts = [p for p in self._path().split("/") if p]
        if any(p.startswith(".") for p in parts) or self._path().endswith(".py"):
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        if self._path() != API_PREFIX:
            self._json(404, {"error": "Nicht gefunden"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            self._json(400, {"error": "Ungültige Daten"})
            return
        if not isinstance(data, dict):
            self._json(400, {"error": "Ungültige Daten"})
            return

        name = str(data.get("name", "")).strip()
        link = str(data.get("link", "")).strip()
        description = str(data.get("description", "")).strip()

        if not name:
            self._json(400, {"error": "Bitte gib einen Namen ein."})
            return
        if len(name) > MAX_LEN["name"] or len(link) > MAX_LEN["link"] or len(description) > MAX_LEN["description"]:
            self._json(400, {"error": "Einer der Texte ist zu lang."})
            return
        if link and not link.lower().startswith(("http://", "https://")):
            self._json(400, {"error": "Der Link muss mit https:// beginnen."})
            return

        wish = {"id": uuid.uuid4().hex[:10], "name": name, "link": link, "description": description}
        with LOCK:
            wishes = read_wishes()
            wishes.append(wish)
            write_wishes(wishes)
        self._json(201, {"wish": wish})

    def do_DELETE(self):
        path = self._path()
        if not path.startswith(API_PREFIX + "/"):
            self._json(404, {"error": "Nicht gefunden"})
            return
        wish_id = unquote(path[len(API_PREFIX) + 1:])
        with LOCK:
            wishes = read_wishes()
            remaining = [w for w in wishes if w.get("id") != wish_id]
            if len(remaining) == len(wishes):
                self._json(404, {"error": "Wunsch nicht gefunden"})
                return
            write_wishes(remaining)
        self._json(200, {"ok": True})


if __name__ == "__main__":
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Wunschliste läuft auf http://localhost:{PORT}  (Strg+C zum Beenden)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
