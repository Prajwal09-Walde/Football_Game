import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { PITCH, gameState } from '../../GameState';

function createAdBoardTexture(text, bgHex, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 64);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 5);
  ctx.fillRect(0, 59, 512, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDomeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#040814');
  grad.addColorStop(0.55, '#0b162e');
  grad.addColorStop(0.82, '#16284c');
  grad.addColorStop(1.0, '#1e2c4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CrowdInstanced() {
  const meshRef = useRef();
  const accumRef = useRef(0);
  const count = 1200;

  const { matrices, colors, basePositions } = useMemo(() => {
    const dummy = new THREE.Object3D();
    const matArr = [];
    const colArr = new Float32Array(count * 3);
    const posArr = [];

    const homeCol = new THREE.Color(gameState.homeTeam?.color || '#ffffff');
    const awayCol = new THREE.Color(gameState.awayTeam?.color || '#ff2d55');
    const palette = [
      homeCol,
      homeCol,
      awayCol,
      new THREE.Color('#d4a843'),
      new THREE.Color('#e2e8f0'),
      new THREE.Color('#334155'),
      new THREE.Color('#00e5ff'),
      new THREE.Color('#475569'),
    ];

    const { HALF_LENGTH, HALF_WIDTH } = PITCH;

    for (let i = 0; i < count; i++) {
      const section = i % 4;
      const tier = Math.floor(Math.random() * 11);
      const y = 3.0 + tier * 1.1;
      let x = 0;
      let z = 0;

      if (section === 0) {
        x = (Math.random() - 0.5) * (PITCH.LENGTH + 18);
        z = -HALF_WIDTH - 9 - tier * 1.4;
      } else if (section === 1) {
        x = (Math.random() - 0.5) * (PITCH.LENGTH + 18);
        z = HALF_WIDTH + 9 + tier * 1.4;
      } else if (section === 2) {
        x = -HALF_LENGTH - 10 - tier * 1.4;
        z = (Math.random() - 0.5) * (PITCH.WIDTH + 14);
      } else {
        x = HALF_LENGTH + 10 + tier * 1.4;
        z = (Math.random() - 0.5) * (PITCH.WIDTH + 14);
      }

      dummy.position.set(x, y, z);
      dummy.scale.set(0.65, 0.95, 0.65);
      dummy.updateMatrix();
      matArr.push(dummy.matrix.clone());
      posArr.push({ x, y, z, phase: Math.random() * Math.PI * 2 });

      const c = palette[Math.floor(Math.random() * palette.length)];
      colArr[i * 3] = c.r;
      colArr[i * 3 + 1] = c.g;
      colArr[i * 3 + 2] = c.b;
    }

    return { matrices: matArr, colors: colArr, basePositions: posArr };
  }, []);

  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      meshRef.current.setMatrixAt(i, matrices[i]);
      meshRef.current.setColorAt(i, new THREE.Color(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]));
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [matrices, colors]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    // Update crowd animation at ~18Hz to keep GPU buffer uploads smooth at 60+ FPS
    accumRef.current += delta;
    if (accumRef.current < 0.055) return;
    accumRef.current = 0;

    const isExcited = gameState.phase === 'goal' || gameState.phase === 'penalty' || gameState.phase === 'var' || gameState.phase === 'shootout';
    const t = state.clock.elapsedTime;
    const amp = gameState.phase === 'goal' ? 0.65 : isExcited ? 0.25 : 0.08;
    const freq = gameState.phase === 'goal' ? 11 : 2.8;

    for (let i = 0; i < count; i += 2) {
      const bp = basePositions[i];
      const dy = Math.abs(Math.sin(t * freq + bp.phase)) * amp;
      dummy.position.set(bp.x, bp.y + dy, bp.z);
      dummy.scale.set(0.68, 1.0, 0.68);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <capsuleGeometry args={[0.32, 0.5, 3, 5]} />
      <meshLambertMaterial />
    </instancedMesh>
  );
}

