#!/usr/bin/env python3
"""Pure-Python GLB 2.0 procedural generator for Guertel-Studio 3D hardware models.

Uses ONLY the Python 3 standard library (math, struct, json, pathlib).
Generates 4 watertight, sculpted, PBR-shaded glTF 2.0 binary (.glb) models:
  1. models/western-concho.glb     (studs)
  2. models/gravur-endkappe.glb    (tip)
  3. models/zierschlaufe.glb       (keepers)
  4. models/designer-schnalle.glb  (buckle)

Coordinate convention (matches js/belt.js):
  Units: millimeters (centered around (0, 0, 0))
  +X = along belt length (toward tip)
  +Y = up (across belt width)
  +Z = front (facing outward from belt)
"""
from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Tuple

Vec3 = Tuple[float, float, float]
Tri = Tuple[int, int, int]

GLTF_MAGIC = 0x46546C67       # b'glTF' in little-endian uint32
GLTF_VERSION = 2
CHUNK_JSON = 0x4E4F534A       # b'JSON'
CHUNK_BIN = 0x004E4942        # b'BIN\x00'

COMPONENT_UINT32 = 5125
COMPONENT_FLOAT32 = 5126
TARGET_ARRAY_BUFFER = 34962
TARGET_ELEMENT_ARRAY_BUFFER = 34963


# ---------------------------------------------------------------------------
# Basic Vector & Scalar Math
# ---------------------------------------------------------------------------

def clamp(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else (hi if x > hi else x)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def smoothstep(e0: float, e1: float, x: float) -> float:
    if abs(e1 - e0) < 1e-12:
        return 1.0 if x >= e1 else 0.0
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def v_add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_mul(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a: Vec3) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def v_norm(a: Vec3, fallback: Vec3 = (0.0, 0.0, 1.0)) -> Vec3:
    l = v_len(a)
    if l < 1e-12:
        return fallback
    inv = 1.0 / l
    return (a[0] * inv, a[1] * inv, a[2] * inv)


def f32(x: float) -> float:
    """Round-trip a float through IEEE-754 float32 for exact glTF min/max."""
    return struct.unpack("<f", struct.pack("<f", x))[0]


# ---------------------------------------------------------------------------
# Topological Mesh Kernel & Crease-Angle Normal Builder
# ---------------------------------------------------------------------------

class RawMesh:
    """Indexed triangle mesh supporting watertightness verification & crease normals."""

    def __init__(self) -> None:
        self.verts: List[Vec3] = []
        self.tris: List[Tri] = []

    def add_vert(self, p: Vec3) -> int:
        idx = len(self.verts)
        self.verts.append(p)
        return idx

    def add_tri(self, a: int, b: int, c: int) -> None:
        if a == b or b == c or c == a:
            return
        self.tris.append((a, b, c))

    def add_quad(self, a: int, b: int, c: int, d: int) -> None:
        """Add quad (a, b, c, d) with CCW outward winding: (a,b,c) and (a,c,d)."""
        self.add_tri(a, b, c)
        self.add_tri(a, c, d)

    def merge(self, other: "RawMesh") -> None:
        base = len(self.verts)
        self.verts.extend(other.verts)
        for a, b, c in other.tris:
            self.tris.append((a + base, b + base, c + base))

    def bounds(self) -> Tuple[Vec3, Vec3]:
        xs = [p[0] for p in self.verts]
        ys = [p[1] for p in self.verts]
        zs = [p[2] for p in self.verts]
        return (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))

    def recenter(self, cx: Optional[float] = None, cy: Optional[float] = None, cz: Optional[float] = None) -> None:
        mn, mx = self.bounds()
        ox = 0.5 * (mn[0] + mx[0]) if cx is None else cx
        oy = 0.5 * (mn[1] + mx[1]) if cy is None else cy
        oz = 0.5 * (mn[2] + mx[2]) if cz is None else cz
        self.verts = [(x - ox, y - oy, z - oz) for (x, y, z) in self.verts]

    def weld(self, quant: float = 1e5) -> "RawMesh":
        """Weld vertices within 1/quant mm and drop degenerate triangles."""
        out = RawMesh()
        vmap: Dict[Tuple[int, int, int], int] = {}
        remap: List[int] = []
        for p in self.verts:
            key = (int(round(p[0] * quant)), int(round(p[1] * quant)), int(round(p[2] * quant)))
            idx = vmap.get(key)
            if idx is None:
                idx = out.add_vert(p)
                vmap[key] = idx
            remap.append(idx)
        for a, b, c in self.tris:
            ia, ib, ic = remap[a], remap[b], remap[c]
            if ia == ib or ib == ic or ic == ia:
                continue
            pa, pb, pc = out.verts[ia], out.verts[ib], out.verts[ic]
            if v_len(v_cross(v_sub(pb, pa), v_sub(pc, pa))) < 1e-10:
                continue
            out.add_tri(ia, ib, ic)
        return out

    def signed_volume(self) -> float:
        vol6 = 0.0
        for a, b, c in self.tris:
            pa, pb, pc = self.verts[a], self.verts[b], self.verts[c]
            vol6 += v_dot(pa, v_cross(pb, pc))
        return vol6 / 6.0

    def verify_watertight_manifold(self, label: str) -> None:
        """Assert that the welded mesh is 100% closed, manifold, and outward-oriented."""
        w = self.weld()
        if not w.tris:
            raise ValueError(f"{label}: mesh has no triangles")
        half_edges: Dict[Tuple[int, int], int] = {}
        for a, b, c in w.tris:
            for u, v in ((a, b), (b, c), (c, a)):
                half_edges[(u, v)] = half_edges.get((u, v), 0) + 1

        open_edges = 0
        non_manifold = 0
        for (u, v), cnt in half_edges.items():
            if cnt != 1:
                non_manifold += 1
            if half_edges.get((v, u), 0) != 1:
                open_edges += 1
        if open_edges > 0 or non_manifold > 0:
            raise AssertionError(
                f"{label}: not watertight manifold! open_half_edges={open_edges}, "
                f"non_manifold_half_edges={non_manifold}"
            )
        vol = w.signed_volume()
        if vol <= 0.0:
            raise AssertionError(f"{label}: signed volume must be > 0 (got {vol:.4f})")

    def to_primitive(self, material_index: int, crease_deg: float = 38.0) -> "PrimitiveData":
        """Split vertices along sharp creases (>= crease_deg) for crisp PBR normals."""
        w = self.weld()
        cos_thresh = math.cos(math.radians(crease_deg))

        n_tris = len(w.tris)
        face_normals: List[Vec3] = []
        corner_weights: List[Tuple[float, float, float]] = []

        # Incident list per welded vertex: (tri_index, corner_012, angle_weight)
        incident: List[List[Tuple[int, int, float]]] = [[] for _ in range(len(w.verts))]

        for ti, (a, b, c) in enumerate(w.tris):
            pa, pb, pc = w.verts[a], w.verts[b], w.verts[c]
            eab = v_sub(pb, pa)
            eac = v_sub(pc, pa)
            ebc = v_sub(pc, pb)
            fn = v_norm(v_cross(eab, eac))
            face_normals.append(fn)

            dab = v_norm(eab)
            dac = v_norm(eac)
            dbc = v_norm(ebc)
            ang_a = math.acos(clamp(v_dot(dab, dac), -1.0, 1.0))
            ang_b = math.acos(clamp(v_dot(v_mul(dab, -1.0), dbc), -1.0, 1.0))
            ang_c = max(1e-4, math.pi - ang_a - ang_b)
            ang_a = max(1e-4, ang_a)
            ang_b = max(1e-4, ang_b)
            corner_weights.append((ang_a, ang_b, ang_c))

            incident[a].append((ti, 0, ang_a))
            incident[b].append((ti, 1, ang_b))
            incident[c].append((ti, 2, ang_c))

        out_positions: List[Vec3] = []
        out_normals: List[Vec3] = []
        tri_out: List[List[int]] = [[0, 0, 0] for _ in range(n_tris)]

        for vi, inc in enumerate(incident):
            if not inc:
                continue
            pos = w.verts[vi]
            p32 = (f32(pos[0]), f32(pos[1]), f32(pos[2]))
            m = len(inc)
            visited = [False] * m
            for start in range(m):
                if visited[start]:
                    continue
                cluster = [start]
                visited[start] = True
                queue = [start]
                while queue:
                    cur = queue.pop()
                    fn_cur = face_normals[inc[cur][0]]
                    for nxt in range(m):
                        if not visited[nxt]:
                            if v_dot(fn_cur, face_normals[inc[nxt][0]]) >= cos_thresh:
                                visited[nxt] = True
                                cluster.append(nxt)
                                queue.append(nxt)
                nx = ny = nz = 0.0
                for ci in cluster:
                    ti, _, wt = inc[ci]
                    fn = face_normals[ti]
                    nx += fn[0] * wt
                    ny += fn[1] * wt
                    nz += fn[2] * wt
                nrm = v_norm((nx, ny, nz), face_normals[inc[cluster[0]][0]])
                n32 = v_norm((f32(nrm[0]), f32(nrm[1]), f32(nrm[2])), (0.0, 0.0, 1.0))
                n32 = (f32(n32[0]), f32(n32[1]), f32(n32[2]))
                new_vi = len(out_positions)
                out_positions.append(p32)
                out_normals.append(n32)
                for ci in cluster:
                    ti, corner_idx, _ = inc[ci]
                    tri_out[ti][corner_idx] = new_vi

        flat_indices: List[int] = []
        for a, b, c in tri_out:
            flat_indices.extend((a, b, c))

        return PrimitiveData(
            positions=out_positions,
            normals=out_normals,
            indices=flat_indices,
            material_index=material_index,
        )


