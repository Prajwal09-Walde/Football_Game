import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PITCH, gameState } from '../../GameState';

export default function Goalpost({ side }) {
  const { HALF_LENGTH, GOAL_WIDTH, GOAL_HEIGHT, GOAL_DEPTH } = PITCH;
  const isHome = side === 'home';
  const x = isHome ? -HALF_LENGTH : HALF_LENGTH;
  const backDir = isHome ? -1 : 1;
  const halfW = GOAL_WIDTH / 2;
  const netBackRef = useRef();

  useFrame((state) => {
    const ripple = gameState.netRipple[side] || 0;
    if (netBackRef.current) {
      if (ripple > 0.01) {
        const wave = Math.sin(state.clock.elapsedTime * 22) * ripple * 0.45;
        netBackRef.current.position.x = backDir * (GOAL_DEPTH + Math.abs(wave));
        netBackRef.current.scale.z = 1 + Math.abs(wave) * 0.12;
      } else {
        netBackRef.current.position.x = backDir * GOAL_DEPTH;
        netBackRef.current.scale.z = 1;
      }
    }
  });

  return (
    <group position={[x, 0, 0]}>
      {/* Left Post */}
      <mesh position={[0, GOAL_HEIGHT / 2, -halfW]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, GOAL_HEIGHT, 14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.85} roughness={0.18} />
      </mesh>

      {/* Right Post */}
      <mesh position={[0, GOAL_HEIGHT / 2, halfW]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, GOAL_HEIGHT, 14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.85} roughness={0.18} />
      </mesh>

      {/* Crossbar */}
      <mesh position={[0, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, GOAL_WIDTH + 0.15, 14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.85} roughness={0.18} />
      </mesh>

      {/* Back & Ground Support Stanchions */}
      <mesh position={[backDir * GOAL_DEPTH, GOAL_HEIGHT / 2, -halfW]}>
        <cylinderGeometry args={[0.045, 0.045, GOAL_HEIGHT, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * GOAL_DEPTH, GOAL_HEIGHT / 2, halfW]}>
        <cylinderGeometry args={[0.045, 0.045, GOAL_HEIGHT, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * GOAL_DEPTH, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, GOAL_WIDTH, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), 0.04, -halfW]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.04, GOAL_DEPTH, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), 0.04, halfW]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.04, GOAL_DEPTH, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT, -halfW]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.04, GOAL_DEPTH, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT, halfW]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.04, GOAL_DEPTH, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.3} />
      </mesh>

      {/* High-Density Animated Back Net */}
      <mesh ref={netBackRef} position={[backDir * GOAL_DEPTH, GOAL_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[GOAL_WIDTH, GOAL_HEIGHT, 20, 8]} />
        <meshBasicMaterial color="#e8eef5" wireframe transparent opacity={0.42} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -halfW]}>
        <planeGeometry args={[GOAL_DEPTH, GOAL_HEIGHT, 8, 8]} />
        <meshBasicMaterial color="#e8eef5" wireframe transparent opacity={0.38} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, halfW]}>
        <planeGeometry args={[GOAL_DEPTH, GOAL_HEIGHT, 8, 8]} />
        <meshBasicMaterial color="#e8eef5" wireframe transparent opacity={0.38} />
      </mesh>
      <mesh position={[backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GOAL_DEPTH, GOAL_WIDTH, 8, 20]} />
        <meshBasicMaterial color="#e8eef5" wireframe transparent opacity={0.38} />
      </mesh>
    </group>
  );
}
