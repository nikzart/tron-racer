import * as THREE from 'three';
import { GAME_CONSTANTS } from '../constants';

// Custom grid shader
const gridVertexShader = `
  varying vec3 vWorldPosition;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const gridFragmentShader = `
  uniform vec3 uColor;
  uniform vec3 uLineColor;
  uniform float uGridSize;
  uniform float uLineWidth;
  uniform float uTime;
  uniform float uFadeDistance;

  varying vec3 vWorldPosition;
  varying vec2 vUv;

  void main() {
    // Grid calculation
    vec2 coord = vWorldPosition.xz / uGridSize;
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
    float line = min(grid.x, grid.y);
    float gridAlpha = 1.0 - min(line, 1.0);

    // Distance fade
    float dist = length(vWorldPosition.xz);
    float fade = 1.0 - smoothstep(uFadeDistance * 0.5, uFadeDistance, dist);

    // Animated pulse effect
    float pulse = sin(dist * 0.1 - uTime * 2.0) * 0.3 + 0.7;

    // Edge glow
    float edgeDist = min(
      min(abs(vWorldPosition.x - ${GAME_CONSTANTS.ARENA_SIZE / 2}.0), abs(vWorldPosition.x + ${GAME_CONSTANTS.ARENA_SIZE / 2}.0)),
      min(abs(vWorldPosition.z - ${GAME_CONSTANTS.ARENA_SIZE / 2}.0), abs(vWorldPosition.z + ${GAME_CONSTANTS.ARENA_SIZE / 2}.0))
    );
    float edgeGlow = smoothstep(5.0, 0.0, edgeDist);

    // Combine colors
    vec3 baseColor = uColor;
    vec3 lineColorFinal = uLineColor * pulse;

    vec3 finalColor = mix(baseColor, lineColorFinal, gridAlpha * fade);
    finalColor += uLineColor * edgeGlow * 0.5;

    float alpha = (gridAlpha * fade * 0.8 + 0.1) + edgeGlow * 0.3;
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export class Arena {
  private floor: THREE.Mesh;
  private walls: THREE.Group;
  private material: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    // Create floor with custom shader
    const size = GAME_CONSTANTS.ARENA_SIZE;
    const geometry = new THREE.PlaneGeometry(size, size, 1, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x001122) },
        uLineColor: { value: new THREE.Color(0x0066ff) },
        uGridSize: { value: 2.0 },
        uLineWidth: { value: 0.02 },
        uTime: { value: 0 },
        uFadeDistance: { value: size * 0.7 },
      },
      vertexShader: gridVertexShader,
      fragmentShader: gridFragmentShader,
      transparent: true,
      side: THREE.DoubleSide,
    });

    this.floor = new THREE.Mesh(geometry, this.material);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = 0;
    scene.add(this.floor);

    // Create walls
    this.walls = this.createWalls(size);
    scene.add(this.walls);
  }

  private createWalls(size: number): THREE.Group {
    const walls = new THREE.Group();
    const wallHeight = GAME_CONSTANTS.ARENA_WALL_HEIGHT;

    const wallMaterial = new THREE.MeshBasicMaterial({
      color: 0x0044aa,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
    });

    // Emissive edge lines for the walls
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      linewidth: 2,
    });

    // Create four walls
    const halfSize = size / 2;
    const wallPositions = [
      { x: 0, z: halfSize, rotY: 0 },
      { x: 0, z: -halfSize, rotY: Math.PI },
      { x: halfSize, z: 0, rotY: Math.PI / 2 },
      { x: -halfSize, z: 0, rotY: -Math.PI / 2 },
    ];

    wallPositions.forEach(pos => {
      // Wall plane
      const wallGeometry = new THREE.PlaneGeometry(size, wallHeight);
      const wall = new THREE.Mesh(wallGeometry, wallMaterial);
      wall.position.set(pos.x, wallHeight / 2, pos.z);
      wall.rotation.y = pos.rotY;
      walls.add(wall);

      // Edge line at top
      const edgePoints = [];
      if (pos.rotY === 0 || pos.rotY === Math.PI) {
        edgePoints.push(new THREE.Vector3(-halfSize, wallHeight, pos.z));
        edgePoints.push(new THREE.Vector3(halfSize, wallHeight, pos.z));
      } else {
        edgePoints.push(new THREE.Vector3(pos.x, wallHeight, -halfSize));
        edgePoints.push(new THREE.Vector3(pos.x, wallHeight, halfSize));
      }
      const edgeGeometry = new THREE.BufferGeometry().setFromPoints(edgePoints);
      const edge = new THREE.Line(edgeGeometry, edgeMaterial);
      walls.add(edge);
    });

    // Corner posts
    const corners = [
      { x: halfSize, z: halfSize },
      { x: halfSize, z: -halfSize },
      { x: -halfSize, z: halfSize },
      { x: -halfSize, z: -halfSize },
    ];

    corners.forEach(corner => {
      const postGeometry = new THREE.BoxGeometry(0.5, wallHeight, 0.5);
      const postMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff });
      const post = new THREE.Mesh(postGeometry, postMaterial);
      post.position.set(corner.x, wallHeight / 2, corner.z);
      walls.add(post);
    });

    return walls;
  }

  public update(time: number): void {
    this.material.uniforms.uTime.value = time;
  }

  public dispose(): void {
    this.floor.geometry.dispose();
    (this.floor.material as THREE.Material).dispose();
    this.walls.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
  }
}
