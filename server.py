"""Lokaler Server für die Wunschliste.

Starten:    python server.py   (oder start.bat / start.command)
Im Browser: http://localhost:8000

Liefert die Seite aus und speichert Wünsche inkl. Bilder in data/.
Der Server lauscht nur auf 127.0.0.1, ist also nicht im Netzwerk erreichbar.
"""
import base64
import json
import math
import os
import re
import threading
import uuid
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, unquote

PORT = int(os.environ.get("PORT", 8000))
BASE = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE, "data", "wishes.json")
IMAGE_DIR = os.path.join(BASE, "data", "images")
API_PREFIX = "/api/wishes"
LOCK = threading.Lock()
MAX_LEN = {"name": 120, "link": 500, "description": 1000}
MAX_BODY = 10 * 1024 * 1024  # gesamte Anfrage (Bild als Base64)
MAX_IMAGE = 5 * 1024 * 1024  # Bild nach dem Dekodieren
IMAGE_RE = re.compile(r"^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$")
IMAGE_EXT = {"jpeg": "jpg", "png": "png", "webp": "webp"}


def read_wishes():
    try:
        # utf-8-sig kommt auch mit einem BOM klar (z. B. von Windows-PowerShell geschrieben)
        with open(DATA_FILE, encoding="utf-8-sig") as f:
            return json.load(f).get("wishes", [])
    except FileNotFoundError:
        return []


def write_wishes(wishes):
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"wishes": wishes}, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, DATA_FILE)


def save_image(wish_id, data_url):
    """Speichert ein Bild aus einer Data-URL und gibt den relativen Pfad zurück."""
    match = IMAGE_RE.match(data_url)
    if not match:
        raise ValueError("Das Bildformat wird nicht unterstützt (JPG, PNG oder WebP).")
    try:
        raw = base64.b64decode(match.group(2), validate=True)
    except ValueError:
        raise ValueError("Das Bild konnte nicht gelesen werden.")
    if len(raw) > MAX_IMAGE:
        raise ValueError("Das Bild ist zu groß (max. 5 MB).")
    os.makedirs(IMAGE_DIR, exist_ok=True)
    filename = f"{wish_id}.{IMAGE_EXT[match.group(1)]}"
    with open(os.path.join(IMAGE_DIR, filename), "wb") as f:
        f.write(raw)
    return f"data/images/{filename}"


def delete_image(image_path):
    if not image_path:
        return
    try:
        os.remove(os.path.join(IMAGE_DIR, os.path.basename(image_path)))
    except OSError:
        pass


def parse_price(value):
    """Wandelt einen Preis (z. B. "29,99" oder 29.99) in eine Zahl um. None = ungültig."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        number = float(value)
    else:
        text = str(value).strip().replace("€", "").replace(" ", "")
        if "," in text:  # deutsche Schreibweise: "1.234,50" -> "1234.50"
            text = text.replace(".", "").replace(",", ".")
        try:
            number = float(text)
        except ValueError:
            return None
    if not math.isfinite(number) or not (0 < number <= 100000):
        return None
    return round(number, 2)


def validate_fields(data):
    """Prüft Name, Preis, Link und Beschreibung. Gibt (felder, fehler) zurück."""
    name = str(data.get("name", "")).strip()
    link = str(data.get("link", "")).strip()
    description = str(data.get("description", "")).strip()
    if not name:
        return None, "Bitte gib einen Namen ein."
    if data.get("price") in (None, ""):
        return None, "Bitte gib einen Preis ein."
    price = parse_price(data.get("price"))
    if price is None:
        return None, "Der Preis ist ungültig (z. B. 29,99)."
    if len(name) > MAX_LEN["name"] or len(link) > MAX_LEN["link"] or len(description) > MAX_LEN["description"]:
        return None, "Einer der Texte ist zu lang."
    if link and not link.lower().startswith(("http://", "https://")):
        return None, "Der Link muss mit https:// beginnen."
    return {"name": name, "price": price, "link": link, "description": description}, None


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webp": "image/webp"}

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

    def _read_body(self):
        """Liest die JSON-Anfrage. Gibt (daten, fehler) zurück."""
        length = int(self.headers.get("Content-Length", 0) or 0)
        if length > MAX_BODY:
            return None, (413, "Das Bild ist zu groß (max. 5 MB).")
        try:
            data = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return None, (400, "Ungültige Daten")
        if not isinstance(data, dict):
            return None, (400, "Ungültige Daten")
        return data, None

    def _wish_id(self):
        """ID aus /api/wishes/<id>, sonst None."""
        path = self._path()
        if not path.startswith(API_PREFIX + "/"):
            return None
        return unquote(path[len(API_PREFIX) + 1:])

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
        data, err = self._read_body()
        if err:
            self._json(err[0], {"error": err[1]})
            return
        fields, err = validate_fields(data)
        if err:
            self._json(400, {"error": err})
            return
        image = data.get("image") or ""
        if not isinstance(image, str):
            self._json(400, {"error": "Ungültige Daten"})
            return

        wish_id = uuid.uuid4().hex[:10]
        image_path = ""
        if image:
            try:
                image_path = save_image(wish_id, image)
            except ValueError as e:
                self._json(400, {"error": str(e)})
                return

        wish = {"id": wish_id, **fields, "image": image_path}
        with LOCK:
            wishes = read_wishes()
            wishes.append(wish)
            write_wishes(wishes)
        self._json(201, {"wish": wish})

    def do_PUT(self):
        wish_id = self._wish_id()
        if not wish_id:
            self._json(404, {"error": "Nicht gefunden"})
            return
        data, err = self._read_body()
        if err:
            self._json(err[0], {"error": err[1]})
            return
        fields, err = validate_fields(data)
        if err:
            self._json(400, {"error": err})
            return

        with LOCK:
            wishes = read_wishes()
            target = next((w for w in wishes if w.get("id") == wish_id), None)
            if target is None:
                self._json(404, {"error": "Wunsch nicht gefunden"})
                return

            # "image" fehlt: Bild bleibt. null oder "": Bild wird entfernt. Data-URL: neues Bild.
            if "image" in data:
                new_image = data.get("image") or ""
                if not isinstance(new_image, str):
                    self._json(400, {"error": "Ungültige Daten"})
                    return
                old_image = target.get("image", "")
                if new_image:
                    try:
                        new_path = save_image(wish_id, new_image)
                    except ValueError as e:
                        self._json(400, {"error": str(e)})
                        return
                    target["image"] = new_path
                    if old_image and old_image != new_path:
                        delete_image(old_image)
                else:
                    delete_image(old_image)
                    target["image"] = ""

            target.update(fields)
            write_wishes(wishes)
        self._json(200, {"wish": target})

    def do_DELETE(self):
        wish_id = self._wish_id()
        if not wish_id:
            self._json(404, {"error": "Nicht gefunden"})
            return
        with LOCK:
            wishes = read_wishes()
            target = next((w for w in wishes if w.get("id") == wish_id), None)
            if target is None:
                self._json(404, {"error": "Wunsch nicht gefunden"})
                return
            write_wishes([w for w in wishes if w is not target])
            delete_image(target.get("image", ""))
        self._json(200, {"ok": True})


if __name__ == "__main__":
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Wunschliste läuft auf http://localhost:{PORT}  (Strg+C zum Beenden)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
