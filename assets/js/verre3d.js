// Carrousel de plaques de verre en vraie 3D (Three.js, verre physique).
// Si WebGL n’est pas disponible, la version CSS de main.js reste affichée.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const section = document.querySelector('.verre3d-section');
const box = section && section.querySelector('.verre3d');
const mount = box && box.querySelector('.verre3d__canvas');

// Teintes des plaques : couleur du verre et couleur prise dans l’épaisseur
// Réglages du matériau par texture de verre
const FINISH = {
  cathedrale: { roughness: 0.0, transmission: 1, normal: 0.9 },
  martele:    { roughness: 0.02, transmission: 1, normal: 0.7 },
  bulle:      { roughness: 0.0, transmission: 1, normal: 1.2 },
  strie:      { roughness: 0.0,  transmission: 1, normal: 0.9 },
  opale:      { roughness: 0.15, transmission: 1, normal: 0.5 }
};

// ---------- Cartes de relief générées (aucune image à télécharger)
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function valueNoise(size, cells, rand) {
  const g = [];
  for (let i = 0; i < (cells + 1) * (cells + 1); i++) g.push(rand());
  const at = (x, y) => g[(y % cells) * (cells + 1) + (x % cells)];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / size * cells, fy = y / size * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = s(fx - ix), ty = s(fy - iy);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  };
}

function heightField(type, size, seed) {
  const rand = rng(seed);
  const h = new Float32Array(size * size);
  if (type === 'cathedrale' || type === 'opale') {
    const n1 = valueNoise(size, 4, rand), n2 = valueNoise(size, 9, rand);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = n1(x, y) * 0.7 + n2(x, y) * 0.3;
  } else if (type === 'martele') {
    // Petites cuvettes de marteau : distance au point le plus proche
    const pts = Array.from({ length: 220 }, () => [rand() * size, rand() * size]);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let m = 1e9;
      for (const [px, py] of pts) {
        let dx = Math.abs(x - px), dy = Math.abs(y - py);
        dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy);
        m = Math.min(m, dx * dx + dy * dy);
      }
      h[y * size + x] = Math.min(m / 400, 1) * 1.2; // cuvette arrondie
    }
  } else if (type === 'strie') {
    const n = valueNoise(size, 6, rand);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = Math.sin((x / size) * Math.PI * 2 * 18 + n(x, y) * 2.5) * 0.5;
  } else if (type === 'bulle') {
    const n = valueNoise(size, 5, rand);
    for (let i = 0; i < size * size; i++) h[i] = n(i % size, Math.floor(i / size)) * 0.25;
    for (let k = 0; k < 45; k++) {
      const cx = rand() * size, cy = rand() * size, r = 2 + rand() * rand() * 9;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r && x >= 0 && y >= 0 && x < size && y < size) h[y * size + x] += Math.sqrt(1 - (d / r) ** 2) * r / 9;
      }
    }
  }
  return h;
}

function normalMap(type, seed) {
  const size = 256, h = heightField(type, size, seed);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size);
  const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 4, dy = (H(x, y + 1) - H(x, y - 1)) * 4;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Couleur de la section : fond de la scène, pour que le verre ait une lumière à laisser passer
const PAGE_BG = '#f6f4f0';

