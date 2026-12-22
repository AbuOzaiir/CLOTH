# Erzeugt die Beispiel-Schnalle "Flaggen-Schnalle" als GLB und verpackt sie für die App.
# Benötigt: pip install trimesh shapely mapbox_earcut
# Ausgabe: models/flaggen-schnalle.json (GLB als Base64 in JSON, weil der Hoster keine .glb-Dateien ausliefert)
import numpy as np, trimesh, json, base64
from shapely.geometry import Polygon

W, H, T = 56.0, 40.0, 3.6   # Flagge: Breite, Höhe, Stärke in mm
amp_edge, amp_z = 1.6, 2.2

def band(y0, y1, depth):
    xs = np.linspace(0, W, 120)
    top = [(x, y1 + amp_edge * np.sin(2 * np.pi * x / W)) for x in xs]
    bot = [(x, y0 + amp_edge * np.sin(2 * np.pi * x / W)) for x in xs[::-1]]
    return trimesh.creation.extrude_polygon(Polygon(top + bot), depth)

hs = [-H / 2, -H / 6, H / 6, H / 2]
flag = trimesh.util.concatenate([band(hs[0], hs[1], T), band(hs[1], hs[2], T + 0.7), band(hs[2], hs[3], T)])
v = flag.vertices.copy(); v[:, 2] += amp_z * np.sin(2 * np.pi * v[:, 0] / W * 0.9); v[:, 0] += 3.0; flag.vertices = v
pole = trimesh.creation.cylinder(radius=2.3, height=H + 16, sections=40)
pole.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0])); pole.apply_translation([1.2, 0, T / 2 + 0.3])
ball = trimesh.creation.icosphere(subdivisions=3, radius=3.4); ball.apply_translation([1.2, (H + 16) / 2 + 2.2, T / 2 + 0.3])
foot = trimesh.creation.icosphere(subdivisions=3, radius=2.6); foot.apply_translation([1.2, -(H + 16) / 2 - 1.2, T / 2 + 0.3])
mesh = trimesh.util.concatenate([flag, pole, ball, foot])
mesh.apply_translation(-mesh.bounds.mean(axis=0))
mesh.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(baseColorFactor=[226, 182, 90, 255], metallicFactor=1.0, roughnessFactor=0.28))
glb = trimesh.exchange.gltf.export_glb(trimesh.Scene(mesh))
open('models/flaggen-schnalle.glb', 'wb').write(glb)
json.dump({'app': 'Gürtel Studio', 'name': 'Flaggen-Schnalle', 'format': 'glb', 'b64': base64.b64encode(glb).decode()}, open('models/flaggen-schnalle.json', 'w'))
print('ok', len(glb), 'Bytes')