# ---------------------------------------------------------------------------
# Pure-Python GLB 2.0 Binary Builder
# ---------------------------------------------------------------------------

class PrimitiveData:
    def __init__(
        self,
        positions: List[Vec3],
        normals: List[Vec3],
        indices: List[int],
        material_index: int = 0,
    ) -> None:
        self.positions = positions
        self.normals = normals
        self.indices = indices
        self.material_index = material_index


class GLBBuilder:
    """Clean glTF 2.0 binary (.glb) builder supporting multiple meshes/primitives."""

    def __init__(self, scene_name: str = "HardwareScene") -> None:
        self.scene_name = scene_name
        self.materials: List[Dict[str, object]] = []
        self.meshes: List[Tuple[str, List[PrimitiveData]]] = []

    def add_material(
        self,
        name: str,
        base_color: Tuple[float, float, float, float],
        metallic: float,
        roughness: float,
        double_sided: bool = False,
    ) -> int:
        idx = len(self.materials)
        self.materials.append(
            {
                "name": name,
                "pbrMetallicRoughness": {
                    "baseColorFactor": [float(c) for c in base_color],
                    "metallicFactor": float(metallic),
                    "roughnessFactor": float(roughness),
                },
                "doubleSided": bool(double_sided),
            }
        )
        return idx

    def add_mesh(self, name: str, primitives: Sequence[PrimitiveData]) -> int:
        idx = len(self.meshes)
        self.meshes.append((name, list(primitives)))
        return idx

    def to_bytes(self) -> bytes:
        buffer_views: List[Dict[str, object]] = []
        accessors: List[Dict[str, object]] = []
        gltf_meshes: List[Dict[str, object]] = []
        gltf_nodes: List[Dict[str, object]] = []
        bin_chunks = bytearray()

        def append_aligned(raw: bytes, target: int) -> int:
            while len(bin_chunks) % 4 != 0:
                bin_chunks.append(0)
            offset = len(bin_chunks)
            bin_chunks.extend(raw)
            bv_idx = len(buffer_views)
            buffer_views.append(
                {
                    "buffer": 0,
                    "byteOffset": offset,
                    "byteLength": len(raw),
                    "target": target,
                }
            )
            return bv_idx

        for mesh_idx, (mesh_name, prims) in enumerate(self.meshes):
            gltf_prims: List[Dict[str, object]] = []
            for prim in prims:
                if not prim.positions or not prim.indices:
                    raise ValueError(f"Empty primitive in mesh {mesh_name}")
                if len(prim.positions) != len(prim.normals):
                    raise ValueError(f"Position/normal count mismatch in {mesh_name}")

                # Pack indices (SCALAR uint32)
                idx_bytes = struct.pack(f"<{len(prim.indices)}I", *prim.indices)
                idx_bv = append_aligned(idx_bytes, TARGET_ELEMENT_ARRAY_BUFFER)
                idx_acc = len(accessors)
                accessors.append(
                    {
                        "bufferView": idx_bv,
                        "byteOffset": 0,
                        "componentType": COMPONENT_UINT32,
                        "count": len(prim.indices),
                        "type": "SCALAR",
                        "min": [int(min(prim.indices))],
                        "max": [int(max(prim.indices))],
                    }
                )

                # Pack POSITION (VEC3 float32) with exact float32 min/max bounds
                pos_flat: List[float] = []
                min_x = min_y = min_z = float("inf")
                max_x = max_y = max_z = float("-inf")
                for x, y, z in prim.positions:
                    fx, fy, fz = f32(x), f32(y), f32(z)
                    pos_flat.extend((fx, fy, fz))
                    if fx < min_x:
                        min_x = fx
                    if fy < min_y:
                        min_y = fy
                    if fz < min_z:
                        min_z = fz
                    if fx > max_x:
                        max_x = fx
                    if fy > max_y:
                        max_y = fy
                    if fz > max_z:
                        max_z = fz

                pos_bytes = struct.pack(f"<{len(pos_flat)}f", *pos_flat)
                pos_bv = append_aligned(pos_bytes, TARGET_ARRAY_BUFFER)
                pos_acc = len(accessors)
                accessors.append(
                    {
                        "bufferView": pos_bv,
                        "byteOffset": 0,
                        "componentType": COMPONENT_FLOAT32,
                        "count": len(prim.positions),
                        "type": "VEC3",
                        "min": [min_x, min_y, min_z],
                        "max": [max_x, max_y, max_z],
                    }
                )

                # Pack NORMAL (VEC3 float32, unit normalized)
                nrm_flat: List[float] = []
                for nx, ny, nz in prim.normals:
                    ux, uy, uz = v_norm((nx, ny, nz), (0.0, 0.0, 1.0))
                    nrm_flat.extend((f32(ux), f32(uy), f32(uz)))
                nrm_bytes = struct.pack(f"<{len(nrm_flat)}f", *nrm_flat)
                nrm_bv = append_aligned(nrm_bytes, TARGET_ARRAY_BUFFER)
                nrm_acc = len(accessors)
                accessors.append(
                    {
                        "bufferView": nrm_bv,
                        "byteOffset": 0,
                        "componentType": COMPONENT_FLOAT32,
                        "count": len(prim.normals),
                        "type": "VEC3",
                    }
                )

                gltf_prims.append(
                    {
                        "attributes": {
                            "POSITION": pos_acc,
                            "NORMAL": nrm_acc,
                        },
                        "indices": idx_acc,
                        "mode": 4,
                        "material": prim.material_index,
                    }
                )

            gltf_meshes.append({"name": mesh_name, "primitives": gltf_prims})
            gltf_nodes.append({"name": mesh_name, "mesh": mesh_idx})

        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)

        gltf_doc = {
            "asset": {
                "version": "2.0",
                "generator": "Guertel-Studio Pure-Python GLB 2.0 Builder",
            },
            "scene": 0,
            "scenes": [
                {
                    "name": self.scene_name,
                    "nodes": list(range(len(gltf_nodes))),
                }
            ],
            "nodes": gltf_nodes,
            "materials": self.materials,
            "meshes": gltf_meshes,
            "accessors": accessors,
            "bufferViews": buffer_views,
            "buffers": [{"byteLength": len(bin_chunks)}],
        }

        json_raw = json.dumps(gltf_doc, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
        json_pad = (4 - (len(json_raw) % 4)) % 4
        json_chunk = json_raw + (b" " * json_pad)
        bin_chunk = bytes(bin_chunks)

        total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_chunk)
        header = struct.pack("<III", GLTF_MAGIC, GLTF_VERSION, total_len)
        chunk0 = struct.pack("<II", len(json_chunk), CHUNK_JSON) + json_chunk
        chunk1 = struct.pack("<II", len(bin_chunk), CHUNK_BIN) + bin_chunk
        return header + chunk0 + chunk1

    def write(self, path: Path) -> int:
        data = self.to_bytes()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return len(data)


# ---------------------------------------------------------------------------
# Reusable Parametric Watertight Surface Builders
# ---------------------------------------------------------------------------

