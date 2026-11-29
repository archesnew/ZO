import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

/**
 * Loads an optional .glb model from /models/<name>.glb, normalizes its height to targetHeight,
 * grounds its bounding box at y = 0, and enables shadows on all child meshes.
 * Returns { template, animations } or null if the file is not present yet.
 */
export async function loadNormalizedGlb(url, targetHeight = 1.0) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return null;

    const gltf = await gltfLoader.loadAsync(url);
    const root = gltf.scene;

    root.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Normalize scale to targetHeight and ground at y = 0
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.0001) {
      const scale = targetHeight / size.y;
      root.scale.multiplyScalar(scale);
    }

    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= scaledBox.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(root);

    return { template: wrapper, animations: gltf.animations || [] };
  } catch {
    return null;
  }
}

/**
 * Clones a loaded GLB template (preserving skinned skeletons) and attaches an AnimationMixer if animated.
 */
export function instantiateGlb(asset, mixersOut = null) {
  const instance = cloneSkinned(asset.template);
  if (mixersOut && asset.animations && asset.animations.length > 0) {
    const mixer = new THREE.AnimationMixer(instance);
    const preferred =
      asset.animations.find((a) => /walk|run|fly|gallop|idle/i.test(a.name)) ||
      asset.animations[0];
    const action = mixer.clipAction(preferred);
    action.play();
    mixersOut.push(mixer);
  }
  return instance;
}
