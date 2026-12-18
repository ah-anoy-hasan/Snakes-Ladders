import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BOARD_SURFACE_Y,
  createSlideCurve3D,
  createSnakeCurve3D,
  evalLadder3D,
  getBoardSpan,
  getSquareWorldPos,
  getTileScale,
  getTileSize,
  getWorldClusterOffset,
} from '../data/board';
import { getCharacterById } from '../data/characters';
import {
  LUDO_BOARD_SPAN,
  LUDO_COLORS,
  LUDO_TILE_SIZE,
  getLudoTokenWorldPos,
} from '../data/ludo';
import {
  MONOPOLY_BOARD_SPAN,
  getMonopolySpaceLayout,
  getMonopolySpaceWorldPos,
} from '../data/monopoly';
import { buildBoard3D, BuiltBoard3D } from '../three/boardBuilder';
import { buildCharacter3D, BuiltCharacter3D } from '../three/characterBuilder';
import { buildLudoBoard3D, BuiltLudoBoard3D } from '../three/ludoBoardBuilder';
import {
  buildMonopolyBoard3D,
  BuiltMonopolyBoard3D,
} from '../three/monopolyBoardBuilder';
import { buildMonopolyNpc3D, BuiltNpc3D, getMonopolyNpcHomePos } from '../three/npcBuilder';
import {
  buildMonopolyProp3D,
  BuiltMonopolyProp3D,
} from '../three/monopolyPropBuilder';
import {
  ActiveTraversal,
  GameMode,
  LudoColor,
  MonopolyNpcRole,
  MonopolyNpcTask,
  MonopolyOwnership,
  MonopolyPropEvent,
  MonopolyPropPlace,
  Player,
} from '../types/game';

export type CameraPreset = 'overview' | 'follow' | 'top';

interface Board3DSceneProps {
  gameMode: GameMode;
  totalSquares: number;
  players: Player[];
  currentPlayerIndex: number;
  activeTraversal: ActiveTraversal | null;
  highlightedConnectionId: string | null;
  winnerId: string | null;
  cameraPreset: CameraPreset;
  cameraRecenterTick?: number;
  monopolyOwnership?: Record<number, MonopolyOwnership>;
  monopolyNpcTask?: MonopolyNpcTask | null;
  monopolyPropEvents?: MonopolyPropEvent[];
  ludoSelectableTokens?: number[];
  onClickLudoToken?: (tokenIndex: number) => void;
  onTapPlayerOrSquare?: () => void;
  onUserCameraControl?: () => void;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_SURFACE_Y);
const _planeHit = new THREE.Vector3();

interface ActivePropTransfer {
  event: MonopolyPropEvent;
  prop: BuiltMonopolyProp3D;
  elapsed: number;
  duration: number;
}

interface ActorAnimState {
  model: BuiltCharacter3D;
  playerId: string;
  tokenIndex: number; // 0 for single-token games, 0..3 for Ludo
  lastKey: string;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  hopProgress: number; // 0..1 when hopping, 1 when settled
  yaw: number;
}

function getActiveBoardSpan(
  gameMode: GameMode,
  totalSquares: number
): { width: number; depth: number } {
  if (gameMode === 'monopoly') {
    return { width: MONOPOLY_BOARD_SPAN, depth: MONOPOLY_BOARD_SPAN };
  }
  if (gameMode === 'ludo') {
    return { width: LUDO_BOARD_SPAN, depth: LUDO_BOARD_SPAN };
  }
  return getBoardSpan(totalSquares);
}

function getPresetViews(
  gameMode: GameMode,
  totalSquares: number,
  aspect: number = 1.4
): Record<
  Exclude<CameraPreset, 'follow'>,
  { pos: [number, number, number]; target: [number, number, number] }
> {
  const { width, depth } = getActiveBoardSpan(gameMode, totalSquares);
  const spanFactor = Math.max(width, depth) / 11.5;
  const aspectPullback =
    aspect < 1.15 ? Math.min(2.6, 1.18 / Math.max(0.42, aspect)) : 1;
  const scale = spanFactor * aspectPullback;

  // Exact perspective projection math for FOV = 42deg so Top View fits the entire board
  // inside narrow portrait mobile viewports as well as wide desktop screens.
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(21));
  const safeAspect = Math.max(0.35, aspect);
  const halfW = (width + 0.9) * 0.5;
  const halfD = (depth + 0.9) * 0.5;
  const topMargin = aspect < 1 ? 1.07 : 1.15;
  const topHeightForWidth = (halfW * topMargin) / (tanHalfV * safeAspect);
  const topHeightForDepth = (halfD * topMargin) / tanHalfV;
  const topHeight = Math.max(topHeightForWidth, topHeightForDepth);

  return {
    overview: {
      pos: [0, 12.6 * scale, 13.4 * scale],
      target: [0, 0, 0.1 * spanFactor],
    },
    top: {
      pos: [0, topHeight, topHeight * 0.045],
      target: [0, 0, 0],
    },
  };
}

function getPlayerBaseWorldPos(
  gameMode: GameMode,
  player: Player,
  totalSquares: number
): THREE.Vector3 {
  if (gameMode === 'monopoly') {
    const pos = getMonopolySpaceWorldPos(player.position);
    if (player.position === 10) {
      if (player.inJail) {
        pos.x += 0.22;
        pos.z -= 0.2;
      } else {
        pos.x -= 0.24;
        pos.z += 0.26;
      }
    }
    return pos;
  }
  return getSquareWorldPos(player.position, totalSquares);
}

function getLudoClusterOffset(idxInCell: number, totalInCell: number): { dx: number; dz: number } {
  if (totalInCell <= 1) return { dx: 0, dz: 0 };
  if (totalInCell === 2) {
    return idxInCell === 0 ? { dx: -0.19, dz: -0.08 } : { dx: 0.19, dz: 0.1 };
  }
  if (totalInCell === 3) {
    const pts = [
      { dx: 0, dz: -0.2 },
      { dx: -0.2, dz: 0.16 },
      { dx: 0.2, dz: 0.16 },
    ];
    return pts[idxInCell] || { dx: 0, dz: 0 };
  }
  const pts4 = [
    { dx: -0.19, dz: -0.19 },
    { dx: 0.19, dz: -0.19 },
    { dx: -0.19, dz: 0.19 },
    { dx: 0.19, dz: 0.19 },
  ];
  return pts4[idxInCell % 4];
}

