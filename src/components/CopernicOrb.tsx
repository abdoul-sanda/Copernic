import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { computeOrbDynamics, OrbPaletteMode, OrbState } from '../utils/copernicEngine';

interface CopernicOrbProps {
  orbState: OrbState;
  audioLevel: number;
  paletteMode: OrbPaletteMode;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uPointSize;
  uniform float uExpansion;
  uniform float uPixelRatio;

  attribute float aPoleFactor;
  attribute float aSeed;

  varying float vWave;
  varying float vPole;
  varying float vDepth;

  // Smooth trigonometric 3D harmonic field matching organic spherical lattice ripples
  float waveField(vec3 p, float t) {
    float w1 = sin(p.x * 2.9 + t * 1.15) * cos(p.y * 2.6 - t * 0.95);
    float w2 = sin(p.z * 3.4 - t * 1.35) * sin(p.x * 2.1 + p.y * 1.8 + t * 0.7);
    float w3 = cos(length(p.xy) * 4.2 - t * 1.6) * 0.45;
    return (w1 + w2 * 0.7 + w3) * 0.5;
  }

  void main() {
    vec3 dir = normalize(position);
    float t = uTime * uWaveSpeed;

    float w = waveField(dir, t);
    // Reduce displacement slightly right at extreme poles to preserve crisp vortex convergence
    float poleDamp = mix(0.45, 1.0, 1.0 - aPoleFactor * 0.55);
    float radialOffset = w * uWaveAmp * poleDamp;

    vec3 displaced = dir * (uExpansion + radialOffset);

    // Subtle tangential swirl along latitude
    float swirl = w * 0.08 * uWaveAmp;
    displaced.x += -dir.z * swirl;
    displaced.z += dir.x * swirl;

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float dist = max(1.2, -mvPosition.z);
    float crest = clamp(w * 0.55 + 0.5, 0.0, 1.0);
    gl_PointSize = clamp((uPointSize * (0.95 + crest * 0.85) * uPixelRatio) * (4.8 / dist), 1.8, 12.5);

    vWave = crest;
    vPole = aPoleFactor;
    vDepth = clamp((-mvPosition.z - 2.4) / 2.8, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uModeSpectral;
  uniform float uCallActive;

  varying float vWave;
  varying float vPole;
  varying float vDepth;

  void main() {
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;

    float alpha = pow(1.0 - r2, 1.1);
    float depthFade = mix(1.0, 0.28, vDepth);

    // Spectral palette matching reference: rich violet base, electric sky-blue mid, luminous white crests
    vec3 deepViolet = vec3(0.62, 0.36, 1.0);
    vec3 iceBlue = vec3(0.30, 0.78, 1.0);
    vec3 pureWhite = vec3(0.98, 0.99, 1.0);

    vec3 spectralColor = mix(deepViolet, iceBlue, smoothstep(0.15, 0.65, vWave));
    spectralColor = mix(spectralColor, pureWhite, smoothstep(0.66, 0.96, vWave) * 0.8);

    vec3 monoColor = mix(vec3(0.72, 0.78, 0.85), pureWhite, smoothstep(0.2, 0.88, vWave));
    vec3 finalColor = mix(monoColor, spectralColor, uModeSpectral);

    if (uCallActive > 0.5) {
      finalColor = mix(finalColor, vec3(0.45, 0.95, 1.0), 0.38);
    }

    float poleBoost = mix(0.95, 1.25, vPole);
    gl_FragColor = vec4(finalColor * poleBoost * 1.15, alpha * depthFade * 0.96);
  }
`;

export const CopernicOrb: React.FC<CopernicOrbProps> = ({ orbState, audioLevel, paletteMode }) => {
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

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0, 4.65);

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

    // Spherical UV-lattice particle cloud: dense at poles, open & structured at equator
    const latSteps = 84;
    const lonSteps = 132;
    const count = latSteps * lonSteps;
    const positions = new Float32Array(count * 3);
    const poleFactors = new Float32Array(count);
    const seeds = new Float32Array(count);

    let idx = 0;
    for (let i = 0; i < latSteps; i++) {
      const v = (i + 0.5) / latSteps;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const pole = Math.abs(cosPhi);

      for (let j = 0; j < lonSteps; j++) {
        const u = j / lonSteps;
        const theta = u * Math.PI * 2;
        const x = sinPhi * Math.cos(theta);
        const y = cosPhi;
        const z = sinPhi * Math.sin(theta);

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        poleFactors[idx] = pole;
        seeds[idx] = (i * 13 + j * 7) % 100;
        idx++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aPoleFactor', new THREE.BufferAttribute(poleFactors, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveAmp: { value: 0.16 },
        uWaveSpeed: { value: 0.85 },
        uPointSize: { value: 2.35 },
        uExpansion: { value: 1.0 },
        uPixelRatio: { value: pixelRatio },
        uModeSpectral: { value: paletteMode === 'spectral' ? 1.0 : 0.0 },
        uCallActive: { value: 0.0 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particleSphere = new THREE.Points(geometry, material);
    particleSphere.position.y = 0.14;
    scene.add(particleSphere);

    // Subtle call-active orbital ring (hidden unless call state is active)
    const ringGeo = new THREE.RingGeometry(1.42, 1.435, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const callRing = new THREE.Mesh(ringGeo, ringMat);
    callRing.position.y = 0.14;
    callRing.rotation.x = Math.PI * 0.38;
    scene.add(callRing);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.35;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.35;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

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
    let curWaveAmp = 0.16;
    let curWaveSpeed = 0.85;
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
      const dyn = computeOrbDynamics(st, lvl);
      const damp = 1 - Math.exp(-6.0 * dt);

      curWaveAmp = THREE.MathUtils.lerp(curWaveAmp, dyn.waveAmplitude * 1.35, damp);
      curWaveSpeed = THREE.MathUtils.lerp(curWaveSpeed, dyn.waveSpeed, damp);
      curPointSize = THREE.MathUtils.lerp(curPointSize, 3.1 * dyn.pointSizeScale, damp);
      curExpansion = THREE.MathUtils.lerp(curExpansion, dyn.expansion, damp);

      simTime += dt;
      material.uniforms.uTime.value = simTime;
      material.uniforms.uWaveAmp.value = curWaveAmp;
      material.uniforms.uWaveSpeed.value = curWaveSpeed;
      material.uniforms.uPointSize.value = curPointSize;
      material.uniforms.uExpansion.value = curExpansion;
      material.uniforms.uModeSpectral.value = THREE.MathUtils.lerp(
        material.uniforms.uModeSpectral.value,
        pal === 'spectral' ? 1.0 : 0.0,
        damp,
      );
      material.uniforms.uCallActive.value = st === 'call' ? 1.0 : 0.0;

      particleSphere.rotation.y += dt * dyn.rotationSpeed;
      particleSphere.rotation.x = THREE.MathUtils.lerp(particleSphere.rotation.x, 0.22 + pointerY, damp);
      particleSphere.rotation.z = THREE.MathUtils.lerp(particleSphere.rotation.z, -pointerX * 0.6, damp);

      ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, st === 'call' ? 0.45 : 0.0, damp);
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
      className="fixed inset-0 z-0 bg-black select-none"
      aria-label="Orbe vocal 3D Copernic"
    />
  );
};