def build_polar_shell(
    n_theta: int,
    front_pole: Vec3,
    back_pole: Vec3,
    ring_fns: Sequence[Callable[[float], Tuple[float, float]]],
) -> RawMesh:
    """Build a closed genus-0 polar shell around Z from front_pole (+Z) to back_pole (-Z).

    Each ring_fn(theta) returns (radius_xy, z) for theta in [0, 2*pi).
    Outward CCW winding is produced automatically when rings progress from
    front_pole (+Z) outward around the rim and inward on the back to back_pole (-Z).
    """
    mesh = RawMesh()
    p_front = mesh.add_vert(front_pole)
    p_back = mesh.add_vert(back_pole)

    rings: List[List[int]] = []
    two_pi = 2.0 * math.pi
    for fn in ring_fns:
        ring: List[int] = []
        for j in range(n_theta):
            th = (j / n_theta) * two_pi
            r, z = fn(th)
            ring.append(mesh.add_vert((r * math.cos(th), r * math.sin(th), z)))
        rings.append(ring)

    first = rings[0]
    for j in range(n_theta):
        jn = (j + 1) % n_theta
        mesh.add_tri(p_front, first[j], first[jn])

    for k in range(len(rings) - 1):
        ra = rings[k]
        rb = rings[k + 1]
        for j in range(n_theta):
            jn = (j + 1) % n_theta
            mesh.add_quad(ra[j], rb[j], rb[jn], ra[jn])

    last = rings[-1]
    for j in range(n_theta):
        jn = (j + 1) % n_theta
        mesh.add_tri(last[j], p_back, last[jn])

    return mesh


def build_uv_ellipsoid(
    center: Vec3,
    rx: float,
    ry: float,
    rz: float,
    n_lon: int = 18,
    n_lat: int = 10,
) -> RawMesh:
    """Watertight closed UV ellipsoid with outward CCW winding."""
    mesh = RawMesh()
    cx, cy, cz = center
    top = mesh.add_vert((cx, cy, cz + rz))
    bot = mesh.add_vert((cx, cy, cz - rz))

    rings: List[List[int]] = []
    for i in range(1, n_lat):
        phi = (i / n_lat) * math.pi
        sp = math.sin(phi)
        cp = math.cos(phi)
        ring: List[int] = []
        for j in range(n_lon):
            th = (j / n_lon) * 2.0 * math.pi
            x = cx + rx * sp * math.cos(th)
            y = cy + ry * sp * math.sin(th)
            z = cz + rz * cp
            ring.append(mesh.add_vert((x, y, z)))
        rings.append(ring)

    for j in range(n_lon):
        jn = (j + 1) % n_lon
        mesh.add_tri(top, rings[0][j], rings[0][jn])

    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for j in range(n_lon):
            jn = (j + 1) % n_lon
            mesh.add_quad(ra[j], rb[j], rb[jn], ra[jn])

    last = rings[-1]
    for j in range(n_lon):
        jn = (j + 1) % n_lon
        mesh.add_tri(last[j], bot, last[jn])

    return mesh


def build_torus_sweep(rings: Sequence[Sequence[Vec3]]) -> RawMesh:
    """Connect M closed cross-section rings (each of length N) into a closed torus."""
    mesh = RawMesh()
    m = len(rings)
    n = len(rings[0])
    idx_grid: List[List[int]] = []
    for ring in rings:
        if len(ring) != n:
            raise ValueError("All torus cross-section rings must share vertex count")
        idx_grid.append([mesh.add_vert(p) for p in ring])

    for i in range(m):
        inxt = (i + 1) % m
        ra = idx_grid[i]
        rb = idx_grid[inxt]
        for j in range(n):
            jnxt = (j + 1) % n
            mesh.add_quad(ra[j], rb[j], rb[jnxt], ra[jnxt])

    if mesh.signed_volume() < 0.0:
        mesh.tris = [(a, c, b) for (a, b, c) in mesh.tris]
    return mesh


# ---------------------------------------------------------------------------
# Model 1: Western-Concho (models/western-concho.glb)
# ~28 mm diameter x 5.5 mm depth, facing +Z
# ---------------------------------------------------------------------------

def make_western_concho(out_path: Path) -> None:
    n_theta = 144  # Multiple of 16 lobes/flutes (9x) and 24 beads (6x)
    ring_fns: List[Callable[[float], Tuple[float, float]]] = []

    # 1. Smooth spherical center dome cabochon (r: 0 -> 3.85 mm, z: +2.75 -> +1.05 mm)
    a_dome, h_dome = 3.85, 1.70
    r_sph = (a_dome * a_dome + h_dome * h_dome) / (2.0 * h_dome)
    z_sph_c = 2.75 - r_sph
    for k in range(1, 11):
        rk = a_dome * (k / 10.0)
        zk = z_sph_c + math.sqrt(max(0.0, r_sph * r_sph - rk * rk))
        ring_fns.append(lambda _th, r=rk, z=zk: (r, z))

    # 2. Crisp machined bezel groove & polished collar (r: 3.98 -> 4.68 mm)
    bezel_pts = [
        (3.98, 0.56),
        (4.14, 0.94),
        (4.34, 1.02),
        (4.52, 0.88),
        (4.68, 0.16),
    ]
    for rk, zk in bezel_pts:
        ring_fns.append(lambda _th, r=rk, z=zk: (r, z))

    # 3. Recessed fluted sunburst ring (16 radial ridges, r: 4.85 -> 9.48 mm)
    n_sun = 13
    for k in range(n_sun):
        t = k / (n_sun - 1)
        rk = lerp(4.84, 9.48, t)
        z_dish = -0.06 + 0.24 * ((t - 0.5) * 2.0) ** 2
        env = math.sin(math.pi * clamp((rk - 4.70) / (9.62 - 4.70), 0.0, 1.0)) ** 0.72

        def sun_fn(th: float, r: float = rk, zb: float = z_dish, e: float = env) -> Tuple[float, float]:
            wave = 0.5 * (1.0 + math.cos(16.0 * th))
            ridge = 0.84 * (wave ** 0.82)
            return (r, zb + e * ridge)

        ring_fns.append(sun_fn)

    # 4. Raised outer beaded rim platform (r: 9.60 -> 11.66 mm)
    rim_pts = [
        (9.60, 0.14),
        (9.82, 0.74),
        (10.22, 0.82),
        (10.65, 0.74),
        (11.08, 0.82),
        (11.44, 0.72),
        (11.66, 0.34),
    ]
    for rk, zk in rim_pts:
        ring_fns.append(lambda _th, r=rk, z=zk: (r, z))

    # 5. Scalloped 16-lobe rosette flange (r: 11.66 -> 13.42 + 0.58*cos(16*th), max R = 14.00 mm)
    def r_scallop(th: float) -> float:
        return 13.42 + 0.58 * math.cos(16.0 * th)

    n_flange = 8
    for k in range(1, n_flange + 1):
        uf = k / n_flange

        def flange_fn(th: float, u: float = uf) -> Tuple[float, float]:
            rsc = r_scallop(th) - 0.22
            r = lerp(11.66, rsc, u)
            lobe = 0.5 * (1.0 + math.cos(16.0 * th))
            z = 0.34 - 1.16 * (u ** 1.42) + 0.28 * math.sin(math.pi * u) * lobe
            return (r, z)

        ring_fns.append(flange_fn)

    # 6. Smooth bullnose outer edge peaking at exact R_max = 14.00 mm and curling to z = -2.75 mm
    bull_steps = [
        (-0.10, -1.08),
        (-0.02, -1.38),
        (0.00, -1.75),   # Exact outer silhouette crest (28.00 mm diameter)
        (-0.06, -2.18),
        (-0.18, -2.54),
        (-0.36, -2.75),
    ]
    for dr, zk in bull_steps:
        ring_fns.append(lambda th, d=dr, z=zk: (r_scallop(th) + d, z))

    # 7. Back seating ring, stamped silver underside recess, and central screw boss (z = -2.75 mm)
    ring_fns.append(lambda th: (lerp(r_scallop(th) - 0.36, 10.6, 0.65), -2.75))
    back_pts = [
        (10.20, -2.75),
        (9.75, -2.05),
        (9.20, -1.85),
        (5.50, -1.85),
        (3.10, -1.85),
        (2.65, -2.75),
        (1.20, -2.75),
        (0.35, -2.75),
    ]
    for rk, zk in back_pts:
        ring_fns.append(lambda _th, r=rk, z=zk: (r, z))

    rosette = build_polar_shell(
        n_theta=n_theta,
        front_pole=(0.0, 0.0, 2.75),
        back_pole=(0.0, 0.0, -2.75),
        ring_fns=ring_fns,
    )
    rosette.verify_watertight_manifold("western-concho:rosette")

    # 24 smooth 3D micro-beads around the perimeter track (r = 10.65 mm)
    beads = RawMesh()
    n_beads = 24
    for b in range(n_beads):
        ang = (b / n_beads) * 2.0 * math.pi
        bx = 10.65 * math.cos(ang)
        by = 10.65 * math.sin(ang)
        bead = build_uv_ellipsoid((bx, by, 0.88), rx=1.06, ry=1.06, rz=0.96, n_lon=18, n_lat=10)
        bead.verify_watertight_manifold(f"western-concho:bead_{b}")
        beads.merge(bead)

    full = RawMesh()
    full.merge(rosette)
    full.merge(beads)

    glb = GLBBuilder("WesternConcho")
    mat_silver = glb.add_material(
        "AntiqueSilverPewter",
        base_color=(0.78, 0.79, 0.81, 1.0),
        metallic=0.95,
        roughness=0.30,
    )
    prim_body = rosette.to_primitive(mat_silver, crease_deg=36.0)
    prim_beads = beads.to_primitive(mat_silver, crease_deg=60.0)
    glb.add_mesh("WesternConcho", [prim_body, prim_beads])
    glb.write(out_path)


