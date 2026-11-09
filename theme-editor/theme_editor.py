#!/usr/bin/env python3
"""Mini éditeur de couleurs du thème NutriApp (aucune dépendance).

Lit / réécrit :
  - frontend/src/app/theme.css       : variables `--nom: R G B;` du :root
  - frontend/src/app/theme-style.css : couleurs hex des décors SVG (%23rrggbb)
Next.js (npm run dev) recharge le CSS à chaud dès que le fichier change.

Usage : python3 theme-editor/theme_editor.py [--port 5050]
"""
import argparse
import json
import re
import shutil
import subprocess
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAIN = HERE.parent
APP = MAIN / "frontend" / "src" / "app"
THEME = APP / "theme.css"
STYLE = APP / "theme-style.css"
BRANCHES = MAIN.parent / "branches"
CONTAINER = "appli_frontend"

VAR_RE = re.compile(r"^[ \t]*--([\w-]+):[ \t]*(\d{1,3})[ \t]+(\d{1,3})[ \t]+(\d{1,3})[ \t]*;", re.M)
SVG_HEX_RE = re.compile(r"%23([0-9a-fA-F]{6})\b")

# Contenu au démarrage, pour pouvoir tout restaurer
ORIGINAL = {p: p.read_text(encoding="utf-8") for p in (THEME, STYLE)}


def read_vars(path: Path) -> dict:
    return {m[1]: [int(m[2]), int(m[3]), int(m[4])] for m in VAR_RE.finditer(path.read_text(encoding="utf-8"))}


def read_svg_colors() -> list:
    counts = {}
    for m in SVG_HEX_RE.finditer(STYLE.read_text(encoding="utf-8")):
        h = "#" + m[1].lower()
        counts[h] = counts.get(h, 0) + 1
    return [{"hex": h, "count": c} for h, c in counts.items()]


def presets() -> dict:
    out = {}
    if BRANCHES.is_dir():
        for d in sorted(BRANCHES.iterdir()):
            f = d / "frontend" / "src" / "app" / "theme.css"
            if f.is_file():
                out[d.name] = read_vars(f)
    return out


def write_atomic(path: Path, text: str) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def save(payload: dict) -> None:
    variables = payload.get("vars") or {}
    if variables:
        text = THEME.read_text(encoding="utf-8")
        known = read_vars(THEME)
        for name, rgb in variables.items():
            if name not in known:
                raise ValueError(f"variable inconnue : --{name}")
            if not (isinstance(rgb, list) and len(rgb) == 3 and all(isinstance(v, int) and 0 <= v <= 255 for v in rgb)):
                raise ValueError(f"valeur invalide pour --{name}")
            pat = re.compile(r"^([ \t]*--" + re.escape(name) + r":[ \t]*)[^;\n]+;", re.M)
            text = pat.sub(lambda m: f"{m[1]}{rgb[0]} {rgb[1]} {rgb[2]};", text, count=1)
        write_atomic(THEME, text)

    svg = payload.get("svg") or {}
    if svg:
        text = STYLE.read_text(encoding="utf-8")
        hexre = re.compile(r"^#[0-9a-fA-F]{6}$")
        # passe en deux temps (jetons) pour que des échanges a<->b fonctionnent
        tokens = {}
        for i, (old, new) in enumerate(svg.items()):
            if not (hexre.match(old) and hexre.match(new)):
                raise ValueError("couleur hex invalide")
            tok = f"%23__TOK{i}__"
            text = re.sub(r"%23" + old[1:] + r"\b", tok, text, flags=re.I)
            tokens[tok] = "%23" + new[1:].lower()
        for tok, val in tokens.items():
            text = text.replace(tok, val)
        write_atomic(STYLE, text)


def sync_docker() -> str:
    """Le front Docker n'a pas de volume : on copie les CSS dans le conteneur s'il tourne
    (next dev y surveille /app et recharge à chaud)."""
    if not shutil.which("docker"):
        return "local"
    try:
        r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", CONTAINER],
                           capture_output=True, text=True, timeout=5)
        if r.stdout.strip() != "true":
            return "local"
        for p in (THEME, STYLE):
            subprocess.run(["docker", "cp", str(p), f"{CONTAINER}:/app/src/app/{p.name}"],
                           check=True, capture_output=True, timeout=10)
        return "docker"
    except Exception:  # noqa: BLE001
        return "docker-error"


def state() -> dict:
    return {"vars": read_vars(THEME), "svg": read_svg_colors(), "presets": presets()}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code: int, obj) -> None:
        self._send(code, json.dumps(obj).encode(), "application/json")

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self._send(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/api/state":
            self._json(200, state())
        else:
            self._send(404, b"not found", "text/plain")

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length) or b"{}")
            if self.path == "/api/save":
                save(payload)
            elif self.path == "/api/restore":
                for p, txt in ORIGINAL.items():
                    write_atomic(p, txt)
            else:
                return self._send(404, b"not found", "text/plain")
            self._json(200, {**state(), "sync": sync_docker()})
        except Exception as e:  # noqa: BLE001
            self._json(400, {"error": str(e)})

    def log_message(self, *args):
        pass


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=5050)
    ap.add_argument("--no-open", action="store_true")
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}"
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"🎨 Éditeur de thème : {url}\n   fichiers : {THEME}\n              {STYLE}\n   Ctrl+C pour quitter")
    if not args.no_open:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