function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return; } // pas de WebGL : la version CSS reste en place
  if (!renderer.getContext()) return;

  const small = window.matchMedia('(max-width: 700px)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if ('transmissionResolutionScale' in renderer) renderer.transmissionResolutionScale = 1;
  mount.appendChild(renderer.domElement);
  box.hidden = false;
  section.classList.add('is-webgl');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAGE_BG);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // Lumière rasante pour faire briller les reliefs
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2b0, 1.2); rim.position.set(-5, 2, -3); scene.add(rim);

  // Plaques lues dans la liste HTML (couleur, texture, libellé)
  const items = Array.from(section.querySelectorAll('.ring3d__item .glass')).map((el, i) => {
    const color = [...el.classList].find(c => c.startsWith('glass--')).slice(7);
    const tex = [...el.classList].find(c => c.startsWith('tex--')).slice(5);
    return { color, tex, seed: 11 + i * 97 };
  });

  const W = 1, Hh = 1.4, T = 0.07;
  const n = items.length, step = (Math.PI * 2) / n;
  const R = (W + 0.32) / (2 * Math.tan(Math.PI / n));
  // Anneau couché à 90° : les plaques défilent de haut en bas
  const pivot = new THREE.Group(); pivot.rotation.z = Math.PI / 2; scene.add(pivot);
  const ring = new THREE.Group(); pivot.add(ring);
  const geo = new RoundedBoxGeometry(W, Hh, T, 4, 0.03);
  const normals = {};

  items.forEach((it, i) => {
    const f = FINISH[it.tex];
    normals[it.tex + i] = normalMap(it.tex, it.seed);
    const mat = new THREE.MeshPhysicalMaterial({
      // Verre clair : faces incolores, très légère teinte verte visible seulement dans l’épaisseur des tranches
      color: '#ffffff', attenuationColor: '#bfe3d6', attenuationDistance: 1.2,
      dispersion: 0.25, specularIntensity: 1,
      transmission: f.transmission, thickness: T * 3, ior: 1.52,
      roughness: f.roughness, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.0,
      normalMap: normals[it.tex + i], normalScale: new THREE.Vector2(f.normal, f.normal),
      clearcoatNormalMap: normals[it.tex + i], clearcoatNormalScale: new THREE.Vector2(f.normal * 0.4, f.normal * 0.4),
      envMapIntensity: 2.2,
      sheen: it.tex === 'opale' ? 1 : 0, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5
    });
    // Three.js ne voit pas un verre à travers un autre verre : les plaques
    // de l’arrière passent sur un matériau opaque lumineux, que les plaques
    // de devant peuvent alors réfracter.
    const proxy = new THREE.MeshStandardMaterial({
      // Plaque de l’arrière vue à travers le verre : bleu très pâle, comme un verre incolore devant le halo
      color: '#cfcdea', emissive: '#ffffff', emissiveIntensity: 0.1, roughness: 0.03, envMapIntensity: 2, metalness: 0,
      normalMap: normals[it.tex + i], normalScale: new THREE.Vector2(f.normal * 0.5, f.normal * 0.5)
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData = { glass: mat, proxy };
    const a = i * step;
    mesh.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    mesh.rotation.y = a;
    ring.add(mesh);
  });

  // Halo bleu du logo (#0700AD) à 50 % d’opacité sur le fond de la section, derrière l’anneau : donne au verre clair un fond à réfracter.
  // Il se fond dans la couleur de la section sur ses bords.
  const halo = document.createElement('canvas'); halo.width = halo.height = 1024;
  const hctx = halo.getContext('2d');
  const grad = hctx.createRadialGradient(512, 512, 0, 512, 512, 512);
  grad.addColorStop(0, '#7e7acf'); grad.addColorStop(0.16, '#c0bee1'); grad.addColorStop(0.32, PAGE_BG);
  hctx.fillStyle = grad; hctx.fillRect(0, 0, 1024, 1024);
  const haloTex = new THREE.CanvasTexture(halo); haloTex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(16, 28), new THREE.MeshBasicMaterial({ map: haloTex, toneMapped: false }));
  back.position.z = -R - 1.5;
  scene.add(back);


  // Taille et cadrage
  const resize = () => {
    const w = mount.clientWidth, h = mount.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Recule la caméra pour que l’anneau entier tienne dans le cadre, sans rognage :
    // en hauteur (diamètre de l’anneau) et en largeur (longueur des plaques)
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fitH = (R + W / 2 + 0.15) / t;
    const fitW = (Hh / 2 + 0.25) / (t * camera.aspect) + R;
    camera.position.set(0, 0, Math.max(fitH, fitW) + 0.2);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize); resize();

  // Rotation : glisser avec inertie, rotation lente sinon
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let angle = 0, velocity = 0, dragging = false, lastX = 0, lastY = 0, visible = true;
  mount.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; velocity = 0; mount.classList.add('is-dragging'); });
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    // Glisser vers le bas ou vers la droite : les deux font tourner l’anneau
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    velocity = -(Math.abs(dy) > Math.abs(dx) ? dy : dx) * 0.004; angle += velocity;
  });
  window.addEventListener('pointerup', () => { dragging = false; mount.classList.remove('is-dragging'); });
  new IntersectionObserver(en => { visible = en[0].isIntersecting; }).observe(mount);

  const tmp = new THREE.Vector3();

  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible) return;
    if (!dragging) {
      velocity *= 0.94;
      angle += velocity + (reduce || Math.abs(velocity) > 0.0008 ? 0 : -0.0016);
    }
    ring.rotation.y = angle;
    ring.updateMatrixWorld();
    ring.children.forEach(m => {
      if (!m.userData.glass) return;
      m.getWorldPosition(tmp);
      m.material = tmp.z < R * 0.15 ? m.userData.proxy : m.userData.glass;
    });
    // Léger balancement pour faire jouer la lumière dans les reliefs
    ring.children.forEach((m, i) => { m.rotation.x = Math.sin(performance.now() / 1600 + i) * 0.05; });
    renderer.render(scene, camera);
  };
  loop();
}

if (box && mount) start();
