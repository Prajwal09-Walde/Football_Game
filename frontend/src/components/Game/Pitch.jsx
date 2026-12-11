import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { PITCH, gameState } from '../../GameState';

function createTurfTextures() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1024;
  colorCanvas.height = 512;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d');

  // Alternating mowed stripes (rich emerald + natural turf sheen variance)
  const stripeCount = 18;
  const stripeW = colorCanvas.width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f6e2f' : '#2a873d';
    ctx.fillRect(i * stripeW, 0, stripeW, colorCanvas.height);

    // Alternating blade lay changes specular roughness
    rctx.fillStyle = i % 2 === 0 ? '#d2d2d2' : '#b4b4b4';
    rctx.fillRect(i * stripeW, 0, stripeW, roughCanvas.height);
  }

  // Subtle horizontal cross-mow weave for authentic stadium pitch look
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.022)';
    ctx.fillRect(0, y, 1024, 32);
  }

  // Subtle radial mowed ring around center circle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 256, 75, 0, Math.PI * 2);
  ctx.stroke();

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 36000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 512;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.048)';
    ctx.fillRect(x, y, 2, 2);

    bctx.fillStyle = bright ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.34)';
    bctx.fillRect(x, y, 2, 2);
  }

  // Subtle penalty box wear near goalmouths
  const gradL = ctx.createRadialGradient(24, 256, 6, 24, 256, 56);
  gradL.addColorStop(0, 'rgba(135, 118, 62, 0.16)');
  gradL.addColorStop(1, 'rgba(135, 118, 62, 0)');
  ctx.fillStyle = gradL;
  ctx.fillRect(0, 180, 90, 152);

  const gradR = ctx.createRadialGradient(1000, 256, 6, 1000, 256, 56);
  gradR.addColorStop(0, 'rgba(135, 118, 62, 0.16)');
  gradR.addColorStop(1, 'rgba(135, 118, 62, 0)');
  ctx.fillStyle = gradR;
  ctx.fillRect(934, 180, 90, 152);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.anisotropy = 8;
  colorMap.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 8;

  return { colorMap, bumpMap, roughnessMap };
}

function CircleLine({ radius, x = 0, z = 0, segments = 64, startAngle = 0, endAngle = Math.PI * 2 }) {
  const geometry = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const theta = startAngle + (i / segments) * (endAngle - startAngle);
      pts.push(new THREE.Vector3(x + Math.cos(theta) * radius, 0.025, z + Math.sin(theta) * radius));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [radius, x, z, segments, startAngle, endAngle]);

  return (
    <line geometry={geometry}>
      <lineBasicMaterial color="#f8fafc" />
    </line>
  );
}

function PitchLine({ x, z, width, length }) {
  return (
    <mesh position={[x, 0.015, z]} receiveShadow>
      <boxGeometry args={[length, 0.012, width]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.62} />
    </mesh>
  );
}

