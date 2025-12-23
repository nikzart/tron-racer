import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Current config state
let config = {
  cycleScale: 0.3,
  cycleSpeed: 20,
  headlightIntensity: 1.5,
  headlightDistance: 10,
  engineGlowIntensity: 1.0,
  trailLightIntensity: 0.8,
  trailHeight: 0.8,
  trailWidth: 0.15,
  trailGlowIntensity: 0.3,
  collisionRadius: 0.5,
  bloomStrength: 0.4,
  bloomRadius: 0.4,
  bloomThreshold: 0.1,
};

// Three.js scene objects
let scene, camera, renderer, composer, bloomPass;
let cycleModel, headlight, engineGlow, trailLight;
let trailMesh, trailMaterial;

// Initialize Three.js preview
function initPreview() {
  const canvas = document.getElementById('preview-canvas');
  const container = canvas.parentElement;

  // Scene
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a0f);

  // Camera
  camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
  camera.position.set(5, 3, 8);
  camera.lookAt(0, 0.5, 0);

  // Renderer
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.toneMapping = THREE.ReinhardToneMapping;

  // Post-processing
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(container.clientWidth, container.clientHeight),
    config.bloomStrength,
    config.bloomRadius,
    config.bloomThreshold
  );
  composer.addPass(bloomPass);

  // Grid floor
  const gridHelper = new THREE.GridHelper(20, 20, 0x004444, 0x002222);
  scene.add(gridHelper);

  // Ambient light
  const ambient = new THREE.AmbientLight(0x111122, 0.5);
  scene.add(ambient);

  // Create preview bike
  createPreviewBike();

  // Create preview trail
  createPreviewTrail();

  // Animation loop - rotate camera around the scene
  let cameraAngle = 0;
  function animate() {
    requestAnimationFrame(animate);

    // Rotate camera around the scene
    cameraAngle += 0.003;
    const radius = 10;
    camera.position.x = Math.sin(cameraAngle) * radius;
    camera.position.z = Math.cos(cameraAngle) * radius;
    camera.position.y = 4;
    camera.lookAt(0, 0.5, -2);

    // Animate trail
    if (trailMaterial) {
      trailMaterial.uniforms.uTime.value = performance.now() / 1000;
    }

    composer.render();
  }
  animate();

  // Handle resize
  window.addEventListener('resize', () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer.setSize(width, height);
  });
}

// Create preview light cycle
function createPreviewBike() {
  const bikeGroup = new THREE.Group();
  cycleModel = bikeGroup;

  // Lights
  headlight = new THREE.PointLight(0x00ffff, config.headlightIntensity, config.headlightDistance);
  headlight.position.set(0, 0.3, 1);
  bikeGroup.add(headlight);

  engineGlow = new THREE.PointLight(0x00ffff, config.engineGlowIntensity, 6);
  engineGlow.position.set(0, 0.15, -0.6);
  bikeGroup.add(engineGlow);

  trailLight = new THREE.PointLight(0x00ffff, config.trailLightIntensity, 4);
  trailLight.position.set(0, 0.3, -1);
  bikeGroup.add(trailLight);

  // Try to load GLTF model
  const loader = new GLTFLoader();
  loader.load(
    '/src/assets/lightcycle.glb',
    (gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(config.cycleScale);
      model.rotation.y = Math.PI / 2;

      // Apply cyan glow to model
      model.traverse((child) => {
        if (child.isMesh) {
          if (child.material.emissive) {
            child.material = child.material.clone();
            child.material.emissive = new THREE.Color(0x00ffff);
            child.material.emissiveIntensity = 2;
          }
        }
      });

      bikeGroup.add(model);
    },
    undefined,
    () => {
      // Fallback: simple box
      const geometry = new THREE.BoxGeometry(0.8, 0.4, 2);
      const material = new THREE.MeshStandardMaterial({
        color: 0x111111,
        emissive: 0x00ffff,
        emissiveIntensity: 0.5,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = 0.3;
      mesh.scale.setScalar(config.cycleScale / 0.3);
      bikeGroup.add(mesh);
    }
  );

  scene.add(bikeGroup);
}

// Create preview trail
function createPreviewTrail() {
  const trailVertexShader = `
    varying vec2 vUv;
    varying float vHeight;
    uniform float uTrailHeight;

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
      float glow = pow(vHeight, 0.5) * uGlowIntensity;
      float pulse = sin(vUv.x * 20.0 - uTime * 3.0) * 0.2 + 0.8;
      float edgeGlow = pow(1.0 - abs(vHeight - 0.5) * 2.0, 2.0) * 0.3;
      float topGlow = smoothstep(0.8, 1.0, vHeight) * 1.0;
      float intensity = (glow + edgeGlow + topGlow) * pulse;
      vec3 finalColor = uColor * intensity;
      float alpha = smoothstep(0.0, 0.2, vHeight) * 0.9;
      gl_FragColor = vec4(finalColor, alpha);
    }
  `;

  trailMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00ffff) },
      uTime: { value: 0 },
      uGlowIntensity: { value: config.trailGlowIntensity },
      uTrailHeight: { value: config.trailHeight },
    },
    vertexShader: trailVertexShader,
    fragmentShader: trailFragmentShader,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  updateTrailGeometry();
}

