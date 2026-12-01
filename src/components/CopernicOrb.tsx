import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { computeOrbDynamics, OrbPaletteMode, OrbState } from '../utils/copernicEngine';

interface CopernicOrbProps {
  orbState: OrbState;
  audioLevel: number;
  paletteMode: OrbPaletteMode;
  className?: string;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uPointSize;
  uniform float uExpansion;
  uniform float uPixelRatio;
  uniform vec3 uMouseDir;
  uniform float uMouseEnergy;

  varying float vFresnel;
  varying float vRibbon;
  varying float vDepth;
  varying float vMouseGlow;

  vec3 tangentA(vec3 n) {
    vec3 up = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    return normalize(cross(up, n));
  }

  void main() {
    vec3 dir = normalize(position);
    float t = uTime;

    // Multi-harmonic tangential + subtle radial wave field (creates silky folded rim ribbons)
    float w1 = sin(dir.x * 3.2 + dir.y * 2.1 + t * 0.95);
    float w2 = cos(dir.y * 3.7 - dir.z * 2.8 - t * 1.15);
    float w3 = sin(dir.z * 4.4 + dir.x * 2.6 + t * 0.72);
    float fold = (w1 * w2 + w3 * 0.55) * 0.65;

    vec3 t1 = tangentA(dir);
    vec3 t2 = cross(dir, t1);

    // Tangential bunching creates dense luminous silk ribbons along folds & edges
    float tangShift = uWaveAmp * 0.85;
    vec3 warped = dir + t1 * (fold * tangShift) + t2 * ((w2 - w1) * tangShift * 0.55);

    // Mouse proximity magnetic ripple around & across the orb
    float mAlign = max(0.0, dot(normalize(warped), normalize(uMouseDir)));
    float mInfluence = pow(mAlign, 3.2) * uMouseEnergy;
    float mWave = sin(mAlign * 12.0 - uTime * 5.0) * 0.065 * uMouseEnergy;

    vec3 mouseTangent = normalize(cross(uMouseDir, dir) + vec3(0.0001));
    warped += mouseTangent * (mInfluence * 0.22);
    warped = normalize(warped);

    float radial = uExpansion + fold * (uWaveAmp * 0.28) + mInfluence * 0.14 + mWave;
    vec3 finalPos = warped * radial;

    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vec3 viewNormal = normalize(normalMatrix * warped);
    // Grazing silhouette Fresnel: dark open center, bright silk ribbons on perimeter & folds
    float fresnel = pow(clamp(1.0 - abs(viewNormal.z), 0.0, 1.0), 1.85);
    float ribbon = clamp(abs(w1 * w2) * 0.85 + fresnel * 0.45, 0.0, 1.0);

    float dist = max(1.5, -mvPosition.z);
    float sizeFactor = mix(0.68, 1.38, fresnel) * (1.0 + mInfluence * 0.55);
    gl_PointSize = clamp((uPointSize * sizeFactor * uPixelRatio) * (4.8 / dist), 1.35, 9.5);

    vFresnel = fresnel;
    vRibbon = ribbon;
    vDepth = clamp((-mvPosition.z - 3.2) / 3.2, 0.0, 1.0);
    vMouseGlow = mInfluence;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uModeSpectral;
  uniform float uCallActive;

  varying float vFresnel;
  varying float vRibbon;
  varying float vDepth;
  varying float vMouseGlow;

  void main() {
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;

    float softDisc = pow(1.0 - r2, 1.3);
    float depthFade = mix(1.0, 0.22, vDepth);

    // Reference palette (GIF): deep cobalt interior streaks -> electric cyan/ice rim ribbons
    vec3 deepCobalt = vec3(0.07, 0.26, 0.68);
    vec3 electricCyan = vec3(0.12, 0.82, 0.98);
    vec3 iceCore = vec3(0.76, 0.97, 1.0);

    vec3 spectral = mix(deepCobalt, electricCyan, smoothstep(0.18, 0.78, vFresnel));
    spectral = mix(spectral, iceCore, smoothstep(0.76, 1.0, vFresnel) * 0.85 + vMouseGlow * 0.4);

    vec3 mono = mix(vec3(0.45, 0.52, 0.62), vec3(0.98, 0.99, 1.0), smoothstep(0.15, 0.85, vFresnel));
    vec3 color = mix(mono, spectral, uModeSpectral);

    if (uCallActive > 0.5) {
      color = mix(color, vec3(0.45, 0.98, 1.0), 0.35);
    }

    // Center stays cleanly sparse & subtle; grazing rim & folds glow brightly
    float visibility = mix(0.14, 0.98, pow(vFresnel, 1.15)) + vRibbon * 0.14 + vMouseGlow * 0.35;
    gl_FragColor = vec4(color, softDisc * depthFade * clamp(visibility, 0.08, 1.0));
  }
`;

export const CopernicOrb: React.FC<CopernicOrbProps> = ({ orbState, audioLevel, paletteMode, className }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ orbState, audioLevel, paletteMode });

  useEffect(() => {
    stateRef.current = { orbState, audioLevel, paletteMode };
  }, [orbState, audioLevel, paletteMode]);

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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.domElement.setAttribute('data-testid', 'copernic-orb-canvas');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // High-density spherical grid producing interior vertical micro-streaks & silky outer ribbons
    const latSteps = 104;
    const lonSteps = 176;
    const count = latSteps * lonSteps;
    const positions = new Float32Array(count * 3);

    let idx = 0;
    for (let i = 0; i < latSteps; i++) {
      const v = (i + 0.5) / latSteps;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      for (let j = 0; j < lonSteps; j++) {
        const u = j / lonSteps;
        const theta = u * Math.PI * 2;
        positions[idx * 3] = sinPhi * Math.cos(theta);
        positions[idx * 3 + 1] = cosPhi;
        positions[idx * 3 + 2] = sinPhi * Math.sin(theta);
        idx++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveAmp: { value: 0.2 },
        uWaveSpeed: { value: 0.9 },
        uPointSize: { value: 2.35 },
        uExpansion: { value: 1.0 },
        uPixelRatio: { value: pixelRatio },
        uModeSpectral: { value: paletteMode === 'spectral' ? 1.0 : 0.0 },
        uCallActive: { value: 0.0 },
        uMouseDir: { value: new THREE.Vector3(0, 0, 1) },
        uMouseEnergy: { value: 0.0 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particleSphere = new THREE.Points(geometry, material);
    scene.add(particleSphere);

    const ringGeo = new THREE.RingGeometry(1.24, 1.255, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const callRing = new THREE.Mesh(ringGeo, ringMat);
    callRing.rotation.x = Math.PI * 0.38;
    scene.add(callRing);

    // Pre-allocated scratch vectors for zero-GC mouse proximity physics
    const targetMouseDir = new THREE.Vector3(0, 0, 1);
    const currentMouseDir = new THREE.Vector3(0, 0, 1);
    let targetMouseEnergy = 0;
    let currentMouseEnergy = 0;
    let pointerNdcX = 0;
    let pointerNdcY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerNdcX = nx;
      pointerNdcY = ny;

      const aspect = rect.width / Math.max(1, rect.height);
      const sx = nx * aspect;
      const sy = ny;
      const dist = Math.hypot(sx, sy);

      // Strong magnetic field when cursor approaches within & around the orb
      targetMouseEnergy = THREE.MathUtils.clamp(1.25 - dist * 0.85, 0.08, 1.0);
      targetMouseDir.set(sx, sy, 0.72).normalize();
    };

    const onPointerLeave = () => {
      targetMouseEnergy = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let simTime = 0;
    let smoothedAudio = 0;
    let curWaveAmp = 0.12;
    let curWaveSpeed = 0.65;
    let curPointSize = 2.35;
    let curExpansion = 1.0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const { orbState: st, audioLevel: lvl, paletteMode: pal } = stateRef.current;
      const audioDamp = 1 - Math.exp(-3.0 * dt);
      smoothedAudio = THREE.MathUtils.lerp(smoothedAudio, lvl, audioDamp);

      const dyn = computeOrbDynamics(st, smoothedAudio);
      const damp = 1 - Math.exp(-4.2 * dt);

      curWaveAmp = THREE.MathUtils.lerp(curWaveAmp, dyn.waveAmplitude, damp);
      curWaveSpeed = THREE.MathUtils.lerp(curWaveSpeed, dyn.waveSpeed, damp);
      curPointSize = THREE.MathUtils.lerp(curPointSize, 2.35 * dyn.pointSizeScale, damp);
      curExpansion = THREE.MathUtils.lerp(curExpansion, dyn.expansion, damp);

      currentMouseEnergy = THREE.MathUtils.lerp(currentMouseEnergy, targetMouseEnergy, damp);
      currentMouseDir.lerp(targetMouseDir, damp).normalize();

      // Gentle magnetic drift toward cursor when mouse approaches around the orb
      const targetPosX = pointerNdcX * 0.14 * currentMouseEnergy;
      const targetPosY = pointerNdcY * 0.11 * currentMouseEnergy + 0.06;
      particleSphere.position.x = THREE.MathUtils.lerp(particleSphere.position.x, targetPosX, damp);
      particleSphere.position.y = THREE.MathUtils.lerp(particleSphere.position.y, targetPosY, damp);

      simTime += dt * curWaveSpeed;
      material.uniforms.uTime.value = simTime;
      material.uniforms.uWaveAmp.value = curWaveAmp;
      material.uniforms.uWaveSpeed.value = 1.0;
      material.uniforms.uPointSize.value = curPointSize;
      material.uniforms.uExpansion.value = curExpansion;
      material.uniforms.uModeSpectral.value = THREE.MathUtils.lerp(
        material.uniforms.uModeSpectral.value,
        pal === 'spectral' ? 1.0 : 0.0,
        damp,
      );
      material.uniforms.uCallActive.value = st === 'call' ? 1.0 : 0.0;
      material.uniforms.uMouseDir.value.copy(currentMouseDir);
      material.uniforms.uMouseEnergy.value = currentMouseEnergy;

      particleSphere.rotation.y += dt * (dyn.rotationSpeed + currentMouseEnergy * 0.25);
      particleSphere.rotation.x = THREE.MathUtils.lerp(
        particleSphere.rotation.x,
        0.18 - pointerNdcY * 0.28 * currentMouseEnergy,
        damp,
      );
      particleSphere.rotation.z = THREE.MathUtils.lerp(
        particleSphere.rotation.z,
        -pointerNdcX * 0.22 * currentMouseEnergy,
        damp,
      );

      ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, st === 'call' ? 0.45 : 0.0, damp);
      callRing.position.copy(particleSphere.position);
      callRing.rotation.z += dt * 0.6;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => {
      tick();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geometry.dispose();
      material.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={className || "fixed inset-0 z-0 bg-black select-none"}
      aria-label="Orbe vocal 3D Leonardo"
    />
  );
};
