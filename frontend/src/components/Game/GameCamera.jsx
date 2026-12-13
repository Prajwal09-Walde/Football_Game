import { useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { gameState, PITCH } from '../../GameState';

export default function GameCamera() {
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(0, 34, 42));
  const lookTarget = useRef(new THREE.Vector3(0, 0.5, 0));
  const desiredLook = useRef(new THREE.Vector3(0, 0.5, 0));

  useFrame((_, delta) => {
    const b = gameState.ball;
    const dt = Math.min(delta, 0.05);

    // Pull back gracefully on portrait / narrow viewports so wings & goals stay visible
    const aspect = camera.aspect || 1.77;
    const aspectZoom = aspect < 1.35 ? Math.min(2.05, 1.35 / Math.max(0.58, aspect)) : 1.0;

    if (gameState.replay.active) {
      // Dramatic low-angle close-up camera for Instant Goal Replay
      const sign = gameState.replay.goalX >= 0 ? -1 : 1;
      targetPos.current.set(b.x + sign * 12 * aspectZoom, 9.5 * aspectZoom, b.z + 18 * aspectZoom);
      camera.position.lerp(targetPos.current, 1 - Math.exp(-7.5 * dt));
      desiredLook.current.set(b.x, 1.2, b.z);
      lookTarget.current.lerp(desiredLook.current, 1 - Math.exp(-10 * dt));
      camera.lookAt(lookTarget.current);
      return;
    }

    const boxRatio = Math.min(1, Math.abs(b.x) / PITCH.HALF_LENGTH);
    const camHeight = (35 - boxRatio * 6.5) * aspectZoom;
    const camDistZ = (43 - boxRatio * 6.0) * aspectZoom;

    targetPos.current.set(b.x * 0.78, camHeight, b.z * 0.45 + camDistZ);
    camera.position.lerp(targetPos.current, 1 - Math.exp(-4.5 * dt));

    desiredLook.current.set(b.x * 0.88, 0.6, b.z * 0.62);
    lookTarget.current.lerp(desiredLook.current, 1 - Math.exp(-7.5 * dt));
    camera.lookAt(lookTarget.current);
  });

  return null;
}
