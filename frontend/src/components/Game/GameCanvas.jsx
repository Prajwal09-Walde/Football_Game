import React from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import Pitch from './Pitch';
import Player from './Player';
import Referee from './Referee';
import Ball from './Ball';
import Goalpost from './Goalpost';
import Stadium from './Stadium';
import GameCamera from './GameCamera';
import GameEngine from './GameEngine';
import GameHUD from './GameHUD';
import useControls from '../../hooks/useControls';

export default function GameCanvas() {
  useControls();

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 36, 44], fov: 46, near: 0.5, far: 500 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        style={{ background: '#070b14' }}
      >
        <GameEngine />
        <GameCamera />
        <Stadium />
        <Sparkles count={24} scale={[115, 28, 76]} size={1.8} speed={0.25} opacity={0.22} color="#fff7d6" />
        <Pitch />
        <Goalpost side="home" />
        <Goalpost side="away" />
        <Ball />
        <Referee />
        {Array.from({ length: 22 }, (_, i) => (
          <Player key={i} playerIndex={i} />
        ))}
      </Canvas>
      <GameHUD />
    </div>
  );
}
