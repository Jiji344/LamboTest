import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Scene Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

// Camera Setup
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(3, 2, 5);

// Renderer Setup
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enableZoom = false; // Disable zoom on scroll

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 3); // Increased intensity
scene.add(ambientLight);

const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 2); // Sky color, Ground color, Intensity
scene.add(hemisphereLight);

const mainLight = new THREE.DirectionalLight(0xffffff, 5); // Strong main light
mainLight.position.set(5, 10, 7);
mainLight.castShadow = true;
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 3); // Fill light from opposite side
fillLight.position.set(-5, 5, -5);
scene.add(fillLight);

// Scroll Handling
let scrollY = 0;
let targetScrollY = 0;

window.addEventListener('wheel', (event) => {
    targetScrollY += event.deltaY * 0.001;
    targetScrollY = Math.max(0, targetScrollY); // Prevent negative scroll
});

// Load Model
const loader = new GLTFLoader();
let car;

loader.load(
    '/Asset3D/F1.glb',
    (gltf) => {
        car = gltf.scene;
        window.car = car; // Expose for debugging

        // Center the model
        const box = new THREE.Box3().setFromObject(car);
        const center = box.getCenter(new THREE.Vector3());
        car.position.sub(center); // Center at 0,0,0

        console.log('--- Scene Hierarchy Start ---');
        car.traverse((child) => {
            // Create indentation based on depth
            let depth = 0;
            let parent = child.parent;
            while (parent && parent !== car) {
                depth++;
                parent = parent.parent;
            }
            const indent = '  '.repeat(depth);
            console.log(`${indent}${child.name} (${child.type})`);
        });
        console.log('--- Scene Hierarchy End ---');

        // Find wheels - Specific Parents
        car.userData.wheels = [];
        car.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }

            // Target the main wheel containers based on hierarchy analysis
            const name = child.name.toLowerCase();

            if (child.type === 'Object3D' && (name.includes('wheel') || name.includes('susp'))) {
                if (name.startsWith('wheel_') || name.startsWith('wheel0')) {
                    console.log('Found Wheel Group:', child.name);
                    car.userData.wheels.push(child);
                }
            }
        });

        scene.add(car);
        console.log('F1 loaded successfully');
    },
    (xhr) => {
        console.log((xhr.loaded / xhr.total * 100) + '% loaded');
    },
    (error) => {
        console.error('An error happened', error);
    }
);

// Grid Helper
const gridHelper = new THREE.GridHelper(20, 20, 0x444444, 0x222222);
scene.add(gridHelper);

// Animation Loop
function animate() {
    requestAnimationFrame(animate);

    // Smooth scroll interpolation
    scrollY += (targetScrollY - scrollY) * 0.1;

    if (car) {
        const SCROLL_THRESHOLD_EXPLODE = 0.5;
        const SCROLL_THRESHOLD_ROTATE_DONE = 3.5; // Scroll value to reach 90 degrees
        const SCROLL_THRESHOLD_ASSEMBLED = 4.5; // Scroll value to fully reassemble
        const MAX_ROTATION = Math.PI / 2; // 90 degrees

        // 1. Handle Car Rotation
        let rotation = 0;
        if (scrollY > SCROLL_THRESHOLD_EXPLODE) {
            // Calculate rotation progress (0 to 1) between explode and rotate_done
            const rotationProgress = Math.min(
                (scrollY - SCROLL_THRESHOLD_EXPLODE) / (SCROLL_THRESHOLD_ROTATE_DONE - SCROLL_THRESHOLD_EXPLODE),
                1.0
            );
            rotation = rotationProgress * MAX_ROTATION;
        }
        car.rotation.y = rotation;

        // 2. Calculate Explode Factor (0 to 1)
        let explodeFactor = 0;
        if (scrollY <= SCROLL_THRESHOLD_EXPLODE) {
            // Phase 1: Exploding
            explodeFactor = Math.max(0, scrollY / SCROLL_THRESHOLD_EXPLODE);
        } else if (scrollY <= SCROLL_THRESHOLD_ROTATE_DONE) {
            // Phase 2: Fully exploded while rotating
            explodeFactor = 1;
        } else {
            // Phase 3: Imploding (Reassembling)
            const reassembleProgress = (scrollY - SCROLL_THRESHOLD_ROTATE_DONE) / (SCROLL_THRESHOLD_ASSEMBLED - SCROLL_THRESHOLD_ROTATE_DONE);
            explodeFactor = Math.max(0, 1 - reassembleProgress);
        }

        // 3. Animate Wheels
        if (car.userData.wheels && car.userData.wheels.length > 0) {
            car.userData.wheels.forEach(wheel => {
                // Rotate on local X axis
                wheel.rotateX(0.1);

                if (!wheel.userData.initialPosition) {
                    wheel.userData.initialPosition = wheel.position.clone();
                }

                // Calculate current distance based on factor
                const maxExplodeDistance = 1.0; // Fixed max distance (previously SCROLL_THRESHOLD * 2 = 0.5 * 2 = 1.0)
                const currentExplodeDist = explodeFactor * maxExplodeDistance;

                // Move wheel away from center strictly on the X axis
                const xDirection = Math.sign(wheel.userData.initialPosition.x);

                wheel.position.x = wheel.userData.initialPosition.x + (xDirection * currentExplodeDist);
                wheel.position.y = wheel.userData.initialPosition.y;
                wheel.position.z = wheel.userData.initialPosition.z;
            });
        }
    }

    controls.update();
    renderer.render(scene, camera);
}

animate();

// Handle Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
