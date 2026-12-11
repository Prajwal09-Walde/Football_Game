import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { gameState } from '../../GameState';

const SKIN_TONES = ['#f2c29b', '#e0ac69', '#c68642', '#8d5524', '#f1c27d'];
const HAIR_TONES = ['#1a1412', '#3b271c', '#5c3c24', '#111111', '#8b6837'];

function createSoftShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export default function Player({ playerIndex }) {
  const groupRef = useRef();
  const bodyRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const ringRef = useRef();
  const chargeBgRef = useRef();
  const chargeFillRef = useRef();
  const prevPosRef = useRef({ x: 0, z: 0 });
  const stridePhaseRef = useRef(0);

  const shadowTex = useMemo(() => createSoftShadowTexture(), []);

  const [isControlled, setIsControlled] = useState(false);
  const [isP2Controlled, setIsP2Controlled] = useState(false);
  const [aiActive, setAiActive] = useState(false);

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

    groupRef.current.position.set(p.x, 0, p.z);
    groupRef.current.rotation.y = -p.rotation + Math.PI / 2;

    const dx = p.x - prevPosRef.current.x;
    const dz = p.z - prevPosRef.current.z;
    prevPosRef.current.x = p.x;
    prevPosRef.current.z = p.z;
    const instSpeed = Math.hypot(dx, dz) / Math.max(delta, 0.008);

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
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.8;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.8;
    } else if (instSpeed > 0.4) {
      stridePhaseRef.current += delta * Math.min(20, instSpeed * 1.15);
      const swing = Math.sin(stridePhaseRef.current) * Math.min(0.75, instSpeed * 0.055);
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;
      if (bodyRef.current) {
        bodyRef.current.position.y = Math.abs(Math.sin(stridePhaseRef.current)) * 0.08;
        bodyRef.current.rotation.x = Math.min(0.18, instSpeed * 0.012);
        bodyRef.current.rotation.z *= 0.75;
      }
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.8;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.8;
      if (leftArmRef.current) leftArmRef.current.rotation.x *= 0.8;
      if (rightArmRef.current) rightArmRef.current.rotation.x *= 0.8;
      if (bodyRef.current) {
        bodyRef.current.position.y *= 0.8;
        bodyRef.current.rotation.x *= 0.8;
        bodyRef.current.rotation.z *= 0.75;
      }
    }

    const controlled = gameState.controlledPlayerIndex === playerIndex;
    if (controlled !== isControlled) {
      setIsControlled(controlled);
    }

    const p2Controlled = gameState.matchMode !== 'solo' && gameState.controlledAwayPlayerIndex === playerIndex;
    if (p2Controlled !== isP2Controlled) {
      setIsP2Controlled(p2Controlled);
    }

    const isAi = controlled && (gameState.controlScheme === 'aiVoice' || Boolean(gameState.aiDirective.action));
    if (isAi !== aiActive) {
      setAiActive(isAi);
    }

    if (ringRef.current && (controlled || p2Controlled)) {
      ringRef.current.rotation.z = state.clock.elapsedTime * (isAi ? 4.5 : 2.2);
    }

    if (chargeBgRef.current && chargeFillRef.current) {
      const charging = controlled && gameState.charge.active;
      chargeBgRef.current.visible = charging;
      chargeFillRef.current.visible = charging;
      if (charging) {
        const pwr = Math.max(0.08, Math.min(1, gameState.charge.power));
        chargeFillRef.current.scale.x = pwr;
        chargeFillRef.current.position.x = -0.65 * (1 - pwr);
        chargeFillRef.current.material.color.set(
          pwr > 0.8 ? '#ff2d55' : pwr > 0.45 ? '#f0d078' : '#30d158'
        );
      }
    }
  });

  const label = player?.name ? `${player.number || ''} ${player.name}`.trim() : `P${playerIndex + 1}`;
  const numStr = String(player?.number || playerIndex + 1);

  return (
    <group ref={groupRef}>
      {/* Soft Radial Contact Shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]}>
        <planeGeometry args={[1.35, 1.35]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>

      {/* Controlled Player Tactical Ring & Overhead Chevron */}
      {(isControlled || isP2Controlled) && (
        <>
          <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={[0.68, 0.92, 32]} />
            <meshBasicMaterial color={isP2Controlled ? '#ff2d55' : (aiActive ? '#f0d078' : '#00e5ff')} transparent opacity={0.95} />
          </mesh>
          <mesh position={[0, 2.62, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.18, 0.34, 4]} />
            <meshBasicMaterial color={isP2Controlled ? '#ff2d55' : (aiActive ? '#f0d078' : '#00e5ff')} />
          </mesh>
          {/* 3D Power Charge Bar */}
          <mesh ref={chargeBgRef} position={[0, 2.98, 0]} visible={false}>
            <boxGeometry args={[1.35, 0.16, 0.05]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
          <mesh ref={chargeFillRef} position={[0, 2.98, 0.035]} visible={false}>
            <boxGeometry args={[1.3, 0.12, 0.05]} />
            <meshBasicMaterial color="#30d158" />
          </mesh>
        </>
      )}

      {/* Sculpted Athletic Footballer Body */}
      <group ref={bodyRef}>
        {/* Tapered Athletic Torso */}
        <mesh position={[0, 1.24, 0]} scale={[1.15, 1, 0.72]} castShadow>
          <cylinderGeometry args={[0.25, 0.21, 0.62, 12]} />
          <meshStandardMaterial color={jerseyColor} roughness={0.6} />
        </mesh>

        {/* Rounded Shoulders */}
        <mesh position={[0, 1.48, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.145, 0.44, 6, 12]} />
          <meshStandardMaterial color={jerseyColor} roughness={0.6} />
        </mesh>

        {/* Jersey Chest Band & Back Number */}
        <mesh position={[0, 1.32, 0.165]}>
          <boxGeometry args={[0.42, 0.09, 0.015]} />
          <meshStandardMaterial color={accentColor} roughness={0.48} />
        </mesh>
        <Text
          position={[0, 1.28, -0.175]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.22}
          color={accentColor}
          anchorX="center"
          anchorY="middle"
        >
          {numStr}
        </Text>

        {/* Neck */}
        <mesh position={[0, 1.6, 0]}>
          <cylinderGeometry args={[0.085, 0.1, 0.12, 10]} />
          <meshStandardMaterial color={skinColor} roughness={0.68} />
        </mesh>

        {/* Tapered Athletic Shorts */}
        <mesh position={[0, 0.84, 0]} scale={[1.1, 1, 0.72]} castShadow>
          <cylinderGeometry args={[0.215, 0.225, 0.24, 12]} />
          <meshStandardMaterial color={shortsColor} roughness={0.7} />
        </mesh>

        {/* Left Arm + Glove/Hand */}
        <group ref={leftArmRef} position={[-0.36, 1.48, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.16, 4, 8]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.38, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.22, 4, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.54, 0]} castShadow>
            <sphereGeometry args={[isGK ? 0.09 : 0.062, 8, 8]} />
            <meshStandardMaterial color={handColor} roughness={0.55} />
          </mesh>
        </group>

        {/* Right Arm + Glove/Hand */}
        <group ref={rightArmRef} position={[0.36, 1.48, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.16, 4, 8]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.38, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.22, 4, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.54, 0]} castShadow>
            <sphereGeometry args={[isGK ? 0.09 : 0.062, 8, 8]} />
            <meshStandardMaterial color={handColor} roughness={0.55} />
          </mesh>
        </group>

        {/* Left Leg (Thigh + Sock + Cleat) */}
        <group ref={leftLegRef} position={[-0.14, 0.76, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <capsuleGeometry args={[0.092, 0.24, 4, 8]} />
            <meshStandardMaterial color={shortsColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.45, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.26, 4, 8]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.68, 0.05]} castShadow>
            <capsuleGeometry args={[0.062, 0.14, 4, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.32} metalness={0.28} />
          </mesh>
        </group>

        {/* Right Leg (Thigh + Sock + Cleat) */}
        <group ref={rightLegRef} position={[0.14, 0.76, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <capsuleGeometry args={[0.092, 0.24, 4, 8]} />
            <meshStandardMaterial color={shortsColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.45, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.26, 4, 8]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.68, 0.05]} castShadow>
            <capsuleGeometry args={[0.062, 0.14, 4, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.32} metalness={0.28} />
          </mesh>
        </group>

        {/* Head & Hair */}
        <mesh position={[0, 1.79, 0]} castShadow>
          <sphereGeometry args={[0.205, 16, 16]} />
          <meshStandardMaterial color={skinColor} roughness={0.68} />
        </mesh>
        <mesh position={[0, 1.89, -0.02]} castShadow>
          <sphereGeometry args={[0.212, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={hairColor} roughness={0.85} />
        </mesh>
      </group>

      {/* Clean Broadcast Name Tag */}
      <Text
        position={[0, 2.28, 0]}
        fontSize={isControlled || isP2Controlled ? 0.44 : 0.34}
        color={isP2Controlled ? '#ff2d55' : isControlled ? (aiActive ? '#f0d078' : '#00e5ff') : '#e2e8f0'}
        fillOpacity={isControlled || isP2Controlled ? 1 : 0.78}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.045}
        outlineColor="#000000"
      >
        {label}
      </Text>
    </group>
  );
}