export const Board3DScene: React.FC<Board3DSceneProps> = ({
  gameMode,
  totalSquares,
  players,
  currentPlayerIndex,
  activeTraversal,
  highlightedConnectionId,
  winnerId,
  cameraPreset,
  cameraRecenterTick = 0,
  monopolyOwnership = {},
  monopolyNpcTask = null,
  monopolyPropEvents = [],
  ludoSelectableTokens = [],
  onClickLudoToken,
  onTapPlayerOrSquare,
  onUserCameraControl,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const propsRef = useRef({
    gameMode,
    totalSquares,
    players,
    currentPlayerIndex,
    activeTraversal,
    highlightedConnectionId,
    winnerId,
    cameraPreset,
    monopolyOwnership,
    monopolyNpcTask,
    monopolyPropEvents,
    ludoSelectableTokens,
    onClickLudoToken,
    onTapPlayerOrSquare,
    onUserCameraControl,
  });
  propsRef.current = {
    gameMode,
    totalSquares,
    players,
    currentPlayerIndex,
    activeTraversal,
    highlightedConnectionId,
    winnerId,
    cameraPreset,
    monopolyOwnership,
    monopolyNpcTask,
    monopolyPropEvents,
    ludoSelectableTokens,
    onClickLudoToken,
    onTapPlayerOrSquare,
    onUserCameraControl,
  };

  const ludoSelectableSig = ludoSelectableTokens.join(',');
  const cameraMoveActiveRef = useRef<boolean>(true);
  useEffect(() => {
    cameraMoveActiveRef.current = true;
  }, [
    cameraPreset,
    cameraRecenterTick,
    totalSquares,
    gameMode,
    ludoSelectableSig,
  ]);

  const actorsRef = useRef<Map<string, ActorAnimState>>(new Map());
  const npcsRef = useRef<
    Map<
      MonopolyNpcRole,
      {
        model: BuiltNpc3D;
        walkPhase: 'idle' | 'to_target' | 'act' | 'escort_jail' | 'return';
        effectKind: MonopolyNpcTask['effectKind'];
        phaseT: number;
        startPos: THREE.Vector3;
        targetPos: THREE.Vector3;
        escortPos: THREE.Vector3;
        prisonerId?: string;
        prisonerStartPos: THREE.Vector3;
        prisonerEndPos: THREE.Vector3;
        yaw: number;
      }
    >
  >(new Map());
  const lastNpcTaskIdRef = useRef<string>('');
  const activePropsRef = useRef<ActivePropTransfer[]>([]);
  const seenPropIdsRef = useRef<Set<string>>(new Set());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const [sceneVersion, setSceneVersion] = useState<number>(0);
  const snakesBoardRef = useRef<BuiltBoard3D | null>(null);
  const monopolyBoardRef = useRef<BuiltMonopolyBoard3D | null>(null);
  const ludoBoardRef = useRef<BuiltLudoBoard3D | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const aspectRef = useRef<number>(1.4);
  const maxAnisotropyRef = useRef<number>(1);
  const curveCacheRef = useRef<Map<string, THREE.CatmullRomCurve3>>(new Map());

  const disposeActiveBoards = (scene: THREE.Scene) => {
    if (snakesBoardRef.current) {
      scene.remove(snakesBoardRef.current.root);
      snakesBoardRef.current.dispose();
      snakesBoardRef.current = null;
    }
    if (monopolyBoardRef.current) {
      scene.remove(monopolyBoardRef.current.root);
      monopolyBoardRef.current.dispose();
      monopolyBoardRef.current = null;
    }
    if (ludoBoardRef.current) {
      scene.remove(ludoBoardRef.current.root);
      ludoBoardRef.current.dispose();
      ludoBoardRef.current = null;
    }
    npcsRef.current.forEach((npc) => {
      scene.remove(npc.model.root);
      npc.model.dispose();
    });
    npcsRef.current.clear();
    activePropsRef.current.forEach((item) => {
      scene.remove(item.prop.root);
      item.prop.dispose();
    });
    activePropsRef.current.length = 0;
    seenPropIdsRef.current.clear();
  };

  const ludoSlotColorsSig =
    gameMode === 'ludo'
      ? players
          .map((p) => `${p.ludoColor ?? ''}:${p.characterId}`)
          .join('|')
      : '';

  // Rebuild board & dice when gameMode, totalSquares, or Ludo character-color assignments change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    curveCacheRef.current.clear();
    disposeActiveBoards(scene);

    if (gameMode === 'monopoly') {
      const mBoard = buildMonopolyBoard3D(maxAnisotropyRef.current);
      monopolyBoardRef.current = mBoard;
      scene.add(mBoard.root);
      mBoard.updateOwnership(propsRef.current.monopolyOwnership, propsRef.current.players);

      (['police', 'tax', 'banker'] as MonopolyNpcRole[]).forEach((role) => {
        const npcModel = buildMonopolyNpc3D(role, maxAnisotropyRef.current);
        scene.add(npcModel.root);
        const jailSpot = getMonopolySpaceWorldPos(10);
        npcsRef.current.set(role, {
          model: npcModel,
          walkPhase: 'idle',
          effectKind: 'cash',
          phaseT: 0,
          startPos: npcModel.homePos.clone(),
          targetPos: npcModel.homePos.clone(),
          escortPos: jailSpot.clone(),
          prisonerId: undefined,
          prisonerStartPos: jailSpot.clone(),
          prisonerEndPos: new THREE.Vector3(jailSpot.x + 0.22, BOARD_SURFACE_Y, jailSpot.z - 0.2),
          yaw: 0,
        });
      });
    } else if (gameMode === 'ludo') {
      const slotAccentColors: Partial<Record<LudoColor, string>> = {};
      propsRef.current.players.forEach((p) => {
        if (p.ludoColor) {
          slotAccentColors[p.ludoColor] = getCharacterById(p.characterId).accentColor;
        }
      });
      const lBoard = buildLudoBoard3D(maxAnisotropyRef.current, slotAccentColors);
      ludoBoardRef.current = lBoard;
      scene.add(lBoard.root);
    } else {
      const sBoard = buildBoard3D(
        maxAnisotropyRef.current,
        gameMode,
        totalSquares
      );
      snakesBoardRef.current = sBoard;
      scene.add(sBoard.root);
    }

    const span = getActiveBoardSpan(gameMode, totalSquares);

    if (keyLightRef.current) {
      const d = Math.max(10, Math.max(span.width, span.depth) * 0.72 + 2);
      keyLightRef.current.shadow.camera.left = -d;
      keyLightRef.current.shadow.camera.right = d;
      keyLightRef.current.shadow.camera.top = d;
      keyLightRef.current.shadow.camera.bottom = -d;
      keyLightRef.current.shadow.camera.updateProjectionMatrix();
    }
  }, [gameMode, totalSquares, ludoSlotColorsSig, sceneVersion]);

  // Sync player roster / Ludo token count / board size changes
  const rosterSignature = players
    .map(
      (p) =>
        `${p.id}:${p.characterId}:${p.name}:${p.ludoColor ?? ''}:${p.ludoTokens.length}`
    )
    .join('|');

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    actorsRef.current.forEach((actor) => {
      scene.remove(actor.model.root);
      actor.model.dispose();
    });
    actorsRef.current.clear();

    const total = players.length;
    if (gameMode === 'ludo') {
      players.forEach((p) => {
        const lColor = p.ludoColor ?? 'red';
        const charColorHex = getCharacterById(p.characterId).accentColor;
        p.ludoTokens.forEach((step, tokenIdx) => {
          const model = buildCharacter3D(p.characterId, `${p.name} #${tokenIdx + 1}`, {
            showNameTag: false,
            pedestalColorOverride: charColorHex,
          });
          model.root.scale.setScalar(0.92);
          model.root.userData.ludoPlayerId = p.id;
          model.root.userData.ludoTokenIndex = tokenIdx;

          const startPos = getLudoTokenWorldPos(lColor, step, tokenIdx);
          model.root.position.copy(startPos);
          scene.add(model.root);

          actorsRef.current.set(`${p.id}:t${tokenIdx}`, {
            model,
            playerId: p.id,
            tokenIndex: tokenIdx,
            lastKey: `${step}`,
            startPos: startPos.clone(),
            endPos: startPos.clone(),
            hopProgress: 1,
            yaw: 0,
          });
        });
      });
      return;
    }

    const actorScale =
      gameMode === 'monopoly' ? 1.24 : getTileScale(totalSquares) * 1.28;
    players.forEach((p, idx) => {
      const model = buildCharacter3D(p.characterId, p.name);
      model.root.scale.setScalar(actorScale);
      const basePos = getPlayerBaseWorldPos(gameMode, p, totalSquares);
      const offset = getWorldClusterOffset(
        idx,
        total,
        gameMode === 'monopoly' ? 100 : totalSquares
      );
      const startPos = new THREE.Vector3(
        basePos.x + offset.dx,
        BOARD_SURFACE_Y,
        basePos.z + offset.dz
      );
      model.root.position.copy(startPos);
      scene.add(model.root);

      actorsRef.current.set(p.id, {
        model,
        playerId: p.id,
        tokenIndex: 0,
        lastKey: `${p.position}:${p.inJail ? 1 : 0}`,
        startPos: startPos.clone(),
        endPos: startPos.clone(),
        hopProgress: 1,
        yaw: 0,
      });
    });
  }, [rosterSignature, totalSquares, gameMode, sceneVersion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL 3D rendering is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const initAspect = initW / initH;
    aspectRef.current = initAspect;
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context was paused. Reload or switch tabs to resume.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color('#DDD3C1');
    scene.fog = new THREE.Fog(0xddd3c1, 60, 115);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    const initMode = propsRef.current.gameMode;
    const initTotalSquares = propsRef.current.totalSquares;
    const initViews = getPresetViews(initMode, initTotalSquares, initAspect);
    const camera = new THREE.PerspectiveCamera(42, initAspect, 0.1, 180);
    camera.position.set(...initViews.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(...initViews.overview.target);
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.43;
    controls.minDistance = 4.5;
    controls.maxDistance = 75;
    controls.enablePan = true;

    const handleControlStart = () => {
      cameraMoveActiveRef.current = false;
      propsRef.current.onUserCameraControl?.();
    };
    controls.addEventListener('start', handleControlStart);

    const hemiLight = new THREE.HemisphereLight('#EBF2FF', '#7B6347', 0.36);
    scene.add(hemiLight);

    const initSpan = getActiveBoardSpan(initMode, initTotalSquares);
    const keyLight = new THREE.DirectionalLight('#FFF1D6', 1.08);
    keyLight.position.set(7.5, 14, 8.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 42;
    const d = Math.max(10, Math.max(initSpan.width, initSpan.depth) * 0.72 + 2);
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLightRef.current = keyLight;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#CCE2FF', 0.34);
    rimLight.position.set(-8, 7, -9);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    maxAnisotropyRef.current = maxAnisotropy;
    setSceneVersion((v) => v + 1);

    // Reliable single-tap raycast on BOTH player animal figurines and their board squares
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let activeTap: {
      pointerId: number;
      x: number;
      y: number;
      time: number;
      pointerType: string;
    } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (!e.isPrimary || activeTap !== null) {
        activeTap = null;
        return;
      }
      activeTap = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
        pointerType: e.pointerType,
      };
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (activeTap && e.pointerId === activeTap.pointerId) {
        activeTap = null;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!activeTap || e.pointerId !== activeTap.pointerId) return;
      const tap = activeTap;
      activeTap = null;

      const dist = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
      const maxSlop = tap.pointerType === 'touch' ? 26 : 10;
      if (dist > maxSlop || performance.now() - tap.time > 650) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const activeP = propsRef.current.players[propsRef.current.currentPlayerIndex];
      if (!activeP || activeP.isBot) return;

      const modeNow = propsRef.current.gameMode;
      const selectable = propsRef.current.ludoSelectableTokens;

      const restoreFollowIfNeeded = () => {
        if (propsRef.current.cameraPreset === 'follow') {
          cameraMoveActiveRef.current = true;
        }
      };

      if (modeNow === 'ludo' && selectable.length > 0) {
        // 1) Direct hit on selectable player animal (or its generous hit collider)
        const selectableRoots: THREE.Object3D[] = [];
        selectable.forEach((tIdx) => {
          const actor = actorsRef.current.get(`${activeP.id}:t${tIdx}`);
          if (actor) selectableRoots.push(actor.model.root);
        });
        if (selectableRoots.length > 0) {
          const tokenHits = raycaster.intersectObjects(selectableRoots, true);
          if (tokenHits.length > 0) {
            let node: THREE.Object3D | null = tokenHits[0].object;
            while (node && node.userData.ludoTokenIndex === undefined) {
              node = node.parent;
            }
            if (node && typeof node.userData.ludoTokenIndex === 'number') {
              restoreFollowIfNeeded();
              propsRef.current.onClickLudoToken?.(node.userData.ludoTokenIndex);
              return;
            }
          }
        }

        // 2) Fallback: tap landed on the board square or yard pad of a selectable token
        if (raycaster.ray.intersectPlane(_boardPlane, _planeHit)) {
          const lColor = activeP.ludoColor ?? 'red';
          let bestToken: number | null = null;
          let bestDist = Infinity;
          selectable.forEach((tIdx) => {
            const step = activeP.ludoTokens[tIdx];
            const tilePos = getLudoTokenWorldPos(lColor, step, tIdx);
            const dx = Math.abs(_planeHit.x - tilePos.x);
            const dz = Math.abs(_planeHit.z - tilePos.z);
            const inside =
              step < 0
                ? Math.hypot(dx, dz) <= 0.62
                : dx <= LUDO_TILE_SIZE * 0.56 && dz <= LUDO_TILE_SIZE * 0.56;
            if (inside) {
              const d = dx * dx + dz * dz;
              if (d < bestDist) {
                bestDist = d;
                bestToken = tIdx;
              }
            }
          });
          if (bestToken !== null) {
            restoreFollowIfNeeded();
            propsRef.current.onClickLudoToken?.(bestToken);
            return;
          }
        }
        return;
      }

      // When awaiting roll: tapping either the active player's 3D animal OR its occupied square rolls!
      if (!propsRef.current.onTapPlayerOrSquare) return;

      const activeRoots: THREE.Object3D[] = [];
      if (modeNow === 'ludo') {
        activeP.ludoTokens.forEach((step, tIdx) => {
          if (step === 56) return;
          const actor = actorsRef.current.get(`${activeP.id}:t${tIdx}`);
          if (actor) activeRoots.push(actor.model.root);
        });
      } else {
        const actor = actorsRef.current.get(activeP.id);
        if (actor) activeRoots.push(actor.model.root);
      }

      if (activeRoots.length > 0 && raycaster.intersectObjects(activeRoots, true).length > 0) {
        restoreFollowIfNeeded();
        propsRef.current.onTapPlayerOrSquare();
        return;
      }

      if (raycaster.ray.intersectPlane(_boardPlane, _planeHit)) {
        if (modeNow === 'ludo') {
          const lColor = activeP.ludoColor ?? 'red';
          const hitLudoSquare = activeP.ludoTokens.some((step, tIdx) => {
            if (step === 56) return false;
            const tilePos = getLudoTokenWorldPos(lColor, step, tIdx);
            const dx = Math.abs(_planeHit.x - tilePos.x);
            const dz = Math.abs(_planeHit.z - tilePos.z);
            return step < 0
              ? Math.hypot(dx, dz) <= 0.62
              : dx <= LUDO_TILE_SIZE * 0.56 && dz <= LUDO_TILE_SIZE * 0.56;
          });
          if (hitLudoSquare) {
            restoreFollowIfNeeded();
            propsRef.current.onTapPlayerOrSquare();
          }
        } else if (modeNow === 'monopoly') {
          const layout = getMonopolySpaceLayout(activeP.position);
          const dx = _planeHit.x - layout.x;
          const dz = _planeHit.z - layout.z;
          const cos = Math.cos(-layout.rotY);
          const sin = Math.sin(-layout.rotY);
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (
            Math.abs(lx) <= layout.width * 0.54 &&
            Math.abs(lz) <= layout.depth * 0.54
          ) {
            restoreFollowIfNeeded();
            propsRef.current.onTapPlayerOrSquare();
          }
        } else {
          const sqPos = getSquareWorldPos(
            activeP.position,
            propsRef.current.totalSquares
          );
          const halfSq = getTileSize(propsRef.current.totalSquares) * 0.56;
          if (
            Math.abs(_planeHit.x - sqPos.x) <= halfSq &&
            Math.abs(_planeHit.z - sqPos.z) <= halfSq
          ) {
            restoreFollowIfNeeded();
            propsRef.current.onTapPlayerOrSquare();
          }
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const nextAspect = w / h;
      if (Math.abs(nextAspect - aspectRef.current) > 0.12) {
        cameraMoveActiveRef.current = true;
      }
      aspectRef.current = nextAspect;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      const {
        gameMode: modeNow,
        totalSquares: currTotalSquares,
        players: currPlayers,
        currentPlayerIndex: currIdx,
        activeTraversal: traversalNow,
        highlightedConnectionId: litConnId,
        winnerId: winId,
        cameraPreset: presetNow,
        monopolyOwnership: ownershipNow,
        monopolyNpcTask: npcTaskNow,
        monopolyPropEvents: propEventsNow,
        ludoSelectableTokens: selectableTokensNow,
      } = propsRef.current;

      const currSpan = getActiveBoardSpan(modeNow, currTotalSquares);
      const spanFactor = Math.max(currSpan.width, currSpan.depth) / 11.5;

      const activePlayer = currPlayers[currIdx];
      const activePlayerId = winId ? undefined : activePlayer?.id;

      // Update board highlights / character-matched occupied squares / Monopoly ownership
      snakesBoardRef.current?.setHighlightedConnection(litConnId);
      snakesBoardRef.current?.updateOccupiedSquares(currPlayers, activePlayerId);
      monopolyBoardRef.current?.updateOwnership(ownershipNow, currPlayers);
      monopolyBoardRef.current?.updateOccupiedSquares(currPlayers, activePlayerId);
      monopolyBoardRef.current?.updateAnimations(dt);
      ludoBoardRef.current?.updateOccupiedSquares(
        currPlayers,
        activePlayerId,
        selectableTokensNow
      );

      const resolvePropPlacePos = (
        place: MonopolyPropPlace,
        playerId: string | undefined,
        spaceIndex: number | undefined,
        out: THREE.Vector3
      ) => {
        if (place === 'player' && playerId) {
          const act = actorsRef.current.get(playerId);
          if (act) {
            out.copy(act.model.root.position);
            out.y = BOARD_SURFACE_Y;
            return;
          }
        }
        if (place === 'bank') {
          out.copy(getMonopolyNpcHomePos('banker'));
          out.y = BOARD_SURFACE_Y;
          return;
        }
        if (place === 'tax') {
          out.copy(getMonopolyNpcHomePos('tax'));
          out.y = BOARD_SURFACE_Y;
          return;
        }
        if (place === 'chance_deck') {
          out.set(2.05, BOARD_SURFACE_Y + 0.14, 2.05);
          return;
        }
        if (place === 'chest_deck') {
          out.set(-2.05, BOARD_SURFACE_Y + 0.14, -2.05);
          return;
        }
        if (place === 'free_parking') {
          out.copy(getMonopolySpaceWorldPos(20));
          return;
        }
        out.copy(getMonopolySpaceWorldPos(spaceIndex ?? 0));
      };

      // Update Monopoly Oversized Cash / Card Holding & Transfer Props
      if (modeNow === 'monopoly') {
        propEventsNow.forEach((ev) => {
          if (seenPropIdsRef.current.has(ev.id)) return;
          seenPropIdsRef.current.add(ev.id);
          const prop = buildMonopolyProp3D(
            ev.kind,
            maxAnisotropyRef.current,
            ev.accentColor,
            ev.labelText
          );
          resolvePropPlacePos(
            ev.fromType,
            ev.fromPlayerId,
            ev.fromSpaceIndex,
            _v1
          );
          prop.root.position.copy(_v1);
          scene.add(prop.root);
          activePropsRef.current.push({
            event: ev,
            prop,
            elapsed: 0,
            duration: 1.65,
          });
        });

        for (let i = activePropsRef.current.length - 1; i >= 0; i--) {
          const item = activePropsRef.current[i];
          item.elapsed += dt;
          const p = Math.min(1, item.elapsed / item.duration);
          const ev = item.event;

          resolvePropPlacePos(ev.fromType, ev.fromPlayerId, ev.fromSpaceIndex, _v1);
          resolvePropPlacePos(ev.toType, ev.toPlayerId, ev.toSpaceIndex, _v2);

          if (ev.fromType === 'player') {
            // Someone holds giant cash/card above themselves, then it gets taken & placed at destination
            if (p < 0.34) {
              const upT = Math.min(1, p / 0.14);
              const bob = Math.sin(p * Math.PI * 6) * 0.05;
              item.prop.root.position.set(_v1.x, _v1.y + 0.96 + bob, _v1.z);
              item.prop.root.scale.setScalar(THREE.MathUtils.lerp(0.25, 1.08, upT));
              item.prop.root.rotation.y = Math.sin(p * Math.PI * 2) * 0.35;
            } else if (p < 0.72) {
              const flyT = (p - 0.34) / 0.38;
              const smoothFly = flyT * flyT * (3 - 2 * flyT);
              _v3.lerpVectors(_v1, _v2, smoothFly);
              const toHeight = ev.toType === 'player' ? 0.98 : 0.42;
              const arcY =
                THREE.MathUtils.lerp(0.96, toHeight, smoothFly) +
                Math.sin(smoothFly * Math.PI) * 0.85;
              item.prop.root.position.set(_v3.x, _v3.y + arcY, _v3.z);
              item.prop.root.scale.setScalar(1.08);
              item.prop.root.rotation.y += dt * 2.8;
            } else {
              const placeT = (p - 0.72) / 0.28;
              const startH = ev.toType === 'player' ? 0.98 : 0.42;
              const dropEase = Math.min(1, placeT * 1.4);
              item.prop.root.position.set(
                _v2.x,
                _v2.y + THREE.MathUtils.lerp(startH, 0.06, dropEase),
                _v2.z
              );
              const shrink = placeT < 0.55 ? 1.04 : Math.max(0.01, (1 - placeT) / 0.45);
              item.prop.root.scale.setScalar(shrink);
            }
          } else {
            // Receiving card or cash from deck/bank/free parking: fly to holder, hold big, then put in place
            if (p < 0.32) {
              const flyT = p / 0.32;
              const smoothFly = flyT * flyT * (3 - 2 * flyT);
              _v3.lerpVectors(_v1, _v2, smoothFly);
              const arcY =
                THREE.MathUtils.lerp(0.18, 1.0, smoothFly) +
                Math.sin(smoothFly * Math.PI) * 0.75;
              item.prop.root.position.set(_v3.x, _v3.y + arcY, _v3.z);
              item.prop.root.scale.setScalar(THREE.MathUtils.lerp(0.45, 1.1, smoothFly));
              item.prop.root.rotation.y += dt * 3.0;
            } else if (p < 0.74) {
              const holdT = (p - 0.32) / 0.42;
              const bob = Math.sin(holdT * Math.PI * 3) * 0.06;
              item.prop.root.position.set(_v2.x, _v2.y + 1.0 + bob, _v2.z);
              item.prop.root.scale.setScalar(1.1);
              item.prop.root.rotation.y = Math.sin(holdT * Math.PI * 1.5) * 0.45;
            } else {
              const placeT = (p - 0.74) / 0.26;
              item.prop.root.position.set(
                _v2.x,
                _v2.y + THREE.MathUtils.lerp(1.0, 0.08, Math.min(1, placeT * 1.35)),
                _v2.z
              );
              const shrink = placeT < 0.55 ? 1.06 : Math.max(0.01, (1 - placeT) / 0.45);
              item.prop.root.scale.setScalar(shrink);
            }
          }

          if (p >= 1) {
            scene.remove(item.prop.root);
            item.prop.dispose();
            activePropsRef.current.splice(i, 1);
          }
        }
      }

      // Update Monopoly NPCs (Police Officer, Tax Collector, Banker)
      if (modeNow === 'monopoly') {
        if (npcTaskNow && npcTaskNow.id !== lastNpcTaskIdRef.current) {
          lastNpcTaskIdRef.current = npcTaskNow.id;
          const npc = npcsRef.current.get(npcTaskNow.role);
          if (npc) {
            const dest = getMonopolySpaceWorldPos(npcTaskNow.spaceIndex);
            npc.startPos.copy(npc.model.root.position);
            npc.effectKind = npcTaskNow.effectKind;
            const prisonerActor = npcTaskNow.playerId
              ? actorsRef.current.get(npcTaskNow.playerId)
              : undefined;

            if (npcTaskNow.role === 'banker') {
              if (npcTaskNow.effectKind === 'buy' || npcTaskNow.effectKind === 'unmortgage') {
                npc.model.setCarryProp('deed');
              } else {
                npc.model.setCarryProp('cash');
              }
            } else {
              npc.model.setCarryProp('none');
            }
            npc.model.carryGroup.position.set(0, 0.88, 0.22);

            if (
              npcTaskNow.role === 'police' &&
              npcTaskNow.effectKind === 'jail' &&
              prisonerActor
            ) {
              npc.prisonerId = npcTaskNow.playerId;
              npc.prisonerStartPos.copy(prisonerActor.model.root.position);
              npc.prisonerStartPos.y = BOARD_SURFACE_Y;

              const jailPos = getMonopolySpaceWorldPos(10);
              npc.prisonerEndPos.set(
                jailPos.x + 0.22,
                BOARD_SURFACE_Y,
                jailPos.z - 0.2
              );

              const dirX = npc.prisonerEndPos.x - npc.prisonerStartPos.x;
              const dirZ = npc.prisonerEndPos.z - npc.prisonerStartPos.z;
              const dist = Math.hypot(dirX, dirZ);
              let perpX = dist > 0.05 ? -dirZ / dist : 0.707;
              let perpZ = dist > 0.05 ? dirX / dist : 0.707;
              const midX = (npc.prisonerStartPos.x + npc.prisonerEndPos.x) * 0.5;
              const midZ = (npc.prisonerStartPos.z + npc.prisonerEndPos.z) * 0.5;
              if (perpX * -midX + perpZ * -midZ < 0) {
                perpX = -perpX;
                perpZ = -perpZ;
              }
              const sideGap = 0.48;
              npc.targetPos.set(
                npc.prisonerStartPos.x + perpX * sideGap,
                BOARD_SURFACE_Y,
                npc.prisonerStartPos.z + perpZ * sideGap
              );
              npc.escortPos.set(
                npc.prisonerEndPos.x + perpX * sideGap,
                BOARD_SURFACE_Y,
                npc.prisonerEndPos.z + perpZ * sideGap
              );
            } else if (npcTaskNow.role === 'banker' && prisonerActor) {
              npc.prisonerId = undefined;
              npc.targetPos.set(
                prisonerActor.model.root.position.x * 0.84,
                0.025,
                prisonerActor.model.root.position.z * 0.84
              );
            } else {
              npc.prisonerId = undefined;
              npc.targetPos.set(dest.x * 0.84, 0.025, dest.z * 0.84);
            }

            npc.walkPhase = 'to_target';
            npc.phaseT = 0;
          }
        }

        npcsRef.current.forEach((npc, role) => {
          if (npc.walkPhase === 'idle') {
            npc.model.popGroup.visible = false;
            npc.model.setCarryProp('none');
            npc.model.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 1.8)) * 0.018;
            npc.model.leftArm.rotation.x = 0;
            npc.model.rightArm.rotation.x = 0;
            npc.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
              npc.model.bodyGroup.rotation.y,
              Math.atan2(-npc.model.homePos.x, -npc.model.homePos.z),
              6,
              dt
            );
            return;
          }

          const isCarryingProp = npc.model.carryGroup.visible;

          if (npc.walkPhase === 'to_target') {
            npc.phaseT = Math.min(1, npc.phaseT + dt / 0.5);
            npc.model.root.position.lerpVectors(npc.startPos, npc.targetPos, npc.phaseT);
            const walkWave = Math.sin(npc.phaseT * Math.PI * 8);
            npc.model.bodyGroup.position.y = Math.abs(walkWave) * 0.09;
            if (isCarryingProp) {
              npc.model.leftArm.rotation.x = -1.25;
              npc.model.rightArm.rotation.x = -1.25;
              npc.model.carryGroup.position.y = 0.88 + Math.abs(walkWave) * 0.04;
            } else {
              npc.model.leftArm.rotation.x = walkWave * 0.65;
              npc.model.rightArm.rotation.x = -walkWave * 0.65;
            }
            const dx = npc.targetPos.x - npc.startPos.x;
            const dz = npc.targetPos.z - npc.startPos.z;
            if (Math.hypot(dx, dz) > 0.02) {
              npc.model.bodyGroup.rotation.y = Math.atan2(dx, dz);
            }
            if (npc.phaseT >= 1) {
              npc.walkPhase = 'act';
              npc.phaseT = 0;
            }
          } else if (npc.walkPhase === 'act') {
            npc.phaseT = Math.min(1, npc.phaseT + dt / 0.5);
            npc.model.popGroup.visible = role === 'police';
            npc.model.popGroup.position.y = 1.0 + Math.sin(npc.phaseT * Math.PI) * 0.42;
            npc.model.popGroup.rotation.y = elapsed * 5;
            npc.model.bodyGroup.position.y = Math.abs(Math.sin(npc.phaseT * Math.PI * 3)) * 0.12;

            if (role === 'tax') {
              // Tax Collector grabs oversized cash bundle from the player!
              if (npc.phaseT > 0.35) {
                npc.model.setCarryProp('cash');
                npc.model.carryGroup.position.y = THREE.MathUtils.lerp(
                  0.45,
                  0.92,
                  (npc.phaseT - 0.35) / 0.65
                );
              }
              npc.model.leftArm.rotation.x = -1.1;
              npc.model.rightArm.rotation.x = -1.1;
            } else if (role === 'banker') {
              // Banker lowers carried Cash / Deed onto the player's / tile's place!
              npc.model.carryGroup.position.y = THREE.MathUtils.lerp(0.88, 0.28, npc.phaseT);
              npc.model.carryGroup.position.z = THREE.MathUtils.lerp(0.22, 0.45, npc.phaseT);
              npc.model.leftArm.rotation.x = THREE.MathUtils.lerp(-1.25, -0.45, npc.phaseT);
              npc.model.rightArm.rotation.x = THREE.MathUtils.lerp(-1.25, -0.45, npc.phaseT);
            } else {
              npc.model.leftArm.rotation.x = -0.6;
              npc.model.rightArm.rotation.x = -0.6;
            }

            if (npc.prisonerId) {
              const pdx = npc.prisonerStartPos.x - npc.model.root.position.x;
              const pdz = npc.prisonerStartPos.z - npc.model.root.position.z;
              if (Math.hypot(pdx, pdz) > 0.01) {
                npc.model.bodyGroup.rotation.y = Math.atan2(pdx, pdz);
              }
            }
            if (npc.phaseT >= 1) {
              npc.model.popGroup.visible = false;
              npc.model.carryGroup.position.set(0, 0.88, 0.22);
              if (role === 'banker') {
                if (npc.effectKind === 'buy' || npc.effectKind === 'unmortgage') {
                  npc.model.setCarryProp('cash');
                } else if (npc.effectKind === 'mortgage') {
                  npc.model.setCarryProp('deed');
                } else {
                  npc.model.setCarryProp('none');
                }
              }
              npc.startPos.copy(npc.model.root.position);
              if (npc.prisonerId) {
                npc.walkPhase = 'escort_jail';
              } else {
                npc.walkPhase = 'return';
              }
              npc.phaseT = 0;
            }
          } else if (npc.walkPhase === 'escort_jail') {
            npc.phaseT = Math.min(1, npc.phaseT + dt / 1.05);
            npc.model.root.position.lerpVectors(npc.startPos, npc.escortPos, npc.phaseT);
            const walkWave = Math.sin(npc.phaseT * Math.PI * 12);
            npc.model.bodyGroup.position.y = Math.abs(walkWave) * 0.085;
            npc.model.leftArm.rotation.x = walkWave * 0.65;
            npc.model.rightArm.rotation.x = -walkWave * 0.65;
            const dx = npc.escortPos.x - npc.startPos.x;
            const dz = npc.escortPos.z - npc.startPos.z;
            if (Math.hypot(dx, dz) > 0.02) {
              npc.model.bodyGroup.rotation.y = Math.atan2(dx, dz);
            }
            if (npc.phaseT >= 1) {
              if (npc.prisonerId) {
                const prisonerActor = actorsRef.current.get(npc.prisonerId);
                if (prisonerActor) {
                  prisonerActor.lastKey = '10:1';
                  prisonerActor.startPos.copy(npc.prisonerEndPos);
                  prisonerActor.endPos.copy(npc.prisonerEndPos);
                  prisonerActor.hopProgress = 1;
                }
              }
              npc.prisonerId = undefined;
              npc.startPos.copy(npc.model.root.position);
              npc.walkPhase = 'return';
              npc.phaseT = 0;
            }
          } else if (npc.walkPhase === 'return') {
            npc.phaseT = Math.min(1, npc.phaseT + dt / 0.65);
            npc.model.root.position.lerpVectors(npc.startPos, npc.model.homePos, npc.phaseT);
            const walkWave = Math.sin(npc.phaseT * Math.PI * 8);
            npc.model.bodyGroup.position.y = Math.abs(walkWave) * 0.08;
            if (npc.model.carryGroup.visible) {
              // Put carried cash/deed down into place as NPC arrives back home
              npc.model.leftArm.rotation.x = -1.2;
              npc.model.rightArm.rotation.x = -1.2;
              npc.model.carryGroup.position.y =
                npc.phaseT > 0.72
                  ? THREE.MathUtils.lerp(0.88, 0.25, (npc.phaseT - 0.72) / 0.28)
                  : 0.88 + Math.abs(walkWave) * 0.04;
            } else {
              npc.model.leftArm.rotation.x = walkWave * 0.55;
              npc.model.rightArm.rotation.x = -walkWave * 0.55;
            }
            const dx = npc.model.homePos.x - npc.startPos.x;
            const dz = npc.model.homePos.z - npc.startPos.z;
            if (Math.hypot(dx, dz) > 0.02) {
              npc.model.bodyGroup.rotation.y = Math.atan2(dx, dz);
            }
            if (npc.phaseT >= 1) {
              npc.model.setCarryProp('none');
              npc.model.carryGroup.position.set(0, 0.88, 0.22);
              npc.walkPhase = 'idle';
              npc.phaseT = 0;
            }
          }
        });
      }

      if (modeNow === 'ludo') {
        // Group tokens sharing same track/home square
        const ludoCellGroups = new Map<string, Array<{ p: Player; tokenIdx: number }>>();
        currPlayers.forEach((p) => {
          const lColor = p.ludoColor ?? 'red';
          p.ludoTokens.forEach((step, tokenIdx) => {
            if (step < 0 || step === 56) return;
            const key =
              step <= 50
                ? `outer:${(LUDO_COLORS[lColor].startTrackIndex + step) % 52}`
                : `lane:${lColor}:${step}`;
            const arr = ludoCellGroups.get(key) || [];
            arr.push({ p, tokenIdx });
            ludoCellGroups.set(key, arr);
          });
        });

        currPlayers.forEach((p) => {
          const lColor = p.ludoColor ?? 'red';
          const isPlayerTurn = activePlayer?.id === p.id && !winId && !p.finishRank;
          const isFirstPlace = p.finishRank === 1 || winId === p.id;
          const isFinalWinner = winId === p.id;

          p.ludoTokens.forEach((step, tokenIdx) => {
            const actor = actorsRef.current.get(`${p.id}:t${tokenIdx}`);
            if (!actor) return;

            const isSelectable =
              isPlayerTurn && selectableTokensNow.includes(tokenIdx);
            const isHighlighted =
              selectableTokensNow.length > 0 ? isSelectable : isPlayerTurn && step !== 56;

            actor.model.setActive(isHighlighted);
            actor.model.setWinner(isFirstPlace && step === 56);

            if (isHighlighted) {
              actor.model.ringMesh.rotation.z = elapsed * 1.8;
              const pulseScale = isSelectable
                ? 1.15 + Math.sin(elapsed * 7) * 0.16
                : 1 + Math.sin(elapsed * 4.5) * 0.1;
              actor.model.ringMesh.scale.set(pulseScale, pulseScale, 1);
            }

            const basePos = getLudoTokenWorldPos(lColor, step, tokenIdx);
            let dx = 0;
            let dz = 0;
            if (step >= 0 && step <= 55) {
              const key =
                step <= 50
                  ? `outer:${(LUDO_COLORS[lColor].startTrackIndex + step) % 52}`
                  : `lane:${lColor}:${step}`;
              const group = ludoCellGroups.get(key) || [];
              const idxInCell = Math.max(
                0,
                group.findIndex((g) => g.p.id === p.id && g.tokenIdx === tokenIdx)
              );
              const off = getLudoClusterOffset(idxInCell, group.length);
              dx = off.dx;
              dz = off.dz;
            }

            const desiredX = basePos.x + dx;
            const desiredY = basePos.y;
            const desiredZ = basePos.z + dz;
            const stepKey = `${step}`;

            if (actor.lastKey !== stepKey) {
              actor.lastKey = stepKey;
              actor.startPos.copy(actor.model.root.position);
              actor.endPos.set(desiredX, desiredY, desiredZ);
              actor.hopProgress = 0;
              const mvDx = actor.endPos.x - actor.startPos.x;
              const mvDz = actor.endPos.z - actor.startPos.z;
              if (Math.hypot(mvDx, mvDz) > 0.02) {
                actor.yaw = Math.atan2(mvDx, mvDz);
              }
            } else {
              actor.endPos.set(desiredX, desiredY, desiredZ);
            }

            if (actor.hopProgress < 1) {
              actor.model.bodyGroup.position.y = 0;
              actor.hopProgress = Math.min(1, actor.hopProgress + dt / 0.145);
              const t = actor.hopProgress;
              actor.model.root.position.x = THREE.MathUtils.lerp(
                actor.startPos.x,
                actor.endPos.x,
                t
              );
              actor.model.root.position.z = THREE.MathUtils.lerp(
                actor.startPos.z,
                actor.endPos.z,
                t
              );
              actor.model.root.position.y =
                THREE.MathUtils.lerp(actor.startPos.y, actor.endPos.y, t) +
                Math.sin(t * Math.PI) * 0.52;

              const stretch = 1 + Math.sin(t * Math.PI) * 0.14;
              const squeeze = 1 / Math.sqrt(stretch);
              actor.model.bodyGroup.scale.set(squeeze, stretch, squeeze);
              actor.model.bodyGroup.rotation.y = actor.yaw;
              actor.model.bodyGroup.rotation.z = 0;
            } else {
              actor.model.root.position.x = THREE.MathUtils.damp(
                actor.model.root.position.x,
                actor.endPos.x,
                12,
                dt
              );
              actor.model.root.position.y = THREE.MathUtils.damp(
                actor.model.root.position.y,
                actor.endPos.y,
                12,
                dt
              );
              actor.model.root.position.z = THREE.MathUtils.damp(
                actor.model.root.position.z,
                actor.endPos.z,
                12,
                dt
              );

              if (isFinalWinner && step === 56) {
                const jump = Math.abs(Math.sin(elapsed * 5.2 + tokenIdx)) * 0.36;
                actor.model.bodyGroup.position.y = jump;
                actor.model.bodyGroup.rotation.y = elapsed * 2.2;
                actor.model.bodyGroup.rotation.z = 0;
              } else if (isSelectable) {
                const wave = Math.abs(Math.sin(elapsed * 5.4 + tokenIdx * 0.5));
                actor.model.bodyGroup.position.y = Math.pow(wave, 0.78) * 0.52;
                actor.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
                  actor.model.bodyGroup.rotation.y,
                  0,
                  6,
                  dt
                );
                actor.model.bodyGroup.rotation.z = Math.sin(elapsed * 5.4) * 0.08;
              } else if (isHighlighted && selectableTokensNow.length === 0) {
                const wave = Math.abs(Math.sin(elapsed * 4.2 + tokenIdx * 0.4));
                actor.model.bodyGroup.position.y = Math.pow(wave, 0.8) * 0.34;
                actor.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
                  actor.model.bodyGroup.rotation.y,
                  0,
                  6,
                  dt
                );
                actor.model.bodyGroup.rotation.z = 0;
              } else {
                actor.model.bodyGroup.position.y = THREE.MathUtils.damp(
                  actor.model.bodyGroup.position.y,
                  0,
                  14,
                  dt
                );
                actor.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
                  actor.model.bodyGroup.rotation.y,
                  0,
                  6,
                  dt
                );
                actor.model.bodyGroup.rotation.z = 0;
              }
              actor.model.bodyGroup.scale.set(
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.x, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.y, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.z, 1, 14, dt)
              );
            }
          });
        });
      } else {
        // Snakes & Ladders / Slides & Ladders / Monopoly
        const currTileScale =
          modeNow === 'monopoly' ? 1.2 : getTileScale(currTotalSquares) * 1.24;
        const cellGroups = new Map<number, Player[]>();
        currPlayers.forEach((p) => {
          if (p.bankrupt) return;
          if (traversalNow && traversalNow.playerId === p.id) return;
          const arr = cellGroups.get(p.position) || [];
          arr.push(p);
          cellGroups.set(p.position, arr);
        });

        const policeNpc = modeNow === 'monopoly' ? npcsRef.current.get('police') : undefined;

        currPlayers.forEach((p) => {
          const actor = actorsRef.current.get(p.id);
          if (!actor) return;

          if (p.bankrupt) {
            actor.model.root.visible = false;
            return;
          }
          actor.model.root.visible = true;

          const isEscortingThisPlayer = Boolean(
            policeNpc &&
              policeNpc.prisonerId === p.id &&
              (policeNpc.walkPhase === 'to_target' ||
                policeNpc.walkPhase === 'act' ||
                policeNpc.walkPhase === 'escort_jail')
          );
          const isOrangeArrest = Boolean(
            policeNpc &&
              policeNpc.prisonerId === p.id &&
              ((policeNpc.walkPhase === 'act' && policeNpc.phaseT >= 0.35) ||
                policeNpc.walkPhase === 'escort_jail')
          );

          const isActive = activePlayer?.id === p.id && !winId && !p.finishRank;
          const isFirstPlace = p.finishRank === 1 || winId === p.id;
          const isFinalWinner = winId === p.id;
          actor.model.setActive(isActive);
          actor.model.setWinner(isFirstPlace);
          actor.model.setJailed(modeNow === 'monopoly' && (Boolean(p.inJail) || isOrangeArrest));

          if (isActive) {
            actor.model.ringMesh.rotation.z = elapsed * 1.4;
            const pulseScale = 1 + Math.sin(elapsed * 5) * 0.12;
            actor.model.ringMesh.scale.set(pulseScale, pulseScale, 1);
          }

          const baseNameY = isFirstPlace ? 1.24 : 1.08;

          if (isEscortingThisPlayer && policeNpc) {
            actor.model.bodyGroup.scale.set(1, 1, 1);
            if (policeNpc.walkPhase === 'escort_jail') {
              actor.model.root.position.lerpVectors(
                policeNpc.prisonerStartPos,
                policeNpc.prisonerEndPos,
                policeNpc.phaseT
              );
              const walkBob = Math.abs(Math.sin(policeNpc.phaseT * Math.PI * 12 + 0.35)) * 0.08;
              actor.model.root.position.y = BOARD_SURFACE_Y;
              actor.model.bodyGroup.position.y = walkBob;
              actor.model.nameSprite.position.y = baseNameY + walkBob;
              const dx = policeNpc.prisonerEndPos.x - policeNpc.prisonerStartPos.x;
              const dz = policeNpc.prisonerEndPos.z - policeNpc.prisonerStartPos.z;
              if (Math.hypot(dx, dz) > 0.02) {
                actor.yaw = Math.atan2(dx, dz);
              }
              actor.model.bodyGroup.rotation.y = actor.yaw;
              actor.model.bodyGroup.rotation.z = Math.sin(policeNpc.phaseT * Math.PI * 12) * 0.08;
              if (policeNpc.phaseT >= 0.8) {
                actor.lastKey = '10:1';
                actor.startPos.copy(actor.model.root.position);
                actor.endPos.copy(policeNpc.prisonerEndPos);
                actor.hopProgress = 1;
              }
            } else {
              actor.model.root.position.copy(policeNpc.prisonerStartPos);
              actor.model.bodyGroup.position.y =
                policeNpc.walkPhase === 'act'
                  ? Math.abs(Math.sin(policeNpc.phaseT * Math.PI * 3)) * 0.1
                  : 0;
              actor.model.nameSprite.position.y = baseNameY + actor.model.bodyGroup.position.y;
              const pdx = policeNpc.model.root.position.x - actor.model.root.position.x;
              const pdz = policeNpc.model.root.position.z - actor.model.root.position.z;
              if (Math.hypot(pdx, pdz) > 0.02) {
                actor.model.bodyGroup.rotation.y = Math.atan2(pdx, pdz);
              }
              actor.model.bodyGroup.rotation.z =
                policeNpc.walkPhase === 'act' ? Math.sin(elapsed * 20) * 0.07 : 0;
            }
            return;
          }

          if (
            modeNow !== 'monopoly' &&
            traversalNow &&
            traversalNow.playerId === p.id
          ) {
            actor.model.bodyGroup.position.y = 0;
            actor.model.nameSprite.position.y = baseNameY;
            const conn = traversalNow.connection;
            const t = traversalNow.progress;

            if (conn.type === 'ladder') {
              const pt = evalLadder3D(conn.from, conn.to, t, currTotalSquares);
              actor.model.root.position.set(
                pt.x,
                pt.y + 0.05 * currTileScale,
                pt.z
              );
              const nextPt = evalLadder3D(
                conn.from,
                conn.to,
                Math.min(1, t + 0.05),
                currTotalSquares
              );
              const dx = nextPt.x - pt.x;
              const dz = nextPt.z - pt.z;
              if (Math.hypot(dx, dz) > 0.001) {
                actor.yaw = Math.atan2(dx, dz);
              }
              actor.model.bodyGroup.rotation.y = actor.yaw;
              actor.model.bodyGroup.rotation.z = Math.sin(t * Math.PI * 8) * 0.14;
              actor.model.bodyGroup.scale.set(1, 1, 1);
            } else {
              const cacheKey = `${currTotalSquares}:${conn.id}`;
              let curve = curveCacheRef.current.get(cacheKey);
              if (!curve) {
                curve =
                  conn.type === 'slide'
                    ? createSlideCurve3D(conn.from, conn.to, currTotalSquares)
                    : createSnakeCurve3D(conn.from, conn.to, currTotalSquares);
                curveCacheRef.current.set(cacheKey, curve);
              }
              const pt = curve.getPointAt(t);
              const tangent = curve.getTangentAt(t);
              actor.model.root.position.set(
                pt.x,
                pt.y + (conn.type === 'slide' ? 0.02 : 0.08) * currTileScale,
                pt.z
              );
              actor.yaw = Math.atan2(tangent.x, tangent.z);
              actor.model.bodyGroup.rotation.y = actor.yaw;
              actor.model.bodyGroup.rotation.z =
                conn.type === 'slide'
                  ? Math.sin(t * Math.PI * 3) * 0.12
                  : Math.sin(t * Math.PI * 5) * 0.18;
              actor.model.bodyGroup.scale.set(1, 1, 1);
            }

            actor.lastKey = `${conn.to}:0`;
            actor.startPos.copy(actor.model.root.position);
            actor.endPos.copy(actor.model.root.position);
            actor.hopProgress = 1;
            return;
          }

          const sqGroup = cellGroups.get(p.position) || [p];
          const idxInCell = Math.max(0, sqGroup.findIndex((item) => item.id === p.id));
          const offset = getWorldClusterOffset(
            idxInCell,
            sqGroup.length,
            modeNow === 'monopoly' ? 100 : currTotalSquares
          );
          const sqWorld = getPlayerBaseWorldPos(modeNow, p, currTotalSquares);
          const desiredX = sqWorld.x + offset.dx;
          const desiredZ = sqWorld.z + offset.dz;
          const nextKey = `${p.position}:${p.inJail ? 1 : 0}`;

          if (actor.lastKey !== nextKey) {
            actor.lastKey = nextKey;
            actor.startPos.copy(actor.model.root.position);
            actor.startPos.y = BOARD_SURFACE_Y;
            actor.endPos.set(desiredX, BOARD_SURFACE_Y, desiredZ);
            actor.hopProgress = 0;

            const dx = actor.endPos.x - actor.startPos.x;
            const dz = actor.endPos.z - actor.startPos.z;
            if (Math.hypot(dx, dz) > 0.02) {
              actor.yaw = Math.atan2(dx, dz);
            }
          } else {
            actor.endPos.set(desiredX, BOARD_SURFACE_Y, desiredZ);
          }

          if (actor.hopProgress < 1) {
            actor.model.bodyGroup.position.y = 0;
            actor.model.nameSprite.position.y = baseNameY;
            actor.hopProgress = Math.min(1, actor.hopProgress + dt / 0.145);
            const t = actor.hopProgress;
            actor.model.root.position.x = THREE.MathUtils.lerp(
              actor.startPos.x,
              actor.endPos.x,
              t
            );
            actor.model.root.position.z = THREE.MathUtils.lerp(
              actor.startPos.z,
              actor.endPos.z,
              t
            );
            actor.model.root.position.y =
              BOARD_SURFACE_Y +
              Math.sin(t * Math.PI) * 0.62 * Math.max(0.75, currTileScale);

            const stretch = 1 + Math.sin(t * Math.PI) * 0.14;
            const squeeze = 1 / Math.sqrt(stretch);
            actor.model.bodyGroup.scale.set(squeeze, stretch, squeeze);
            actor.model.bodyGroup.rotation.y = actor.yaw;
            actor.model.bodyGroup.rotation.z = 0;
          } else {
            actor.model.root.position.x = THREE.MathUtils.damp(
              actor.model.root.position.x,
              actor.endPos.x,
              12,
              dt
            );
            actor.model.root.position.z = THREE.MathUtils.damp(
              actor.model.root.position.z,
              actor.endPos.z,
              12,
              dt
            );

            if (isFinalWinner) {
              const jump = Math.abs(Math.sin(elapsed * 5.2)) * 0.42;
              actor.model.root.position.y = BOARD_SURFACE_Y;
              actor.model.bodyGroup.position.y = jump;
              actor.model.nameSprite.position.y = baseNameY + jump;
              actor.model.bodyGroup.rotation.y = elapsed * 2.2;
              actor.model.bodyGroup.rotation.z = 0;
              actor.model.bodyGroup.scale.set(
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.x, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.y, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.z, 1, 14, dt)
              );
            } else if (isActive) {
              const wave = Math.abs(Math.sin(elapsed * 4.4));
              const jump = Math.pow(wave, 0.78) * 0.48;
              actor.model.root.position.y = BOARD_SURFACE_Y;
              actor.model.bodyGroup.position.y = jump;
              actor.model.nameSprite.position.y = baseNameY + jump;
              actor.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
                actor.model.bodyGroup.rotation.y,
                0,
                6,
                dt
              );
              actor.model.bodyGroup.rotation.z = Math.sin(elapsed * 4.4) * 0.06;
              const stretch = 1 + wave * 0.09;
              const squeeze = 1 / Math.sqrt(stretch);
              actor.model.bodyGroup.scale.set(squeeze, stretch, squeeze);
            } else {
              actor.model.root.position.y = BOARD_SURFACE_Y;
              actor.model.bodyGroup.position.y = THREE.MathUtils.damp(
                actor.model.bodyGroup.position.y,
                0,
                14,
                dt
              );
              actor.model.nameSprite.position.y = THREE.MathUtils.damp(
                actor.model.nameSprite.position.y,
                baseNameY,
                14,
                dt
              );
              actor.model.bodyGroup.rotation.y = THREE.MathUtils.damp(
                actor.model.bodyGroup.rotation.y,
                0,
                6,
                dt
              );
              actor.model.bodyGroup.rotation.z = 0;
              actor.model.bodyGroup.scale.set(
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.x, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.y, 1, 14, dt),
                THREE.MathUtils.damp(actor.model.bodyGroup.scale.z, 1, 14, dt)
              );
            }
          }
        });
      }

      // Camera Preset Damping (shared camera orientation across all players, following active turn)
      const currAspect = aspectRef.current;
      const followPullback =
        currAspect < 1.0 ? Math.min(1.45, 1.0 / Math.max(0.65, currAspect)) : 1;
      const selectableNow = propsRef.current.ludoSelectableTokens;
      const followSubject = activePlayer;

      if (presetNow === 'follow' && followSubject) {
        const subjectSelectable =
          modeNow === 'ludo' && selectableNow.length >= 2;

        if (subjectSelectable) {
          // Frame ALL movable Ludo tokens simultaneously (e.g. rolled 6 with 2-4 choices)
          const pts: THREE.Vector3[] = [];
          let sumX = 0;
          let sumZ = 0;
          for (const tIdx of selectableNow) {
            const act = actorsRef.current.get(`${followSubject.id}:t${tIdx}`);
            if (!act) continue;
            pts.push(act.model.root.position);
            sumX += act.model.root.position.x;
            sumZ += act.model.root.position.z;
          }

          if (pts.length >= 2) {
            const cx = sumX / pts.length;
            const cz = sumZ / pts.length;
            let maxScreenW = 1.5;
            let maxScreenD = 1.5;
            for (const p of pts) {
              const localW = Math.abs(p.x - cx) + 1.5;
              const localD = Math.abs(p.z - cz) + 1.5;
              if (localW > maxScreenW) maxScreenW = localW;
              if (localD > maxScreenD) maxScreenD = localD;
            }

            const tanHalfV = Math.tan(THREE.MathUtils.degToRad(21));
            const tanHalfH = tanHalfV * Math.max(0.4, currAspect);
            const baseDist = 11.7 * (0.88 + 0.12 * spanFactor) * followPullback;
            const fitXDist = (maxScreenW * 1.24) / tanHalfH;
            const fitZDist = (maxScreenD * 1.05) / tanHalfV;
            const neededDist = Math.min(36, Math.max(baseDist, fitXDist, fitZDist));

            controls.target.x = THREE.MathUtils.damp(controls.target.x, cx, 6, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.35, 6, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, cz, 6, dt);

            if (cameraMoveActiveRef.current) {
              _v2.set(cx * 0.62, neededDist * 0.76, cz * 0.62 + neededDist * 0.65);
              camera.position.x = THREE.MathUtils.damp(camera.position.x, _v2.x, 5.5, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, _v2.y, 5.5, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, _v2.z, 5.5, dt);
            }
          }
        } else {
          let followActor: ActorAnimState | undefined;
          if (modeNow === 'ludo') {
            let bestIdx = 0;
            let bestStep = -2;
            followSubject.ludoTokens.forEach((st, tIdx) => {
              if (st < 56 && st > bestStep) {
                bestStep = st;
                bestIdx = tIdx;
              }
            });
            followActor = actorsRef.current.get(`${followSubject.id}:t${bestIdx}`);
          } else {
            followActor = actorsRef.current.get(followSubject.id);
          }

          if (followActor) {
            _v1.copy(followActor.model.root.position);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _v1.x, 6, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.35, 6, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _v1.z, 6, dt);
            if (cameraMoveActiveRef.current) {
              _v2.set(
                _v1.x * 0.72,
                8.6 * (0.88 + 0.12 * spanFactor) * followPullback,
                _v1.z * 0.72 + 8.0 * (0.88 + 0.12 * spanFactor) * followPullback
              );
              camera.position.x = THREE.MathUtils.damp(camera.position.x, _v2.x, 5.5, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, _v2.y, 5.5, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, _v2.z, 5.5, dt);
            }
          }
        }
      } else if (cameraMoveActiveRef.current && presetNow !== 'follow') {
        const view = getPresetViews(modeNow, currTotalSquares, currAspect)[presetNow];
        camera.position.x = THREE.MathUtils.damp(camera.position.x, view.pos[0], 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, view.pos[1], 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, view.pos[2], 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, view.target[0], 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, view.target[1], 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, view.target[2], 6, dt);

        const distPos = camera.position.distanceTo(_v1.set(...view.pos));
        const distTarget = controls.target.distanceTo(_v2.set(...view.target));
        if (distPos < 0.03 && distTarget < 0.03) {
          cameraMoveActiveRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      actorsRef.current.forEach((actor) => {
        scene.remove(actor.model.root);
        actor.model.dispose();
      });
      actorsRef.current.clear();

      disposeActiveBoards(scene);
      sceneRef.current = null;
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#EAE3D5] p-6 text-center">
        <div className="max-w-md rounded-2xl bg-[#FAF8F3] border border-[#D7CFC1] p-6">
          <h2 className="font-display text-lg font-bold text-[#1F2421]">
            3D View Unavailable
          </h2>
          <p className="mt-2 text-sm text-[#5A605C]">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative cursor-grab active:cursor-grabbing select-none"
      aria-label={`Interactive 3D ${gameMode} board`}
    />
  );
};
