import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { gameState } from '../../GameState';

export default function Referee() {
  const groupRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const cardRef = useRef();
  const yellowCardMeshRef = useRef();
  const strideRef = useRef(0);
  const prevPos = useRef({ x: 0, z: -12 });

  useFrame((state, delta) => {
    const ref = gameState.referee;
    if (!groupRef.current || !ref) return;

    groupRef.current.position.set(ref.x, 0, ref.z);
    groupRef.current.rotation.y = -ref.rotation + Math.PI / 2;

    const dx = ref.x - prevPos.current.x;
    const dz = ref.z - prevPos.current.z;
    prevPos.current.x = ref.x;
    prevPos.current.z = ref.z;
    const speed = Math.hypot(dx, dz) / Math.max(delta, 0.008);

    if (speed > 0.4) {
      strideRef.current += delta * Math.min(18, speed * 1.15);
      const swing = Math.sin(strideRef.current) * 0.55;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.8;
      if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.8;
    }

    const cardVisible = ref.cardTimer > 0 || (gameState.phase === 'foul' && gameState.foulInfo.card === 'yellow');
    if (yellowCardMeshRef.current) {
      yellowCardMeshRef.current.visible = cardVisible;
    }
    if (cardRef.current) {
      cardRef.current.rotation.x = cardVisible ? -2.3 + Math.sin(state.clock.elapsedTime * 6) * 0.1 : 0;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.5, 14]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.35} />
      </mesh>

      {/* Referee Kit (Fluorescent Yellow & Black) */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <boxGeometry args={[0.5, 0.6, 0.27]} />
        <meshStandardMaterial color="#facc15" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.84, 0]} castShadow>
        <boxGeometry args={[0.46, 0.23, 0.25]} />
        <meshStandardMaterial color="#111827" roughness={0.7} />
      </mesh>

      {/* Arms */}
      <mesh position={[-0.33, 1.22, 0]} castShadow>
        <capsuleGeometry args={[0.07, 0.35, 4, 8]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <group ref={cardRef} position={[0.33, 1.46, 0]}>
        <mesh position={[0, -0.18, 0]}>
          <capsuleGeometry args={[0.07, 0.35, 4, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        {/* Raised Yellow Card */}
        <mesh ref={yellowCardMeshRef} position={[0, -0.45, 0.05]} visible={false}>
          <boxGeometry args={[0.14, 0.2, 0.02]} />
          <meshBasicMaterial color="#fde047" />
        </mesh>
      </group>

      {/* Legs */}
      <group ref={leftLegRef} position={[-0.13, 0.74, 0]}>
        <mesh position={[0, -0.35, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.5, 4, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>
      <group ref={rightLegRef} position={[0.13, 0.74, 0]}>
        <mesh position={[0, -0.35, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.5, 4, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>

      {/* Head */}
      <mesh position={[0, 1.78, 0]} castShadow>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshStandardMaterial color="#e0ac69" roughness={0.68} />
      </mesh>
    </group>
  );
}