function updateTrailGeometry() {
  if (trailMesh) {
    scene.remove(trailMesh);
    trailMesh.geometry.dispose();
  }

  const height = config.trailHeight;
  const width = config.trailWidth;
  const halfWidth = width / 2;

  const geometry = new THREE.BufferGeometry();

  // Create an L-shaped trail with width (two parallel walls)
  // Trail starts right behind bike at z=0
  const vertices = new Float32Array([
    // First segment (going back) - left wall
    -halfWidth, 0, 0,
    -halfWidth, height, 0,
    -halfWidth, height, -4,
    -halfWidth, 0, -4,
    // First segment - right wall
    halfWidth, 0, 0,
    halfWidth, height, 0,
    halfWidth, height, -4,
    halfWidth, 0, -4,
    // Second segment (going left) - front wall
    -halfWidth, 0, -4,
    -halfWidth, height, -4,
    -4 - halfWidth, height, -4,
    -4 - halfWidth, 0, -4,
    // Second segment - back wall
    halfWidth, 0, -4,
    halfWidth, height, -4,
    -4 + halfWidth, height, -4,
    -4 + halfWidth, 0, -4,
    // Top cap for first segment
    -halfWidth, height, 0,
    halfWidth, height, 0,
    halfWidth, height, -4,
    -halfWidth, height, -4,
    // Top cap for second segment
    -halfWidth, height, -4,
    halfWidth, height, -4,
    -4 + halfWidth, height, -4,
    -4 - halfWidth, height, -4,
  ]);

  const uvs = new Float32Array([
    // First segment walls
    0, 0, 0, 1, 0.5, 1, 0.5, 0,
    0, 0, 0, 1, 0.5, 1, 0.5, 0,
    // Second segment walls
    0.5, 0, 0.5, 1, 1, 1, 1, 0,
    0.5, 0, 0.5, 1, 1, 1, 1, 0,
    // Top caps
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ]);

  const indices = [
    // First segment walls
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    // Second segment walls
    8, 9, 10, 8, 10, 11,
    12, 14, 13, 12, 15, 14,
    // Top caps
    16, 17, 18, 16, 18, 19,
    20, 21, 22, 20, 22, 23,
  ];

  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  trailMesh = new THREE.Mesh(geometry, trailMaterial);
  scene.add(trailMesh);
}

// Update preview based on config
function updatePreview() {
  if (cycleModel) {
    cycleModel.scale.setScalar(config.cycleScale / 0.3);
  }

  if (headlight) {
    headlight.intensity = config.headlightIntensity;
    headlight.distance = config.headlightDistance;
  }

  if (engineGlow) {
    engineGlow.intensity = config.engineGlowIntensity;
  }

  if (trailLight) {
    trailLight.intensity = config.trailLightIntensity;
  }

  if (trailMaterial) {
    // Check if height or width changed BEFORE updating
    const heightChanged = trailMaterial.uniforms.uTrailHeight.value !== config.trailHeight;
    const widthChanged = (trailMaterial.uniforms.uTrailWidth?.value ?? config.trailWidth) !== config.trailWidth;

    trailMaterial.uniforms.uGlowIntensity.value = config.trailGlowIntensity;
    trailMaterial.uniforms.uTrailHeight.value = config.trailHeight;

    // Track width in uniforms for change detection
    if (!trailMaterial.uniforms.uTrailWidth) {
      trailMaterial.uniforms.uTrailWidth = { value: config.trailWidth };
    } else {
      trailMaterial.uniforms.uTrailWidth.value = config.trailWidth;
    }

    // Rebuild geometry if height or width changed
    if (heightChanged || widthChanged) {
      updateTrailGeometry();
    }
  }

  if (bloomPass) {
    bloomPass.strength = config.bloomStrength;
    bloomPass.radius = config.bloomRadius;
    bloomPass.threshold = config.bloomThreshold;
  }
}

// Load config from server
async function loadConfig() {
  try {
    const response = await fetch('/admin/config');
    config = await response.json();
    updateSliders();
    updatePreview();
  } catch (error) {
    console.error('Failed to load config:', error);
    showStatus('Failed to load config', true);
  }
}

// Save config to server
async function saveConfig() {
  try {
    const response = await fetch('/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    config = await response.json();
    showStatus('Changes applied to all clients!');
  } catch (error) {
    console.error('Failed to save config:', error);
    showStatus('Failed to save config', true);
  }
}

// Reset to defaults
async function resetConfig() {
  try {
    const response = await fetch('/admin/config/reset', { method: 'POST' });
    config = await response.json();
    updateSliders();
    updatePreview();
    showStatus('Reset to defaults!');
  } catch (error) {
    console.error('Failed to reset config:', error);
    showStatus('Failed to reset config', true);
  }
}

// Update slider values from config
function updateSliders() {
  for (const [key, value] of Object.entries(config)) {
    const slider = document.getElementById(key);
    const valueEl = document.getElementById(`${key}-value`);
    if (slider) {
      slider.value = value;
    }
    if (valueEl) {
      valueEl.textContent = typeof value === 'number' ? value.toFixed(2) : value;
    }
  }
}

// Show status message
function showStatus(message, isError = false) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.classList.toggle('error', isError);
  status.classList.add('show');
  setTimeout(() => status.classList.remove('show'), 2000);
}

// Setup slider event listeners
function setupSliders() {
  const sliders = document.querySelectorAll('input[type="range"]');
  sliders.forEach(slider => {
    slider.addEventListener('input', (e) => {
      const key = e.target.id;
      const value = parseFloat(e.target.value);
      config[key] = value;

      // Update value display
      const valueEl = document.getElementById(`${key}-value`);
      if (valueEl) {
        valueEl.textContent = value.toFixed(2);
      }

      // Update preview
      updatePreview();
    });
  });
}

// Expose functions to window for HTML onclick handlers
window.saveConfig = saveConfig;
window.resetConfig = resetConfig;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  initPreview();
  setupSliders();
  loadConfig();
});