# ---------------------------------------------------------------------------
# Model 2: Gravur-Endkappe (models/gravur-endkappe.glb)
# ~38 mm tall (Y) x 28 mm long (X, tapering toward +X) x 7 mm thick (Z, hollow -X U-wrap)
# ---------------------------------------------------------------------------

class ShieldContour:
    """Exact G1 tangent line-arc-line-arc Western/English shield U-contour & parallel offsets.

    Outer contour (d = 0):
      - Throat at x = -14.0, y in [-19.0, +19.0] (38.0 mm tall)
      - Straight horizontal cuffs x in [-14.0, -6.5] at y = +-19.0
      - Shoulder arcs of radius R1 = 9.0 centered at (-6.5, +-10.0)
      - Angled shield flanks tangent to nose arc
      - Rounded shield nose arc of radius R2 = 3.8 centered at (+10.2, 0.0), apex at (+14.0, 0.0)
    Minimum curvature radius is 3.8 mm, so every parallel inward offset d in [0, 3.60] is exact!
    """

    def __init__(self) -> None:
        self.x_throat = -14.0
        self.x_sh = -6.5
        self.r1_0 = 9.0
        self.c1_y = 10.0  # 19.0 - 9.0
        self.r2_0 = 3.8
        self.c2_x = 10.2  # 14.0 - 3.8

        dx = self.c2_x - self.x_sh
        dy = 0.0 - self.c1_y
        dist = math.hypot(dx, dy)
        ang_d = math.atan2(dy, dx)
        ang_off = math.acos((self.r1_0 - self.r2_0) / dist)
        # Normal angle along upper straight flank (~43.6 deg)
        self.th_flank = ang_d + ang_off
        self.flank_len = math.sqrt(dist * dist - (self.r1_0 - self.r2_0) ** 2)

    def sample_half_upper(self, d: float, u: float) -> Tuple[float, float, float, float]:
        """Sample upper half (u in [0, 1] from nose (+X, y=0) to top throat (-14, +Y)).

        Returns (x, y, nx, ny) where (nx, ny) is outward 2D unit normal.
        """
        r1 = max(0.05, self.r1_0 - d)
        r2 = max(0.05, self.r2_0 - d)

        l_nose = r2 * self.th_flank
        l_flank = self.flank_len
        l_sh = r1 * (0.5 * math.pi - self.th_flank)
        l_cuff = self.x_sh - self.x_throat
        l_tot = l_nose + l_flank + l_sh + l_cuff

        s = clamp(u, 0.0, 1.0) * l_tot
        if s <= l_nose:
            th = (s / max(1e-9, l_nose)) * self.th_flank
            nx, ny = math.cos(th), math.sin(th)
            return (self.c2_x + r2 * nx, r2 * ny, nx, ny)
        s -= l_nose
        if s <= l_flank:
            nx, ny = math.cos(self.th_flank), math.sin(self.th_flank)
            p0x = self.c2_x + r2 * nx
            p0y = r2 * ny
            p1x = self.x_sh + r1 * nx
            p1y = self.c1_y + r1 * ny
            t = s / max(1e-9, l_flank)
            return (lerp(p0x, p1x, t), lerp(p0y, p1y, t), nx, ny)
        s -= l_flank
        if s <= l_sh:
            th = self.th_flank + (s / max(1e-9, l_sh)) * (0.5 * math.pi - self.th_flank)
            nx, ny = math.cos(th), math.sin(th)
            return (self.x_sh + r1 * nx, self.c1_y + r1 * ny, nx, ny)
        s -= l_sh
        t = clamp(s / max(1e-9, l_cuff), 0.0, 1.0)
        x = lerp(self.x_sh, self.x_throat, t)
        return (x, self.c1_y + r1, 0.0, 1.0)

    def sample_full(self, d: float, v: float) -> Tuple[float, float, float, float]:
        """Sample full U-contour for v in [-1, +1] (from (-14, -Y) around (+X, 0) to (-14, +Y))."""
        if v >= 0.0:
            return self.sample_half_upper(d, v)
        x, y, nx, ny = self.sample_half_upper(d, -v)
        return (x, -y, nx, -ny)


def chevron_crest_relief(x: float, y: float) -> float:
    """Two-stepped decorative Western arrowhead/chevron relief height above recessed field."""
    ay = math.sqrt(y * y + 0.85 * 0.85)
    ay_back = math.sqrt(y * y + 0.55 * 0.55)
    # Signed distance-like bounds for a crisp Western spearhead/chevron emblem
    d_front = 0.724 * (x - 7.35) + 0.690 * (ay - 0.85)
    d_back = -0.848 * (x - (-9.10)) - 0.530 * (ay_back - 0.55)
    d_side = ay - 10.60
    sd = max(d_front, d_back, d_side)

    # Step 1: outer crest terrace (+0.36 mm)
    step1 = 0.36 * (1.0 - smoothstep(-0.55, 0.0, sd))
    # Step 2: inner raised chevron rib (+0.32 mm, total +0.68 mm -> z = 2.82 + 0.68 = 3.50 mm)
    step2 = 0.32 * (1.0 - smoothstep(-2.35, -1.80, sd))
    # Delicate central fuller recess inside the inner chevron so it catches double highlights
    inner_groove = -0.18 * (1.0 - smoothstep(-4.15, -3.55, sd))
    return step1 + step2 + inner_groove