export default function Stadium() {
  const { HALF_LENGTH, HALF_WIDTH } = PITCH;

  const adTexMain = useMemo(() => createAdBoardTexture('FC ULTIMATE 27  •  AI VOICE ENGINE  •  UNREAL PITCH', '#0a0d18', '#d4a843'), []);
  const adTexSide = useMemo(() => createAdBoardTexture('NEXT-GEN FOOTBALL  •  VAR LIVE REVIEW', '#090e1a', '#00e5ff'), []);
  const skyTex = useMemo(() => createSkyDomeTexture(), []);

  const floodlightPositions = [
    [-HALF_LENGTH - 15, 0, -HALF_WIDTH - 15],
    [HALF_LENGTH + 15, 0, -HALF_WIDTH - 15],
    [-HALF_LENGTH - 15, 0, HALF_WIDTH + 15],
    [HALF_LENGTH + 15, 0, HALF_WIDTH + 15],
  ];

  const cornerStandPositions = [
    [-HALF_LENGTH - 14, -HALF_WIDTH - 14, Math.PI / 4],
    [HALF_LENGTH + 14, -HALF_WIDTH - 14, -Math.PI / 4],
    [-HALF_LENGTH - 14, HALF_WIDTH + 14, -Math.PI / 4],
    [HALF_LENGTH + 14, HALF_WIDTH + 14, Math.PI / 4],
  ];

  return (
    <group>
      {/* Dusk/Night Sky Dome & Atmospheric Fog */}
      <color attach="background" args={['#060b16']} />
      <fog attach="fog" args={['#081020', 120, 310]} />
      <mesh>
        <sphereGeometry args={[280, 24, 16]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} depthWrite={false} />
      </mesh>

      {/* Realistic Stadium Lighting Rig (optimized single shadow caster) */}
      <hemisphereLight args={['#b3d0ff', '#1b4d26', 0.95]} />
      <ambientLight intensity={0.32} color="#dce8ff" />
      <directionalLight
        position={[32, 76, 28]}
        intensity={2.05}
        color="#fff9eb"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-camera-near={15}
        shadow-camera-far={220}
        shadow-camera-left={-68}
        shadow-camera-right={68}
        shadow-camera-top={52}
        shadow-camera-bottom={-52}
      />
      <directionalLight position={[-42, 48, -36]} intensity={0.85} color="#c4dcff" />

      {/* Animated 3D Spectators */}
      <CrowdInstanced />

      {/* LED Perimeter Advertising Boards */}
      <mesh position={[0, 0.55, -HALF_WIDTH - 3.2]}>
        <boxGeometry args={[PITCH.LENGTH + 4, 1.1, 0.35]} />
        <meshStandardMaterial map={adTexMain} emissive="#ffffff" emissiveMap={adTexMain} emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0, 0.55, HALF_WIDTH + 3.2]}>
        <boxGeometry args={[PITCH.LENGTH + 4, 1.1, 0.35]} />
        <meshStandardMaterial map={adTexMain} emissive="#ffffff" emissiveMap={adTexMain} emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[-HALF_LENGTH - 3.6, 0.55, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[PITCH.WIDTH + 4, 1.1, 0.35]} />
        <meshStandardMaterial map={adTexSide} emissive="#ffffff" emissiveMap={adTexSide} emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[HALF_LENGTH + 3.6, 0.55, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[PITCH.WIDTH + 4, 1.1, 0.35]} />
        <meshStandardMaterial map={adTexSide} emissive="#ffffff" emissiveMap={adTexSide} emissiveIntensity={0.45} />
      </mesh>

      {/* Team Dugouts / Technical Benches */}
      {[-12, 12].map((bx, idx) => (
        <group key={idx} position={[bx, 0, -HALF_WIDTH - 5.2]}>
          <mesh position={[0, 1.1, 0]} castShadow>
            <boxGeometry args={[7.5, 2.2, 1.8]} />
            <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.32} />
          </mesh>
          <mesh position={[0, 2.25, 0.2]} rotation={[0.18, 0, 0]}>
            <boxGeometry args={[7.8, 0.14, 2.2]} />
            <meshStandardMaterial color={idx === 0 ? '#d4a843' : '#00e5ff'} metalness={0.45} />
          </mesh>
        </group>
      ))}

      {/* Tiered Grandstands (North & South) with Roof Trusses */}
      <group position={[0, 0, -HALF_WIDTH - 16]}>
        <mesh position={[0, 6.4, 0]} rotation={[0.45, 0, 0]}>
          <boxGeometry args={[PITCH.LENGTH + 26, 2, 24]} />
          <meshStandardMaterial color="#181e2c" roughness={0.85} />
        </mesh>
        <mesh position={[0, 17, -3.5]}>
          <boxGeometry args={[PITCH.LENGTH + 28, 0.7, 20]} />
          <meshStandardMaterial color="#0f1420" metalness={0.58} roughness={0.35} />
        </mesh>
        <mesh position={[0, 16.5, 6]}>
          <boxGeometry args={[PITCH.LENGTH + 28, 0.38, 0.45]} />
          <meshBasicMaterial color="#d4a843" />
        </mesh>
      </group>

      <group position={[0, 0, HALF_WIDTH + 16]}>
        <mesh position={[0, 6.4, 0]} rotation={[-0.45, 0, 0]}>
          <boxGeometry args={[PITCH.LENGTH + 26, 2, 24]} />
          <meshStandardMaterial color="#181e2c" roughness={0.85} />
        </mesh>
        <mesh position={[0, 17, 3.5]}>
          <boxGeometry args={[PITCH.LENGTH + 28, 0.7, 20]} />
          <meshStandardMaterial color="#0f1420" metalness={0.58} roughness={0.35} />
        </mesh>
        <mesh position={[0, 16.5, -6]}>
          <boxGeometry args={[PITCH.LENGTH + 28, 0.38, 0.45]} />
          <meshBasicMaterial color="#00e5ff" />
        </mesh>
      </group>

      {/* East & West End Stands + Jumbo Scoreboards */}
      <group position={[-HALF_LENGTH - 17, 0, 0]}>
        <mesh position={[0, 6.4, 0]} rotation={[0, 0, -0.45]}>
          <boxGeometry args={[24, 2, PITCH.WIDTH + 22]} />
          <meshStandardMaterial color="#1e2436" roughness={0.85} />
        </mesh>
        <mesh position={[-3.5, 17, 0]}>
          <boxGeometry args={[20, 0.7, PITCH.WIDTH + 24]} />
          <meshStandardMaterial color="#0f1420" metalness={0.58} roughness={0.35} />
        </mesh>
        <mesh position={[1.5, 15, 0]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[18, 4.5, 0.6]} />
          <meshBasicMaterial color="#0b1328" />
        </mesh>
        <mesh position={[1.85, 15, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[16.8, 3.6]} />
          <meshBasicMaterial color="#00e5ff" transparent opacity={0.28} />
        </mesh>
      </group>

      <group position={[HALF_LENGTH + 17, 0, 0]}>
        <mesh position={[0, 6.4, 0]} rotation={[0, 0, 0.45]}>
          <boxGeometry args={[24, 2, PITCH.WIDTH + 22]} />
          <meshStandardMaterial color="#1e2436" roughness={0.85} />
        </mesh>
        <mesh position={[3.5, 17, 0]}>
          <boxGeometry args={[20, 0.7, PITCH.WIDTH + 24]} />
          <meshStandardMaterial color="#0f1420" metalness={0.58} roughness={0.35} />
        </mesh>
        <mesh position={[-1.5, 15, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <boxGeometry args={[18, 4.5, 0.6]} />
          <meshBasicMaterial color="#0b1328" />
        </mesh>
        <mesh position={[-1.85, 15, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[16.8, 3.6]} />
          <meshBasicMaterial color="#d4a843" transparent opacity={0.28} />
        </mesh>
      </group>

      {/* Enclosed Corner Stadium Bowl Blocks */}
      {cornerStandPositions.map(([cx, cz, rotY], idx) => (
        <mesh key={idx} position={[cx, 6.5, cz]} rotation={[0, rotY, 0]}>
          <boxGeometry args={[18, 13, 18]} />
          <meshStandardMaterial color="#141a28" roughness={0.88} />
        </mesh>
      ))}

      {/* Outer Stadium Concrete Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[320, 250]} />
        <meshStandardMaterial color="#0d121d" roughness={0.95} />
      </mesh>

      {/* Floodlight Towers with Volumetric Light Shafts */}
      {floodlightPositions.map(([x, y, z], idx) => {
        const yaw = Math.atan2(-x, -z);
        return (
          <group key={idx} position={[x, y, z]}>
            <mesh position={[0, 20, 0]}>
              <cylinderGeometry args={[0.45, 0.95, 40, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
            </mesh>
            <group position={[0, 40, 0]} rotation={[0, yaw, 0]}>
              <mesh>
                <boxGeometry args={[6.2, 2.5, 0.75]} />
                <meshStandardMaterial color="#1e293b" metalness={0.65} />
              </mesh>
              <mesh position={[0, 0, 0.4]}>
                <planeGeometry args={[5.5, 1.95]} />
                <meshBasicMaterial color="#fff9e6" />
              </mesh>
              <mesh position={[0, -14, 16]} rotation={[0.85, 0, 0]}>
                <coneGeometry args={[17, 38, 12, 1, true]} />
                <meshBasicMaterial color="#fff7d6" transparent opacity={0.036} side={THREE.DoubleSide} depthWrite={false} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}