function AITacticalOverlay() {
  const beamRef = useRef();
  const targetRingRef = useRef();

  useFrame((state) => {
    const dir = gameState.aiDirective;
    const ctrl = gameState.players[gameState.controlledPlayerIndex];
    if (!beamRef.current || !targetRingRef.current || !ctrl) return;

    const show = Boolean(dir.action);
    beamRef.current.visible = show;
    targetRingRef.current.visible = show;
    if (!show) return;

    let tx = ctrl.x;
    let tz = ctrl.z;

    if ((dir.action === 'pass_target' || dir.action === 'through_target') && dir.targetPlayerIdx !== null) {
      const target = gameState.players[dir.targetPlayerIdx];
      if (target) {
        tx = target.x;
        tz = target.z;
      }
    } else if (dir.action === 'shoot_target') {
      const goalX = gameState.attackingRight ? PITCH.HALF_LENGTH : -PITCH.HALF_LENGTH;
      const halfGoal = PITCH.GOAL_WIDTH / 2 - 0.5;
      const leftSign = gameState.attackingRight ? -1 : 1;
      let targetZ = 0;
      if (dir.shotPlacement.includes('left')) targetZ = leftSign * halfGoal * 0.85;
      else if (dir.shotPlacement.includes('right')) targetZ = -leftSign * halfGoal * 0.85;
      tx = goalX;
      tz = targetZ;
    } else if (dir.action === 'sprint_dir' || dir.action === 'dribble_dir') {
      tx = ctrl.x + dir.dirX * 10;
      tz = ctrl.z + dir.dirZ * 10;
    } else if (dir.action === 'press') {
      tx = gameState.ball.x;
      tz = gameState.ball.z;
    } else if (dir.action === 'hold') {
      tx = ctrl.x;
      tz = ctrl.z;
    }

    const dx = tx - ctrl.x;
    const dz = tz - ctrl.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.6) {
      beamRef.current.visible = true;
      beamRef.current.position.set((ctrl.x + tx) / 2, 0.06, (ctrl.z + tz) / 2);
      beamRef.current.rotation.y = -Math.atan2(dz, dx);
      beamRef.current.scale.set(dist, 1, 1);
    } else {
      beamRef.current.visible = false;
    }

    targetRingRef.current.position.set(tx, 0.06, tz);
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 8) * 0.14;
    targetRingRef.current.scale.set(pulse, pulse, 1);
  });

  return (
    <group>
      <mesh ref={beamRef} visible={false}>
        <boxGeometry args={[1, 0.02, 0.24]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.65} />
      </mesh>
      <mesh ref={targetRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.75, 1.05, 24]} />
        <meshBasicMaterial color="#f0d078" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