def make_gravur_endkappe(out_path: Path) -> None:
    sc = ShieldContour()
    n_v = 160  # Even, symmetric around nose j = n_v // 2

    def v_of(j: int) -> float:
        return -1.0 + (2.0 * j) / n_v

    # Front face (+Z) radial rings from pole (-14.0, 0.0) out to d = 0.80 mm chamfer edge:
    # Inner 34 rings cover the recessed field & stepped chevron crest; outer rings align EXACTLY
    # with the raised beveled border frame offsets!
    n_inner = 34
    border_offsets_front: List[Tuple[float, float]] = [
        # (offset_d, z_base)
        (3.46, 2.82),  # Recessed field edge
        (3.00, 3.50),  # Raised border frame inner bevel top
        (2.30, 3.50),  # Frame plateau mid
        (1.62, 3.50),  # Raised border frame outer bevel top
        (1.20, 3.04),  # Frame outer bevel base
        (0.82, 3.04),  # Outer step ledge before tip edge chamfer
    ]
    n_s = n_inner + len(border_offsets_front)  # Total radial rings on each shield cap = 40

    # Outer U-wall profile (from front chamfer edge d=0.82 around outer tip wall d=0 to back d=0.82)
    wall_profile_outer: List[Tuple[float, float]] = [
        (0.42, 2.76),
        (0.08, 2.48),
        (0.00, 2.15),
        (0.00, 0.00),
        (0.00, -2.15),
        (0.08, -2.48),
        (0.42, -2.78),
    ]
    k_wall = len(wall_profile_outer) + 1  # Number of wall segments between front & back caps

    border_offsets_back: List[Tuple[float, float]] = [
        (3.46, -3.22),
        (3.00, -3.50),
        (2.30, -3.50),
        (1.62, -3.50),
        (1.20, -3.06),
        (0.82, -3.06),
    ]

    mesh = RawMesh()

    # --- Build Outer Front Cap (+Z) ---
    p_front_pole = mesh.add_vert((-14.0, 0.0, 2.82))
    front_rings: List[List[int]] = []
    for i in range(1, n_inner + 1):
        s = (i / n_inner) ** 0.92
        ring: List[int] = []
        for j in range(n_v + 1):
            bx, by, _, _ = sc.sample_full(3.46, v_of(j))
            x = lerp(-14.0, bx, s)
            y = lerp(0.0, by, s)
            if j == 0 or j == n_v:
                x = -14.0
            z = 2.82 + chevron_crest_relief(x, y)
            ring.append(mesh.add_vert((x, y, z)))
        front_rings.append(ring)

    for d_off, z_b in border_offsets_front:
        ring = []
        for j in range(n_v + 1):
            x, y, _, _ = sc.sample_full(d_off, v_of(j))
            if j == 0 or j == n_v:
                x = -14.0
            ring.append(mesh.add_vert((x, y, z_b)))
        front_rings.append(ring)

    for j in range(n_v):
        mesh.add_tri(p_front_pole, front_rings[0][j], front_rings[0][j + 1])
    for i in range(len(front_rings) - 1):
        ra, rb = front_rings[i], front_rings[i + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], rb[j], rb[j + 1], ra[j + 1])

    # --- Build Outer Back Cap (-Z, outward normal points -Z) ---
    p_back_pole = mesh.add_vert((-14.0, 0.0, -3.22))
    back_rings: List[List[int]] = []
    for i in range(1, n_inner + 1):
        s = (i / n_inner) ** 0.92
        ring = []
        for j in range(n_v + 1):
            bx, by, _, _ = sc.sample_full(3.46, v_of(j))
            x = lerp(-14.0, bx, s)
            y = lerp(0.0, by, s)
            if j == 0 or j == n_v:
                x = -14.0
            ring.append(mesh.add_vert((x, y, -3.22)))
        back_rings.append(ring)

    for d_off, z_b in border_offsets_back:
        ring = []
        for j in range(n_v + 1):
            x, y, _, _ = sc.sample_full(d_off, v_of(j))
            if j == 0 or j == n_v:
                x = -14.0
            ring.append(mesh.add_vert((x, y, z_b)))
        back_rings.append(ring)

    for j in range(n_v):
        mesh.add_tri(p_back_pole, back_rings[0][j + 1], back_rings[0][j])
    for i in range(len(back_rings) - 1):
        ra, rb = back_rings[i], back_rings[i + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], ra[j + 1], rb[j + 1], rb[j])

    # --- Build Chamfered Outer U-Perimeter Wall connecting front_rings[-1] to back_rings[-1] ---
    outer_wall_rows: List[List[int]] = [front_rings[-1]]
    for d_off, z_w in wall_profile_outer:
        row: List[int] = []
        for j in range(n_v + 1):
            x, y, _, _ = sc.sample_full(d_off, v_of(j))
            if j == 0 or j == n_v:
                x = -14.0
            row.append(mesh.add_vert((x, y, z_w)))
        outer_wall_rows.append(row)
    outer_wall_rows.append(back_rings[-1])

    for k in range(len(outer_wall_rows) - 1):
        ra, rb = outer_wall_rows[k], outer_wall_rows[k + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], rb[j], rb[j + 1], ra[j + 1])

    # --- Build Inner Hollow U-Wrap Strap Cavity (d_cav = 1.52 mm, z in [-2.05, +2.05]) ---
    # Uses exact same n_s and k_wall counts so the throat annulus at x = -14.0 seals 1-to-1!
    d_cav = 1.52
    z_cav = 2.05

    def cav_z_flare(x: float, sign: float) -> float:
        # Subtle machined entry flare at x in [-14.0, -12.6] from +-2.22 to +-2.05
        flare = 0.17 * (1.0 - smoothstep(-14.0, -12.6, x))
        return sign * (z_cav + flare)

    p_cav_top_pole = mesh.add_vert((-14.0, 0.0, cav_z_flare(-14.0, +1.0)))
    cav_top_rings: List[List[int]] = []
    for i in range(1, n_s + 1):
        s = i / n_s
        ring = []
        for j in range(n_v + 1):
            bx, by, _, _ = sc.sample_full(d_cav, v_of(j))
            x = lerp(-14.0, bx, s)
            y = lerp(0.0, by, s)
            if j == 0 or j == n_v:
                x = -14.0
            ring.append(mesh.add_vert((x, y, cav_z_flare(x, +1.0))))
        cav_top_rings.append(ring)

    # Cavity ceiling faces DOWN (-Z, into the hollow strap slot)
    for j in range(n_v):
        mesh.add_tri(p_cav_top_pole, cav_top_rings[0][j + 1], cav_top_rings[0][j])
    for i in range(len(cav_top_rings) - 1):
        ra, rb = cav_top_rings[i], cav_top_rings[i + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], ra[j + 1], rb[j + 1], rb[j])

    p_cav_bot_pole = mesh.add_vert((-14.0, 0.0, cav_z_flare(-14.0, -1.0)))
    cav_bot_rings: List[List[int]] = []
    for i in range(1, n_s + 1):
        s = i / n_s
        ring = []
        for j in range(n_v + 1):
            bx, by, _, _ = sc.sample_full(d_cav, v_of(j))
            x = lerp(-14.0, bx, s)
            y = lerp(0.0, by, s)
            if j == 0 or j == n_v:
                x = -14.0
            ring.append(mesh.add_vert((x, y, cav_z_flare(x, -1.0))))
        cav_bot_rings.append(ring)

    # Cavity floor faces UP (+Z, into the hollow strap slot)
    for j in range(n_v):
        mesh.add_tri(p_cav_bot_pole, cav_bot_rings[0][j], cav_bot_rings[0][j + 1])
    for i in range(len(cav_bot_rings) - 1):
        ra, rb = cav_bot_rings[i], cav_bot_rings[i + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], rb[j], rb[j + 1], ra[j + 1])

    # Inner U-wall connecting cav_top_rings[-1] to cav_bot_rings[-1] (normals point INWARD)
    inner_wall_rows: List[List[int]] = [cav_top_rings[-1]]
    n_inner_wall_mid = len(wall_profile_outer)
    for m in range(1, n_inner_wall_mid + 1):
        t = m / (n_inner_wall_mid + 1)
        row = []
        for j in range(n_v + 1):
            x, y, _, _ = sc.sample_full(d_cav, v_of(j))
            if j == 0 or j == n_v:
                x = -14.0
            zt = lerp(cav_z_flare(x, +1.0), cav_z_flare(x, -1.0), t)
            row.append(mesh.add_vert((x, y, zt)))
        inner_wall_rows.append(row)
    inner_wall_rows.append(cav_bot_rings[-1])

    for k in range(len(inner_wall_rows) - 1):
        ra, rb = inner_wall_rows[k], inner_wall_rows[k + 1]
        for j in range(n_v):
            mesh.add_quad(ra[j], ra[j + 1], rb[j + 1], rb[j])

    # --- Seal the -X Throat Annulus at x = -14.0 (outward normal points toward -X) ---
    def collect_throat_loop(
        pole_top: int,
        rings_top: Sequence[Sequence[int]],
        wall_rows: Sequence[Sequence[int]],
        pole_bot: int,
        rings_bot: Sequence[Sequence[int]],
    ) -> List[int]:
        loop: List[int] = []
        # 1. Top edge from y = -Y (j=0, i=n_s-1..0) -> pole (y=0) -> y = +Y (j=n_v, i=0..n_s-1)
        for i in range(len(rings_top) - 1, -1, -1):
            loop.append(rings_top[i][0])
        loop.append(pole_top)
        for i in range(len(rings_top)):
            loop.append(rings_top[i][n_v])
        # 2. +Y side wall from top to bottom (excluding endpoints already in top/bot)
        for k in range(1, len(wall_rows) - 1):
            loop.append(wall_rows[k][n_v])
        # 3. Bottom edge from y = +Y (j=n_v) -> pole (y=0) -> y = -Y (j=0)
        for i in range(len(rings_bot) - 1, -1, -1):
            loop.append(rings_bot[i][n_v])
        loop.append(pole_bot)
        for i in range(len(rings_bot)):
            loop.append(rings_bot[i][0])
        # 4. -Y side wall from bottom back to top (excluding endpoints)
        for k in range(len(wall_rows) - 2, 0, -1):
            loop.append(wall_rows[k][0])
        return loop

    l_outer = collect_throat_loop(p_front_pole, front_rings, outer_wall_rows, p_back_pole, back_rings)
    l_inner = collect_throat_loop(p_cav_top_pole, cav_top_rings, inner_wall_rows, p_cav_bot_pole, cav_bot_rings)
    if len(l_outer) != len(l_inner):
        raise RuntimeError("Throat loop vertex count mismatch")

    m_throat = len(l_outer)
    # Viewed from -X (+Z right, +Y up): l_outer runs clockwise (-Y -> +Y at +Z, then +Y -> -Y at -Z).
    # So (l_outer[m], l_outer[mn], l_inner[mn], l_inner[m]) has outward normal (-1, 0, 0)!
    for m in range(m_throat):
        mn = (m + 1) % m_throat
        mesh.add_quad(l_outer[m], l_outer[mn], l_inner[mn], l_inner[m])

    mesh.verify_watertight_manifold("gravur-endkappe")

    glb = GLBBuilder("GravurEndkappe")
    mat_brass = glb.add_material(
        "WarmEngravedBrass",
        base_color=(0.82, 0.67, 0.36, 1.0),
        metallic=1.0,
        roughness=0.26,
    )
    prim = mesh.to_primitive(mat_brass, crease_deg=32.0)
    glb.add_mesh("GravurEndkappe", [prim])
    glb.write(out_path)


