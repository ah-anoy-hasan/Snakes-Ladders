import * as THREE from 'three';
import { getCharacterById } from '../data/characters';
import { CharacterId } from '../types/game';

export interface BuiltCharacter3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  crownGroup: THREE.Group;
  nameSprite: THREE.Sprite;
  setActive: (active: boolean) => void;
  setWinner: (won: boolean) => void;
  setJailed: (jailed: boolean) => void;
  dispose: () => void;
}

function createNameTagTexture(name: string, accentColor: string): THREE.CanvasTexture {
  const width = 384;
  const height = 96;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Crisp high-contrast nameplate card
  const pad = 8;
  const r = 22;
  ctx.fillStyle = 'rgba(255, 253, 248, 0.98)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, r);
  ctx.fill();
  ctx.stroke();

  // Player Name text
  ctx.fillStyle = '#111512';
  ctx.font = '800 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface BuildCharacterOptions {
  showNameTag?: boolean;
  pedestalColorOverride?: string;
}

export function buildCharacter3D(
  characterId: CharacterId,
  playerName: string,
  options: BuildCharacterOptions = {}
): BuiltCharacter3D {
  const { showNameTag = true, pedestalColorOverride } = options;
  const charDef = getCharacterById(characterId);
  const pedestalColor = pedestalColorOverride ?? charDef.accentColor;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const outfitMeshes: Array<{ mesh: THREE.Mesh; origMat: THREE.Material }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const markOutfit = (m: THREE.Mesh) => {
    outfitMeshes.push({ mesh: m, origMat: m.material as THREE.Material });
  };

  // Shared detail materials
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1F2224', roughness: 0.14, metalness: 0.08 })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.18 })
  );
  const cheekMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#F294A4', roughness: 0.65 })
  );

  // 1. Chamfered Ceramic/Wood Pedestal Base (LatheGeometry, y=0 at bottom-center)
  const lathePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.29, 0.04),
    new THREE.Vector2(0.26, 0.09),
    new THREE.Vector2(0.23, 0.11),
    new THREE.Vector2(0, 0.11),
  ];
  const baseGeo = trackGeo(new THREE.LatheGeometry(lathePts, 24));
  const baseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pedestalColor,
      roughness: 0.28,
      metalness: 0.18,
    })
  );
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  bodyGroup.add(baseMesh);

  // Cream trim collar
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.235, 0.022, 10, 24));
  collarGeo.rotateX(Math.PI / 2);
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#FFF8EB', roughness: 0.35, metalness: 0.1 })
  );
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = 0.11;
  bodyGroup.add(collar);

  // Active Turn Ring on the tile around pedestal
  const ringGeo = trackGeo(new THREE.RingGeometry(0.3, 0.42, 32));
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pedestalColor,
      emissive: pedestalColor,
      emissiveIntensity: 0.9,
      roughness: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.015;
  ringMesh.visible = false;
  root.add(ringMesh);

  // Invisible generous touch/click raycast proxy around figurine + pedestal
  const hitProxyGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.06, 12));
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.position.y = 0.52;
  hitProxy.userData.isActorHitProxy = true;
  root.add(hitProxy);

  // 2. Sculpted 3D Cute Character Figurine (seated on pedestal y=0.11)
  const addEyePair = (y: number, z: number, spacing: number, radius = 0.036) => {
    const eGeo = trackGeo(new THREE.SphereGeometry(radius, 12, 12));
    const glintGeo = trackGeo(new THREE.SphereGeometry(radius * 0.36, 8, 8));
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(eGeo, eyeMat);
      eye.position.set(side * spacing, y, z);
      bodyGroup.add(eye);
      const glint = new THREE.Mesh(glintGeo, eyeWhiteMat);
      glint.position.set(side * spacing - radius * 0.25, y + radius * 0.3, z + radius * 0.82);
      bodyGroup.add(glint);
    });
  };

  const addCheekPair = (y: number, z: number, spacing: number) => {
    const cGeo = trackGeo(new THREE.SphereGeometry(0.042, 10, 10));
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(cGeo, cheekMat);
      cheek.position.set(side * spacing, y, z);
      cheek.scale.set(1.15, 0.75, 0.65);
      bodyGroup.add(cheek);
    });
  };

  const addArmsAndFeet = (coatMat: THREE.Material) => {
    const armGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.1, 6, 10));
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(armGeo, coatMat);
      arm.position.set(side * 0.21, 0.29, 0.03);
      arm.rotation.z = side * 0.55;
      arm.castShadow = true;
      bodyGroup.add(arm);
    });
    const footGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 10));
    [-1, 1].forEach((side) => {
      const foot = new THREE.Mesh(footGeo, coatMat);
      foot.position.set(side * 0.11, 0.145, 0.13);
      foot.scale.set(0.9, 0.65, 1.35);
      foot.castShadow = true;
      bodyGroup.add(foot);
    });
  };

  if (characterId === 'bunny') {
    const furMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.72 }));
    const pinkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F59BB0', roughness: 0.65 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 18, 16)), furMat);
    torso.position.y = 0.27;
    torso.scale.set(1, 1.1, 0.92);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.21, 20, 18)), furMat);
    head.position.set(0, 0.55, 0.02);
    head.scale.set(1.06, 0.94, 0.98);
    head.castShadow = true;
    bodyGroup.add(head);

    // Tall Bunny Ears
    const earGeo = trackGeo(new THREE.CapsuleGeometry(0.055, 0.24, 8, 12));
    const innerEarGeo = trackGeo(new THREE.CapsuleGeometry(0.028, 0.17, 6, 10));
    [-1, 1].forEach((side) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.095, 0.79, 0.0);
      earGroup.rotation.z = -side * 0.16;
      const ear = new THREE.Mesh(earGeo, furMat);
      ear.castShadow = true;
      const inner = new THREE.Mesh(innerEarGeo, pinkMat);
      inner.position.set(0, 0, 0.036);
      earGroup.add(ear, inner);
      bodyGroup.add(earGroup);
    });

    // Fluffy Cotton Tail
    const tail = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 12, 12)), furMat);
    tail.position.set(0, 0.22, -0.2);
    bodyGroup.add(tail);

    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), pinkMat);
    nose.position.set(0, 0.53, 0.22);
    nose.scale.set(1.2, 0.85, 0.8);
    bodyGroup.add(nose);

    addArmsAndFeet(furMat);
    addEyePair(0.57, 0.195, 0.085);
    addCheekPair(0.51, 0.18, 0.135);
  } else if (characterId === 'fox') {
    const orangeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#E57435', roughness: 0.68 }));
    const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFF3E4', roughness: 0.72 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 18, 16)), orangeMat);
    torso.position.y = 0.27;
    torso.scale.set(1, 1.12, 0.92);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 14, 14)), creamMat);
    belly.position.set(0, 0.26, 0.09);
    belly.scale.set(0.9, 1.05, 0.6);
    bodyGroup.add(belly);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.21, 20, 18)), orangeMat);
    head.position.set(0, 0.55, 0.02);
    head.scale.set(1.12, 0.9, 0.96);
    head.castShadow = true;
    bodyGroup.add(head);

    const muzzle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.125, 14, 12)), creamMat);
    muzzle.position.set(0, 0.5, 0.14);
    muzzle.scale.set(1.1, 0.72, 0.9);
    bodyGroup.add(muzzle);

    // Pointed Fox Ears
    const earGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.22, 12));
    const innerGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.14, 10));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, orangeMat);
      ear.position.set(side * 0.135, 0.77, 0.01);
      ear.rotation.z = -side * 0.22;
      ear.castShadow = true;
      bodyGroup.add(ear);

      const inner = new THREE.Mesh(innerGeo, creamMat);
      inner.position.set(side * 0.135, 0.76, 0.04);
      inner.rotation.z = -side * 0.22;
      bodyGroup.add(inner);
    });

    // Bushy Tail with white tip
    const tail = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.07, 0.22, 8, 12)), orangeMat);
    tail.position.set(0.05, 0.26, -0.22);
    tail.rotation.x = -0.85;
    tail.rotation.z = -0.3;
    tail.castShadow = true;
    bodyGroup.add(tail);

    const tailTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 10)), creamMat);
    tailTip.position.set(0.09, 0.35, -0.32);
    bodyGroup.add(tailTip);

    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), eyeMat);
    nose.position.set(0, 0.53, 0.245);
    bodyGroup.add(nose);

    addArmsAndFeet(orangeMat);
    addEyePair(0.575, 0.19, 0.085);
    addCheekPair(0.51, 0.175, 0.14);
  } else if (characterId === 'frog') {
    const greenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6CC488', roughness: 0.52 }));
    const bellyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#DDF5E4', roughness: 0.65 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.21, 18, 16)), greenMat);
    torso.position.y = 0.27;
    torso.scale.set(1.06, 1.0, 0.96);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.155, 14, 14)), bellyMat);
    belly.position.set(0, 0.25, 0.09);
    belly.scale.set(0.95, 0.85, 0.65);
    bodyGroup.add(belly);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.215, 20, 18)), greenMat);
    head.position.set(0, 0.53, 0.02);
    head.scale.set(1.12, 0.85, 0.98);
    head.castShadow = true;
    bodyGroup.add(head);

    // Big Frog Eye Domes on top of head
    const domeGeo = trackGeo(new THREE.SphereGeometry(0.09, 14, 14));
    const scleraGeo = trackGeo(new THREE.SphereGeometry(0.062, 12, 12));
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.038, 10, 10));
    [-1, 1].forEach((side) => {
      const dome = new THREE.Mesh(domeGeo, greenMat);
      dome.position.set(side * 0.115, 0.7, 0.06);
      dome.castShadow = true;
      bodyGroup.add(dome);

      const sclera = new THREE.Mesh(scleraGeo, eyeWhiteMat);
      sclera.position.set(side * 0.118, 0.71, 0.11);
      bodyGroup.add(sclera);

      const pupil = new THREE.Mesh(pupilGeo, eyeMat);
      pupil.position.set(side * 0.118, 0.715, 0.155);
      bodyGroup.add(pupil);
    });

    addArmsAndFeet(greenMat);
    addCheekPair(0.51, 0.185, 0.145);
  } else if (characterId === 'duck') {
    const yellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFD452', roughness: 0.64 }));
    const beakMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F2852E', roughness: 0.42 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 18, 16)), yellowMat);
    torso.position.y = 0.27;
    torso.scale.set(1.02, 1.05, 0.96);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 20, 18)), yellowMat);
    head.position.set(0, 0.54, 0.02);
    head.castShadow = true;
    bodyGroup.add(head);

    // Top Feather Tuft
    const tuftGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.12, 10));
    const tuft = new THREE.Mesh(tuftGeo, yellowMat);
    tuft.position.set(0, 0.76, 0.02);
    tuft.rotation.z = -0.2;
    bodyGroup.add(tuft);

    // Orange Duck Bill
    const billGeo = trackGeo(new THREE.SphereGeometry(0.09, 14, 12));
    const bill = new THREE.Mesh(billGeo, beakMat);
    bill.position.set(0, 0.5, 0.21);
    bill.scale.set(1.18, 0.55, 0.95);
    bodyGroup.add(bill);

    // Side Wings
    const wingGeo = trackGeo(new THREE.SphereGeometry(0.095, 12, 12));
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(wingGeo, yellowMat);
      wing.position.set(side * 0.21, 0.29, 0.0);
      wing.scale.set(0.5, 1.05, 0.95);
      wing.rotation.z = side * 0.28;
      wing.castShadow = true;
      bodyGroup.add(wing);
    });

    const footGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 10));
    [-1, 1].forEach((side) => {
      const foot = new THREE.Mesh(footGeo, beakMat);
      foot.position.set(side * 0.1, 0.135, 0.13);
      foot.scale.set(1.0, 0.5, 1.35);
      bodyGroup.add(foot);
    });

    addEyePair(0.575, 0.19, 0.088);
    addCheekPair(0.515, 0.175, 0.14);
  } else if (characterId === 'cat') {
    const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FBF5EC', roughness: 0.7 }));
    const caramelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#D6955E', roughness: 0.68 }));
    const pinkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F0889C', roughness: 0.55 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 18, 16)), creamMat);
    torso.position.y = 0.27;
    torso.scale.set(1, 1.1, 0.92);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 20, 18)), creamMat);
    head.position.set(0, 0.55, 0.02);
    head.scale.set(1.08, 0.92, 0.96);
    head.castShadow = true;
    bodyGroup.add(head);

    // Calico Patch on head
    const patch = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 12, 12)), caramelMat);
    patch.position.set(0.11, 0.62, 0.08);
    patch.scale.set(0.95, 0.8, 0.9);
    bodyGroup.add(patch);

    // Pointed Cat Ears (one cream, one caramel)
    const earGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.19, 12));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, side === 1 ? caramelMat : creamMat);
      ear.position.set(side * 0.135, 0.75, 0.01);
      ear.rotation.z = -side * 0.24;
      ear.castShadow = true;
      bodyGroup.add(ear);
    });

    // Curled Cat Tail
    const tail = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.04, 0.24, 6, 10)), caramelMat);
    tail.position.set(0.08, 0.27, -0.21);
    tail.rotation.x = -0.65;
    tail.rotation.z = -0.45;
    bodyGroup.add(tail);

    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 10)), pinkMat);
    nose.position.set(0, 0.525, 0.215);
    bodyGroup.add(nose);

    addArmsAndFeet(creamMat);
    addEyePair(0.57, 0.19, 0.085);
    addCheekPair(0.51, 0.175, 0.14);
  } else if (characterId === 'bear') {
    const brownMat = trackMat(new THREE.MeshStandardMaterial({ color: '#B37850', roughness: 0.72 }));
    const muzzleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F5E1CE', roughness: 0.68 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.21, 18, 16)), brownMat);
    torso.position.y = 0.27;
    torso.scale.set(1.04, 1.08, 0.94);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.215, 20, 18)), brownMat);
    head.position.set(0, 0.55, 0.02);
    head.scale.set(1.06, 0.95, 0.96);
    head.castShadow = true;
    bodyGroup.add(head);

    const muzzle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 14, 12)), muzzleMat);
    muzzle.position.set(0, 0.505, 0.17);
    muzzle.scale.set(1.1, 0.8, 0.75);
    bodyGroup.add(muzzle);

    // Round Bear Ears
    const earGeo = trackGeo(new THREE.SphereGeometry(0.08, 12, 12));
    const innerGeo = trackGeo(new THREE.SphereGeometry(0.045, 10, 10));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, brownMat);
      ear.position.set(side * 0.16, 0.72, 0.0);
      ear.scale.set(1, 1, 0.6);
      ear.castShadow = true;
      bodyGroup.add(ear);

      const inner = new THREE.Mesh(innerGeo, muzzleMat);
      inner.position.set(side * 0.16, 0.72, 0.032);
      inner.scale.set(1, 1, 0.5);
      bodyGroup.add(inner);
    });

    const tail = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 10, 10)), brownMat);
    tail.position.set(0, 0.21, -0.2);
    bodyGroup.add(tail);

    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.034, 10, 10)), eyeMat);
    nose.position.set(0, 0.535, 0.235);
    nose.scale.set(1.2, 0.85, 0.8);
    bodyGroup.add(nose);

    addArmsAndFeet(brownMat);
    addEyePair(0.58, 0.195, 0.088);
    addCheekPair(0.52, 0.18, 0.145);
  } else if (characterId === 'owl') {
    const plumMat = trackMat(new THREE.MeshStandardMaterial({ color: '#876DB8', roughness: 0.68 }));
    const bellyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#EAE2F8', roughness: 0.72 }));
    const beakMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F2AD38', roughness: 0.4 }));

    const body = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.225, 20, 18)), plumMat);
    body.position.y = 0.39;
    body.scale.set(1.04, 1.32, 0.96);
    body.castShadow = true;
    bodyGroup.add(body);

    const belly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 16, 14)), bellyMat);
    belly.position.set(0, 0.31, 0.11);
    belly.scale.set(0.95, 1.05, 0.65);
    bodyGroup.add(belly);

    // Facial Discs
    const discGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18));
    discGeo.rotateX(Math.PI / 2);
    [-1, 1].forEach((side) => {
      const disc = new THREE.Mesh(discGeo, bellyMat);
      disc.position.set(side * 0.088, 0.55, 0.18);
      bodyGroup.add(disc);
    });

    // Ear Tufts
    const tuftGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.14, 10));
    [-1, 1].forEach((side) => {
      const tuft = new THREE.Mesh(tuftGeo, plumMat);
      tuft.position.set(side * 0.14, 0.7, 0.02);
      tuft.rotation.z = -side * 0.38;
      tuft.castShadow = true;
      bodyGroup.add(tuft);
    });

    // Wings
    const wingGeo = trackGeo(new THREE.SphereGeometry(0.11, 12, 12));
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(wingGeo, plumMat);
      wing.position.set(side * 0.22, 0.36, 0.0);
      wing.scale.set(0.45, 1.35, 0.85);
      wing.rotation.z = side * 0.16;
      wing.castShadow = true;
      bodyGroup.add(wing);
    });

    const beak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.04, 0.09, 10)), beakMat);
    beak.position.set(0, 0.49, 0.235);
    beak.rotation.x = Math.PI / 2 + 0.25;
    bodyGroup.add(beak);

    addEyePair(0.55, 0.2, 0.088, 0.042);
  } else if (characterId === 'panda') {
    // Panda
    const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.72 }));
    const darkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2F393E', roughness: 0.65 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 18, 16)), whiteMat);
    torso.position.y = 0.27;
    torso.scale.set(1.04, 1.08, 0.94);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.215, 20, 18)), whiteMat);
    head.position.set(0, 0.55, 0.02);
    head.scale.set(1.08, 0.95, 0.96);
    head.castShadow = true;
    bodyGroup.add(head);

    // Dark Ears
    const earGeo = trackGeo(new THREE.SphereGeometry(0.075, 12, 12));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, darkMat);
      ear.position.set(side * 0.16, 0.72, 0);
      ear.scale.set(1, 1, 0.6);
      ear.castShadow = true;
      bodyGroup.add(ear);
    });

    // Dark Eye Patches
    const patchGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 12));
    [-1, 1].forEach((side) => {
      const patch = new THREE.Mesh(patchGeo, darkMat);
      patch.position.set(side * 0.09, 0.565, 0.175);
      patch.scale.set(0.9, 1.15, 0.45);
      patch.rotation.z = side * 0.28;
      bodyGroup.add(patch);
    });

    // Bright Eyes on top of patches
    const wEyeGeo = trackGeo(new THREE.SphereGeometry(0.026, 10, 10));
    [-1, 1].forEach((side) => {
      const wEye = new THREE.Mesh(wEyeGeo, eyeWhiteMat);
      wEye.position.set(side * 0.088, 0.57, 0.205);
      bodyGroup.add(wEye);
    });

    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), darkMat);
    nose.position.set(0, 0.51, 0.225);
    nose.scale.set(1.2, 0.85, 0.8);
    bodyGroup.add(nose);

    addArmsAndFeet(darkMat);
    addCheekPair(0.5, 0.185, 0.15);
  } else {
    // Cute Chibi Human Characters for Monopoly
    const humanSpecs: Record<
      string,
      {
        skin: string;
        hair: string;
        coat: string;
        shirt: string;
        shoes: string;
        hatMain: string;
        hatTrim: string;
      }
    > = {
      tycoon: {
        skin: '#F7D0B6',
        hair: '#6B4226',
        coat: '#2E7D5B',
        shirt: '#FFFDF8',
        shoes: '#242926',
        hatMain: '#282E2B',
        hatTrim: '#E5B23A',
      },
      artist: {
        skin: '#E6B18A',
        hair: '#4A2E1B',
        coat: '#D96B27',
        shirt: '#FAF0DC',
        shoes: '#473022',
        hatMain: '#B9382C',
        hatTrim: '#2D6B73',
      },
      baker: {
        skin: '#FBE0CE',
        hair: '#3A2319',
        coat: '#D95D76',
        shirt: '#FFFFFF',
        shoes: '#783B4A',
        hatMain: '#FFFFFF',
        hatTrim: '#F09CB0',
      },
      captain: {
        skin: '#F3C7A6',
        hair: '#D49E42',
        coat: '#244A8D',
        shirt: '#FFFFFF',
        shoes: '#1B2B4A',
        hatMain: '#FFFFFF',
        hatTrim: '#E2B422',
      },
      inventor: {
        skin: '#C88964',
        hair: '#963D22',
        coat: '#D99E26',
        shirt: '#FFF6E3',
        shoes: '#4B3629',
        hatMain: '#B87333',
        hatTrim: '#7CD1E8',
      },
      gardener: {
        skin: '#F4CCB0',
        hair: '#422B23',
        coat: '#6D549E',
        shirt: '#F5EBF8',
        shoes: '#5A412F',
        hatMain: '#E8C57B',
        hatTrim: '#489E6E',
      },
      skater: {
        skin: '#E4AE89',
        hair: '#242B30',
        coat: '#3D6270',
        shirt: '#EDF4F7',
        shoes: '#D95D24',
        hatMain: '#2E7D5B',
        hatTrim: '#FFFFFF',
      },
      scholar: {
        skin: '#8D583B',
        hair: '#D9DCE0',
        coat: '#8C5A3C',
        shirt: '#FAF6ED',
        shoes: '#3B281C',
        hatMain: '#E5B23A',
        hatTrim: '#2E7D5B',
      },
    };

    const spec = humanSpecs[characterId] ?? humanSpecs.tycoon;
    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.62 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.65 }));
    const coatMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.coat, roughness: 0.58 }));
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.shirt, roughness: 0.65 }));
    const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.shoes, roughness: 0.52 }));
    const hatMainMat = trackMat(
      new THREE.MeshStandardMaterial({ color: spec.hatMain, roughness: 0.48, metalness: 0.08 })
    );
    const hatTrimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: spec.hatTrim, roughness: 0.36, metalness: 0.25 })
    );

    // Chibi torso / coat
    const torso = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.195, 0.27, 18)),
      coatMat
    );
    torso.position.y = 0.255;
    torso.castShadow = true;
    markOutfit(torso);
    bodyGroup.add(torso);

    // Crisp shirt bib / V-collar front
    const bib = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 14, 12)), shirtMat);
    bib.position.set(0, 0.305, 0.105);
    bib.scale.set(0.85, 0.95, 0.45);
    markOutfit(bib);
    bodyGroup.add(bib);

    // Arms with cute skin hands
    const sleeveGeo = trackGeo(new THREE.CapsuleGeometry(0.046, 0.1, 6, 10));
    const handGeo = trackGeo(new THREE.SphereGeometry(0.044, 10, 10));
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(sleeveGeo, coatMat);
      arm.position.set(side * 0.195, 0.275, 0.02);
      arm.rotation.z = side * 0.42;
      arm.castShadow = true;
      markOutfit(arm);
      bodyGroup.add(arm);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(side * 0.23, 0.205, 0.035);
      hand.castShadow = true;
      bodyGroup.add(hand);
    });

    // Cute Shoes
    const shoeGeo = trackGeo(new THREE.SphereGeometry(0.062, 10, 10));
    [-1, 1].forEach((side) => {
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(side * 0.095, 0.135, 0.115);
      shoe.scale.set(0.92, 0.65, 1.35);
      shoe.castShadow = true;
      bodyGroup.add(shoe);
    });

    // Cute Chibi Human Head
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 22, 20)), skinMat);
    head.position.set(0, 0.565, 0.01);
    head.scale.set(1.02, 0.98, 0.98);
    head.castShadow = true;
    bodyGroup.add(head);

    // Little Ears
    const earGeo = trackGeo(new THREE.SphereGeometry(0.046, 10, 10));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.195, 0.555, 0.0);
      ear.scale.set(0.75, 1.0, 0.75);
      bodyGroup.add(ear);
    });

    // Hair Cap + Bangs
    const hairBack = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.215, 20, 18, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairMat
    );
    hairBack.position.set(0, 0.585, -0.02);
    hairBack.rotation.x = -0.35;
    hairBack.castShadow = true;
    bodyGroup.add(hairBack);

    const bangGeo = trackGeo(new THREE.SphereGeometry(0.08, 12, 10));
    [-1, 0, 1].forEach((b) => {
      const bang = new THREE.Mesh(bangGeo, hairMat);
      bang.position.set(b * 0.085, 0.695, 0.145 - Math.abs(b) * 0.025);
      bang.scale.set(1.1, 0.72, 0.75);
      bodyGroup.add(bang);
    });

    // Cute Nose + Eyes + Cheeks
    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 10, 10)), skinMat);
    nose.position.set(0, 0.545, 0.212);
    bodyGroup.add(nose);

    addEyePair(0.57, 0.19, 0.078, 0.034);
    addCheekPair(0.515, 0.175, 0.13);

    // Signature Outfit & Headwear per Monopoly Human Character
    if (characterId === 'tycoon') {
      // Red bowtie + Tall Top Hat + Gold Monocle
      const tie = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.045, 0.04)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#C93A2B', roughness: 0.45 }))
      );
      tie.position.set(0, 0.37, 0.145);
      bodyGroup.add(tie);

      const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.028, 22)), hatMainMat);
      brim.position.set(0, 0.745, 0.01);
      brim.castShadow = true;
      const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.155, 0.145, 0.2, 20)), hatMainMat);
      crown.position.set(0, 0.85, 0.01);
      crown.castShadow = true;
      const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.151, 0.149, 0.04, 20)), hatTrimMat);
      band.position.set(0, 0.775, 0.01);
      bodyGroup.add(brim, crown, band);

      const monocle = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.009, 8, 20)), hatTrimMat);
      monocle.position.set(0.078, 0.57, 0.21);
      bodyGroup.add(monocle);
    } else if (characterId === 'artist') {
      // Cozy Scarf + Tilted French Beret
      const scarf = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.14, 0.038, 10, 20)), hatTrimMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 0.385, 0.01);
      bodyGroup.add(scarf);

      const beret = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 18, 14)), hatMainMat);
      beret.position.set(-0.04, 0.76, -0.01);
      beret.scale.set(1.15, 0.42, 1.12);
      beret.rotation.z = 0.24;
      beret.castShadow = true;
      const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 8)), hatMainMat);
      stem.position.set(-0.05, 0.85, -0.01);
      stem.rotation.z = 0.24;
      bodyGroup.add(beret, stem);
    } else if (characterId === 'baker') {
      // Apron pocket + Puffy Chef Hat
      const pocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.04)), shirtMat);
      pocket.position.set(0, 0.22, 0.17);
      bodyGroup.add(pocket);

      const chefBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.165, 0.17, 0.08, 18)), hatMainMat);
      chefBand.position.set(0, 0.76, 0.01);
      const chefPuff = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 18, 16)), hatMainMat);
      chefPuff.position.set(0, 0.86, 0.01);
      chefPuff.scale.set(1.06, 0.74, 1.04);
      chefPuff.castShadow = true;
      const ribbon = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.168, 0.016, 8, 22)), hatTrimMat);
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.set(0, 0.73, 0.01);
      bodyGroup.add(chefBand, chefPuff, ribbon);
    } else if (characterId === 'captain') {
      // Gold coat buttons + Captain Cap
      const btnGeo = trackGeo(new THREE.SphereGeometry(0.018, 8, 8));
      [0.2, 0.26].forEach((by) => {
        [-0.045, 0.045].forEach((bx) => {
          const btn = new THREE.Mesh(btnGeo, hatTrimMat);
          btn.position.set(bx, by, 0.175);
          bodyGroup.add(btn);
        });
      });

      const capCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.165, 0.1, 20)), hatMainMat);
      capCrown.position.set(0, 0.77, 0.01);
      capCrown.castShadow = true;
      const visor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.022, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9)), shoeMat);
      visor.position.set(0, 0.72, 0.08);
      const badge = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), hatTrimMat);
      badge.position.set(0, 0.77, 0.185);
      bodyGroup.add(capCrown, visor, badge);
    } else if (characterId === 'inventor') {
      // Brass Aviator Goggles on forehead + Spiky hair crest
      const strap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.205, 0.022, 8, 24)), hatMainMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.67, 0.01);
      bodyGroup.add(strap);

      [-1, 1].forEach((side) => {
        const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.015, 8, 16)), hatMainMat);
        rim.position.set(side * 0.075, 0.675, 0.185);
        const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.044, 14)), hatTrimMat);
        lens.position.set(side * 0.075, 0.675, 0.192);
        bodyGroup.add(rim, lens);
      });
    } else if (characterId === 'gardener') {
      // Braided side pigtails + Woven Straw Sun Hat
      const braidGeo = trackGeo(new THREE.CapsuleGeometry(0.04, 0.12, 6, 8));
      [-1, 1].forEach((side) => {
        const braid = new THREE.Mesh(braidGeo, hairMat);
        braid.position.set(side * 0.2, 0.46, -0.04);
        braid.rotation.z = side * 0.22;
        bodyGroup.add(braid);
      });

      const sunBrim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.31, 0.024, 24)), hatMainMat);
      sunBrim.position.set(0, 0.74, 0);
      sunBrim.castShadow = true;
      const sunTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.175, 0.11, 20)), hatMainMat);
      sunTop.position.set(0, 0.8, 0);
      sunTop.castShadow = true;
      const flower = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 10, 10)), hatTrimMat);
      flower.position.set(0.16, 0.765, 0.1);
      bodyGroup.add(sunBrim, sunTop, flower);
    } else if (characterId === 'skater') {
      // Hoodie collar + Backwards Baseball Cap
      const hood = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.15, 0.042, 10, 20)), coatMat);
      hood.rotation.x = Math.PI / 2 + 0.25;
      hood.position.set(0, 0.39, -0.02);
      bodyGroup.add(hood);

      const capDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.205, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        hatMainMat
      );
      capDome.position.set(0, 0.61, 0.01);
      capDome.castShadow = true;
      const backBrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9)),
        hatTrimMat
      );
      backBrim.position.set(0, 0.68, -0.08);
      bodyGroup.add(capDome, backBrim);
    } else {
      // Scholar: Round Gold Spectacles + Bowtie
      const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.045, 0.04)), hatTrimMat);
      tie.position.set(0, 0.37, 0.145);
      bodyGroup.add(tie);

      const specGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.008, 8, 18));
      [-1, 1].forEach((side) => {
        const spec = new THREE.Mesh(specGeo, hatMainMat);
        spec.position.set(side * 0.078, 0.57, 0.208);
        bodyGroup.add(spec);
      });
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.009, 0.009)), hatMainMat);
      bridge.position.set(0, 0.575, 0.21);
      bodyGroup.add(bridge);
    }
  }

  // 3. Golden Victory Crown (hidden until win)
  const crownGroup = new THREE.Group();
  const hasTallHat = characterId === 'tycoon' || characterId === 'baker';
  crownGroup.position.set(0, hasTallHat ? 0.96 : 0.86, 0.01);
  crownGroup.visible = false;
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F2B830',
      roughness: 0.22,
      metalness: 0.85,
    })
  );
  const crownBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.09, 0.08, 16)),
    goldMat
  );
  crownGroup.add(crownBase);
  const pointGeo = trackGeo(new THREE.ConeGeometry(0.03, 0.08, 8));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pt = new THREE.Mesh(pointGeo, goldMat);
    pt.position.set(Math.cos(a) * 0.085, 0.065, Math.sin(a) * 0.085);
    crownGroup.add(pt);
  }
  bodyGroup.add(crownGroup);

  // 4. Orange Prison Jumpsuit Material & Jail Stripe Belt (toggled when In Jail)
  const jailOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F26B1D',
      roughness: 0.56,
      metalness: 0.04,
    })
  );
  const jailBadgeGroup = new THREE.Group();
  jailBadgeGroup.visible = false;
  const jailBelt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.188, 0.198, 0.045, 18)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#262A2E', roughness: 0.5 }))
  );
  jailBelt.position.set(0, 0.21, 0);
  const jailVest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.155, 0.2, 0.22, 18)),
    jailOrangeMat
  );
  jailVest.position.set(0, 0.25, 0);
  // Only add extra vest overlay for animal figurines that don't have separate shirt/coat outfit meshes
  if (outfitMeshes.length === 0) {
    jailBadgeGroup.add(jailVest);
  }
  jailBadgeGroup.add(jailBelt);
  bodyGroup.add(jailBadgeGroup);

  // 5. Floating Name Tag Sprite above head
  const nameTex = createNameTagTexture(playerName, pedestalColor);
  textures.push(nameTex);
  const spriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  );
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.position.set(0, 1.09, 0);
  nameSprite.scale.set(1.12, 0.3, 1);
  nameSprite.renderOrder = 10;
  nameSprite.visible = showNameTag;
  root.add(nameSprite);

  const setActive = (active: boolean) => {
    ringMesh.visible = active;
  };

  const setWinner = (won: boolean) => {
    crownGroup.visible = won;
    if (won) {
      nameSprite.position.y = 1.25;
    }
  };

  let isCurrentlyJailed = false;
  const setJailed = (jailed: boolean) => {
    if (isCurrentlyJailed === jailed) return;
    isCurrentlyJailed = jailed;
    jailBadgeGroup.visible = jailed;
    outfitMeshes.forEach(({ mesh, origMat }) => {
      mesh.material = jailed ? jailOrangeMat : origMat;
    });
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    bodyGroup,
    ringMesh,
    crownGroup,
    nameSprite,
    setActive,
    setWinner,
    setJailed,
    dispose,
  };
}