export default function Pitch() {
  const {
    LENGTH,
    WIDTH,
    HALF_LENGTH,
    HALF_WIDTH,
    PENALTY_AREA_LENGTH,
    PENALTY_AREA_WIDTH,
    GOAL_AREA_LENGTH,
    GOAL_AREA_WIDTH,
    CENTER_CIRCLE_RADIUS,
    PENALTY_SPOT,
    CORNER_ARC_RADIUS,
  } = PITCH;

  const { colorMap, bumpMap, roughnessMap } = useMemo(() => createTurfTextures(), []);
  const lineThickness = 0.14;
  const halfPenW = PENALTY_AREA_WIDTH / 2;
  const halfGoalW = GOAL_AREA_WIDTH / 2;

  return (
    <group>
      {/* Surrounding synthetic turf apron & track */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[LENGTH + 28, WIDTH + 28]} />
        <meshStandardMaterial color="#153f1d" roughness={0.92} />
      </mesh>

      {/* Realistic Textured Main Turf with Grass Bump & Sheen Maps */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[LENGTH, WIDTH]} />
        <meshStandardMaterial
          map={colorMap}
          bumpMap={bumpMap}
          bumpScale={0.055}
          roughnessMap={roughnessMap}
          roughness={0.78}
          metalness={0.03}
        />
      </mesh>

      {/* Outer boundary lines */}
      <PitchLine x={0} z={-HALF_WIDTH} length={LENGTH} width={lineThickness} />
      <PitchLine x={0} z={HALF_WIDTH} length={LENGTH} width={lineThickness} />
      <PitchLine x={-HALF_LENGTH} z={0} length={lineThickness} width={WIDTH} />
      <PitchLine x={HALF_LENGTH} z={0} length={lineThickness} width={WIDTH} />

      {/* Center line */}
      <PitchLine x={0} z={0} length={lineThickness} width={WIDTH} />

      {/* Center circle & spot */}
      <CircleLine radius={CENTER_CIRCLE_RADIUS} x={0} z={0} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.3, 18]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Left Penalty Area */}
      <PitchLine x={-HALF_LENGTH + PENALTY_AREA_LENGTH / 2} z={-halfPenW} length={PENALTY_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={-HALF_LENGTH + PENALTY_AREA_LENGTH / 2} z={halfPenW} length={PENALTY_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={-HALF_LENGTH + PENALTY_AREA_LENGTH} z={0} length={lineThickness} width={PENALTY_AREA_WIDTH} />

      {/* Right Penalty Area */}
      <PitchLine x={HALF_LENGTH - PENALTY_AREA_LENGTH / 2} z={-halfPenW} length={PENALTY_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={HALF_LENGTH - PENALTY_AREA_LENGTH / 2} z={halfPenW} length={PENALTY_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={HALF_LENGTH - PENALTY_AREA_LENGTH} z={0} length={lineThickness} width={PENALTY_AREA_WIDTH} />

      {/* Left Goal Area */}
      <PitchLine x={-HALF_LENGTH + GOAL_AREA_LENGTH / 2} z={-halfGoalW} length={GOAL_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={-HALF_LENGTH + GOAL_AREA_LENGTH / 2} z={halfGoalW} length={GOAL_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={-HALF_LENGTH + GOAL_AREA_LENGTH} z={0} length={lineThickness} width={GOAL_AREA_WIDTH} />

      {/* Right Goal Area */}
      <PitchLine x={HALF_LENGTH - GOAL_AREA_LENGTH / 2} z={-halfGoalW} length={GOAL_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={HALF_LENGTH - GOAL_AREA_LENGTH / 2} z={halfGoalW} length={GOAL_AREA_LENGTH} width={lineThickness} />
      <PitchLine x={HALF_LENGTH - GOAL_AREA_LENGTH} z={0} length={lineThickness} width={GOAL_AREA_WIDTH} />

      {/* Penalty Spots */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-HALF_LENGTH + PENALTY_SPOT, 0.02, 0]}>
        <circleGeometry args={[0.25, 16]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[HALF_LENGTH - PENALTY_SPOT, 0.02, 0]}>
        <circleGeometry args={[0.25, 16]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Penalty Arcs */}
      <CircleLine radius={CENTER_CIRCLE_RADIUS} x={-HALF_LENGTH + PENALTY_SPOT} z={0} segments={28} startAngle={-0.93} endAngle={0.93} />
      <CircleLine radius={CENTER_CIRCLE_RADIUS} x={HALF_LENGTH - PENALTY_SPOT} z={0} segments={28} startAngle={Math.PI - 0.93} endAngle={Math.PI + 0.93} />

      {/* Corner Arcs */}
      <CircleLine radius={CORNER_ARC_RADIUS} x={-HALF_LENGTH} z={-HALF_WIDTH} segments={12} startAngle={0} endAngle={Math.PI / 2} />
      <CircleLine radius={CORNER_ARC_RADIUS} x={-HALF_LENGTH} z={HALF_WIDTH} segments={12} startAngle={-Math.PI / 2} endAngle={0} />
      <CircleLine radius={CORNER_ARC_RADIUS} x={HALF_LENGTH} z={-HALF_WIDTH} segments={12} startAngle={Math.PI / 2} endAngle={Math.PI} />
      <CircleLine radius={CORNER_ARC_RADIUS} x={HALF_LENGTH} z={HALF_WIDTH} segments={12} startAngle={Math.PI} endAngle={Math.PI * 1.5} />

      {/* Corner Flags */}
      {[
        [-HALF_LENGTH, -HALF_WIDTH],
        [-HALF_LENGTH, HALF_WIDTH],
        [HALF_LENGTH, -HALF_WIDTH],
        [HALF_LENGTH, HALF_WIDTH],
      ].map(([cx, cz], idx) => (
        <group key={idx} position={[cx, 0, cz]}>
          <mesh position={[0, 0.75, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 1.5, 8]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0.16, 1.35, 0]}>
            <boxGeometry args={[0.3, 0.2, 0.02]} />
            <meshStandardMaterial color="#f0d078" />
          </mesh>
        </group>
      ))}

      {/* Live 3D AI Tactical Vector */}
      <AITacticalOverlay />
    </group>
  );
}
