import * as THREE from 'three';
import { MonopolyPropKind } from '../types/game';

export interface BuiltMonopolyProp3D {
  root: THREE.Group;
  dispose: () => void;
}

function createCashNoteTexture(
  maxAnisotropy: number,
  labelText: string = '$100'
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Crisp classic board-game banknote green paper
  ctx.fillStyle = '#CFE6C7';
  ctx.fillRect(0, 0, width, height);

  // Outer engraved double border
  ctx.strokeStyle = '#1E5B3A';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, height - 28);
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // Corner denomination circles
  const corners: Array<[number, number]> = [
    [68, 66],
    [width - 68, 66],
    [68, height - 66],
    [width - 68, height - 66],
  ];
  ctx.fillStyle = '#1E5B3A';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  corners.forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#F7FBF4';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1E5B3A';
    ctx.stroke();
    ctx.fillStyle = '#17492E';
    ctx.fillText('$', cx, cy + 2);
  });

  // Center rosette medallion
  ctx.beginPath();
  ctx.ellipse(width / 2, height / 2, 112, 74, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F3FAF0';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1E5B3A';
  ctx.stroke();

  ctx.fillStyle = '#15472D';
  ctx.font = '900 62px "JetBrains Mono", monospace';
  ctx.fillText(labelText.slice(0, 6), width / 2, height / 2 + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCardFaceTexture(
  kind: Exclude<MonopolyPropKind, 'cash'>,
  maxAnisotropy: number,
  accentColor?: string,
  labelText?: string
): THREE.CanvasTexture {
  const width = 384;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const palette =
    kind === 'chance_card'
      ? { bg: '#FFF4EA', border: '#D95D24', header: '#D95D24', title: 'CHANCE', icon: '?' }
      : kind === 'chest_card'
        ? { bg: '#EEF5FD', border: '#2B6CB0', header: '#2B6CB0', title: 'COMMUNITY', icon: '★' }
        : kind === 'jail_free'
          ? { bg: '#FFF7E8', border: '#C96A1E', header: '#D9822B', title: 'JAIL FREE', icon: '🗝' }
          : {
              bg: '#FFFDF8',
              border: accentColor ?? '#2F6B4F',
              header: accentColor ?? '#2F6B4F',
              title: 'TITLE DEED',
              icon: '⌂',
            };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Header band
  ctx.fillStyle = palette.header;
  ctx.fillRect(28, 28, width - 56, 108);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.title, width / 2, 82);

  // Center emblem circle
  ctx.beginPath();
  ctx.arc(width / 2, 274, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.fillStyle = palette.border;
  ctx.font = '900 104px "Fraunces", Georgia, serif';
  ctx.fillText(palette.icon, width / 2, 280);

  // Bottom label lines
  if (labelText) {
    ctx.fillStyle = '#18201B';
    ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(labelText.slice(0, 16), width / 2, 422);
  } else {
    ctx.fillStyle = '#C9BFA9';
    ctx.fillRect(68, 405, width - 136, 12);
    ctx.fillRect(96, 434, width - 192, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function buildMonopolyProp3D(
  kind: MonopolyPropKind,
  maxAnisotropy: number,
  accentColor?: string,
  labelText?: string
): BuiltMonopolyProp3D {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  if (kind === 'cash') {
    // Oversized stack of cash bills (1.12 x 0.28 x 0.62 — noticeably bigger than a 0.85 character!)
    const noteTex = createCashNoteTexture(maxAnisotropy, labelText || '$100');
    textures.push(noteTex);

    const sidePaperMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#DDECD7', roughness: 0.72, metalness: 0.02 })
    );
    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.48, metalness: 0.04 })
    );
    const strapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E5B23A', roughness: 0.24, metalness: 0.65 })
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1F6A42', roughness: 0.4, metalness: 0.12 })
    );

    // Lower stacked layer (slightly offset for crisp layered wad silhouette)
    const bottomStack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.1, 0.11, 0.58)),
      sidePaperMat
    );
    bottomStack.position.set(-0.02, 0.055, 0.01);
    bottomStack.rotation.y = -0.04;
    bottomStack.castShadow = true;
    root.add(bottomStack);

    // Upper stacked bill pack with engraved top/bottom faces
    const topStack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.12, 0.13, 0.6)),
      [sidePaperMat, sidePaperMat, faceMat, faceMat, sidePaperMat, sidePaperMat]
    );
    topStack.position.set(0.01, 0.175, -0.01);
    topStack.rotation.y = 0.03;
    topStack.castShadow = true;
    root.add(topStack);

    // Gold currency strap wrapped tightly around the bundle
    const strap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.27, 0.635)),
      strapMat
    );
    strap.position.set(0, 0.135, 0);
    strap.castShadow = true;
    root.add(strap);

    // Raised green currency seal badge on top of strap
    const seal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.024, 18)),
      trimMat
    );
    seal.position.set(0, 0.275, 0);
    root.add(seal);

    // Tilt slightly upright so camera sees the front face clearly from all angles
    root.rotation.x = 0.35;
  } else {
    // Oversized upright card (0.86 wide x 1.16 tall — unmistakably taller & wider than a 0.85 character!)
    const faceTex = createCardFaceTexture(kind, maxAnisotropy, accentColor, labelText);
    textures.push(faceTex);

    const edgeColor =
      kind === 'chance_card'
        ? '#D95D24'
        : kind === 'chest_card'
          ? '#2B6CB0'
          : kind === 'jail_free'
            ? '#D9822B'
            : accentColor ?? '#2F6B4F';

    const edgeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: edgeColor, roughness: 0.42, metalness: 0.1 })
    );
    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.46, metalness: 0.04 })
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E8B844', roughness: 0.24, metalness: 0.78 })
    );

    const cardSlab = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.86, 1.16, 0.065)),
      [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]
    );
    cardSlab.position.y = 0.58;
    cardSlab.castShadow = true;
    cardSlab.receiveShadow = true;
    root.add(cardSlab);

    // Raised top wax/gold crest badge for 3-part silhouette depth
    const crest = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18)),
      goldMat
    );
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, 0.96, 0.038);
    root.add(crest);

    // Subtle corner trim plate
    const baseClip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.05, 0.085)),
      goldMat
    );
    baseClip.position.set(0, 0.03, 0);
    root.add(baseClip);
  }

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { root, dispose };
}
