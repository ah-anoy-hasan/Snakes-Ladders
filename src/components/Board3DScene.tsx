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
  getWorldClusterOffset,
} from '../data/board';
import { buildBoard3D, BuiltBoard3D } from '../three/boardBuilder';
import { buildCharacter3D, BuiltCharacter3D } from '../three/characterBuilder';
import {
  buildDice3D,
  BuiltDice3D,
  getTargetEulerForDiceFace,
} from '../three/diceBuilder';
import { ActiveTraversal, GameMode, Player } from '../types/game';

export type CameraPreset = 'overview' | 'follow' | 'top';

interface Board3DSceneProps {
  gameMode: GameMode;
  totalSquares: number;
  players: Player[];
  currentPlayerIndex: number;
  diceValue: number;
  isRolling: boolean;
  activeTraversal: ActiveTraversal | null;
  highlightedConnectionId: string | null;
  winnerId: string | null;
  cameraPreset: CameraPreset;
  onUserCameraControl?: () => void;
  onClickDice?: () => void;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();

interface ActorAnimState {
  model: BuiltCharacter3D;
  lastSquare: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  hopProgress: number; // 0..1 when hopping, 1 when settled
  yaw: number;
  squash: number;
}

function getPresetViews(
  totalSquares: number,
  aspect: number = 1.4
): Record<
  Exclude<CameraPreset, 'follow'>,
  { pos: [number, number, number]; target: [number, number, number] }
> {
  const { width, depth } = getBoardSpan(totalSquares);
  const spanFactor = Math.max(width, depth) / 11.5;
  const aspectPullback =
    aspect < 1.15 ? Math.min(1.88, 1.15 / Math.max(0.54, aspect)) : 1;
  const scale = spanFactor * aspectPullback;
  const isNarrow = aspect < 1.05;

  return {
    overview: {
      pos: [(isNarrow ? 0.35 : 0.5) * scale, 11.8 * scale, 12.8 * scale],
      target: [(isNarrow ? 0.25 : 0.4) * spanFactor, 0, 0.2 * spanFactor],
    },
    top: {
      pos: [0, 16.5 * scale, 1.0 * scale],
      target: [0, 0, 0],
    },
  };
}

export const Board3DScene: React.FC<Board3DSceneProps> = ({
  gameMode,
  totalSquares,
  players,
  currentPlayerIndex,
  diceValue,
  isRolling,
  activeTraversal,
  highlightedConnectionId,
  winnerId,
  cameraPreset,
  onUserCameraControl,
  onClickDice,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Synced mutable state refs for the long-lived Three.js animation loop
  const propsRef = useRef({
    gameMode,
    totalSquares,
    players,
    currentPlayerIndex,
    diceValue,
    isRolling,
    activeTraversal,
    highlightedConnectionId,
    winnerId,
    cameraPreset,
    onUserCameraControl,
    onClickDice,
  });
  propsRef.current = {
    gameMode,
    totalSquares,
    players,
    currentPlayerIndex,
    diceValue,
    isRolling,
    activeTraversal,
    highlightedConnectionId,
    winnerId,
    cameraPreset,
    onUserCameraControl,
    onClickDice,
  };

  // Trigger camera glide whenever preset or board size changes explicitly
  const cameraMoveActiveRef = useRef<boolean>(true);
  useEffect(() => {
    cameraMoveActiveRef.current = true;
  }, [cameraPreset, totalSquares]);

  // Refs for actors, board, dice, lighting & viewport aspect
  const actorsRef = useRef<Map<string, ActorAnimState>>(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const boardRef = useRef<BuiltBoard3D | null>(null);
  const dice3DRef = useRef<BuiltDice3D | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const aspectRef = useRef<number>(1.4);
  const maxAnisotropyRef = useRef<number>(1);
  const curveCacheRef = useRef<Map<string, THREE.CatmullRomCurve3>>(new Map());

  // Rebuild 3D board and adjust dice + shadow bounds when gameMode or totalSquares changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !boardRef.current) return;
    curveCacheRef.current.clear();
    scene.remove(boardRef.current.root);
    boardRef.current.dispose();

    const nextBoard = buildBoard3D(
      maxAnisotropyRef.current,
      gameMode,
      totalSquares
    );
    boardRef.current = nextBoard;
    scene.add(nextBoard.root);

    const span = getBoardSpan(totalSquares);
    if (dice3DRef.current) {
      dice3DRef.current.root.position.set(
        span.width / 2 + 0.52 + 0.95,
        0,
        span.depth / 2 - 2.15
      );
    }
    if (keyLightRef.current) {
      const d = Math.max(10, Math.max(span.width, span.depth) * 0.72 + 2);
      keyLightRef.current.shadow.camera.left = -d;
      keyLightRef.current.shadow.camera.right = d;
      keyLightRef.current.shadow.camera.top = d;
      keyLightRef.current.shadow.camera.bottom = -d;
      keyLightRef.current.shadow.camera.updateProjectionMatrix();
    }
  }, [gameMode, totalSquares]);

  // Sync player roster or board size changes (e.g., Play Again, new player count, or block size)
  const rosterSignature = players
    .map((p) => `${p.id}:${p.characterId}:${p.name}`)
    .join('|');

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Dispose previous actors
    actorsRef.current.forEach((actor) => {
      scene.remove(actor.model.root);
      actor.model.dispose();
    });
    actorsRef.current.clear();

    const total = players.length;
    const tileScale = getTileScale(totalSquares);
    players.forEach((p, idx) => {
      const model = buildCharacter3D(p.characterId, p.name);
      model.root.scale.setScalar(tileScale);
      const basePos = getSquareWorldPos(p.position, totalSquares);
      const offset = getWorldClusterOffset(idx, total, totalSquares);
      const startPos = new THREE.Vector3(
        basePos.x + offset.dx,
        BOARD_SURFACE_Y,
        basePos.z + offset.dz
      );
      model.root.position.copy(startPos);
      scene.add(model.root);

      actorsRef.current.set(p.id, {
        model,
        lastSquare: p.position,
        startPos: startPos.clone(),
        endPos: startPos.clone(),
        hopProgress: 1,
        yaw: 0,
        squash: 1,
      });
    });
  }, [rosterSignature, totalSquares]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP)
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
    const initH = Math.max(1, container.clientHeight || window.innerHeight - 56);
    const initAspect = initW / initH;
    aspectRef.current = initAspect;
    renderer.setSize(initW, initH);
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

    // Scene & Studio Environment
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color('#DDD3C1');
    scene.fog = new THREE.Fog(0xddd3c1, 30, 64);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    // Camera & OrbitControls
    const initViews = getPresetViews(propsRef.current.totalSquares, initAspect);
    const camera = new THREE.PerspectiveCamera(42, initAspect, 0.1, 140);
    camera.position.set(...initViews.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(...initViews.overview.target);
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.43;
    controls.minDistance = 7.5;
    controls.maxDistance = 42;
    controls.enablePan = true;

    const handleControlStart = () => {
      cameraMoveActiveRef.current = false;
      propsRef.current.onUserCameraControl?.();
    };
    controls.addEventListener('start', handleControlStart);

    // Balanced 3-Point Warm/Cool Studio Lighting (rich contrast, zero highlight washout)
    const hemiLight = new THREE.HemisphereLight('#EBF2FF', '#7B6347', 0.36);
    scene.add(hemiLight);

    const initSpan = getBoardSpan(propsRef.current.totalSquares);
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

    // Build 3D Board & 3D Dice
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    maxAnisotropyRef.current = maxAnisotropy;
    const board = buildBoard3D(
      maxAnisotropy,
      propsRef.current.gameMode,
      propsRef.current.totalSquares
    );
    boardRef.current = board;
    scene.add(board.root);

    const dice3D: BuiltDice3D = buildDice3D(maxAnisotropy);
    dice3D.root.position.set(
      initSpan.width / 2 + 0.52 + 0.95,
      0,
      initSpan.depth / 2 - 2.15
    );
    dice3DRef.current = dice3D;
    scene.add(dice3D.root);

    // Click on 3D dice to roll
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (dist > 6) return; // Was an orbit drag, not a click
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(dice3D.root, true);
      if (hits.length > 0) {
        propsRef.current.onClickDice?.();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Populate initial players immediately
    const initialPlayers = propsRef.current.players;
    const initTotalSquares = propsRef.current.totalSquares;
    const initTileScale = getTileScale(initTotalSquares);
    initialPlayers.forEach((p, idx) => {
      const model = buildCharacter3D(p.characterId, p.name);
      model.root.scale.setScalar(initTileScale);
      const basePos = getSquareWorldPos(p.position, initTotalSquares);
      const offset = getWorldClusterOffset(idx, initialPlayers.length, initTotalSquares);
      const startPos = new THREE.Vector3(
        basePos.x + offset.dx,
        BOARD_SURFACE_Y,
        basePos.z + offset.dz
      );
      model.root.position.copy(startPos);
      scene.add(model.root);
      actorsRef.current.set(p.id, {
        model,
        lastSquare: p.position,
        startPos: startPos.clone(),
        endPos: startPos.clone(),
        hopProgress: 1,
        yaw: 0,
        squash: 1,
      });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize Observer
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight - 56);
      const nextAspect = w / h;
      if (Math.abs(nextAspect - aspectRef.current) > 0.12) {
        cameraMoveActiveRef.current = true;
      }
      aspectRef.current = nextAspect;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let diceRollTime = 0;
    let wasRolling = false;
    let diceBounceT = 1;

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
        totalSquares: currTotalSquares,
        players: currPlayers,
        currentPlayerIndex: currIdx,
        diceValue: currDice,
        isRolling: rollingNow,
        activeTraversal: traversalNow,
        highlightedConnectionId: litConnId,
        winnerId: winId,
        cameraPreset: presetNow,
      } = propsRef.current;

      const currTileScale = getTileScale(currTotalSquares);
      const currSpan = getBoardSpan(currTotalSquares);
      const spanFactor = Math.max(currSpan.width, currSpan.depth) / 11.5;

      // Update board connection highlight
      boardRef.current?.setHighlightedConnection(litConnId);

      // Update 3D Dice Animation
      if (rollingNow) {
        if (!wasRolling) {
          diceRollTime = 0;
        }
        wasRolling = true;
        diceRollTime += dt;
        dice3D.mesh.position.y = 0.72 + Math.abs(Math.sin(diceRollTime * 11)) * 0.65;
        dice3D.mesh.rotation.x += dt * 13.5;
        dice3D.mesh.rotation.y += dt * 10.2;
        dice3D.mesh.rotation.z += dt * 7.8;
      } else {
        if (wasRolling) {
          wasRolling = false;
          diceBounceT = 0;
        }
        if (diceBounceT < 1) {
          diceBounceT = Math.min(1, diceBounceT + dt * 3.8);
          // Drop bounce onto felt tray
          const drop = Math.abs(Math.sin(diceBounceT * Math.PI * 1.5)) * (1 - diceBounceT) * 0.45;
          dice3D.mesh.position.y = 0.19 + drop;
        } else {
          dice3D.mesh.position.y = THREE.MathUtils.damp(dice3D.mesh.position.y, 0.19, 14, dt);
        }
        const targetEuler = getTargetEulerForDiceFace(currDice);
        _targetQuat.setFromEuler(targetEuler);
        dice3D.mesh.quaternion.slerp(_targetQuat, 1 - Math.exp(-16 * dt));
      }

      // Compute square grouping for resting cluster offsets
      const cellGroups = new Map<number, Player[]>();
      currPlayers.forEach((p) => {
        if (traversalNow && traversalNow.playerId === p.id) return;
        const arr = cellGroups.get(p.position) || [];
        arr.push(p);
        cellGroups.set(p.position, arr);
      });

      const activePlayer = currPlayers[currIdx];

      // Update each 3D player figurine
      currPlayers.forEach((p) => {
        const actor = actorsRef.current.get(p.id);
        if (!actor) return;

        const isActive = activePlayer?.id === p.id && !winId && !p.finishRank;
        const isFirstPlace = p.finishRank === 1 || winId === p.id;
        const isFinalWinner = winId === p.id;
        actor.model.setActive(isActive);
        actor.model.setWinner(isFirstPlace);

        if (isActive) {
          actor.model.ringMesh.rotation.z = elapsed * 1.4;
          const pulseScale = 1 + Math.sin(elapsed * 5) * 0.12;
          actor.model.ringMesh.scale.set(pulseScale, pulseScale, 1);
        }

        const baseNameY = isFirstPlace ? 1.24 : 1.08;

        // Traversing a 3D snake or ladder
        if (traversalNow && traversalNow.playerId === p.id) {
          actor.model.bodyGroup.position.y = 0;
          actor.model.nameSprite.position.y = baseNameY;
          const conn = traversalNow.connection;
          const t = traversalNow.progress;

          if (conn.type === 'ladder') {
            const pt = evalLadder3D(conn.from, conn.to, t, currTotalSquares);
            _v1.copy(actor.model.root.position);
            actor.model.root.position.set(pt.x, pt.y + 0.05 * currTileScale, pt.z);
            // Face climb direction & playful climbing wiggle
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
            // Sliding along 3D snake or playground slide curve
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

          actor.lastSquare = conn.to;
          actor.startPos.copy(actor.model.root.position);
          actor.endPos.copy(actor.model.root.position);
          actor.hopProgress = 1;
          return;
        }

        // Resting / Stepping position on tile
        const sqGroup = cellGroups.get(p.position) || [p];
        const idxInCell = Math.max(0, sqGroup.findIndex((item) => item.id === p.id));
        const offset = getWorldClusterOffset(idxInCell, sqGroup.length, currTotalSquares);
        const sqWorld = getSquareWorldPos(p.position, currTotalSquares);
        const desiredX = sqWorld.x + offset.dx;
        const desiredZ = sqWorld.z + offset.dz;

        if (actor.lastSquare !== p.position) {
          // Trigger step hop!
          actor.lastSquare = p.position;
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
          // Keep target updated if another player enters/leaves same square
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
          // Crisp parabolic hop arc scaled to tile size
          actor.model.root.position.y =
            BOARD_SURFACE_Y + Math.sin(t * Math.PI) * 0.62 * Math.max(0.75, currTileScale);

          // Squash & stretch during hop
          const stretch = 1 + Math.sin(t * Math.PI) * 0.14;
          const squeeze = 1 / Math.sqrt(stretch);
          actor.model.bodyGroup.scale.set(squeeze, stretch, squeeze);
          actor.model.bodyGroup.rotation.y = actor.yaw;
          actor.model.bodyGroup.rotation.z = 0;
        } else {
          // Smoothly glide to cluster slot if needed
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

          // Idle / Active / Winner animation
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

      // Camera Preset Damping
      const currAspect = aspectRef.current;
      const followPullback =
        currAspect < 1.0 ? Math.min(1.45, 1.0 / Math.max(0.65, currAspect)) : 1;

      if (presetNow === 'follow' && activePlayer) {
        const actor = actorsRef.current.get(activePlayer.id);
        if (actor) {
          _v1.copy(actor.model.root.position);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _v1.x, 5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.35, 5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _v1.z, 5, dt);
          if (cameraMoveActiveRef.current) {
            _v2.set(
              _v1.x + 0.6 * currTileScale,
              7.6 * (0.88 + 0.12 * spanFactor) * followPullback,
              _v1.z + 7.2 * (0.88 + 0.12 * spanFactor) * followPullback
            );
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _v2.x, 4, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _v2.y, 4, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _v2.z, 4, dt);
          }
        }
      } else if (cameraMoveActiveRef.current && presetNow !== 'follow') {
        const view = getPresetViews(currTotalSquares, currAspect)[presetNow];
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
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      actorsRef.current.forEach((actor) => {
        scene.remove(actor.model.root);
        actor.model.dispose();
      });
      actorsRef.current.clear();

      boardRef.current?.dispose();
      dice3D.dispose();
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
      aria-label="Interactive 3D Snakes and Ladders board"
    />
  );
};
