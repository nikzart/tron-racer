import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GAME_CONSTANTS, DIRECTIONS, TURN_MAP } from '../constants';
import type { Direction, TurnDirection } from '../types';

// Static loader and cached model
const gltfLoader = new GLTFLoader();
let cachedModel: THREE.Group | null = null;
let modelLoadPromise: Promise<THREE.Group> | null = null;

// Preload the model
async function loadModel(): Promise<THREE.Group> {
  if (cachedModel) {
    return cachedModel.clone();
  }

  if (modelLoadPromise) {
    const model = await modelLoadPromise;
    return model.clone();
  }

  modelLoadPromise = new Promise((resolve, reject) => {
    gltfLoader.load(
      '/src/assets/lightcycle.glb',
      (gltf) => {
        cachedModel = gltf.scene;
        resolve(cachedModel.clone());
      },
      undefined,
      (error) => {
        console.error('Error loading light cycle model:', error);
        reject(error);
      }
    );
  });

  return modelLoadPromise;
}

export class LightCycle {
  private scene: THREE.Scene;
  private mesh: THREE.Group;
  private direction: Direction;
  private color: number;
  private speed: number = GAME_CONSTANTS.CYCLE_SPEED;
  private alive: boolean = true;
  private modelLoaded: boolean = false;

  // Light effects
  private headlight: THREE.PointLight;
  private engineGlow: THREE.PointLight;
  private trailLight: THREE.PointLight;

  // For glow materials
  private glowMaterials: THREE.Material[] = [];

  // Interpolation for remote players
  private targetPosition: THREE.Vector3 | null = null;
  private interpolationSpeed = 15; // Higher = snappier

  constructor(
    scene: THREE.Scene,
    position: THREE.Vector3,
    direction: Direction,
    color: number
  ) {
    this.scene = scene;
    this.direction = direction;
    this.color = color;

    // Create temporary placeholder while model loads
    this.mesh = new THREE.Group();
    this.mesh.position.copy(position);

    // Create lights using constants
    this.headlight = new THREE.PointLight(color, GAME_CONSTANTS.HEADLIGHT_INTENSITY, GAME_CONSTANTS.HEADLIGHT_DISTANCE);
    this.headlight.position.set(0, 0.3, 1);
    this.mesh.add(this.headlight);

    this.engineGlow = new THREE.PointLight(color, GAME_CONSTANTS.ENGINE_GLOW_INTENSITY, 6);
    this.engineGlow.position.set(0, 0.15, -0.6);
    this.mesh.add(this.engineGlow);

    this.trailLight = new THREE.PointLight(color, GAME_CONSTANTS.TRAIL_LIGHT_INTENSITY, 4);
    this.trailLight.position.set(0, 0.3, -1);
    this.mesh.add(this.trailLight);

    scene.add(this.mesh);

    // Load the actual model
    this.loadCycleModel(color);
    this.updateRotation();
  }

