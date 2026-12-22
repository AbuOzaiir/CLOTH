// Client-Side Blender (.blend) Mesh-Reader für Gürtel Studio.
// Liest unkomprimierte sowie Gzip-komprimierte .blend-Dateien (Blender 2.8–4.x) direkt im Browser
// über SDNA-Struktur-Parsing und baut daraus eine Three.js-Gruppe.
// Für Zstd-komprimierte .blend-Dateien oder aktive Modifikatoren greift lokal /api/convert-blend (Blender)
// bzw. der Hinweis auf den direkten .stl-Export aus Blender.

import * as THREE from 'three';

async function maybeDecompress(buf) {
  const u8 = new Uint8Array(buf);
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      const err = new Error('gzip_unsupported');
      err.code = 'gzip_unsupported';
      throw err;
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    return await new Response(stream).arrayBuffer();
  }
  // Zstd Magic: 28 B5 2F FD (Standard bei Blender 3.x / 4.x mit aktiver Kompression)
  if (u8.length >= 4 && u8[0] === 0x28 && u8[1] === 0xb5 && u8[2] === 0x2f && u8[3] === 0xfd) {
    try {
      const { decompress } = await import('https://cdn.jsdelivr.net/npm/fzstd@0.1.1/esm/index.js');
      const out = decompress(u8);
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    } catch {
      const err = new Error('zstd_compressed');
      err.code = 'zstd_compressed';
      throw err;
    }
  }
  return buf;
}

