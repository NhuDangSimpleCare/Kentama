import * as THREE from "three";

/**
 * Creates a smooth 4-tone cel-shading gradient map for authentic Japanese Anime 3D lighting
 * (inspired by Genshin Impact / Nendoroid / Kyoto Animation 3D shading).
 */
export function createAnimeToonGradientMap(): THREE.DataTexture {
  // 4 tonal bands: deep warm shadow -> mid shadow -> base lit -> soft highlight
  const colors = new Uint8Array([
    158, 158, 158, 255,
    208, 208, 208, 255,
    244, 244, 244, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Adds a crisp Japanese anime inverse-hull ink outline around any 3D mesh.
 */
export function addAnimeOutline(
  mesh: THREE.Mesh,
  thickness = 0.022,
  colorHex = "#2a1d24"
): THREE.Mesh {
  const outlineMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(1 + thickness);
  mesh.add(outline);
  return outline;
}

/**
 * Sculpts a true Japanese Anime 3D head geometry (NOT a plain sphere!):
 * - Soft rounded anime cranium
 * - Gentle flattened front face plane so anime eyes & blush sit without spherical distortion
 * - Cute sculpted cheeks tapering smoothly to a refined anime chin
 * - Subtle cute anime nose bridge contour
 */
export function createSculptedAnimeHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 64, 56);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    let x = v.x * 0.94;
    let y = v.y * 1.02;
    let z = v.z * 0.92;

    // Lower half: taper smoothly toward a delicate anime V-oval chin while keeping cute cheeks
    if (y < 0) {
      const t = Math.min(1, -y / 1.02); // 0 at eye line -> 1 at chin tip
      // Soft cheek fullness around t = 0.25..0.5, then taper neatly toward chin
      const cheekCurve = Math.sin(t * Math.PI) * 0.04;
      const jawTaper = 1 - Math.pow(t, 1.85) * 0.36 + cheekCurve;
      x *= jawTaper;
      z *= 1 - Math.pow(t, 1.9) * 0.26;
      // Slightly elongate the chin tip gently
      y -= Math.pow(t, 2.4) * 0.08;
    } else {
      // Upper cranium slightly fuller for classic anime head proportions
      const topT = Math.min(1, y / 1.02);
      const crownFull = 1 + Math.sin(topT * Math.PI) * 0.035;
      x *= crownFull;
      z *= crownFull;
    }

    // Gently flatten the front face center (+Z) so eyes & features read cleanly like a 3D anime figure
    if (z > 0.35 && y > -0.65 && y < 0.45) {
      const faceMask =
        Math.max(0, 1 - Math.abs(x) / 0.85) *
        Math.max(0, 1 - Math.abs(y + 0.08) / 0.65);
      z -= faceMask * 0.065;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a matching curved front face overlay shell offset slightly (+0.014) in front of the
 * sculpted anime head so high-res anime eyes/brows/nose/mouth conform 100% cleanly without clipping.
 */
export function createSculptedFaceShellGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(
    1.0,
    48,
    44,
    Math.PI * 0.5 - Math.PI * 0.3,
    Math.PI * 0.6,
    Math.PI * 0.27,
    Math.PI * 0.54
  );
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    let x = v.x * 0.94;
    let y = v.y * 1.02;
    let z = v.z * 0.92;

    if (y < 0) {
      const t = Math.min(1, -y / 1.02);
      const cheekCurve = Math.sin(t * Math.PI) * 0.04;
      const jawTaper = 1 - Math.pow(t, 1.85) * 0.36 + cheekCurve;
      x *= jawTaper;
      z *= 1 - Math.pow(t, 1.9) * 0.26;
      y -= Math.pow(t, 2.4) * 0.08;
    } else {
      const topT = Math.min(1, y / 1.02);
      const crownFull = 1 + Math.sin(topT * Math.PI) * 0.035;
      x *= crownFull;
      z *= crownFull;
    }

    if (z > 0.35 && y > -0.65 && y < 0.45) {
      const faceMask =
        Math.max(0, 1 - Math.abs(x) / 0.85) *
        Math.max(0, 1 - Math.abs(y + 0.08) / 0.65);
      z -= faceMask * 0.065;
    }

    // Offset slightly outward along surface direction so it never Z-fights the head
    const out = new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.016);
    pos.setXYZ(i, x + out.x, y + out.y, z + out.z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a tapered 3D anime hair strand/ribbon along a 3D CatmullRomCurve3.
 * Wide and full near the root/midsection, tapering to a sharp delicate anime hair tip at the end!
 */
export function createTaperedHairStrandGeometry(
  curve: THREE.CatmullRomCurve3,
  width = 0.24,
  thickness = 0.09,
  segments = 22
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const points = curve.getPoints(segments);

  // Diamond/almond cross-section (6 vertices around) for crisp anime hair ridge highlight
  const ringCount = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upRef = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const u = i / segments; // 0 = root, 1 = sharp tip
    const p = points[i];
    const tangent = frames.tangents[i];

    // Outward normal points away from head center (0, 0.1, 0) for natural hair ribbon orientation
    const outward = p.clone().sub(new THREE.Vector3(0, 0.1, 0));
    if (outward.lengthSq() < 0.001) outward.set(0, 0, 1);
    outward.normalize();

    const side = new THREE.Vector3().crossVectors(tangent, outward);
    if (side.lengthSq() < 0.001) side.crossVectors(tangent, upRef);
    side.normalize();

    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();

    // Smooth anime strand profile: gently widens after root, then tapers cleanly to a sharp point at tip
    const widthProfile =
      u < 0.15
        ? 0.55 + (u / 0.15) * 0.45
        : Math.pow(Math.max(0.015, 1 - (u - 0.15) / 0.85), 0.82);
    const thickProfile =
      u < 0.2
        ? 0.6 + (u / 0.2) * 0.4
        : Math.pow(Math.max(0.015, 1 - (u - 0.2) / 0.8), 1.05);

    const w = width * widthProfile;
    const th = thickness * thickProfile;

    for (let j = 0; j < ringCount; j++) {
      const a = (j / ringCount) * Math.PI * 2;
      const sx = Math.cos(a) * w;
      const sy = Math.sin(a) * th;

      const vx = p.x + side.x * sx + normal.x * sy;
      const vy = p.y + side.y * sx + normal.y * sy;
      const vz = p.z + side.z * sx + normal.z * sy;

      positions.push(vx, vy, vz);
      uvs.push(j / ringCount, u);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < ringCount; j++) {
      const nextJ = (j + 1) % ringCount;
      const a = i * ringCount + j;
      const b = (i + 1) * ringCount + j;
      const c = (i + 1) * ringCount + nextJ;
      const d = i * ringCount + nextJ;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted 3D Japanese Anime Hair (16 distinct styles) using layered tapered hair ribbons,
 * cel-shaded ToonMaterial, angel-ring highlight, and anime ink outlines.
 */
export function buildAnime3DHair(
  styleId: string,
  hairColorHex: string,
  gradientMap: THREE.DataTexture,
  hairTex: THREE.Texture | null
): THREE.Group {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(hairColorHex || "#3a232b");
  const outlineColor = baseColor.clone().multiplyScalar(0.32).getStyle();

  const hairMat = new THREE.MeshToonMaterial({
    color: baseColor,
    gradientMap,
    bumpMap: hairTex || undefined,
    bumpScale: 0.015,
  });

  // 1. Fitted anime hair skull cap (covers crown & back of head smoothly without touching face)
  const capGeo = new THREE.SphereGeometry(1.03, 44, 36, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const cap = new THREE.Mesh(capGeo, hairMat);
  cap.scale.set(0.98, 1.06, 0.96);
  cap.rotation.x = -0.3;
  cap.position.set(0, 0.08, -0.02);
  cap.castShadow = true;
  addAnimeOutline(cap, 0.02, outlineColor);
  group.add(cap);

  // Helper: add a tapered anime strand with crisp outline
  const addStrand = (
    pts: [number, number, number][],
    width: number,
    thickness = 0.085,
    outline = true
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const geo = createTaperedHairStrandGeometry(curve, width, thickness, 20);
    const mesh = new THREE.Mesh(geo, hairMat);
    mesh.castShadow = true;
    if (outline) addAnimeOutline(mesh, 0.032, outlineColor);
    group.add(mesh);
  };

  // Helper: Layered anime forehead bangs (tapered strands resting neatly above eyebrows)
  const addAnimeBangs = (variant: "straight" | "parted" | "spiky" | "soft") => {
    if (variant === "parted") {
      [-1, 1].forEach((s) => {
        addStrand(
          [
            [s * 0.06, 1.06, 0.25],
            [s * 0.34, 0.92, 0.76],
            [s * 0.68, 0.62, 0.76],
            [s * 0.88, 0.22, 0.44],
          ],
          0.26,
          0.09
        );
        addStrand(
          [
            [s * 0.12, 1.04, 0.32],
            [s * 0.24, 0.84, 0.86],
            [s * 0.38, 0.54, 0.88],
          ],
          0.14,
          0.06
        );
      });
      return;
    }

    const count = variant === "spiky" ? 7 : 7;
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1)) * 2 - 1; // -1 .. 1
      const angle = t * 0.76;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const isCenter = Math.abs(t) < 0.35;
      const tipY =
        variant === "spiky"
          ? 0.44 + (i % 2) * 0.12
          : variant === "soft"
            ? 0.48 + Math.abs(t) * 0.06
            : 0.47 - (isCenter ? 0.02 : 0.04);

      addStrand(
        [
          [sinA * 0.22, 1.08, 0.14],
          [sinA * 0.66, 0.86, cosA * 0.84],
          [sinA * 0.82, tipY + 0.14, cosA * 0.94],
          [sinA * 0.84, tipY, cosA * 0.92],
        ],
        variant === "spiky" ? 0.17 : 0.19,
        0.075,
        i % 2 === 0
      );
    }
  };

  // Helper: Back hair curtain made of layered tapered strands curving naturally around the back & neck
  const addBackCurtain = (length: number, flare = 0.08, count = 11) => {
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1)) * 2 - 1; // -1 .. 1 across back arc
      const angle = Math.PI + t * (Math.PI * 0.52); // behind head from left ear to right ear
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const rMid = 1.05;
      const rEnd = 0.96 + flare;

      addStrand(
        [
          [sinA * 0.3, 1.02, cosA * 0.3 - 0.05],
          [sinA * rMid, 0.35, cosA * rMid - 0.04],
          [sinA * (rMid + 0.04), -length * 0.42, cosA * (rMid + 0.02)],
          [sinA * rEnd, -length, cosA * rEnd],
        ],
        0.31,
        0.11,
        i % 2 === 0
      );
    }
  };

  // Helper: Tapered cheek-framing anime side locks (hime / bob locks)
  const addSideLocks = (tipY: number, width = 0.2) => {
    [-1, 1].forEach((s) => {
      addStrand(
        [
          [s * 0.52, 0.95, 0.32],
          [s * 0.96, 0.34, 0.32],
          [s * 1.0, (0.34 + tipY) * 0.5, 0.24],
          [s * 0.84, tipY, 0.36],
        ],
        width,
        0.085
      );
    });
  };

  switch (styleId) {
    case "sakura_bob": {
      addAnimeBangs("straight");
      addBackCurtain(0.86, -0.06, 11);
      addSideLocks(-0.84, 0.22);
      // 3D Sakura hair clip
      const clip = new THREE.Group();
      const petalMat = new THREE.MeshToonMaterial({ color: "#ffd6e7", gradientMap });
      const coreMat = new THREE.MeshToonMaterial({ color: "#e11d48", gradientMap });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), petalMat);
        p.scale.set(1.08, 0.82, 0.42);
        p.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0);
        addAnimeOutline(p, 0.08, "#9d174d");
        clip.add(p);
      }
      clip.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), coreMat));
      clip.position.set(0.72, 0.64, 0.66);
      clip.rotation.y = 0.52;
      clip.rotation.x = -0.2;
      group.add(clip);
      break;
    }

    case "kenji_short": {
      addAnimeBangs("spiky");
      addBackCurtain(0.55, 0.04, 9);
      addSideLocks(-0.35, 0.15);
      // Playful anime ahoge strand on top
      addStrand(
        [
          [0.0, 1.06, 0.02],
          [0.06, 1.32, 0.08],
          [0.24, 1.44, 0.12],
        ],
        0.1,
        0.055
      );
      break;
    }

    case "yuki_long": {
      addAnimeBangs("parted");
      addBackCurtain(1.65, 0.12, 13);
      addSideLocks(-1.42, 0.21);
      break;
    }

    case "haruto_curly": {
      addAnimeBangs("soft");
      addBackCurtain(0.68, 0.08, 10);
      addSideLocks(-0.46, 0.18);
      const puffs: [number, number, number, number][] = [
        [-0.64, 0.86, 0.36, 0.28],
        [-0.24, 1.06, 0.34, 0.31],
        [0.2, 1.06, 0.32, 0.31],
        [0.62, 0.88, 0.34, 0.28],
        [0.0, 1.14, -0.08, 0.34],
      ];
      puffs.forEach(([x, y, z, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 18), hairMat);
        m.position.set(x, y, z);
        addAnimeOutline(m, 0.03, outlineColor);
        group.add(m);
      });
      break;
    }

    case "aoi_halfup": {
      addAnimeBangs("straight");
      addBackCurtain(1.38, 0.1, 11);
      addSideLocks(-1.05, 0.2);
      // Sky-blue anime ribbon bow on top
      const bowMat = new THREE.MeshToonMaterial({ color: "#3b82f6", gradientMap });
      const bowCoreMat = new THREE.MeshToonMaterial({ color: "#1d4ed8", gradientMap });
      const bow = new THREE.Group();
      [-1, 1].forEach((s) => {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), bowMat);
        w.scale.set(1.35, 0.72, 0.4);
        w.position.set(s * 0.24, 0.04, 0);
        w.rotation.z = s * 0.2;
        addAnimeOutline(w, 0.05, "#1e3a8a");
        bow.add(w);
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), bowCoreMat);
      addAnimeOutline(core, 0.06, "#1e3a8a");
      bow.add(core);
      bow.position.set(0, 1.14, 0.04);
      bow.rotation.x = 0.2;
      group.add(bow);
      break;
    }

    case "ren_mullet": {
      addAnimeBangs("spiky");
      addBackCurtain(1.12, 0.22, 11);
      addSideLocks(-0.62, 0.17);
      break;
    }

    case "hina_buns": {
      addAnimeBangs("straight");
      addBackCurtain(0.65, -0.02, 9);
      addSideLocks(-0.72, 0.18);
      const goldMat = new THREE.MeshToonMaterial({ color: "#facc15", gradientMap });
      [-1, 1].forEach((s) => {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 22), hairMat);
        bun.position.set(s * 0.86, 0.92, -0.06);
        addAnimeOutline(bun, 0.035, outlineColor);
        group.add(bun);
        const bead = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 10, 24), goldMat);
        bead.position.set(s * 0.74, 0.78, 0.06);
        bead.rotation.y = s * 0.7;
        bead.rotation.x = 0.5;
        group.add(bead);
      });
      break;
    }

    case "sota_bangs": {
      addAnimeBangs("parted");
      addBackCurtain(0.62, 0.02, 9);
      addSideLocks(-0.48, 0.16);
      break;
    }

    case "mei_headband": {
      addAnimeBangs("straight");
      addBackCurtain(0.84, -0.06, 11);
      addSideLocks(-0.82, 0.2);
      const bandMat = new THREE.MeshToonMaterial({ color: "#f9a8d4", gradientMap });
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(1.01, 0.055, 12, 48, Math.PI * 1.08),
        bandMat
      );
      band.position.set(0, 0.24, 0.14);
      band.rotation.x = -0.34;
      band.rotation.z = -0.04;
      addAnimeOutline(band, 0.04, "#9d174d");
      group.add(band);
      break;
    }

    case "kaito_spiky": {
      addAnimeBangs("spiky");
      addBackCurtain(0.58, 0.12, 9);
      addSideLocks(-0.34, 0.15);
      // Dynamic anime spikes sweeping up
      [
        [-0.36, 1.0, 0.2, -0.55, 1.4, 0.34],
        [0.0, 1.05, 0.16, 0.02, 1.5, 0.28],
        [0.36, 1.0, 0.2, 0.56, 1.38, 0.34],
      ].forEach(([x1, y1, z1, x2, y2, z2]) => {
        addStrand(
          [
            [x1, y1, z1],
            [(x1 + x2) * 0.5, (y1 + y2) * 0.52, (z1 + z2) * 0.5],
            [x2, y2, z2],
          ],
          0.16,
          0.08
        );
      });
      break;
    }

    case "twintails_idol": {
      addAnimeBangs("straight");
      addBackCurtain(0.68, 0, 9);
      addSideLocks(-0.78, 0.18);
      const tieMat = new THREE.MeshToonMaterial({ color: "#fb7185", gradientMap });
      [-1, 1].forEach((s) => {
        const tie = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), tieMat);
        tie.position.set(s * 0.98, 0.52, -0.06);
        addAnimeOutline(tie, 0.06, "#9f1239");
        group.add(tie);
        addStrand(
          [
            [s * 1.0, 0.5, -0.06],
            [s * 1.32, 0.08, -0.14],
            [s * 1.38, -0.68, -0.16],
            [s * 1.24, -1.48, -0.04],
          ],
          0.26,
          0.12
        );
      });
      break;
    }

    case "hime_cut": {
      addAnimeBangs("straight");
      addBackCurtain(1.68, 0.08, 13);
      addSideLocks(-0.88, 0.24);
      const goldMat = new THREE.MeshToonMaterial({ color: "#fbbf24", gradientMap });
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), goldMat);
      pin.position.set(0.76, 0.66, 0.58);
      group.add(pin);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.036, 0.36, 8), goldMat);
      tassel.position.set(0.78, 0.44, 0.58);
      group.add(tassel);
      break;
    }

    case "samurai_ponytail": {
      addAnimeBangs("parted");
      addBackCurtain(0.54, -0.04, 9);
      addSideLocks(-0.42, 0.16);
      const tieMat = new THREE.MeshToonMaterial({ color: "#d63b2f", gradientMap });
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 16), tieMat);
      tie.position.set(0, 1.08, -0.18);
      tie.rotation.x = -0.3;
      group.add(tie);
      addStrand(
        [
          [0, 1.1, -0.2],
          [0, 1.38, -0.46],
          [0, 1.2, -0.92],
          [0, 0.65, -1.12],
        ],
        0.24,
        0.12
      );
      break;
    }

    case "kitsune_ears": {
      addAnimeBangs("straight");
      addBackCurtain(1.2, 0.08, 11);
      addSideLocks(-0.96, 0.19);
      const innerMat = new THREE.MeshToonMaterial({ color: "#ffd6e7", gradientMap });
      [-1, 1].forEach((s) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.68, 12), hairMat);
        ear.position.set(s * 0.56, 1.18, 0.08);
        ear.rotation.z = -s * 0.28;
        ear.rotation.y = s * 0.32;
        addAnimeOutline(ear, 0.04, outlineColor);
        group.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 12), innerMat);
        inner.position.set(s * 0.55, 1.14, 0.17);
        inner.rotation.z = -s * 0.28;
        inner.rotation.y = s * 0.32;
        group.add(inner);
      });
      break;
    }

    case "miko_braids": {
      addAnimeBangs("straight");
      addBackCurtain(0.95, 0.02, 10);
      const tieMat = new THREE.MeshToonMaterial({ color: "#d63b2f", gradientMap });
      [-1, 1].forEach((s) => {
        [0, 1, 2, 3].forEach((idx) => {
          const bead = new THREE.Mesh(
            new THREE.SphereGeometry(0.15 - idx * 0.012, 14, 14),
            hairMat
          );
          bead.position.set(s * 0.94, -0.14 - idx * 0.24, 0.16);
          addAnimeOutline(bead, 0.045, outlineColor);
          group.add(bead);
        });
        const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), tieMat);
        tie.position.set(s * 0.94, -1.04, 0.16);
        group.add(tie);
      });
      break;
    }

    case "beret_bob": {
      addAnimeBangs("straight");
      addBackCurtain(0.84, -0.05, 11);
      addSideLocks(-0.82, 0.2);
      const beretMat = new THREE.MeshToonMaterial({ color: "#c83228", gradientMap });
      const beret = new THREE.Mesh(new THREE.SphereGeometry(1.06, 32, 22), beretMat);
      beret.scale.set(1.08, 0.34, 1.04);
      beret.position.set(0.08, 1.0, 0.0);
      beret.rotation.z = -0.14;
      addAnimeOutline(beret, 0.03, "#5c110d");
      group.add(beret);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 10), beretMat);
      stem.position.set(0.14, 1.34, 0);
      stem.rotation.z = -0.25;
      group.add(stem);
      break;
    }

    default: {
      addAnimeBangs("straight");
      addBackCurtain(0.86, -0.05, 11);
      addSideLocks(-0.82, 0.2);
    }
  }

  return group;
}

