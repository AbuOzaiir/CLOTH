#!/usr/bin/env python3
"""Lokaler Dev-Server für Gürtel Studio (ohne Browser-Caching + .blend -> .glb Konvertierung)."""
import http.server, socketserver, os, sys, json, shutil, tempfile, subprocess

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def find_blender():
    for cand in [
        shutil.which('blender'),
        '/Applications/Blender.app/Contents/MacOS/Blender',
        '/usr/local/bin/blender',
        '/opt/homebrew/bin/blender',
    ]:
        if cand and os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    return None


class StudioHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def _send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.split('?')[0] != '/api/convert-blend':
            self._send_json(404, {'error': 'not_found'})
            return

        blender = find_blender()
        if not blender:
            self._send_json(501, {
                'error': 'blender_not_found',
                'message': 'Blender wurde auf diesem Rechner nicht gefunden. Installiere Blender für automatischen .blend-Import oder exportiere in Blender als glTF 2.0 (.glb) mit +Y Oben.',
            })
            return

        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > 60 * 1024 * 1024:
            self._send_json(400, {'error': 'invalid_size', 'message': 'Ungültige Dateigröße (max. 60 MB).'})
            return

        raw = self.rfile.read(length)
        with tempfile.TemporaryDirectory(prefix='gs_blend_') as tmp:
            in_path = os.path.join(tmp, 'input.blend')
            out_path = os.path.join(tmp, 'output.glb')
            with open(in_path, 'wb') as f:
                f.write(raw)
            py_expr = (
                "import bpy; "
                f"bpy.ops.export_scene.gltf(filepath={out_path!r}, export_format='GLB', export_yup=True, export_apply=True)"
            )
            try:
                proc = subprocess.run(
                    [blender, '--background', in_path, '--python-expr', py_expr],
                    capture_output=True, text=True, timeout=60,
                )
            except Exception as exc:
                self._send_json(500, {'error': 'blender_failed', 'message': f'Blender-Konvertierung fehlgeschlagen: {exc}'})
                return

            if proc.returncode != 0 or not os.path.isfile(out_path):
                self._send_json(500, {
                    'error': 'export_failed',
                    'message': 'Blender konnte die .blend-Datei nicht als GLB exportieren.',
                    'detail': (proc.stderr or proc.stdout or '')[-400:],
                })
                return

            with open(out_path, 'rb') as f:
                glb = f.read()

        self.send_response(200)
        self.send_header('Content-Type', 'model/gltf-binary')
        self.send_header('Content-Length', str(len(glb)))
        self.end_headers()
        self.wfile.write(glb)


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', PORT), StudioHandler) as httpd:
    print(f'Serving Gürtel Studio (no-cache + .blend API) on http://localhost:{PORT} ...', flush=True)
    httpd.serve_forever()