# ---------------------------------------------------------------------------
# Model 3: Zierschlaufe (models/zierschlaufe.glb)
# ~42 mm tall (Y) x 14 mm wide (X) x 12 mm deep (Z) triple-ribbed hollow keeper loop
# ---------------------------------------------------------------------------

def sample_rounded_rect_loop(
    y0: float,
    y1: float,
    z0: float,
    z1: float,
    r: float,
    n_straight_y: int = 24,
    n_straight_z: int = 8,
    n_corner: int = 12,
) -> List[Tuple[float, float, float, float]]:
    """Sample a G1 rounded rectangle in (Y, Z) returning (y, z, ny, nz) CCW in (Y, Z)."""
    pts: List[Tuple[float, float, float, float]] = []

    # 1. +Z front vertical bridge: y from y0+r to y1-r at z = z1, normal (0, +1)
    for k in range(n_straight_y):
        t = k / n_straight_y
        pts.append((lerp(y0 + r, y1 - r, t), z1, 0.0, 1.0))

    # 2. Top-front corner (+Y, +Z): center (y1-r, z1-r), normal angle 0 -> pi/2 (ny=sin, nz=cos)
    for k in range(n_corner):
        a = (k / n_corner) * (0.5 * math.pi)
        ny, nz = math.sin(a), math.cos(a)
        pts.append((y1 - r + r * ny, z1 - r + r * nz, ny, nz))

    # 3. +Y top shoulder: z from z1-r to z0+r at y = y1, normal (+1, 0)
    for k in range(n_straight_z):
        t = k / n_straight_z
        pts.append((y1, lerp(z1 - r, z0 + r, t), 1.0, 0.0))

    # 4. Top-back corner (+Y, -Z): center (y1-r, z0+r), normal (+1,0) -> (0,-1)
    for k in range(n_corner):
        a = 0.5 * math.pi + (k / n_corner) * (0.5 * math.pi)
        ny, nz = math.sin(a), math.cos(a)
        pts.append((y1 - r + r * ny, z0 + r + r * nz, ny, nz))

    # 5. -Z rear vertical bridge: y from y1-r to y0+r at z = z0, normal (0, -1)
    for k in range(n_straight_y):
        t = k / n_straight_y
        pts.append((lerp(y1 - r, y0 + r, t), z0, 0.0, -1.0))

    # 6. Bottom-back corner (-Y, -Z): center (y0+r, z0+r), normal (0,-1) -> (-1,0)
    for k in range(n_corner):
        a = math.pi + (k / n_corner) * (0.5 * math.pi)
        ny, nz = math.sin(a), math.cos(a)
        pts.append((y0 + r + r * ny, z0 + r + r * nz, ny, nz))

    # 7. -Y bottom shoulder: z from z0+r to z1-r at y = y0, normal (-1, 0)
    for k in range(n_straight_z):
        t = k / n_straight_z
        pts.append((y0, lerp(z0 + r, z1 - r, t), -1.0, 0.0))

    # 8. Bottom-front corner (-Y, +Z): center (y0+r, z1-r), normal (-1,0) -> (0,+1)
    for k in range(n_corner):
        a = 1.5 * math.pi + (k / n_corner) * (0.5 * math.pi)
        ny, nz = math.sin(a), math.cos(a)
        pts.append((y0 + r + r * ny, z1 - r + r * nz, ny, nz))

    return pts


def keeper_cross_section(t_peak: float, rib_depth: float) -> List[Tuple[float, float]]:
    """Closed (x, h) cross-section of the triple-ribbed keeper wall (x in [-7, +7], h >= 0).

    h = 0 is the smooth inner strap clearance surface; h = t_peak is the center rib crest.
    """
    h_side_rib = t_peak - 0.16 * rib_depth
    h_flute = t_peak - 0.88 * rib_depth
    h_shoulder_top = t_peak - 0.34 * rib_depth
    h_chamfer_edge = max(0.88, h_shoulder_top - 1.02)
    r_in = 0.48

    pts: List[Tuple[float, float]] = []

    # 1. Smooth inner clearance channel (h = 0, x from +6.52 to -6.52)
    for k in range(9):
        pts.append((lerp(6.52, -6.52, k / 8.0), 0.0))

    # 2. Left inner rounded entry lip (-6.52 -> -7.00, h: 0 -> 0.48)
    for k in range(1, 5):
        a = (k / 4.0) * (0.5 * math.pi)
        pts.append((-6.52 - r_in * math.sin(a), r_in * (1.0 - math.cos(a))))

    # 3. Left outer wall & 45-deg beveled outer shoulder (-7.00 -> -5.55)
    pts.append((-7.00, h_chamfer_edge))
    pts.append((-5.62, h_shoulder_top))
    pts.append((-5.30, h_flute + 0.12 * rib_depth))

    # 4. Left architectural rib (centered at x = -3.68)
    pts.append((-4.98, h_flute + 0.12 * rib_depth))
    pts.append((-4.42, h_side_rib))
    pts.append((-3.68, h_side_rib + 0.04 * rib_depth))
    pts.append((-2.94, h_side_rib))

    # 5. Left V-fluted architectural channel (centered at x = -1.96)
    pts.append((-2.32, h_flute))
    pts.append((-1.96, h_flute - 0.04 * rib_depth))
    pts.append((-1.60, h_flute))

    # 6. Center master architectural rib (centered at x = 0.00, reaches exact t_peak!)
    pts.append((-1.02, t_peak - 0.04 * rib_depth))
    pts.append((-0.72, t_peak))
    pts.append((0.00, t_peak))
    pts.append((0.72, t_peak))
    pts.append((1.02, t_peak - 0.04 * rib_depth))

    # 7. Right V-fluted architectural channel (centered at x = +1.96)
    pts.append((1.60, h_flute))
    pts.append((1.96, h_flute - 0.04 * rib_depth))
    pts.append((2.32, h_flute))

    # 8. Right architectural rib (centered at x = +3.68)
    pts.append((2.94, h_side_rib))
    pts.append((3.68, h_side_rib + 0.04 * rib_depth))
    pts.append((4.42, h_side_rib))
    pts.append((4.98, h_flute + 0.12 * rib_depth))

    # 9. Right beveled outer shoulder (+5.55 -> +7.00)
    pts.append((5.30, h_flute + 0.12 * rib_depth))
    pts.append((5.62, h_shoulder_top))
    pts.append((7.00, h_chamfer_edge))

    # 10. Right inner rounded entry lip (+7.00 -> +6.52, excluding final duplicate (+6.52, 0))
    for k in range(3, 0, -1):
        a = (k / 4.0) * (0.5 * math.pi)
        pts.append((6.52 + r_in * math.sin(a), r_in * (1.0 - math.cos(a))))

    return pts


def make_zierschlaufe(out_path: Path) -> None:
    # Inner clearance channel: Y in [-18.80, +18.80] (37.6 mm), Z in [-3.95, +3.65] (7.6 mm).
    # Wall peak thickness:
    #   +Z front bridge: t_peak = 2.35 mm -> Z_max = +3.65 + 2.35 = +6.00 mm
    #   +-Y shoulders:   t_peak = 2.20 mm -> Y_min/max = +-18.80 +- 2.20 = +-21.00 mm (42.00 mm)
    #   -Z rear bridge:  t_peak = 2.05 mm -> Z_min = -3.95 - 2.05 = -6.00 mm (12.00 mm)
    loop_pts = sample_rounded_rect_loop(
        y0=-18.80,
        y1=18.80,
        z0=-3.95,
        z1=3.65,
        r=2.05,
        n_straight_y=28,
        n_straight_z=10,
        n_corner=14,
    )

    rings: List[List[Vec3]] = []
    for y_in, z_in, ny, nz in loop_pts:
        # Smooth interpolation of wall peak & rib relief depth around front/side/rear
        # At nz = +1: t_peak = 2.35, rib_depth = 0.92
        # At nz =  0: t_peak = 2.20, rib_depth = 0.72
        # At nz = -1: t_peak = 2.05, rib_depth = 0.28 (sleek comfort rear bridge)
        t_peak = 2.20 + 0.15 * nz
        front_w = 0.5 * (nz + 1.0)  # 0 at back, 0.5 at sides, 1.0 at front
        rib_depth = 0.28 + 0.64 * (front_w ** 0.80)

        cs = keeper_cross_section(t_peak=t_peak, rib_depth=rib_depth)
        ring: List[Vec3] = []
        for x, h in cs:
            ring.append((x, y_in + h * ny, z_in + h * nz))
        rings.append(ring)

    mesh = build_torus_sweep(rings)
    mesh.verify_watertight_manifold("zierschlaufe")

    glb = GLBBuilder("Zierschlaufe")
    mat_steel = glb.add_material(
        "BrushedSteelSilver",
        base_color=(0.80, 0.82, 0.85, 1.0),
        metallic=1.0,
        roughness=0.32,
    )
    prim = mesh.to_primitive(mat_steel, crease_deg=30.0)
    glb.add_mesh("Zierschlaufe", [prim])
    glb.write(out_path)


