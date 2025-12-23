import * as THREE from 'three';
import { DIRECTIONS } from '../constants';
import type { Direction } from '../types';

export type CameraMode = 'follow' | 'overhead' | 'cinematic';

export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private target: THREE.Object3D | null = null;
  private mode: CameraMode = 'follow';
  private direction: Direction = 'north';

  // Follow camera settings (closer for smaller player)
  private followDistance = 10;
  private followHeight = 5;
  private followLookAhead = 4;
  private lerpSpeed = 3;

  // Camera shake
  private shakeIntensity = 0;
  private shakeDecay = 5;

  // Smooth position tracking
  private currentPosition = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.currentPosition.copy(camera.position);
  }

  public setTarget(target: THREE.Object3D): void {
    this.target = target;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public setDirection(direction: Direction): void {
    this.direction = direction;
  }

  public shake(intensity: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public update(deltaTime: number): void {
    if (!this.target) return;

    switch (this.mode) {
      case 'follow':
        this.updateFollowCamera(deltaTime);
        break;
      case 'overhead':
        this.updateOverheadCamera(deltaTime);
        break;
      case 'cinematic':
        this.updateCinematicCamera(deltaTime);
        break;
    }

    // Apply camera shake
    if (this.shakeIntensity > 0) {
      const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      const shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      const shakeZ = (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.add(new THREE.Vector3(shakeX, shakeY, shakeZ));
      this.shakeIntensity = Math.max(0, this.shakeIntensity - this.shakeDecay * deltaTime);
    }
  }

  private updateFollowCamera(deltaTime: number): void {
    if (!this.target) return;

    // Use game direction directly instead of mesh quaternion
    const dir = DIRECTIONS[this.direction];
    const forward = new THREE.Vector3(dir.x, 0, dir.z);

    // Calculate ideal camera position (behind and above target)
    const idealPosition = this.target.position.clone()
      .sub(forward.multiplyScalar(this.followDistance))
      .add(new THREE.Vector3(0, this.followHeight, 0));

    // Smooth interpolation
    const lerpFactor = 1 - Math.exp(-this.lerpSpeed * deltaTime);
    this.currentPosition.lerp(idealPosition, lerpFactor);
    this.camera.position.copy(this.currentPosition);

    // Look ahead of the target
    const lookAtTarget = this.target.position.clone()
      .add(forward.multiplyScalar(this.followLookAhead));
    this.currentLookAt.lerp(lookAtTarget, lerpFactor);
    this.camera.lookAt(this.currentLookAt);
  }

  private updateOverheadCamera(deltaTime: number): void {
    // Fixed overhead view
    const idealPosition = new THREE.Vector3(0, 80, 0);
    const lerpFactor = 1 - Math.exp(-this.lerpSpeed * deltaTime);
    this.currentPosition.lerp(idealPosition, lerpFactor);
    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(0, 0, 0);
  }

  private updateCinematicCamera(deltaTime: number): void {
    if (!this.target) return;

    // Orbit around the action
    const time = performance.now() / 5000;
    const radius = 60;
    const idealPosition = new THREE.Vector3(
      Math.sin(time) * radius,
      40,
      Math.cos(time) * radius
    );

    const lerpFactor = 1 - Math.exp(-this.lerpSpeed * 0.5 * deltaTime);
    this.currentPosition.lerp(idealPosition, lerpFactor);
    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.target.position);
  }
}
