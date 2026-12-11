import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { gameState } from '../../GameState';

const SKIN_TONES = ['#f2c29b', '#e0ac69', '#c68642', '#8d5524', '#f1c27d'];
const HAIR_TONES = ['#1a1412', '#3b271c', '#5c3c24', '#111111', '#8b6837'];

// Shared geometries & shadow texture across all 22 player instances for fast GPU rendering
const SHARED_GEOS = {
  shadow: new THREE.PlaneGeometry(1.35, 1.35),
  ring: new THREE.RingGeometry(0.68, 0.92, 24),
  chevron: new THREE.ConeGeometry(0.18, 0.34, 4),
  chargeBg: new THREE.BoxGeometry(1.35, 0.16, 0.05),
  chargeFill: new THREE.BoxGeometry(1.3, 0.12, 0.05),
  torso: new THREE.CylinderGeometry(0.25, 0.21, 0.62, 10),
  shoulder: new THREE.CapsuleGeometry(0.145, 0.44, 4, 8),
  chestBand: new THREE.BoxGeometry(0.42, 0.09, 0.015),
  neck: new THREE.CylinderGeometry(0.085, 0.1, 0.12, 8),
  shorts: new THREE.CylinderGeometry(0.215, 0.225, 0.24, 10),
  sleeve: new THREE.CapsuleGeometry(0.075, 0.16, 3, 6),
  forearm: new THREE.CapsuleGeometry(0.06, 0.22, 3, 6),
  hand: new THREE.SphereGeometry(0.065, 8, 8),
  gkGlove: new THREE.SphereGeometry(0.092, 8, 8),
  thigh: new THREE.CapsuleGeometry(0.092, 0.24, 3, 6),
  sock: new THREE.CapsuleGeometry(0.072, 0.26, 3, 6),
  boot: new THREE.CapsuleGeometry(0.062, 0.14, 3, 6),
  head: new THREE.SphereGeometry(0.205, 12, 12),
  hair: new THREE.SphereGeometry(0.212, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
};

let cachedShadowTex = null;
function getSoftShadowTexture() {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  cachedShadowTex = new THREE.CanvasTexture(canvas);
  return cachedShadowTex;
}

const COLOR_CYAN = new THREE.Color('#00e5ff');
const COLOR_GOLD = new THREE.Color('#f0d078');
const COLOR_P2 = new THREE.Color('#ff2d55');
const COLOR_GREEN = new THREE.Color('#30d158');

export default function Player({ playerIndex }) {
  const groupRef = useRef();
  const bodyRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const markerGroupRef = useRef();
  const ringRef = useRef();
  const ringMatRef = useRef();
  const chevronMatRef = useRef();
  const nameRef = useRef();
  const chargeBgRef = useRef();
  const chargeFillRef = useRef();
  const prevPosRef = useRef({ x: 0, z: 0 });
  const stridePhaseRef = useRef(0);
  const currentYawRef = useRef(0);

  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  const player = gameState.players[playerIndex];
  const isHome = playerIndex < 11;
  const isGK = playerIndex === 0 || playerIndex === 11;

  const homeColor = gameState.homeTeam?.color || '#ffffff';
  const homeSecondary = gameState.homeTeam?.secondaryColor || '#1e1e2e';
  const awayColor = gameState.awayTeam?.secondaryColor || gameState.awayTeam?.color || '#ff2d55';
  const awayShorts = gameState.awayTeam?.color || '#12121a';

  const jerseyColor = isGK
    ? (isHome ? '#ff9f0a' : '#30d158')
    : (isHome ? homeColor : awayColor);
  const shortsColor = isHome ? homeSecondary : awayShorts;
  const accentColor = isHome ? homeSecondary : awayShorts;

  const skinColor = SKIN_TONES[playerIndex % SKIN_TONES.length];
  const hairColor = HAIR_TONES[(playerIndex * 3) % HAIR_TONES.length];
  const handColor = isGK ? '#f8fafc' : skinColor;

  useFrame((state, delta) => {
    const p = gameState.players[playerIndex];
    if (!p || !groupRef.current) return;

    const dt = Math.min(delta, 0.05);
    groupRef.current.position.set(p.x, 0, p.z);

    // Smooth shortest-angle yaw interpolation eliminates choppy visual direction snaps
    const targetYaw = -p.rotation + Math.PI / 2;
    const yawDiff = Math.atan2(Math.sin(targetYaw - currentYawRef.current), Math.cos(targetYaw - currentYawRef.current));
    currentYawRef.current += yawDiff * Math.min(1, dt * 16);
    groupRef.current.rotation.y = currentYawRef.current;

    const dx = p.x - prevPosRef.current.x;
    const dz = p.z - prevPosRef.current.z;
    prevPosRef.current.x = p.x;
    prevPosRef.current.z = p.z;
    const instSpeed = Math.hypot(dx, dz) / Math.max(dt, 0.008);

    const damp = Math.exp(-12 * dt);

    if (p.diveTimer > 0) {
      const dir = p.diveDir || 1;
      if (bodyRef.current) {
        bodyRef.current.position.y = 0.42;
        bodyRef.current.rotation.x = 0.15;
        bodyRef.current.rotation.z = dir * 1.32;
      }
      if (leftArmRef.current) leftArmRef.current.rotation.x = -2.4;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -2.4;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0.25;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -0.15;
    } else if (p.parryTimer > 0) {
      if (bodyRef.current) {
        bodyRef.current.position.y = 0.28;
        bodyRef.current.rotation.x = -0.12;
        bodyRef.current.rotation.z = 0;
      }
      if (leftArmRef.current) leftArmRef.current.rotation.x = -2.1;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -2.1;
    } else if (p.kickTimer > 0) {
      if (bodyRef.current) {
        bodyRef.current.position.y = 0.05;
        bodyRef.current.rotation.x = -0.15;
        bodyRef.current.rotation.z = 0;
      }
      if (rightLegRef.current) rightLegRef.current.rotation.x = -1.25;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0.35;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = 0.5;
    } else if (p.tackleTimer > 0) {
      if (bodyRef.current) {
        bodyRef.current.position.y = -0.32;
        bodyRef.current.rotation.x = 0.72;
        bodyRef.current.rotation.z = 0;
      }
      if (rightLegRef.current) rightLegRef.current.rotation.x = -1.15;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0.55;
      if (leftArmRef.current) leftArmRef.current.rotation.x = 0.6;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -0.4;
    } else if (!p.isGK && p.hasBall && gameState.phase === 'throwin') {
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.x = -0.08;
        bodyRef.current.rotation.z = 0;
      }
      if (leftArmRef.current) leftArmRef.current.rotation.x = -2.65;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -2.65;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0.15;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -0.15;
    } else if (p.isGK && p.hasBall) {
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.x = 0.08;
        bodyRef.current.rotation.z = 0;
      }
      if (leftArmRef.current) leftArmRef.current.rotation.x = -1.18;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -1.18;
      if (leftLegRef.current) leftLegRef.current.rotation.x *= damp;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= damp;
    } else if (instSpeed > 0.4) {
      stridePhaseRef.current += dt * Math.min(20, instSpeed * 1.15);
      const swing = Math.sin(stridePhaseRef.current) * Math.min(0.75, instSpeed * 0.055);
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;
      if (bodyRef.current) {
        bodyRef.current.position.y = Math.abs(Math.sin(stridePhaseRef.current)) * 0.08;
        bodyRef.current.rotation.x = Math.min(0.18, instSpeed * 0.012);
        bodyRef.current.rotation.z *= damp;
      }
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x *= damp;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= damp;
      if (leftArmRef.current) leftArmRef.current.rotation.x *= damp;
      if (rightArmRef.current) rightArmRef.current.rotation.x *= damp;
      if (bodyRef.current) {
        bodyRef.current.position.y *= damp;
        bodyRef.current.rotation.x *= damp;
        bodyRef.current.rotation.z *= damp;
      }
    }

    // Update control ring / name visibility strictly via refs (zero React re-renders during gameplay!)
    const controlled = gameState.controlledPlayerIndex === playerIndex;
    const p2Controlled = gameState.matchMode !== 'solo' && gameState.controlledAwayPlayerIndex === playerIndex;
    const active = controlled || p2Controlled;
    const isAi = controlled && (gameState.controlScheme === 'aiVoice' || Boolean(gameState.aiDirective.action));
    const markerColor = p2Controlled ? COLOR_P2 : (isAi ? COLOR_GOLD : COLOR_CYAN);

    if (markerGroupRef.current) {
      markerGroupRef.current.visible = active;
    }
    if (nameRef.current) {
      nameRef.current.visible = active || p.hasBall;
    }

    if (active) {
      if (ringRef.current) {
        ringRef.current.rotation.z = state.clock.elapsedTime * (isAi ? 4.5 : 2.2);
      }
      if (ringMatRef.current) ringMatRef.current.color.copy(markerColor);
      if (chevronMatRef.current) chevronMatRef.current.color.copy(markerColor);
    }

    if (chargeBgRef.current && chargeFillRef.current) {
      const charging = controlled && gameState.charge.active;
      chargeBgRef.current.visible = charging;
      chargeFillRef.current.visible = charging;
      if (charging) {
        const pwr = Math.max(0.08, Math.min(1, gameState.charge.power));
        chargeFillRef.current.scale.x = pwr;
        chargeFillRef.current.position.x = -0.65 * (1 - pwr);
        chargeFillRef.current.material.color.copy(
          pwr > 0.8 ? COLOR_P2 : pwr > 0.45 ? COLOR_GOLD : COLOR_GREEN
        );
      }
    }
  });

  const label = player?.name ? `${player.number || ''} ${player.name}`.trim() : `P${playerIndex + 1}`;
  const handGeo = isGK ? SHARED_GEOS.gkGlove : SHARED_GEOS.hand;

  return (
    <group ref={groupRef}>
      {/* Soft Radial Contact Shadow */}
      <mesh geometry={SHARED_GEOS.shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]}>
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>

      {/* Controlled Player Tactical Ring, Overhead Chevron & Power Charge Bar (toggled via refs) */}
      <group ref={markerGroupRef} visible={false}>
        <mesh ref={ringRef} geometry={SHARED_GEOS.ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <meshBasicMaterial ref={ringMatRef} color="#00e5ff" transparent opacity={0.95} />
        </mesh>
        <mesh geometry={SHARED_GEOS.chevron} position={[0, 2.62, 0]} rotation={[Math.PI, 0, 0]}>
          <meshBasicMaterial ref={chevronMatRef} color="#00e5ff" />
        </mesh>
        <mesh ref={chargeBgRef} geometry={SHARED_GEOS.chargeBg} position={[0, 2.98, 0]} visible={false}>
          <meshBasicMaterial color="#0f172a" />
        </mesh>
        <mesh ref={chargeFillRef} geometry={SHARED_GEOS.chargeFill} position={[0, 2.98, 0.035]} visible={false}>
          <meshBasicMaterial color="#30d158" />
        </mesh>
      </group>

      {/* Sculpted Athletic Footballer Body */}
      <group ref={bodyRef}>
        <mesh geometry={SHARED_GEOS.torso} position={[0, 1.24, 0]} scale={[1.15, 1, 0.72]} castShadow>
          <meshStandardMaterial color={jerseyColor} roughness={0.62} />
        </mesh>
        <mesh geometry={SHARED_GEOS.shoulder} position={[0, 1.48, 0]} rotation={[0, 0, Math.PI / 2]}>
          <meshStandardMaterial color={jerseyColor} roughness={0.62} />
        </mesh>
        <mesh geometry={SHARED_GEOS.chestBand} position={[0, 1.32, 0.165]}>
          <meshStandardMaterial color={accentColor} roughness={0.5} />
        </mesh>
        <mesh geometry={SHARED_GEOS.neck} position={[0, 1.6, 0]}>
          <meshStandardMaterial color={skinColor} roughness={0.68} />
        </mesh>
        <mesh geometry={SHARED_GEOS.shorts} position={[0, 0.84, 0]} scale={[1.1, 1, 0.72]}>
          <meshStandardMaterial color={shortsColor} roughness={0.7} />
        </mesh>

        {/* Left Arm + Glove/Hand */}
        <group ref={leftArmRef} position={[-0.36, 1.48, 0]}>
          <mesh geometry={SHARED_GEOS.sleeve} position={[0, -0.14, 0]}>
            <meshStandardMaterial color={jerseyColor} roughness={0.65} />
          </mesh>
          <mesh geometry={SHARED_GEOS.forearm} position={[0, -0.38, 0]}>
            <meshStandardMaterial color={skinColor} roughness={0.7} />
          </mesh>
          <mesh geometry={handGeo} position={[0, -0.54, 0]}>
            <meshStandardMaterial color={handColor} roughness={0.55} />
          </mesh>
        </group>

        {/* Right Arm + Glove/Hand */}
        <group ref={rightArmRef} position={[0.36, 1.48, 0]}>
          <mesh geometry={SHARED_GEOS.sleeve} position={[0, -0.14, 0]}>
            <meshStandardMaterial color={jerseyColor} roughness={0.65} />
          </mesh>
          <mesh geometry={SHARED_GEOS.forearm} position={[0, -0.38, 0]}>
            <meshStandardMaterial color={skinColor} roughness={0.7} />
          </mesh>
          <mesh geometry={handGeo} position={[0, -0.54, 0]}>
            <meshStandardMaterial color={handColor} roughness={0.55} />
          </mesh>
        </group>

        {/* Left Leg (Thigh + Sock + Cleat) */}
        <group ref={leftLegRef} position={[-0.14, 0.76, 0]}>
          <mesh geometry={SHARED_GEOS.thigh} position={[0, -0.18, 0]}>
            <meshStandardMaterial color={shortsColor} roughness={0.7} />
          </mesh>
          <mesh geometry={SHARED_GEOS.sock} position={[0, -0.45, 0]} castShadow>
            <meshStandardMaterial color={jerseyColor} roughness={0.7} />
          </mesh>
          <mesh geometry={SHARED_GEOS.boot} position={[0, -0.68, 0.05]}>
            <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.25} />
          </mesh>
        </group>

        {/* Right Leg (Thigh + Sock + Cleat) */}
        <group ref={rightLegRef} position={[0.14, 0.76, 0]}>
          <mesh geometry={SHARED_GEOS.thigh} position={[0, -0.18, 0]}>
            <meshStandardMaterial color={shortsColor} roughness={0.7} />
          </mesh>
          <mesh geometry={SHARED_GEOS.sock} position={[0, -0.45, 0]} castShadow>
            <meshStandardMaterial color={jerseyColor} roughness={0.7} />
          </mesh>
          <mesh geometry={SHARED_GEOS.boot} position={[0, -0.68, 0.05]}>
            <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.25} />
          </mesh>
        </group>

        {/* Head & Hair */}
        <mesh geometry={SHARED_GEOS.head} position={[0, 1.79, 0]}>
          <meshStandardMaterial color={skinColor} roughness={0.68} />
        </mesh>
        <mesh geometry={SHARED_GEOS.hair} position={[0, 1.89, -0.02]}>
          <meshStandardMaterial color={hairColor} roughness={0.85} />
        </mesh>
      </group>

      {/* Active/Carrier Player Name Tag (only visible on active/ball-carrying player) */}
      <Text
        ref={nameRef}
        visible={false}
        position={[0, 2.28, 0]}
        fontSize={0.4}
        color={isHome ? '#f8fafc' : '#fde047'}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.04}
        outlineColor="#000000"
      >
        {label}
      </Text>
    </group>
  );
}