# ---------------------------------------------------------------------------
# Model 4: Designer-Schnalle (Oktagon) (models/designer-schnalle.glb)
# ~56 mm wide (X) x 44 mm tall (Y) x 7.5 mm deep (Z)
# Faceted double-bevel octagonal frame + cylindrical rear Steg + front catch notch
# ---------------------------------------------------------------------------

def sample_octagon_mitered(
    hx: float,
    hy: float,
    diag_sum: float,
    r_fillet: float = 0.36,
    n_h: int = 16,
    n_d: int = 10,
    n_v: int = 24,
    n_f: int = 4,
) -> List[Tuple[float, float]]:
    """Sample an 8-faceted chamfered octagon CCW in (X, Y) with micro-filleted corners.

    Matching segment counts on outer & inner octagons guarantees planar architectural
    bevel facets and crisp 8-corner miter lines!
    """
    # Exact 8 vertices of the unfilleted chamfered octagon (|x|<=hx, |y|<=hy, |x|+|y|<=diag_sum)
    cx = diag_sum - hy  # Half-length of top/bottom horizontal edges
    cy = diag_sum - hx  # Half-length of left/right vertical edges
    raw_verts = [
        (hx, -cy),
        (hx, cy),
        (cx, hy),
        (-cx, hy),
        (-hx, cy),
        (-hx, -cy),
        (-cx, -hy),
        (cx, -hy),
    ]
    seg_counts = [n_v, n_d, n_h, n_d, n_v, n_d, n_h, n_d]

    # Compute exact tangent micro-fillet arcs at each of the 8 135-deg octagon corners
    # Interior angle at each 45-deg chamfer corner is 135 deg (turn angle = 45 deg),
    # so tangent setback distance from corner vertex is r_fillet * tan(22.5 deg)!
    tan_half = math.tan(math.radians(22.5))
    setback = r_fillet * tan_half

    pts: List[Tuple[float, float]] = []
    for idx in range(8):
        p_prev = raw_verts[(idx - 1) % 8]
        p_cur = raw_verts[idx]
        p_next = raw_verts[(idx + 1) % 8]

        # Unit directions into and out of p_cur
        d_in = v_norm((p_cur[0] - p_prev[0], p_cur[1] - p_prev[1], 0.0))
        d_out = v_norm((p_next[0] - p_cur[0], p_next[1] - p_cur[1], 0.0))

        # Fillet start & end points around corner idx
        t_start = (p_cur[0] - d_in[0] * setback, p_cur[1] - d_in[1] * setback)
        t_end = (p_cur[0] + d_out[0] * setback, p_cur[1] + d_out[1] * setback)

        # Inward normal (90 deg CCW from travel direction)
        n_in = (-d_in[1], d_in[0])
        c_arc = (t_start[0] + n_in[0] * r_fillet, t_start[1] + n_in[1] * r_fillet)

        a0 = math.atan2(t_start[1] - c_arc[1], t_start[0] - c_arc[0])
        a1 = math.atan2(t_end[1] - c_arc[1], t_end[0] - c_arc[0])
        da = a1 - a0
        while da <= -math.pi:
            da += 2.0 * math.pi
        while da > math.pi:
            da -= 2.0 * math.pi

        for k in range(n_f):
            a = a0 + (k / n_f) * da
            pts.append((c_arc[0] + r_fillet * math.cos(a), c_arc[1] + r_fillet * math.sin(a)))

        # Next corner's t_start for straight facet interpolation
        p_next2 = raw_verts[(idx + 2) % 8]
        d_next_in = d_out
        t_next_start = (p_next[0] - d_next_in[0] * setback, p_next[1] - d_next_in[1] * setback)

        ns = seg_counts[idx]
        for k in range(ns):
            t = k / ns
            pts.append((lerp(t_end[0], t_next_start[0], t), lerp(t_end[1], t_next_start[1], t)))

    return pts


def make_designer_schnalle(out_path: Path) -> None:
    # Outer octagon: 56.0 mm wide ([-28, +28]) x 44.0 mm tall ([-22, +22]), |x|+|y| <= 37.5
    outer_oct = sample_octagon_mitered(hx=28.0, hy=22.0, diag_sum=37.5, r_fillet=0.38)
    # Inner strap window octagon: 39.2 mm wide ([-19.6, +19.6]) x 29.6 mm tall ([-14.8, +14.8])
    inner_oct = sample_octagon_mitered(hx=19.6, hy=14.8, diag_sum=28.6, r_fillet=0.38)

    # Stepped double-bevel architectural cross-section (s in [0=outer, 1=inner], z in [-3.48, +3.75])
    # (Rear hinge bar collars extend down to z = -3.75, giving exact [-3.75, +3.75] = 7.50 mm total Z!)
    section_sz: List[Tuple[float, float]] = [
        # Sculpted faceted outer wall
        (0.000, -1.25),
        (0.000, 1.30),
        # Outer lower bevel + architectural step rebate + upper front bevel
        (0.145, 2.52),
        (0.220, 2.52),
        (0.245, 2.86),
        (0.375, 3.75),
        # Front crown plateau
        (0.520, 3.75),
        (0.665, 3.75),
        # Inner stepped double-bevel descending into hollow strap window
        (0.790, 2.78),
        (0.855, 2.78),
        (0.985, 1.48),
        # Smooth inner strap window wall
        (1.000, 1.22),
        (1.000, -1.35),
        # Chamfered rear frame profile
        (0.860, -2.85),
        (0.660, -3.46),
        (0.320, -3.46),
        (0.140, -2.65),
    ]

    frame_rings: List[List[Vec3]] = []
    for (xo, yo), (xi, yi) in zip(outer_oct, inner_oct):
        # Subtle sculpted front catch notch centered on the -X leading bar (x < -18, |y| < 2.8)
        on_catch_bar = 1.0 if xo < -20.0 else 0.0
        catch_y = 0.5 * (1.0 + math.cos(math.pi * clamp(yo / 2.85, -1.0, 1.0))) if abs(yo) < 2.85 else 0.0
        catch_factor = on_catch_bar * catch_y

        ring: List[Vec3] = []
        for s, zb in section_sz:
            x = lerp(xo, xi, s)
            y = lerp(yo, yi, s)
            z = zb
            if catch_factor > 0.0 and zb > 1.35:
                # Smoothly dished prong-rest saddle across the crown & inner bevel
                s_dish = math.sin(math.pi * clamp((s - 0.22) / 0.78, 0.0, 1.0)) ** 0.72
                z = zb - 0.92 * catch_factor * s_dish
            ring.append((x, y, z))
        frame_rings.append(ring)

    frame_mesh = build_torus_sweep(frame_rings)
    frame_mesh.verify_watertight_manifold("designer-schnalle:frame")

    # Integrated cylindrical rear hinge bar (Steg) aligned neatly with Y axis at X = 0.0, Z_c = -1.45:
    # Spans y in [-16.2, +16.2] (embedded cleanly into top/bottom inner walls at |y| = 14.8..16.2),
    # with stepped machined end-bushings (radius 2.30 mm -> z_min = -1.45 - 2.30 = -3.75 mm!)
    # and a central hinge-roller collar at y in [-3.1, +3.1].
    n_bar_th = 48
    x_bar, z_bar = 0.0, -1.45
    bar_profile_yr: List[Tuple[float, float]] = [
        (-16.15, 0.55),
        (-16.15, 1.85),
        (-14.70, 1.85),
        (-14.55, 2.30),  # Lower stepped end-bushing (reaches z = -3.75 mm!)
        (-12.50, 2.30),
        (-12.25, 1.92),  # Main cylindrical hinge shaft
        (-3.35, 1.92),
        (-3.10, 2.22),   # Central machined hinge-roller sleeve
        (3.10, 2.22),
        (3.35, 1.92),
        (12.25, 1.92),
        (12.50, 2.30),   # Upper stepped end-bushing (reaches z = -3.75 mm!)
        (14.55, 2.30),
        (14.70, 1.85),
        (16.15, 1.85),
        (16.15, 0.55),
    ]

    bar_mesh = RawMesh()
    p_bot = bar_mesh.add_vert((x_bar, -16.20, z_bar))
    p_top = bar_mesh.add_vert((x_bar, 16.20, z_bar))
    bar_rings: List[List[int]] = []
    for y_pos, rad in bar_profile_yr:
        ring = []
        for j in range(n_bar_th):
            th = (j / n_bar_th) * 2.0 * math.pi
            # Right-handed circle around +Y axis: (z_rel = r*cos, x_rel = r*sin) -> Z x X = +Y
            px = x_bar + rad * math.sin(th)
            pz = z_bar + rad * math.cos(th)
            ring.append(bar_mesh.add_vert((px, y_pos, pz)))
        bar_rings.append(ring)

    # Bottom cap (-Y outward normal)
    for j in range(n_bar_th):
        jn = (j + 1) % n_bar_th
        bar_mesh.add_tri(p_bot, bar_rings[0][jn], bar_rings[0][j])
    # Cylindrical mantle
    for k in range(len(bar_rings) - 1):
        ra, rb = bar_rings[k], bar_rings[k + 1]
        for j in range(n_bar_th):
            jn = (j + 1) % n_bar_th
            bar_mesh.add_quad(ra[j], ra[jn], rb[jn], rb[j])
    # Top cap (+Y outward normal)
    last_b = bar_rings[-1]
    for j in range(n_bar_th):
        jn = (j + 1) % n_bar_th
        bar_mesh.add_tri(last_b[j], last_b[jn], p_top)

    bar_mesh.verify_watertight_manifold("designer-schnalle:steg")

    glb = GLBBuilder("DesignerSchnalleOktagon")
    mat_gold = glb.add_material(
        "PolishedGoldAccent",
        base_color=(0.86, 0.72, 0.40, 1.0),
        metallic=1.0,
        roughness=0.20,
    )
    mat_gunmetal = glb.add_material(
        "PolishedGunmetalSteg",
        base_color=(0.24, 0.26, 0.30, 1.0),
        metallic=1.0,
        roughness=0.20,
    )
    prim_frame = frame_mesh.to_primitive(mat_gold, crease_deg=20.0)
    prim_bar = bar_mesh.to_primitive(mat_gunmetal, crease_deg=34.0)
    glb.add_mesh("DesignerSchnalleOktagon", [prim_frame, prim_bar])
    glb.write(out_path)


