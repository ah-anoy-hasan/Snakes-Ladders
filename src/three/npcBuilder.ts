import * as THREE from 'three';
import { MonopolyNpcRole } from '../types/game';
import { buildMonopolyProp3D } from './monopolyPropBuilder';

export interface BuiltNpc3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  popGroup: THREE.Group;
  carryGroup: THREE.Group;
  setCarryProp: (kind: 'none' | 'cash' | 'deed') => void;
  homePos: THREE.Vector3;
  dispose: () => void;
}

function createNpcLabelTexture(label: string, accentColor: string): THREE.CanvasTexture {
  const width = 280;
  const height = 74;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.96)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(6, 6, width - 12, height - 12, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#141816';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getMonopolyNpcHomePos(role: MonopolyNpcRole): THREE.Vector3 {
  if (role === 'police') return new THREE.Vector3(-3.35, 0.025, 3.35);
  if (role === 'tax') return new THREE.Vector3(3.35, 0.025, 3.35);
  return new THREE.Vector3(3.45, 0.025, 1.55);
}

export function buildMonopolyNpc3D(
  role: MonopolyNpcRole,
  maxAnisotropy: number = 4
): BuiltNpc3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  const roleConfig: Record<
    MonopolyNpcRole,
    {
      label: string;
      accent: string;
      coat: string;
      hat: string;
      trim: string;
      skin: string;
      hair: string;
    }
  > = {
    police: {
      label: 'OFFICER',
      accent: '#1D3C6E',
      coat: '#1D3C6E',
      hat: '#183059',
      trim: '#E8B93B',
      skin: '#F5CCA8',
      hair: '#3E2819',
    },
    tax: {
      label: 'TAX',
      accent: '#8B2635',
      coat: '#3B464D',
      hat: '#2C3338',
      trim: '#B83344',
      skin: '#ECC09E',
      hair: '#4B3A32',
    },
    banker: {
      label: 'BANKER',
      accent: '#1F5B3F',
      coat: '#1F5B3F',
      hat: '#232825',
      trim: '#E5B23A',
      skin: '#F7D2B8',
      hair: '#C7CCD1',
    },
  };

  const cfg = roleConfig[role];

  // Pedestal base
  const baseGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.08, 20));
  const baseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.34, metalness: 0.22 })
  );
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.04;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  bodyGroup.add(baseMesh);

  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.62 }));
  const coatMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.coat, roughness: 0.56 }));
  const hatMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.hat, roughness: 0.48 }));
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cfg.trim, roughness: 0.32, metalness: 0.45 })
  );
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.65 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1F2421', roughness: 0.5 }));
  const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1A1D1F', roughness: 0.16 }));
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 }));

  // Torso
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.145, 0.19, 0.28, 16)),
    coatMat
  );
  torso.position.y = 0.22;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Shirt front
  const shirt = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.105, 12, 10)), whiteMat);
  shirt.position.set(0, 0.27, 0.105);
  shirt.scale.set(0.82, 0.9, 0.42);
  bodyGroup.add(shirt);

  // Arms (kept as refs for walking swing!)
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.044, 0.1, 6, 8));
  const leftArm = new THREE.Mesh(armGeo, coatMat);
  leftArm.position.set(-0.195, 0.245, 0.02);
  leftArm.rotation.z = -0.35;
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, coatMat);
  rightArm.position.set(0.195, 0.245, 0.02);
  rightArm.rotation.z = 0.35;
  rightArm.castShadow = true;
  bodyGroup.add(leftArm, rightArm);

  // Shoes
  const shoeGeo = trackGeo(new THREE.SphereGeometry(0.058, 10, 10));
  [-1, 1].forEach((side) => {
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(side * 0.09, 0.105, 0.1);
    shoe.scale.set(0.9, 0.65, 1.3);
    shoe.castShadow = true;
    bodyGroup.add(shoe);
  });

  // Head
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 20, 18)), skinMat);
  head.position.set(0, 0.53, 0.01);
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.205, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat
  );
  hair.position.set(0, 0.55, -0.02);
  hair.rotation.x = -0.35;
  bodyGroup.add(hair);

  // Eyes + Glints + Mustache
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.03, 10, 10));
  const glintGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
  [-1, 1].forEach((side) => {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(side * 0.072, 0.535, 0.185);
    const g = new THREE.Mesh(glintGeo, whiteMat);
    g.position.set(side * 0.072 - 0.008, 0.544, 0.208);
    bodyGroup.add(e, g);
  });

  if (role === 'police') {
    // Gold Shield Badge + Police Cap + Visor
    const badge = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.038, 0)), trimMat);
    badge.position.set(-0.075, 0.28, 0.155);
    badge.scale.set(1, 1.15, 0.4);
    bodyGroup.add(badge);

    const capTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 0.1, 18)), hatMat);
    capTop.position.set(0, 0.74, 0.01);
    capTop.castShadow = true;
    const visor = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.024, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9)),
      shoeMat
    );
    visor.position.set(0, 0.69, 0.075);
    const shield = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), trimMat);
    shield.position.set(0, 0.745, 0.18);
    bodyGroup.add(capTop, visor, shield);
  } else if (role === 'tax') {
    // Crimson Bowtie + Bowler Hat + Ledger Clipboard
    const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.04, 0.035)), trimMat);
    tie.position.set(0, 0.34, 0.145);
    bodyGroup.add(tie);

    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.025, 20)), hatMat);
    brim.position.set(0, 0.71, 0.01);
    const crown = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 16, 12)), hatMat);
    crown.position.set(0, 0.76, 0.01);
    crown.scale.set(1, 0.85, 1);
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.152, 0.152, 0.032, 18)), trimMat);
    band.position.set(0, 0.73, 0.01);
    bodyGroup.add(brim, crown, band);

    const clipboard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.13, 0.16, 0.025)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#C68B53', roughness: 0.5 }))
    );
    clipboard.position.set(0.22, 0.21, 0.08);
    clipboard.rotation.y = -0.35;
    bodyGroup.add(clipboard);
  } else {
    // Banker: Gold Spectacles + Topper + Brass Briefcase
    const specGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.008, 8, 16));
    [-1, 1].forEach((side) => {
      const s = new THREE.Mesh(specGeo, trimMat);
      s.position.set(side * 0.072, 0.535, 0.2);
      bodyGroup.add(s);
    });
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.026, 20)), hatMat);
    brim.position.set(0, 0.71, 0.01);
    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.14, 0.17, 18)), hatMat);
    crown.position.set(0, 0.8, 0.01);
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.144, 0.142, 0.035, 18)), trimMat);
    band.position.set(0, 0.735, 0.01);
    bodyGroup.add(brim, crown, band);

    const briefcase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.12, 0.06)),
      trimMat
    );
    briefcase.position.set(0.23, 0.16, 0.06);
    briefcase.castShadow = true;
    bodyGroup.add(briefcase);
  }

  // Action Pop Group (floating coins/badge during interaction)
  const popGroup = new THREE.Group();
  popGroup.position.set(0, 1.0, 0);
  popGroup.visible = false;
  const coinGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 16));
  coinGeo.rotateX(Math.PI / 2);
  const coinMesh = new THREE.Mesh(coinGeo, trimMat);
  popGroup.add(coinMesh);
  root.add(popGroup);

  // Oversized Carry Group (cash bundle or deed card held overhead/in front, bigger than NPC)
  const carryGroup = new THREE.Group();
  carryGroup.position.set(0, 0.88, 0.22);
  carryGroup.scale.setScalar(1.22);
  carryGroup.visible = false;

  const cashProp = buildMonopolyProp3D('cash', maxAnisotropy, undefined, '$100');
  cashProp.root.visible = false;
  const deedProp = buildMonopolyProp3D('deed_card', maxAnisotropy, '#2F6B4F', 'DEED');
  deedProp.root.scale.setScalar(0.88);
  deedProp.root.visible = false;
  carryGroup.add(cashProp.root, deedProp.root);
  bodyGroup.add(carryGroup);

  const setCarryProp = (kind: 'none' | 'cash' | 'deed') => {
    if (kind === 'none') {
      carryGroup.visible = false;
      cashProp.root.visible = false;
      deedProp.root.visible = false;
      return;
    }
    carryGroup.visible = true;
    cashProp.root.visible = kind === 'cash';
    deedProp.root.visible = kind === 'deed';
  };

  // Crisp NPC Role Nameplate
  const labelTex = createNpcLabelTexture(cfg.label, cfg.accent);
  textures.push(labelTex);
  const spriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  );
  const labelSprite = new THREE.Sprite(spriteMat);
  labelSprite.position.set(0, 1.05, 0);
  labelSprite.scale.set(0.88, 0.24, 1);
  labelSprite.renderOrder = 10;
  root.add(labelSprite);

  const homePos = getMonopolyNpcHomePos(role);
  root.position.copy(homePos);
  root.scale.setScalar(0.84);

  const dispose = () => {
    cashProp.dispose();
    deedProp.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    popGroup,
    carryGroup,
    setCarryProp,
    homePos,
    dispose,
  };
}
