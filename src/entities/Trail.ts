import * as THREE from 'three';
import { GAME_CONSTANTS } from '../constants';

// Trail shader for glowing walls
const trailVertexShader = `
  uniform float uTrailHeight;
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    vUv = uv;
    vHeight = position.y / uTrailHeight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const trailFragmentShader = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uGlowIntensity;

  varying vec2 vUv;
  varying float vHeight;

  void main() {
    // Base glow
    float glow = pow(vHeight, 0.5) * uGlowIntensity;

    // Animated pulse along the trail
    float pulse = sin(vUv.x * 20.0 - uTime * 3.0) * 0.2 + 0.8;

    // Edge glow (reduced)
    float edgeGlow = pow(1.0 - abs(vHeight - 0.5) * 2.0, 2.0) * 0.3;

    // Top edge highlight (reduced)
    float topGlow = smoothstep(0.8, 1.0, vHeight) * 1.0;

    // Combine
    float intensity = (glow + edgeGlow + topGlow) * pulse;
    vec3 finalColor = uColor * intensity;

    // Alpha fade at bottom
    float alpha = smoothstep(0.0, 0.2, vHeight) * 0.9;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

interface TrailSegment {
  start: THREE.Vector3;
  end: THREE.Vector3;
}

export class Trail {
  private scene: THREE.Scene;
  private color: number;
  private segments: TrailSegment[] = [];
  private mesh: THREE.Mesh | null = null;
  private material: THREE.ShaderMaterial;
  private currentHead: THREE.Vector3 = new THREE.Vector3();
  private isStarted = false;

  constructor(scene: THREE.Scene, color: number) {
    this.scene = scene;
    this.color = color;

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uTime: { value: 0 },
        uGlowIntensity: { value: GAME_CONSTANTS.TRAIL_GLOW_INTENSITY },
        uTrailHeight: { value: GAME_CONSTANTS.TRAIL_HEIGHT },
      },
      vertexShader: trailVertexShader,
      fragmentShader: trailFragmentShader,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  public start(position: THREE.Vector3): void {
    this.currentHead.copy(position);
    this.segments = [];
    this.isStarted = true;
  }

  public addTurnPoint(position: THREE.Vector3): void {
    if (!this.isStarted) return;

    // Complete current segment
    if (this.segments.length === 0) {
      this.segments.push({
        start: this.currentHead.clone(),
        end: position.clone(),
      });
    } else {
      const lastSegment = this.segments[this.segments.length - 1];
      lastSegment.end.copy(position);
      this.segments.push({
        start: position.clone(),
        end: position.clone(),
      });
    }

    this.currentHead.copy(position);
    this.rebuildGeometry();
  }

  public updateHead(position: THREE.Vector3): void {
    if (!this.isStarted) return;

    this.currentHead.copy(position);

    // Update last segment's end point
    if (this.segments.length === 0) {
      this.segments.push({
        start: position.clone(),
        end: position.clone(),
      });
    }

    const lastSegment = this.segments[this.segments.length - 1];
    lastSegment.end.copy(position);

    this.rebuildGeometry();
  }

  private rebuildGeometry(): void {
    // Remove old mesh
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }

    if (this.segments.length === 0) return;

    const height = GAME_CONSTANTS.TRAIL_HEIGHT;
    const width = GAME_CONSTANTS.TRAIL_WIDTH;
    const halfWidth = width / 2;
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vertexIndex = 0;
    let totalLength = 0;

    // Calculate total length for UV mapping
    for (const segment of this.segments) {
      totalLength += segment.start.distanceTo(segment.end);
    }

    let currentLength = 0;

    for (const segment of this.segments) {
      const dx = segment.end.x - segment.start.x;
      const dz = segment.end.z - segment.start.z;
      const segmentLength = Math.sqrt(dx * dx + dz * dz);
      if (segmentLength < 0.01) continue; // Skip very short segments

      // Perpendicular unit vector for width offset
      const perpX = (-dz / segmentLength) * halfWidth;
      const perpZ = (dx / segmentLength) * halfWidth;

      const uStart = currentLength / totalLength;
      const uEnd = (currentLength + segmentLength) / totalLength;

      // Left wall (outer face)
      vertices.push(
        segment.start.x + perpX, 0, segment.start.z + perpZ,
        segment.start.x + perpX, height, segment.start.z + perpZ,
        segment.end.x + perpX, height, segment.end.z + perpZ,
        segment.end.x + perpX, 0, segment.end.z + perpZ,
      );
      uvs.push(uStart, 0, uStart, 1, uEnd, 1, uEnd, 0);
      indices.push(
        vertexIndex, vertexIndex + 1, vertexIndex + 2,
        vertexIndex, vertexIndex + 2, vertexIndex + 3,
      );
      vertexIndex += 4;

      // Right wall (outer face)
      vertices.push(
        segment.start.x - perpX, 0, segment.start.z - perpZ,
        segment.start.x - perpX, height, segment.start.z - perpZ,
        segment.end.x - perpX, height, segment.end.z - perpZ,
        segment.end.x - perpX, 0, segment.end.z - perpZ,
      );
      uvs.push(uStart, 0, uStart, 1, uEnd, 1, uEnd, 0);
      indices.push(
        vertexIndex, vertexIndex + 2, vertexIndex + 1,
        vertexIndex, vertexIndex + 3, vertexIndex + 2,
      );
      vertexIndex += 4;

      // Top cap
      vertices.push(
        segment.start.x + perpX, height, segment.start.z + perpZ,
        segment.start.x - perpX, height, segment.start.z - perpZ,
        segment.end.x - perpX, height, segment.end.z - perpZ,
        segment.end.x + perpX, height, segment.end.z + perpZ,
      );
      uvs.push(uStart, 0, uStart, 1, uEnd, 1, uEnd, 0);
      indices.push(
        vertexIndex, vertexIndex + 1, vertexIndex + 2,
        vertexIndex, vertexIndex + 2, vertexIndex + 3,
      );
      vertexIndex += 4;

      currentLength += segmentLength;
    }

    if (vertices.length === 0) return;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.scene.add(this.mesh);
  }

  public updateAnimation(time: number): void {
    this.material.uniforms.uTime.value = time;
  }

  public getSegments(): TrailSegment[] {
    return this.segments;
  }

  public setSegments(serverSegments: Array<{ start: { x: number; y: number; z: number }; end: { x: number; y: number; z: number } }>): void {
    // Convert server segments to Three.js Vector3 segments
    this.segments = serverSegments.map(seg => ({
      start: new THREE.Vector3(seg.start.x, seg.start.y, seg.start.z),
      end: new THREE.Vector3(seg.end.x, seg.end.y, seg.end.z),
    }));

    if (this.segments.length > 0) {
      this.currentHead.copy(this.segments[this.segments.length - 1].end);
      this.isStarted = true;
    }

    this.rebuildGeometry();
  }

  public updateConfig(): void {
    // Update shader uniforms
    this.material.uniforms.uGlowIntensity.value = GAME_CONSTANTS.TRAIL_GLOW_INTENSITY;
    this.material.uniforms.uTrailHeight.value = GAME_CONSTANTS.TRAIL_HEIGHT;

    // Rebuild geometry with new trail height and width
    this.rebuildGeometry();
  }

  public dispose(): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.material.dispose();
  }
}