# ---------------------------------------------------------------------------
# Binary GLB 2.0 Validator
# ---------------------------------------------------------------------------

def validate_glb_file(path: Path) -> Dict[str, object]:
    """Parse and strictly validate a binary .glb file from disk."""
    raw = path.read_bytes()
    if len(raw) < 28:
        raise AssertionError(f"{path.name}: file too small ({len(raw)} bytes)")

    magic, version, total_len = struct.unpack_from("<III", raw, 0)
    if magic != GLTF_MAGIC:
        raise AssertionError(f"{path.name}: bad magic 0x{magic:08X}")
    if version != 2:
        raise AssertionError(f"{path.name}: unsupported version {version}")
    if total_len != len(raw):
        raise AssertionError(f"{path.name}: header length {total_len} != actual {len(raw)}")

    json_len, json_type = struct.unpack_from("<II", raw, 12)
    if json_type != CHUNK_JSON or json_len % 4 != 0:
        raise AssertionError(f"{path.name}: invalid JSON chunk header")
    json_bytes = raw[20 : 20 + json_len]
    doc = json.loads(json_bytes.decode("utf-8"))

    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", raw, bin_off)
    if bin_type != CHUNK_BIN or bin_len % 4 != 0:
        raise AssertionError(f"{path.name}: invalid BIN chunk header")
    if bin_off + 8 + bin_len != total_len:
        raise AssertionError(f"{path.name}: chunk sizes do not sum to total length")
    bin_buf = raw[bin_off + 8 : bin_off + 8 + bin_len]

    if doc["buffers"][0]["byteLength"] != len(bin_buf):
        raise AssertionError(f"{path.name}: buffer byteLength mismatch")

    accessors = doc["accessors"]
    bvs = doc["bufferViews"]

    total_verts = 0
    total_tris = 0
    g_min = [float("inf"), float("inf"), float("inf")]
    g_max = [float("-inf"), float("-inf"), float("-inf")]

    for mesh in doc["meshes"]:
        for prim in mesh["primitives"]:
            pos_acc = accessors[prim["attributes"]["POSITION"]]
            nrm_acc = accessors[prim["attributes"]["NORMAL"]]
            idx_acc = accessors[prim["indices"]]

            v_count = pos_acc["count"]
            if nrm_acc["count"] != v_count:
                raise AssertionError(f"{path.name}: normal count != position count")
            if idx_acc["count"] % 3 != 0:
                raise AssertionError(f"{path.name}: index count not divisible by 3")

            # Check POSITION buffer values & min/max accuracy
            pbv = bvs[pos_acc["bufferView"]]
            poff = pbv["byteOffset"] + pos_acc.get("byteOffset", 0)
            pvals = struct.unpack_from(f"<{v_count * 3}f", bin_buf, poff)
            for val in pvals:
                if not math.isfinite(val):
                    raise AssertionError(f"{path.name}: NaN/Inf in POSITION")

            xs = pvals[0::3]
            ys = pvals[1::3]
            zs = pvals[2::3]
            calc_min = [min(xs), min(ys), min(zs)]
            calc_max = [max(xs), max(ys), max(zs)]
            for axis in range(3):
                if abs(calc_min[axis] - pos_acc["min"][axis]) > 1e-5:
                    raise AssertionError(f"{path.name}: POSITION min mismatch on axis {axis}")
                if abs(calc_max[axis] - pos_acc["max"][axis]) > 1e-5:
                    raise AssertionError(f"{path.name}: POSITION max mismatch on axis {axis}")
                g_min[axis] = min(g_min[axis], calc_min[axis])
                g_max[axis] = max(g_max[axis], calc_max[axis])

            # Check NORMAL buffer values (finite & unit normalized)
            nbv = bvs[nrm_acc["bufferView"]]
            noff = nbv["byteOffset"] + nrm_acc.get("byteOffset", 0)
            nvals = struct.unpack_from(f"<{v_count * 3}f", bin_buf, noff)
            for i in range(v_count):
                nx, ny, nz = nvals[3 * i], nvals[3 * i + 1], nvals[3 * i + 2]
                if not (math.isfinite(nx) and math.isfinite(ny) and math.isfinite(nz)):
                    raise AssertionError(f"{path.name}: NaN/Inf in NORMAL")
                nl = math.sqrt(nx * nx + ny * ny + nz * nz)
                if abs(nl - 1.0) > 1e-3:
                    raise AssertionError(f"{path.name}: non-unit normal length {nl}")

            # Check INDICES buffer values
            ibv = bvs[idx_acc["bufferView"]]
            ioff = ibv["byteOffset"] + idx_acc.get("byteOffset", 0)
            ivals = struct.unpack_from(f"<{idx_acc['count']}I", bin_buf, ioff)
            if max(ivals) >= v_count:
                raise AssertionError(f"{path.name}: index out of range")

            total_verts += v_count
            total_tris += idx_acc["count"] // 3

    dims = [g_max[i] - g_min[i] for i in range(3)]
    center = [0.5 * (g_min[i] + g_max[i]) for i in range(3)]
    return {
        "file": path.name,
        "bytes": len(raw),
        "vertices": total_verts,
        "triangles": total_tris,
        "min": g_min,
        "max": g_max,
        "dims": dims,
        "center": center,
        "materials": len(doc["materials"]),
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    models_dir = root / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    targets = [
        ("western-concho.glb", make_western_concho),
        ("gravur-endkappe.glb", make_gravur_endkappe),
        ("zierschlaufe.glb", make_zierschlaufe),
        ("designer-schnalle.glb", make_designer_schnalle),
    ]

    print("Generating Guertel-Studio 3D hardware GLB 2.0 library...")
    for filename, builder_fn in targets:
        out = models_dir / filename
        builder_fn(out)
        info = validate_glb_file(out)
        dx, dy, dz = info["dims"]
        cx, cy, cz = info["center"]
        print(
            f"  [OK] {info['file']:<23s} | {info['bytes']:>7,d} B | "
            f"verts={info['vertices']:>6,d} | tris={info['triangles']:>6,d} | "
            f"bbox={dx:5.2f} x {dy:5.2f} x {dz:5.2f} mm | "
            f"center=({cx:+.2f}, {cy:+.2f}, {cz:+.2f})"
        )


if __name__ == "__main__":
    main()
