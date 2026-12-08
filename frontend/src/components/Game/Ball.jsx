import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gameState, GAMEPLAY } from '../../GameState';

function createFootballTextures() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 256;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  bctx.fillStyle = '#ffffff';
  bctx.fillRect(0, 0, 512, 256);

  // Recessed panel seams
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#333333';
  bctx.lineWidth = 4;

  for (let x = 0; x < 512; x += 64) {
    for (let y = 0; y < 256; y += 64) {
      ctx.strokeRect(x, y, 64, 64);
      bctx.strokeRect(x, y, 64, 64);
    }
  }

  ctx.fillStyle = '#0f172a';
  const spots = [
    [64, 64], [192, 64], [320, 64], [448, 64],
    [128, 160], [256, 160], [384, 160],
  ];
  for (const [cx, cy] of spots) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * 22;
      const py = cy + Math.sin(a) * 22;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#d4a843';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  return { colorMap, bumpMap };
}

export default function Ball() {
  const ballRef = useRef();
  const shadowRef = useRef();
  const { colorMap, bumpMap } = useMemo(() => createFootballTextures(), []);

  useFrame((_, delta) => {
    const b = gameState.ball;
    if (!ballRef.current) return;

    ballRef.current.position.set(b.x, b.y, b.z);
    ballRef.current.rotation.x += b.vz * delta * 2.1;
    ballRef.current.rotation.z -= b.vx * delta * 2.1;

    if (shadowRef.current) {
      shadowRef.current.position.set(b.x, 0.03, b.z);
      const heightFactor = Math.max(0.35, 1 - (b.y - GAMEPLAY.BALL_RADIUS) * 0.08);
      shadowRef.current.scale.set(heightFactor, heightFactor, 1);
      shadowRef.current.material.opacity = 0.45 * heightFactor;
    }
  });

  return (
    <group>
      <mesh ref={ballRef} position={[0, GAMEPLAY.BALL_RADIUS, 0]} castShadow>
        <sphereGeometry args={[GAMEPLAY.BALL_RADIUS, 32, 32]} />
        <meshStandardMaterial
          map={colorMap}
          bumpMap={bumpMap}
          bumpScale={0.015}
          roughness={0.22}
          metalness={0.12}
        />
      </mesh>

      <mesh ref={shadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[GAMEPLAY.BALL_RADIUS * 1.2, 18]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}
