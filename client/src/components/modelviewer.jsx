import { useEffect, useRef } from 'react';

const MODEL_RE = /\.(glb|gltf)$/i;

/** ModelViewer — 3D model preview using Three.js GLTFLoader + OrbitControls */
export default function ModelViewer({ src, width = 300, height = 300 }) {
  const mountRef = useRef(null);
  const cleanupRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const el = mountRef.current;
    if (!el || !src) return;

    // Dynamic import to avoid bundling three.js when no models are shown
    Promise.all([
      import('three'),
      import('three/examples/jsm/controls/OrbitControls.js'),
      import('three/examples/jsm/loaders/GLTFLoader.js'),
    ]).then(([THREE, , GLTFMod]) => {
      if (cancelled) return;

      const { OrbitControls } = THREE;
      const { GLTFLoader } = GLTFMod;

      // Scene
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1a1a24);

      // Camera
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      camera.position.set(3, 2, 5);

      // Renderer
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      el.appendChild(renderer.domElement);

      // Lights
      scene.add(new THREE.AmbientLight(0xffffff, 0.6));
      const dir = new THREE.DirectionalLight(0xffffff, 0.8);
      dir.position.set(5, 10, 5);
      scene.add(dir);
      const dir2 = new THREE.DirectionalLight(0xffffff, 0.3);
      dir2.position.set(-3, 2, -3);
      scene.add(dir2);

      // Controls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.5;
      controls.minDistance = 1.5;
      controls.maxDistance = 10;
      controls.target.set(0, 0, 0);

      // Load model
      const loader = new GLTFLoader();
      loader.load(
        src,
        (gltf) => {
          if (cancelled) return;
          scene.add(gltf.scene);

          // Fit camera to model
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const fov = camera.fov * (Math.PI / 180);
          const dist = maxDim / (2 * Math.tan(fov / 2)) * 1.5;
          controls.target.copy(center);
          camera.position.set(center.x + dist * 0.6, center.y + dist * 0.4, dist);
          camera.lookAt(center);
          controls.update();
        },
        undefined,
        () => { /* loading error — silent */ }
      );

      // Animate
      let raf;
      const animate = () => {
        if (cancelled) return;
        controls.update();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(animate);
      };
      raf = requestAnimationFrame(animate);

      // Cleanup
      cleanupRef.current = () => {
        cancelled = true;
        cancelAnimationFrame(raf);
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === el) {
          el.removeChild(renderer.domElement);
        }
        scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) {
              obj.material.forEach(m => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
      };
    });

    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, [src, width, height]);

  return (
    <div
      ref={mountRef}
      style={{
        width,
        height,
        borderRadius: 8,
        overflow: 'hidden',
        background: '#1a1a24',
        position: 'relative',
      }}
    >
      <span style={{
        position: 'absolute', inset: 0, display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        color: 'var(--text-secondary)', fontSize: 13,
      }}>
        加载模型中...
      </span>
    </div>
  );
}

/** Quick check — does this URL look like a 3D model? */
export function isModelFile(url = '', fileType = '') {
  if (fileType === 'model' || fileType === '3d' || fileType === 'glb' || fileType === 'gltf') return true;
  return MODEL_RE.test(url);
}
