import * as THREE from 'three';

export class Explosion {
  private scene: THREE.Scene;
  private particles: THREE.Points;
  private velocities: THREE.Vector3[] = [];
  private lifetime = 2; // seconds
  private age = 0;
  private particleCount = 200;

  // Ring shockwave
  private ring: THREE.Mesh;
  private ringScale = 0;

  constructor(scene: THREE.Scene, position: THREE.Vector3, color: number) {
    this.scene = scene;

    // Create particles
    const positions = new Float32Array(this.particleCount * 3);
    const colors = new Float32Array(this.particleCount * 3);
    const sizes = new Float32Array(this.particleCount);

    const colorObj = new THREE.Color(color);

    for (let i = 0; i < this.particleCount; i++) {
      // Starting position
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y + 1;
      positions[i * 3 + 2] = position.z;

      // Random velocity (spherical distribution)
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const speed = 5 + Math.random() * 15;

      this.velocities.push(new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed + 5, // Bias upward
        Math.sin(phi) * Math.sin(theta) * speed
      ));

      // Color with some variation
      const colorVariation = 0.8 + Math.random() * 0.4;
      colors[i * 3] = colorObj.r * colorVariation;
      colors[i * 3 + 1] = colorObj.g * colorVariation;
      colors[i * 3 + 2] = colorObj.b * colorVariation;

      // Random sizes
      sizes[i] = 0.1 + Math.random() * 0.3;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
      size: 0.3,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.particles = new THREE.Points(geometry, material);
    scene.add(this.particles);

    // Create ring shockwave
    const ringGeometry = new THREE.RingGeometry(0.5, 1, 32);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(ringGeometry, ringMaterial);
    this.ring.position.copy(position);
    this.ring.position.y = 0.1;
    this.ring.rotation.x = -Math.PI / 2;
    scene.add(this.ring);
  }

  public update(deltaTime: number): boolean {
    this.age += deltaTime;
    if (this.age >= this.lifetime) return false;

    const progress = this.age / this.lifetime;
    const alpha = 1 - progress;

    // Update particles
    const positions = this.particles.geometry.attributes.position.array as Float32Array;

    for (let i = 0; i < this.particleCount; i++) {
      // Update position
      positions[i * 3] += this.velocities[i].x * deltaTime;
      positions[i * 3 + 1] += this.velocities[i].y * deltaTime;
      positions[i * 3 + 2] += this.velocities[i].z * deltaTime;

      // Apply gravity
      this.velocities[i].y -= 15 * deltaTime;

      // Apply drag
      this.velocities[i].multiplyScalar(0.98);
    }

    this.particles.geometry.attributes.position.needsUpdate = true;
    (this.particles.material as THREE.PointsMaterial).opacity = alpha;

    // Update ring shockwave
    this.ringScale += deltaTime * 30;
    this.ring.scale.set(this.ringScale, this.ringScale, 1);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 - this.ringScale / 20);

    return true;
  }

  public dispose(): void {
    this.scene.remove(this.particles);
    this.particles.geometry.dispose();
    (this.particles.material as THREE.Material).dispose();

    this.scene.remove(this.ring);
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
  }
}
