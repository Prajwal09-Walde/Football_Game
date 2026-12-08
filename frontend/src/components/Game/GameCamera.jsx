import { useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { gameState, PITCH } from '../../GameState';

export default function GameCamera() {
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(0, 34, 42));
  const lookTarget = useRef(new THREE.Vector3(0, 0.5, 0));

  useFrame(() => {
    const b = gameState.ball;

    if (gameState.replay.active) {
      // Dramatic low-angle close-up camera for Instant Goal Replay
      const sign = gameState.replay.goalX >= 0 ? -1 : 1;
      targetPos.current.set(b.x + sign * 12, 9.5, b.z + 18);
      camera.position.lerp(targetPos.current, 0.12);
      lookTarget.current.lerp(new THREE.Vector3(b.x, 1.2, b.z), 0.18);
      camera.lookAt(lookTarget.current);
      return;
    }

    const boxRatio = Math.min(1, Math.abs(b.x) / PITCH.HALF_LENGTH);
    const camHeight = 35 - boxRatio * 6.5;
    const camDistZ = 43 - boxRatio * 6.0;

    targetPos.current.set(b.x * 0.78, camHeight, b.z * 0.45 + camDistZ);
    camera.position.lerp(targetPos.current, 0.065);

    lookTarget.current.lerp(new THREE.Vector3(b.x * 0.88, 0.6, b.z * 0.62), 0.11);
    camera.lookAt(lookTarget.current);
  });

  return null;
}