function readAscii(u8, off, len) {
  let s = '';
  for (let i = 0; i < len; i++) {
    const c = u8[off + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

function readCStr(u8, off) {
  let end = off;
  while (end < u8.length && u8[end] !== 0) end++;
  let s = '';
  for (let i = off; i < end; i++) s += String.fromCharCode(u8[i]);
  return { str: s, next: end + 1 };
}

function parseSDNA(u8, dv, start, le) {
  let p = start;
  if (readAscii(u8, p, 4) !== 'SDNA') return null;
  p += 4;
  if (readAscii(u8, p, 4) !== 'NAME') return null;
  p += 4;
  const nNames = dv.getInt32(p, le); p += 4;
  const names = [];
  for (let i = 0; i < nNames; i++) { const r = readCStr(u8, p); names.push(r.str); p = r.next; }
  p = (p + 3) & ~3;

  if (readAscii(u8, p, 4) !== 'TYPE') return null;
  p += 4;
  const nTypes = dv.getInt32(p, le); p += 4;
  const types = [];
  for (let i = 0; i < nTypes; i++) { const r = readCStr(u8, p); types.push(r.str); p = r.next; }
  p = (p + 3) & ~3;

  if (readAscii(u8, p, 4) !== 'TLEN') return null;
  p += 4;
  const tlen = [];
  for (let i = 0; i < nTypes; i++) { tlen.push(dv.getInt16(p, le)); p += 2; }
  p = (p + 3) & ~3;

  if (readAscii(u8, p, 4) !== 'STRC') return null;
  p += 4;
  const nStructs = dv.getInt32(p, le); p += 4;
  const structs = [];
  const structByName = new Map();
  for (let i = 0; i < nStructs; i++) {
    const typeIdx = dv.getInt16(p, le); p += 2;
    const nFields = dv.getInt16(p, le); p += 2;
    const fields = [];
    let fOff = 0;
    for (let j = 0; j < nFields; j++) {
      const fTypeIdx = dv.getInt16(p, le); p += 2;
      const fNameIdx = dv.getInt16(p, le); p += 2;
      const rawName = names[fNameIdx] || '';
      const isPtr = rawName.includes('*');
      let arrLen = 1;
      const arrMatches = rawName.match(/\[(\d+)\]/g);
      if (arrMatches) for (const m of arrMatches) arrLen *= parseInt(m.slice(1, -1), 10) || 1;
      const cleanName = rawName.replace(/^\*+/, '').replace(/\[.*$/, '').replace(/[()]/g, '');
      const elemSize = isPtr ? 8 : (tlen[fTypeIdx] || 0);
      const size = elemSize * arrLen;
      fields.push({ name: cleanName, type: types[fTypeIdx], isPtr, arrLen, off: fOff, size });
      fOff += size;
    }
    const st = { name: types[typeIdx], size: tlen[typeIdx], fields, byName: new Map(fields.map((f) => [f.name, f])) };
    structs.push(st);
    structByName.set(st.name, st);
  }
  return { structs, structByName, types, tlen };
}

function readPtr(dv, off, ptrSize, le) {
  if (ptrSize === 8) {
    const lo = dv.getUint32(off, le);
    const hi = dv.getUint32(off + 4, le);
    return le ? (BigInt(hi) << 32n) | BigInt(lo) : (BigInt(lo) << 32n) | BigInt(hi);
  }
  return BigInt(dv.getUint32(off, le));
}

export async function parseBlendToThree(rawBuf) {
  const buf = await maybeDecompress(rawBuf);
  const u8 = new Uint8Array(buf);
  if (u8.length < 16 || readAscii(u8, 0, 7) !== 'BLENDER') {
    const err = new Error('invalid_blend');
    err.code = 'invalid_blend';
    throw err;
  }

  const ptrSize = u8[7] === 0x2d ? 8 : 4; // '-' = 64-bit, '_' = 32-bit
  const le = u8[8] === 0x76;              // 'v' = little-endian, 'V' = big-endian
  const dv = new DataView(buf);
  const hdrSize = ptrSize === 8 ? 24 : 20;

  // Alle File-Blöcke einlesen
  const blocks = [];
  const blockByAddr = new Map();
  let p = 12;
  let dnaBlock = null;

  while (p + hdrSize <= u8.length) {
    const code = readAscii(u8, p, 4);
    const size = dv.getInt32(p + 4, le);
    const oldAddr = readPtr(dv, p + 8, ptrSize, le);
    const sdnaIdx = dv.getInt32(p + 8 + ptrSize, le);
    const count = dv.getInt32(p + 12 + ptrSize, le);
    const dataOff = p + hdrSize;
    if (size < 0 || dataOff + size > u8.length) break;
    const blk = { code, size, oldAddr, sdnaIdx, count, dataOff };
    blocks.push(blk);
    if (oldAddr !== 0n) blockByAddr.set(oldAddr, blk);
    if (code === 'DNA1') dnaBlock = blk;
    p = dataOff + size;
    if (code === 'ENDB') break;
  }

  if (!dnaBlock) {
    const err = new Error('no_dna');
    err.code = 'no_dna';
    throw err;
  }

  const sdna = parseSDNA(u8, dv, dnaBlock.dataOff, le);
  if (!sdna) {
    const err = new Error('dna_parse_failed');
    err.code = 'dna_parse_failed';
    throw err;
  }

  const stdMat = () => new THREE.MeshStandardMaterial({ color: '#c4c8cf', metalness: 0.88, roughness: 0.28 });
  const root = new THREE.Group();
  let meshCount = 0;

  const meshStruct = sdna.structByName.get('Mesh');
  const mvertStruct = sdna.structByName.get('MVert');
  const mpolyStruct = sdna.structByName.get('MPoly');
  const mloopStruct = sdna.structByName.get('MLoop');
  const cdlStruct = sdna.structByName.get('CustomDataLayer');
  const cdStruct = sdna.structByName.get('CustomData');

  const getFieldInt = (stDef, off, name) => {
    const f = stDef?.byName.get(name);
    if (!f) return 0;
    return dv.getInt32(off + f.off, le);
  };
  const getFieldPtr = (stDef, off, name) => {
    const f = stDef?.byName.get(name);
    if (!f) return 0n;
    return readPtr(dv, off + f.off, ptrSize, le);
  };

  // CustomData-Layer nach Namen suchen (für Blender 4.x 'position' und '.corner_vert')
  const findCustomDataBlock = (meshOff, cdFieldName, layerName) => {
    const cdField = meshStruct?.byName.get(cdFieldName);
    if (!cdField || !cdStruct || !cdlStruct) return null;
    const cdOff = meshOff + cdField.off;
    const totlayer = getFieldInt(cdStruct, cdOff, 'totlayer');
    const layersPtr = getFieldPtr(cdStruct, cdOff, 'layers');
    const layersBlk = blockByAddr.get(layersPtr);
    if (!layersBlk || !totlayer) return null;
    const nameField = cdlStruct.byName.get('name');
    const dataField = cdlStruct.byName.get('data');
    if (!nameField || !dataField) return null;
    for (let i = 0; i < totlayer; i++) {
      const lo = layersBlk.dataOff + i * cdlStruct.size;
      if (lo + cdlStruct.size > layersBlk.dataOff + layersBlk.size) break;
      const nm = readAscii(u8, lo + nameField.off, Math.min(64, nameField.size));
      if (nm === layerName) {
        const ptr = readPtr(dv, lo + dataField.off, ptrSize, le);
        return blockByAddr.get(ptr) || null;
      }
    }
    return null;
  };

  for (const blk of blocks) {
    if (blk.code !== 'ME' || !meshStruct) continue;
    const mo = blk.dataOff;
    const totvert = getFieldInt(meshStruct, mo, 'totvert');
    const totpoly = getFieldInt(meshStruct, mo, 'totpoly') || getFieldInt(meshStruct, mo, 'faces_num');
    if (totvert < 3 || totpoly < 1) continue;

    // 1. Vertices lesen (entweder klassisch mvert oder Blender 4.x vdata/'position')
    let positions = null;
    const mvertPtr = getFieldPtr(meshStruct, mo, 'mvert');
    const mvertBlk = mvertPtr ? blockByAddr.get(mvertPtr) : null;
    if (mvertBlk && mvertStruct && mvertStruct.byName.get('co')) {
      const coOff = mvertStruct.byName.get('co').off;
      positions = new Float32Array(totvert * 3);
      for (let i = 0; i < totvert; i++) {
        const o = mvertBlk.dataOff + i * mvertStruct.size + coOff;
        if (o + 12 > mvertBlk.dataOff + mvertBlk.size) break;
        positions[i * 3] = dv.getFloat32(o, le);
        positions[i * 3 + 1] = dv.getFloat32(o + 4, le);
        positions[i * 3 + 2] = dv.getFloat32(o + 8, le);
      }
    } else {
      const posBlk = findCustomDataBlock(mo, 'vdata', 'position');
      if (posBlk && posBlk.size >= totvert * 12) {
        positions = new Float32Array(totvert * 3);
        for (let i = 0; i < totvert * 3; i++) {
          positions[i] = dv.getFloat32(posBlk.dataOff + i * 4, le);
        }
      }
    }
    if (!positions) continue;

    // 2. Loops / Corner-Verts lesen
    let loopVerts = null;
    const mloopPtr = getFieldPtr(meshStruct, mo, 'mloop');
    const mloopBlk = mloopPtr ? blockByAddr.get(mloopPtr) : null;
    if (mloopBlk && mloopStruct && mloopStruct.byName.get('v')) {
      const vOff = mloopStruct.byName.get('v').off;
      const totloop = getFieldInt(meshStruct, mo, 'totloop') || Math.floor(mloopBlk.size / mloopStruct.size);
      loopVerts = new Int32Array(totloop);
      for (let i = 0; i < totloop; i++) {
        loopVerts[i] = dv.getInt32(mloopBlk.dataOff + i * mloopStruct.size + vOff, le);
      }
    } else {
      const cvBlk = findCustomDataBlock(mo, 'ldata', '.corner_vert');
      if (cvBlk) {
        const totloop = getFieldInt(meshStruct, mo, 'totloop') || getFieldInt(meshStruct, mo, 'corners_num') || Math.floor(cvBlk.size / 4);
        loopVerts = new Int32Array(totloop);
        for (let i = 0; i < totloop; i++) {
          loopVerts[i] = dv.getInt32(cvBlk.dataOff + i * 4, le);
        }
      }
    }
    if (!loopVerts || !loopVerts.length) continue;

    // 3. Polygone triangulieren (MPoly oder Blender 4.x face_offset_indices)
    const indices = [];
    const mpolyPtr = getFieldPtr(meshStruct, mo, 'mpoly');
    const mpolyBlk = mpolyPtr ? blockByAddr.get(mpolyPtr) : null;
    if (mpolyBlk && mpolyStruct && mpolyStruct.byName.get('loopstart') && mpolyStruct.byName.get('totloop')) {
      const lsOff = mpolyStruct.byName.get('loopstart').off;
      const tlOff = mpolyStruct.byName.get('totloop').off;
      for (let i = 0; i < totpoly; i++) {
        const o = mpolyBlk.dataOff + i * mpolyStruct.size;
        if (o + mpolyStruct.size > mpolyBlk.dataOff + mpolyBlk.size) break;
        const start = dv.getInt32(o + lsOff, le);
        const cnt = dv.getInt32(o + tlOff, le);
        if (cnt < 3 || start < 0 || start + cnt > loopVerts.length) continue;
        const v0 = loopVerts[start];
        for (let k = 1; k < cnt - 1; k++) {
          indices.push(v0, loopVerts[start + k], loopVerts[start + k + 1]);
        }
      }
    } else {
      const foiPtr = getFieldPtr(meshStruct, mo, 'face_offset_indices') || getFieldPtr(meshStruct, mo, 'poly_offset_indices');
      const foiBlk = foiPtr ? blockByAddr.get(foiPtr) : null;
      if (foiBlk && foiBlk.size >= (totpoly + 1) * 4) {
        for (let i = 0; i < totpoly; i++) {
          const start = dv.getInt32(foiBlk.dataOff + i * 4, le);
          const end = dv.getInt32(foiBlk.dataOff + (i + 1) * 4, le);
          const cnt = end - start;
          if (cnt < 3 || start < 0 || end > loopVerts.length) continue;
          const v0 = loopVerts[start];
          for (let k = 1; k < cnt - 1; k++) {
            indices.push(v0, loopVerts[start + k], loopVerts[start + k + 1]);
          }
        }
      }
    }

    if (indices.length < 3) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.userData.__sharedModel = true;
    const mesh = new THREE.Mesh(geo, stdMat());
    // Blender ist Z-up → auf glTF Y-up drehen
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    meshCount++;
  }

  if (!meshCount) {
    const err = new Error('no_mesh_found');
    err.code = 'no_mesh_found';
    throw err;
  }
  return root;
}
