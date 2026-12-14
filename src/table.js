import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function createTable(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  renderer.setSize(1248, 800, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4.68, 4.68, 3, -3, 0.1, 60);
  const env = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const hdr = pmrem.fromScene(env, 0.04);
  scene.environment = hdr.texture;
  scene.environmentIntensity = 0.58;
  pmrem.dispose();
  env.dispose();
  const sun = new T.DirectionalLight("#fff1dd", 2.45);
  sun.position.set(-5, 9, -3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -7,
    right: 7,
    bottom: -7,
    top: 7,
    near: 0.1,
    far: 28,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.004;
  sun.shadow.radius = 4;
  scene.add(sun, new T.HemisphereLight("#fffafe", "#e2bdb2", 0.58));
  const mat = (color, roughness = 0.4, metalness = 0, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  function mesh(parent, g, m, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(g, m);
    obj.position.set(x, y, z);
    obj.castShadow = true;
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function lathe(parent, coords, m, x = 0, y = 0, z = 0) {
    return mesh(
      parent,
      new T.LatheGeometry(
        coords.map(([a, b]) => new T.Vector2(a, b)),
        96,
      ),
      m,
      x,
      y,
      z,
    );
  }
  function ring(parent, radius, y, m, tube = 0.016) {
    const obj = mesh(
      parent,
      new T.TorusGeometry(radius, tube, 10, 112),
      m,
      0,
      y,
      0,
    );
    obj.rotation.x = Math.PI / 2;
    return obj;
  }
  const plate = mat("#fff9ec", 0.22),
    gold = mat("#cba464", 0.21, 0.86),
    silver = mat("#dededb", 0.16, 0.95);
  const cloth = mat("#76233b", 0.93);
  const texCanvas = document.createElement("canvas");
  texCanvas.width = texCanvas.height = 128;
  const ctx = texCanvas.getContext("2d");
  ctx.fillStyle = "#cec4b5";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) {
    ctx.fillStyle = "rgba(75,48,31,.1)";
    ctx.fillRect(i, 0, 1, 128);
    ctx.fillStyle = "rgba(255,249,230,.16)";
    ctx.fillRect(0, i, 128, 1);
  }
  const linen = new T.CanvasTexture(texCanvas);
  linen.colorSpace = T.SRGBColorSpace;
  linen.wrapS = linen.wrapT = T.RepeatWrapping;
  linen.repeat.set(10, 10);
  const floor = mesh(
    scene,
    new T.PlaneGeometry(24, 24),
    mat("white", 0.98, 0, { map: linen }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const dish = new T.Group();
  scene.add(dish);
  dish.position.set(-0.42, 0, 0.27);
  lathe(
    dish,
    [
      [0, 0.03],
      [1.13, 0.03],
      [1.4, 0.11],
      [1.7, 0.22],
      [1.87, 0.265],
      [1.89, 0.3],
      [1.88, 0.32],
      [1.6, 0.295],
      [1.37, 0.213],
      [1.25, 0.126],
      [1.1, 0.105],
      [0, 0.105],
    ],
    plate,
  );
  ring(dish, 1.85, 0.32, gold, 0.013);
  ring(dish, 1.59, 0.295, gold, 0.007);
  const fold = new T.Group();
  dish.add(fold);
  fold.rotation.y = -0.17;
  for (let i = 0; i < 3; i++)
    mesh(
      fold,
      new RoundedBoxGeometry(0.95, 0.11, 2.52, 4, 0.055),
      cloth,
      i * 0.04,
      0.238 + i * 0.09,
      0,
    );
  const loop = mesh(
    fold,
    new T.CylinderGeometry(0.56, 0.56, 0.27, 64, 1, true),
    gold,
    0.03,
    0.337,
    0,
  );
  loop.rotation.x = Math.PI / 2;
  loop.scale.z = 0.38;
  loop.material.side = T.DoubleSide;
  const items = Array.from({ length: 4 }, () => {
    const group = new T.Group();
    scene.add(group);
    return group;
  });
  const [fork, knife, spoon, glass] = items;
  for (const obj of [fork, knife, spoon]) {
    const handle = lathe(
      obj,
      [
        [0, 0],
        [0.09, 0],
        [0.119, 0.05],
        [0.107, 0.22],
        [0.06, 1.34],
        [0.083, 1.71],
        [0, 1.73],
      ],
      silver,
      0,
      0.098,
      1.39,
    );
    handle.rotation.x = -Math.PI / 2;
    handle.scale.z = 0.55;
  }
  mesh(
    fork,
    new RoundedBoxGeometry(0.365, 0.09, 0.43, 4, 0.043),
    silver,
    0,
    0.104,
    -0.46,
  );
  for (let i = -1.5; i < 2; i++)
    mesh(
      fork,
      new RoundedBoxGeometry(0.058, 0.063, 0.71, 3, 0.028),
      silver,
      i * 0.1,
      0.125,
      -0.97,
    ).rotation.x = 0.075;
  const blade = new T.Shape();
  blade.moveTo(-0.18, 0);
  blade.lineTo(0.11, 0);
  blade.lineTo(0.11, 1.33);
  blade.quadraticCurveTo(-0.13, 1.31, -0.18, 0.88);
  blade.lineTo(-0.18, 0);
  const bladeMesh = mesh(
    knife,
    new T.ExtrudeGeometry(blade, {
      depth: 0.014,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 3,
    }),
    silver,
    0,
    0.097,
    -0.22,
  );
  bladeMesh.rotation.x = -Math.PI / 2;
  lathe(
    spoon,
    [
      [0, 0.025],
      [0.12, 0.032],
      [0.23, 0.076],
      [0.31, 0.178],
      [0.3, 0.19],
      [0.224, 0.102],
      [0.12, 0.054],
      [0, 0.047],
    ],
    silver,
    0,
    0.008,
    -0.79,
  ).scale.z = 1.68;
  const crystal = mat("#d7edf0", 0.09, 0.35, {
    transparent: true,
    opacity: 0.37,
    side: T.DoubleSide,
    depthWrite: false,
  });
  lathe(
    glass,
    [
      [0, 0.01],
      [0.4, 0.01],
      [0.41, 0.03],
      [0.36, 0.06],
      [0.09, 0.084],
      [0.034, 0.16],
      [0.036, 0.86],
      [0.1, 0.9],
      [0.35, 0.96],
      [0.49, 1.15],
      [0.5, 1.4],
      [0.412, 1.78],
    ],
    crystal,
  );
  ring(glass, 0.413, 1.78, silver, 0.01);
  ring(glass, 0.4, 0.036, silver, 0.009);
  const water = mat("#aacbd2", 0.1, 0.08, { transparent: true, opacity: 0.44 });
  mesh(
    glass,
    new T.CylinderGeometry(0.474, 0.33, 0.23, 64),
    water,
    0,
    1.097,
    0,
  );
  glass.scale.setScalar(0.91);
  const positions = [
    [-2.97, 0.28],
    [2.07, 0.28],
    [3.22, 0.28],
    [2.06, -1.89],
  ];
  return {
    draw(angle, layout) {
      camera.position.set(0, Math.sin(angle) * 16, Math.cos(angle) * 16);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      items.forEach((g, i) => {
        const slot = layout.indexOf(i);
        g.visible = slot !== -1;
        if (g.visible)
          g.position.set(positions[slot][0], 0, positions[slot][1]);
      });
      renderer.render(scene, camera);
      return positions.map(([x, z]) => {
        const p = new T.Vector3(x, 0, z).project(camera);
        return [(p.x + 1) * 50, (1 - p.y) * 50];
      });
    },
    dispose() {
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      linen.dispose();
      hdr.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