/**
 * Builds an anatomical 3D Japanese Anime Bust & Outfit (sloped shoulders, sculpted sleeves,
 * true V-neckline kimono/uniform collar, silk pattern, Obi sash & anime ink outlines).
 */
export function buildAnime3DOutfit(
  outfitId: string,
  outfitColorHex: string,
  gradientMap: THREE.DataTexture,
  silkTex: THREE.Texture | null
): THREE.Group {
  const group = new THREE.Group();
  const isWhiteBase = outfitId === "sailor_fuku" || outfitId === "miko_shrine";
  const baseColor = new THREE.Color(
    isWhiteBase ? "#f8f4ec" : outfitColorHex || "#f472b6"
  );
  const outlineColor = baseColor.clone().multiplyScalar(0.32).getStyle();

  const fabricMat = new THREE.MeshToonMaterial({
    color: baseColor,
    map: silkTex || undefined,
    gradientMap,
  });

  const accentColor = new THREE.Color(
    outfitId === "matsuri_kimono"
      ? "#f0c24b"
      : isWhiteBase
        ? outfitColorHex || "#d63b2f"
        : "#ffffff"
  );
  const accentMat = new THREE.MeshToonMaterial({
    color: accentColor,
    gradientMap,
  });

  // 1. Sculpted slim anime upper torso (NOT a wide cylinder!)
  const torsoProfile = [
    new THREE.Vector2(0.0, -2.06),
    new THREE.Vector2(0.68, -2.06),
    new THREE.Vector2(0.64, -1.78),
    new THREE.Vector2(0.56, -1.52),
    new THREE.Vector2(0.64, -1.22),
    new THREE.Vector2(0.52, -1.06),
    new THREE.Vector2(0.3, -1.02),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 40);
  torsoGeo.scale(1.12, 1.0, 0.78); // natural chest depth vs shoulder width
  const torso = new THREE.Mesh(torsoGeo, fabricMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  addAnimeOutline(torso, 0.024, outlineColor);
  group.add(torso);

  // 2. Sculpted sloped anime shoulders & draped sleeves on left and right
  [-1, 1].forEach((side) => {
    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, -1.14, 0.0),
      new THREE.Vector3(side * 0.84, -1.32, 0.02),
      new THREE.Vector3(side * 0.94, -1.7, 0.04),
      new THREE.Vector3(side * 0.96, -2.02, 0.04),
    ]);
    const sleeveGeo = new THREE.TubeGeometry(sleeveCurve, 18, 0.24, 16, false);
    const sleeve = new THREE.Mesh(sleeveGeo, fabricMat);
    sleeve.castShadow = true;
    addAnimeOutline(sleeve, 0.032, outlineColor);
    group.add(sleeve);
  });

  // 3. Waist Obi sash & Kintsugi gold obijime for traditional outfits
  const isTraditional =
    outfitId.includes("kimono") ||
    outfitId.includes("yukata") ||
    outfitId === "miko_shrine" ||
    outfitId === "haori";

  const goldMat = new THREE.MeshToonMaterial({ color: "#e8ba5a", gradientMap });

  if (isTraditional) {
    const obiColor = isWhiteBase
      ? new THREE.Color(outfitColorHex || "#d63b2f")
      : baseColor.clone().offsetHSL(0.03, 0.08, -0.22);
    const obiMat = new THREE.MeshToonMaterial({ color: obiColor, gradientMap });
    const obiGeo = new THREE.CylinderGeometry(0.62, 0.65, 0.28, 36);
    obiGeo.scale(1.14, 1, 0.82);
    const obi = new THREE.Mesh(obiGeo, obiMat);
    obi.position.set(0, -1.76, 0);
    addAnimeOutline(obi, 0.025, outlineColor);
    group.add(obi);

    const cordGeo = new THREE.TorusGeometry(0.65, 0.022, 10, 44);
    cordGeo.scale(1.14, 0.82, 1);
    const cord = new THREE.Mesh(cordGeo, goldMat);
    cord.rotation.x = Math.PI / 2;
    cord.position.set(0, -1.76, 0);
    group.add(cord);

    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 14), goldMat);
    clasp.scale.set(1.25, 0.85, 0.55);
    clasp.position.set(0, -1.76, 0.55);
    addAnimeOutline(clasp, 0.06, "#78350f");
    group.add(clasp);
  }

  // 4. Collar details cleanly fitted to the anime neckline
  if (outfitId === "gakuran") {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.24, 28),
      new THREE.MeshToonMaterial({ color: "#141824", gradientMap })
    );
    collar.position.set(0, -1.03, 0);
    addAnimeOutline(collar, 0.035, "#090b10");
    group.add(collar);
    [0, 1].forEach((i) => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), goldMat);
      btn.position.set(0, -1.24 - i * 0.22, 0.51 + i * 0.02);
      addAnimeOutline(btn, 0.08, "#78350f");
      group.add(btn);
    });
  } else if (outfitId === "turtleneck") {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.37, 0.28, 28),
      fabricMat
    );
    collar.position.set(0, -1.02, 0);
    addAnimeOutline(collar, 0.035, outlineColor);
    group.add(collar);
  } else {
    // Crisp curved V-collar overlapping cleanly around the neck & upper chest
    [-1, 1].forEach((side) => {
      const collarCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.31, -0.98, -0.06),
        new THREE.Vector3(side * 0.29, -1.06, 0.26),
        new THREE.Vector3(side * 0.14, -1.24, 0.48),
        new THREE.Vector3(0, -1.42, 0.52),
      ]);
      const collarMesh = new THREE.Mesh(
        new THREE.TubeGeometry(collarCurve, 16, 0.055, 10, false),
        accentMat
      );
      addAnimeOutline(collarMesh, 0.05, "#334155");
      group.add(collarMesh);
    });

    if (outfitId === "sailor_fuku") {
      const ribbon = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.26, 8),
        new THREE.MeshToonMaterial({ color: "#d63b2f", gradientMap })
      );
      ribbon.position.set(0, -1.48, 0.56);
      ribbon.rotation.x = Math.PI - 0.1;
      addAnimeOutline(ribbon, 0.06, "#7f1d1d");
      group.add(ribbon);
    }
  }

  return group;
}
