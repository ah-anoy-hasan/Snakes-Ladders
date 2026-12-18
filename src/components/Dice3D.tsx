import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Dices } from 'lucide-react';
import {
  buildDice3D,
  BuiltDice3D,
  getTargetEulerForDiceFace,
} from '../three/diceBuilder';

interface Dice3DProps {
  value: number;
  secondValue?: number;
  isRolling: boolean;
  disabled: boolean;
  accentColor: string;
  onRoll: () => void;
  buttonLabel: string;
  compact?: boolean;
  floating?: boolean;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

const DieFaceSvg: React.FC<{ val: number; sizeClass: string }> = ({ val, sizeClass }) => {
  const pips = PIP_POSITIONS[val] || PIP_POSITIONS[1];
  return (
    <svg viewBox="0 0 100 100" className={sizeClass} aria-hidden="true">
      {pips.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={val === 1 ? 12.5 : 9.5}
          fill={val === 1 ? '#C84B31' : '#141816'}
        />
      ))}
    </svg>
  );
};

// Pre-allocated quaternion scratch outside animation loop (zero GC in tick)
const _targetQuat = new THREE.Quaternion();

const StaticBoardDiceCanvas: React.FC<{
  value: number;
  secondValue?: number;
  isRolling: boolean;
  disabled: boolean;
  onRoll: () => void;
  ariaLabel: string;
}> = ({ value, secondValue, isRolling, disabled, onRoll, ariaLabel }) => {
  const isDual = secondValue !== undefined;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState<boolean>(false);

  const propsRef = useRef({
    value,
    secondValue: secondValue ?? 1,
    isRolling,
    isDual,
  });
  propsRef.current = {
    value,
    secondValue: secondValue ?? 1,
    isRolling,
    isDual,
  };

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const diceRef = useRef<BuiltDice3D | null>(null);
  const maxAnisoRef = useRef<number>(1);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  // Initialize transparent 3D dice renderer once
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
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(1, container.clientWidth || 120);
    const initH = Math.max(1, container.clientHeight || 120);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.pointerEvents = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => {
      setWebglFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    // Match the board's exact 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight('#EBF2FF', '#7B6347', 0.36);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF1D6', 1.08);
    keyLight.position.set(3.2, 6.2, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 512;
    keyLight.shadow.mapSize.height = 512;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -2.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#CCE2FF', 0.34);
    rimLight.position.set(-3.5, 3.0, -4.0);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 40);
    if (propsRef.current.isDual) {
      camera.position.set(0, 4.25, 4.6);
    } else {
      camera.position.set(0, 3.55, 3.85);
    }
    camera.lookAt(0, 0.14, 0.05);
    cameraRef.current = camera;

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    maxAnisoRef.current = maxAnisotropy;

    const initialDice = buildDice3D(
      maxAnisotropy,
      propsRef.current.isDual ? 2 : 1
    );
    initialDice.meshes.forEach((m, idx) => {
      const val = idx === 0 ? propsRef.current.value : propsRef.current.secondValue;
      m.quaternion.setFromEuler(getTargetEulerForDiceFace(val));
    });
    diceRef.current = initialDice;
    scene.add(initialDice.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let loopRunning = false;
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
      const {
        value: currDice,
        secondValue: currSecondDice,
        isRolling: rollingNow,
      } = propsRef.current;

      const currDice3D = diceRef.current;
      let needsAnotherFrame = false;

      if (currDice3D) {
        const meshes = currDice3D.meshes;
        const restY = meshes.length > 1 ? 0.16 : 0.19;

        if (rollingNow) {
          if (!wasRolling) {
            diceRollTime = 0;
          }
          wasRolling = true;
          diceRollTime += dt;
          meshes.forEach((m, idx) => {
            const phase = idx * 1.1;
            m.position.y =
              0.72 + Math.abs(Math.sin(diceRollTime * 11 + phase)) * 0.62;
            m.rotation.x += dt * (13.5 + idx * 2.1);
            m.rotation.y += dt * (10.2 - idx * 1.6);
            m.rotation.z += dt * (7.8 + idx * 1.9);
          });
          needsAnotherFrame = true;
        } else {
          if (wasRolling) {
            wasRolling = false;
            diceBounceT = 0;
          }
          if (diceBounceT < 1) {
            diceBounceT = Math.min(1, diceBounceT + dt * 3.8);
            const drop =
              Math.abs(Math.sin(diceBounceT * Math.PI * 1.5)) *
              (1 - diceBounceT) *
              0.42;
            meshes.forEach((m) => {
              m.position.y = restY + drop;
            });
            needsAnotherFrame = true;
          } else {
            meshes.forEach((m) => {
              m.position.y = THREE.MathUtils.damp(m.position.y, restY, 14, dt);
              if (Math.abs(m.position.y - restY) > 0.001) {
                needsAnotherFrame = true;
              } else {
                m.position.y = restY;
              }
            });
          }

          meshes.forEach((m, idx) => {
            const val = idx === 0 ? currDice : currSecondDice;
            const targetEuler = getTargetEulerForDiceFace(val);
            _targetQuat.setFromEuler(targetEuler);
            m.quaternion.slerp(_targetQuat, 1 - Math.exp(-16 * dt));
            if (Math.abs(m.quaternion.dot(_targetQuat)) < 0.99992) {
              needsAnotherFrame = true;
            } else {
              m.quaternion.copy(_targetQuat);
            }
          });
        }
      }

      renderer.render(scene, camera);

      if (needsAnotherFrame) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      } else {
        loopRunning = false;
      }
    }

    const wakeLoop = () => {
      if (disposed || loopRunning) return;
      loopRunning = true;
      clock.getDelta();
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 0);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    wakeLoopRef.current = wakeLoop;
    wakeLoop();

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || 120);
      const h = Math.max(1, container.clientHeight || 120);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      wakeLoop();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      if (diceRef.current) {
        scene.remove(diceRef.current.root);
        diceRef.current.dispose();
        diceRef.current = null;
      }
      sceneRef.current = null;
      cameraRef.current = null;
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild 1 vs 2 dice tray if game mode changes while mounted
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!scene || !camera) return;

    const currentCount = diceRef.current?.meshes.length ?? 0;
    const desiredCount = isDual ? 2 : 1;
    if (currentCount !== desiredCount) {
      if (diceRef.current) {
        scene.remove(diceRef.current.root);
        diceRef.current.dispose();
      }
      const nextDice = buildDice3D(maxAnisoRef.current, desiredCount as 1 | 2);
      nextDice.meshes.forEach((m, idx) => {
        const val = idx === 0 ? propsRef.current.value : propsRef.current.secondValue;
        m.quaternion.setFromEuler(getTargetEulerForDiceFace(val));
      });
      diceRef.current = nextDice;
      scene.add(nextDice.root);

      if (isDual) {
        camera.position.set(0, 4.25, 4.6);
      } else {
        camera.position.set(0, 3.55, 3.85);
      }
      camera.lookAt(0, 0.14, 0.05);
    }
    wakeLoopRef.current?.();
  }, [isDual]);

  // Wake animation loop whenever roll state or die values update
  useEffect(() => {
    wakeLoopRef.current?.();
  }, [value, secondValue, isRolling]);

  if (webglFallback) {
    return (
      <button
        type="button"
        onClick={onRoll}
        disabled={disabled}
        aria-label={ariaLabel}
        title={disabled ? undefined : 'Click or press Space to roll'}
        className={`relative shrink-0 touch-manipulation select-none ${
          isDual
            ? 'h-16 sm:h-24 px-2 sm:px-3 rounded-xl sm:rounded-2xl gap-1.5 sm:gap-2.5'
            : 'w-16 h-16 sm:w-24 sm:h-24 rounded-xl sm:rounded-2xl'
        } bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-[0_6px_0_#BFB39E,0_12px_24px_rgba(20,24,22,0.28)] flex items-center justify-center transition-transform duration-150 ${
          isRolling ? 'animate-dice-tumble' : ''
        } ${disabled ? 'opacity-75 cursor-not-allowed' : 'active:scale-[0.96] cursor-pointer'}`}
      >
        <DieFaceSvg
          val={value}
          sizeClass={isDual ? 'w-10 h-10 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-16 sm:h-16'}
        />
        {isDual && (
          <DieFaceSvg
            val={secondValue ?? 1}
            sizeClass="w-10 h-10 sm:w-14 sm:h-14"
          />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={disabled}
      aria-label={ariaLabel}
      title={disabled ? undefined : 'Click or press Space to roll'}
      className={`relative bg-transparent border-0 p-0 touch-manipulation select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F6B4F] rounded-2xl transition-transform duration-150 ${
        isDual
          ? 'w-[168px] h-[136px] sm:w-[236px] sm:h-[190px]'
          : 'w-[138px] h-[138px] sm:w-[190px] sm:h-[190px]'
      } ${
        disabled
          ? 'cursor-not-allowed'
          : '[@media(hover:hover)]:hover:scale-[1.03] active:scale-[0.96] cursor-pointer'
      }`}
    >
      <div ref={mountRef} className="w-full h-full pointer-events-none" />
    </button>
  );
};

export const Dice3D: React.FC<Dice3DProps> = ({
  value,
  secondValue,
  isRolling,
  disabled,
  accentColor,
  onRoll,
  buttonLabel,
  compact = false,
  floating = false,
}) => {
  const isDual = secondValue !== undefined;
  const ariaLabel = isDual
    ? `Dice showing ${value} and ${secondValue}. ${buttonLabel}`
    : `Dice showing ${value}. ${buttonLabel}`;

  if (floating) {
    return (
      <div className="select-none pointer-events-auto">
        <StaticBoardDiceCanvas
          value={value}
          secondValue={secondValue}
          isRolling={isRolling}
          disabled={disabled}
          onRoll={onRoll}
          ariaLabel={ariaLabel}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center ${compact ? 'gap-2.5' : 'gap-4'}`}>
      <button
        type="button"
        onClick={onRoll}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`relative shrink-0 touch-manipulation select-none ${
          compact
            ? isDual
              ? 'h-12 px-1.5 rounded-xl gap-1'
              : 'w-12 h-12 rounded-xl'
            : isDual
              ? 'h-16 px-2 rounded-2xl gap-1.5'
              : 'w-16 h-16 rounded-2xl'
        } bg-[#FFFDF9] border-2 border-[#D7CFC1] shadow-[0_3px_0_#C9BFAD] flex items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F6B4F] ${
          isRolling ? 'animate-dice-tumble' : ''
        } ${
          disabled
            ? 'opacity-70 cursor-not-allowed'
            : '[@media(hover:hover)]:hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer'
        }`}
      >
        <DieFaceSvg
          val={value}
          sizeClass={compact ? (isDual ? 'w-7 h-7' : 'w-9 h-9') : isDual ? 'w-10 h-10' : 'w-12 h-12'}
        />
        {isDual && (
          <DieFaceSvg
            val={secondValue}
            sizeClass={compact ? 'w-7 h-7' : 'w-10 h-10'}
          />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <button
          type="button"
          onClick={onRoll}
          disabled={disabled}
          style={!disabled ? { backgroundColor: accentColor } : undefined}
          className={`w-full touch-manipulation select-none ${
            compact ? 'min-h-[44px] px-3 py-2 text-xs' : 'min-h-[48px] px-5 py-3 text-sm'
          } rounded-xl font-semibold text-white flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F6B4F] ${
            disabled
              ? 'bg-[#8E9490] cursor-not-allowed'
              : 'shadow-[0_3px_0_rgba(0,0,0,0.22)] [@media(hover:hover)]:hover:brightness-105 active:translate-y-0.5 cursor-pointer'
          }`}
        >
          <Dices className="w-4 h-4 shrink-0" />
          <span className="truncate">{buttonLabel}</span>
        </button>
        <p className="mt-1 text-[11px] font-medium text-[#3B423D]">
          <span className="sm:hidden">Tap dice or button to roll</span>
          <span className="hidden sm:inline">
            Press <kbd className="font-mono-num font-bold text-[#141816]">Space</kbd> or click to roll
          </span>
        </p>
      </div>
    </div>
  );
};
