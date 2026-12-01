import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, Eye, Layers, Maximize2, Minimize2, Play, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';

interface ThreeModelViewerProps {
  isOpen: boolean;
  onClose: () => void;
  modelQuery: string;
  onRunPrompt?: (prompt: string) => void;
}

interface PartAnnotation {
  id: string;
  name: string;
  description: string;
  position: [number, number, number];
}

export const ThreeModelViewer: React.FC<ThreeModelViewerProps> = ({
  isOpen,
  onClose,
  modelQuery,
  onRunPrompt,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [exploded, setExploded] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [selectedPart, setSelectedPart] = useState<PartAnnotation | null>(null);
  const [activeModelType, setActiveModelType] = useState<'engine' | 'earth' | 'dna' | 'atom' | 'generic'>('generic');
  const [annotations, setAnnotations] = useState<PartAnnotation[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const animFrameRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen || !mountRef.current) return;
    const container = mountRef.current;
    container.innerHTML = '';

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070a);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 4, 12);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0x00f0ff, 2.5);
    dirLight.position.set(10, 20, 15);
    scene.add(dirLight);

    const backLight = new THREE.DirectionalLight(0x9d4edd, 1.5);
    backLight.position.set(-10, -10, -10);
    scene.add(backLight);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    // Detect model type from query
    const q = (modelQuery || '').toLowerCase();
    let detected: 'engine' | 'earth' | 'dna' | 'atom' | 'generic' = 'generic';
    let parts: PartAnnotation[] = [];

    if (q.includes('moteur') || q.includes('engine') || q.includes('avion') || q.includes('reactor')) {
      detected = 'engine';
      parts = [
        { id: 'p1', name: 'Fan d’entrée (Intake Fan)', description: 'Aspère et accélère l’air entrant dans le flux primaire et secondaire.', position: [0, 0, 3.5] },
        { id: 'p2', name: 'Compresseur haute pression', description: 'Augmente la pression et la température de l’air par compression centrifuge.', position: [0, 0, 1.5] },
        { id: 'p3', name: 'Chambre de combustion', description: 'Mélange le carburant et l’air comprimé pour générer des gaz à très haute énergie.', position: [0, 0, -0.5] },
        { id: 'p4', name: 'Turbine de détente', description: 'Extrait l’énergie des gaz chauds pour entraîner l’arbre et les compresseurs.', position: [0, 0, -2.0] },
        { id: 'p5', name: 'Tuyère d’éjection (Exhaust nozzle)', description: 'Accélère les gaz brûlés pour produire la poussée réactive finale.', position: [0, 0, -4.0] },
      ];
      // Build Jet Engine geometry
      const matPrimary = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.9, roughness: 0.2, wireframe });
      const matAccent = new THREE.MeshStandardMaterial({ color: 0x00f0ff, metalness: 0.8, roughness: 0.3, emissive: 0x004466, wireframe });
      const matHot = new THREE.MeshStandardMaterial({ color: 0xff5500, metalness: 0.7, roughness: 0.4, emissive: 0xaa2200, wireframe });

      // Outer casing
      const casingGeo = new THREE.CylinderGeometry(2.2, 1.8, 8, 32, 1, true);
      const casing = new THREE.Mesh(casingGeo, matPrimary);
      casing.rotation.x = Math.PI / 2;
      modelGroup.add(casing);

      // Fan blades
      const fanGroup = new THREE.Group();
      fanGroup.userData = { explodeOffset: [0, 0, 2.5] };
      for (let i = 0; i < 12; i++) {
        const bladeGeo = new THREE.BoxGeometry(0.2, 1.8, 0.05);
        const blade = new THREE.Mesh(bladeGeo, matAccent);
        blade.rotation.z = (i / 12) * Math.PI * 2;
        blade.position.z = 3.2;
        fanGroup.add(blade);
      }
      modelGroup.add(fanGroup);

      // Core compressor stages
      const compGroup = new THREE.Group();
      compGroup.userData = { explodeOffset: [0, 0, 1.0] };
      for (let i = 0; i < 4; i++) {
        const discGeo = new THREE.CylinderGeometry(1.5 - i * 0.15, 1.5 - i * 0.15, 0.4, 24);
        const disc = new THREE.Mesh(discGeo, matPrimary);
        disc.rotation.x = Math.PI / 2;
        disc.position.z = 1.5 - i * 0.6;
        compGroup.add(disc);
      }
      modelGroup.add(compGroup);

      // Combustion chamber ring
      const combustGroup = new THREE.Group();
      combustGroup.userData = { explodeOffset: [0, 0, -0.5] };
      const ringGeo = new THREE.TorusGeometry(1.3, 0.3, 16, 32);
      const ring = new THREE.Mesh(ringGeo, matHot);
      ring.position.z = -0.5;
      combustGroup.add(ring);
      modelGroup.add(combustGroup);

      // Turbine & Exhaust
      const turbineGroup = new THREE.Group();
      turbineGroup.userData = { explodeOffset: [0, 0, -2.5] };
      const exhaustGeo = new THREE.ConeGeometry(1.6, 3, 24, 1, true);
      const exhaust = new THREE.Mesh(exhaustGeo, matPrimary);
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.z = -3.2;
      turbineGroup.add(exhaust);
      modelGroup.add(turbineGroup);

    } else if (q.includes('terre') || q.includes('earth') || q.includes('planete') || q.includes('globe')) {
      detected = 'earth';
      parts = [
        { id: 'e1', name: 'Atmosphère & Nuages', description: 'Couche gazeuse protectrice et dynamique nuageuse.', position: [0, 2.8, 0] },
        { id: 'e2', name: 'Continents & Océans (Croûte terrestre)', description: 'Surface rocheuse et étendues d’eau liquide abritant la vie.', position: [2.2, 0, 0] },
        { id: 'e3', name: 'Manteau terrestre', description: 'Enveloppe rocheuse visqueuse sous la croûte.', position: [0, -1.5, 0] },
        { id: 'e4', name: 'Noyau métallique interne', description: 'Noyau ferreux dense générant le champ magnétique terrestre.', position: [0, 0, 0] },
      ];
      const earthGroup = new THREE.Group();
      const sphereGeo = new THREE.SphereGeometry(2.5, 32, 32);
      const earthMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6, metalness: 0.1, wireframe });
      const earthMesh = new THREE.Mesh(sphereGeo, earthMat);
      earthGroup.add(earthMesh);

      // Atmosphere glow ring
      const glowGeo = new THREE.SphereGeometry(2.7, 32, 32);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.15, wireframe: true });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      earthGroup.add(glowMesh);
      modelGroup.add(earthGroup);

    } else if (q.includes('dna') || q.includes('adn') || q.includes('gene')) {
      detected = 'dna';
      parts = [
        { id: 'd1', name: 'Double hélice (Squelette sucre-phosphate)', description: 'Structure hélicoïdale externe protégeant l’information génétique.', position: [0, 2, 1] },
        { id: 'd2', name: 'Paires de bases azotées (A-T, G-C)', description: 'Séquence codante formant le message génétique.', position: [0, 0, 0] },
      ];
      const dnaGroup = new THREE.Group();
      for (let i = -10; i <= 10; i++) {
        const y = i * 0.35;
        const angle = i * 0.4;
        const x1 = Math.cos(angle) * 1.5;
        const z1 = Math.sin(angle) * 1.5;
        const x2 = Math.cos(angle + Math.PI) * 1.5;
        const z2 = Math.sin(angle + Math.PI) * 1.5;

        const sphereGeo = new THREE.SphereGeometry(0.2, 16, 16);
        const m1 = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: 0x00f0ff, wireframe }));
        m1.position.set(x1, y, z1);
        const m2 = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: 0x9d4edd, wireframe }));
        m2.position.set(x2, y, z2);
        dnaGroup.add(m1);
        dnaGroup.add(m2);

        // Rung connecting
        const lineGeo = new THREE.CylinderGeometry(0.04, 0.04, 3, 8);
        const rung = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe }));
        rung.position.set(0, y, 0);
        rung.rotation.z = Math.PI / 2;
        rung.rotation.y = angle;
        dnaGroup.add(rung);
      }
      modelGroup.add(dnaGroup);

    } else if (q.includes('atome') || q.includes('atom') || q.includes('electron') || q.includes('molecule')) {
      detected = 'atom';
      parts = [
        { id: 'a1', name: 'Noyau (Protons & Neutrons)', description: 'Centre dense et massif de l’atome.', position: [0, 0, 0] },
        { id: 'a2', name: 'Orbitales électroniques', description: 'Trajectoires des électrons en mouvement ultrarapide.', position: [2, 1, 0] },
      ];
      const atomGroup = new THREE.Group();
      const coreMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xff5500, emissive: 0xaa2200, wireframe })
      );
      atomGroup.add(coreMesh);

      for (let i = 0; i < 3; i++) {
        const orbitGroup = new THREE.Group();
        orbitGroup.rotation.z = (i * Math.PI) / 3;
        orbitGroup.rotation.y = (i * Math.PI) / 4;
        
        const ringGeo = new THREE.TorusGeometry(3, 0.03, 16, 64);
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.6 }));
        orbitGroup.add(ring);

        const electron = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00ffff })
        );
        electron.position.set(3, 0, 0);
        electron.userData = { speed: 2 + i, angle: i * 2 };
        orbitGroup.add(electron);
        atomGroup.add(orbitGroup);
      }
      modelGroup.add(atomGroup);

    } else {
      detected = 'generic';
      parts = [
        { id: 'g1', name: 'Noyau structurel', description: 'Composant central modélisé par Copernic AI.', position: [0, 0, 0] },
        { id: 'g2', name: 'Anneaux énergétiques périphériques', description: 'Flux dynamiques et champs de force associés.', position: [2, 1, 0] },
      ];
      const genGroup = new THREE.Group();
      const geo = new THREE.IcosahedronGeometry(2.2, 2);
      const mat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, wireframe: true, roughness: 0.2 });
      const mesh = new THREE.Mesh(geo, mat);
      genGroup.add(mesh);

      const inner = new THREE.Mesh(
        new THREE.SphereGeometry(1.2, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0x9d4edd, emissive: 0x4400aa })
      );
      genGroup.add(inner);
      modelGroup.add(genGroup);
    }

    setActiveModelType(detected);
    setAnnotations(parts);

    // Resize handler
    const handleResize = () => {
      if (!mountRef.current || !rendererRef.current) return;
      const w = mountRef.current.clientWidth || 800;
      const h = mountRef.current.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation loop
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      if (autoRotate && modelGroupRef.current) {
        modelGroupRef.current.rotation.y += 0.005;
      }

      // Exploded view animation offset
      if (modelGroupRef.current) {
        modelGroupRef.current.children.forEach((child) => {
          if (child.userData && child.userData.explodeOffset) {
            const targetZ = exploded ? child.userData.explodeOffset[2] * 1.8 : 0;
            child.position.z += (targetZ - child.position.z) * 0.1;
          }
        });
      }

      if (rendererRef.current && sceneRef.current) {
        rendererRef.current.render(sceneRef.current, camera);
      }
    };
    animate();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animFrameRef.current);
      if (rendererRef.current && rendererRef.current.domElement) {
        rendererRef.current.dispose();
      }
    };
  }, [isOpen, modelQuery, exploded, wireframe, autoRotate]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visualiseur 3D interactif Copernic"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-8 backdrop-blur-md"
    >
      <div className="relative flex h-[min(92vh,900px)] w-full max-w-6xl flex-col rounded-2xl border border-white/20 bg-[#07090e] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-black/60">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-white capitalize">
                Modélisation 3D : {modelQuery || 'Objet interactif'}
              </h2>
              <p className="text-xs text-slate-400">
                Visualisation vectorielle 3D interactive, vue éclatée, annotations et inspection des composants par Copernic AI.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                autoRotate ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200' : 'border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <RotateCcw className="inline h-3.5 w-3.5 mr-1" />
              Rotation
            </button>
            <button
              type="button"
              onClick={() => setExploded((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                exploded ? 'border-violet-400 bg-violet-500/20 text-violet-200' : 'border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Layers className="inline h-3.5 w-3.5 mr-1" />
              {exploded ? 'Vue assemblée' : 'Vue éclatée'}
            </button>
            <button
              type="button"
              onClick={() => setWireframe((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                wireframe ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200' : 'border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Box className="inline h-3.5 w-3.5 mr-1" />
              Wireframe
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le visualiseur 3D"
              className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewport & Side Annotations */}
        <div className="relative flex-1 flex flex-col lg:flex-row overflow-hidden bg-gradient-to-b from-[#07090e] to-black">
          {/* Three.js Canvas container */}
          <div ref={mountRef} className="relative flex-1 h-full min-h-[400px] cursor-grab active:cursor-grabbing" />

          {/* Annotations & Parts Sidebar */}
          <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-white/10 bg-black/80 p-5 overflow-y-auto space-y-4">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Composants &amp; Annotations ({annotations.length})
            </h3>
            <div className="space-y-2.5">
              {annotations.map((part) => {
                const isSelected = selectedPart?.id === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedPart(isSelected ? null : part)}
                    className={`w-full text-left rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-400/15 text-white shadow-lg'
                        : 'border-white/10 bg-[#090c12] text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between font-medium text-xs text-cyan-200">
                      <span>{part.name}</span>
                      <Eye className="h-3.5 w-3.5 text-cyan-400" />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                      {part.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#090c12] p-3.5 space-y-2">
              <div className="text-xs font-medium text-white">Demander une autre modélisation</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex: Le système solaire, un cœur..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.currentTarget.value.trim() && onRunPrompt) {
                      onRunPrompt(`montre moi ${e.currentTarget.value.trim()}`);
                      e.currentTarget.value = '';
                    }
                  }}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