  private async loadCycleModel(color: number): Promise<void> {
    try {
      const model = await loadModel();

      // Scale and position the model appropriately
      model.scale.setScalar(GAME_CONSTANTS.CYCLE_SCALE);
      model.position.set(0, 0, 0);

      // Rotate model to correct orientation
      model.rotation.y = Math.PI / 2; // 90 degrees

      // Apply color tint to the model materials
      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          // Clone material to avoid affecting cached model
          if (Array.isArray(child.material)) {
            child.material = child.material.map(m => this.createGlowMaterial(m, color));
          } else {
            child.material = this.createGlowMaterial(child.material, color);
          }
        }
      });

      // Add model to mesh group
      this.mesh.add(model);
      this.modelLoaded = true;

      // Update rotation after model loads
      this.updateRotation();
    } catch (error) {
      console.error('Failed to load cycle model, using fallback:', error);
      this.createFallbackMesh(color);
    }
  }

  private createGlowMaterial(originalMaterial: THREE.Material, color: number): THREE.Material {
    const colorObj = new THREE.Color(color);

    if (originalMaterial instanceof THREE.MeshStandardMaterial) {
      const newMaterial = originalMaterial.clone();

      // Check if this looks like an emissive/glow part based on original properties
      const isEmissive = originalMaterial.emissive &&
        (originalMaterial.emissive.r > 0.1 || originalMaterial.emissive.g > 0.1 || originalMaterial.emissive.b > 0.1);

      const isLight = originalMaterial.color &&
        (originalMaterial.color.r > 0.8 || originalMaterial.color.g > 0.8 || originalMaterial.color.b > 0.8);

      if (isEmissive || isLight) {
        // This is a glowing part - apply player color
        newMaterial.emissive = colorObj;
        newMaterial.emissiveIntensity = 2;
        newMaterial.color = colorObj;
        this.glowMaterials.push(newMaterial);
      }

      return newMaterial;
    }

    if (originalMaterial instanceof THREE.MeshBasicMaterial) {
      const newMaterial = originalMaterial.clone();
      // Basic materials that are bright get the player color
      if (originalMaterial.color.r > 0.5 || originalMaterial.color.g > 0.5 || originalMaterial.color.b > 0.5) {
        newMaterial.color = colorObj;
        this.glowMaterials.push(newMaterial);
      }
      return newMaterial;
    }

    return originalMaterial.clone();
  }

  private createFallbackMesh(color: number): void {
    // Fallback procedural geometry if model fails to load
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x111111,
      metalness: 0.8,
      roughness: 0.2,
    });

    const emissiveMaterial = new THREE.MeshStandardMaterial({
      color: color,
      emissive: color,
      emissiveIntensity: 2,
    });

    // Main body
    const bodyGeometry = new THREE.BoxGeometry(0.8, 0.6, 3);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.5;
    this.mesh.add(body);

    // Cockpit
    const cockpitGeometry = new THREE.BoxGeometry(0.6, 0.4, 1);
    const cockpit = new THREE.Mesh(cockpitGeometry, bodyMaterial);
    cockpit.position.set(0, 0.9, 0.3);
    this.mesh.add(cockpit);

    // Front wheel
    const wheelGeometry = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16);
    const frontWheel = new THREE.Mesh(wheelGeometry, bodyMaterial);
    frontWheel.rotation.z = Math.PI / 2;
    frontWheel.position.set(0, 0.4, 1.2);
    this.mesh.add(frontWheel);

    // Back wheel
    const backWheel = new THREE.Mesh(wheelGeometry, bodyMaterial);
    backWheel.rotation.z = Math.PI / 2;
    backWheel.position.set(0, 0.4, -1.2);
    this.mesh.add(backWheel);

    // Light strips
    const stripGeometry = new THREE.BoxGeometry(0.05, 0.1, 3);
    const leftStrip = new THREE.Mesh(stripGeometry, emissiveMaterial);
    leftStrip.position.set(-0.43, 0.5, 0);
    this.mesh.add(leftStrip);

    const rightStrip = new THREE.Mesh(stripGeometry, emissiveMaterial);
    rightStrip.position.set(0.43, 0.5, 0);
    this.mesh.add(rightStrip);

    this.glowMaterials.push(emissiveMaterial);
    this.modelLoaded = true;
  }

  public update(deltaTime: number): void {
    if (!this.alive) return;

    // Movement: interpolate to target (remote players) or predict (local player)
    if (this.targetPosition) {
      // Remote player: interpolate smoothly toward server position
      this.mesh.position.lerp(this.targetPosition, this.interpolationSpeed * deltaTime);
    } else {
      // Local player: client-side prediction
      const dir = DIRECTIONS[this.direction];
      this.mesh.position.x += dir.x * this.speed * deltaTime;
      this.mesh.position.z += dir.z * this.speed * deltaTime;
    }

    // Animate light intensities
    const time = performance.now() / 1000;
    this.headlight.intensity = 3 + Math.sin(time * 10) * 0.5;
    this.engineGlow.intensity = 2 + Math.sin(time * 15) * 0.3;
    this.trailLight.intensity = 1.5 + Math.sin(time * 8) * 0.2;

    // Pulse emissive materials
    const pulse = 1.5 + Math.sin(time * 5) * 0.5;
    this.glowMaterials.forEach(material => {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.emissiveIntensity = pulse;
      }
    });
  }

  public turn(turnDirection: TurnDirection): void {
    if (!this.alive) return;

    const newDirection = TURN_MAP[this.direction][turnDirection] as Direction;
    this.direction = newDirection;
    this.updateRotation();
  }

  private updateRotation(): void {
    const rotationMap: Record<Direction, number> = {
      north: 0,
      east: -Math.PI / 2,
      south: Math.PI,
      west: Math.PI / 2,
    };
    this.mesh.rotation.y = rotationMap[this.direction];
  }

  public getPosition(): THREE.Vector3 {
    return this.mesh.position.clone();
  }

  public setPosition(position: THREE.Vector3): void {
    // Set target for interpolation (used by remote players)
    this.targetPosition = position.clone();
  }

  public getDirection(): Direction {
    return this.direction;
  }

  public setDirection(direction: Direction): void {
    this.direction = direction;
    this.updateRotation();
  }

  public getMesh(): THREE.Object3D {
    return this.mesh;
  }

  public getColor(): number {
    return this.color;
  }

  public isAliveState(): boolean {
    return this.alive;
  }

  public setAlive(alive: boolean): void {
    this.alive = alive;
    this.mesh.visible = alive;
  }

  public updateConfig(): void {
    // Update light intensities and distances
    this.headlight.intensity = GAME_CONSTANTS.HEADLIGHT_INTENSITY;
    this.headlight.distance = GAME_CONSTANTS.HEADLIGHT_DISTANCE;
    this.engineGlow.intensity = GAME_CONSTANTS.ENGINE_GLOW_INTENSITY;
    this.trailLight.intensity = GAME_CONSTANTS.TRAIL_LIGHT_INTENSITY;

    // Update model scale
    this.mesh.traverse(child => {
      if (child instanceof THREE.Group && child !== this.mesh) {
        child.scale.setScalar(GAME_CONSTANTS.CYCLE_SCALE);
      }
    });

    // Update speed
    this.speed = GAME_CONSTANTS.CYCLE_SPEED;
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach(m => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
    this.glowMaterials = [];
  }
}

// Export a preload function to load the model early
export function preloadLightCycleModel(): Promise<void> {
  return loadModel().then(() => {
    console.log('Light cycle model preloaded');
  }).catch(err => {
    console.warn('Could not preload light cycle model:', err);
  });
}
