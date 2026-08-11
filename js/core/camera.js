// 相机与透视投影（手写 3D→2D）。相机位于原点，望向 -Z；+X 右，+Y 上。
// 支持缩放（瞄准镜放大 → 缩小 FOV → 放大投影）。

const NEAR = 0.1;

export function makeCamera({ width, height, fovY, zoom = 1 }) {
  return { width, height, fovY, zoom, setZoom(z) { this.zoom = z; } };
}

// 焦距：由视口高度与 FOV（含缩放）决定
export function focal(cam) {
  return cam.height / 2 / Math.tan((cam.fovY / cam.zoom) / 2);
}

// 3D 点 → 屏幕坐标。返回 { x, y, scale, depth, visible }
export function projectPoint(cam, x, y, z) {
  const depth = -z;
  if (depth <= NEAR) {
    return { x: NaN, y: NaN, scale: 0, depth, visible: false };
  }
  const f = focal(cam);
  const sx = cam.width / 2 + (x / depth) * f;
  const sy = cam.height / 2 - (y / depth) * f;
  const visible =
    sx >= -cam.width * 0.5 && sx <= cam.width * 1.5 &&
    sy >= -cam.height * 0.5 && sy <= cam.height * 1.5;
  return { x: sx, y: sy, scale: f / depth, depth, visible };
}

// 屏幕坐标 → 3D 单位方向射线（从相机原点出发）
export function rayFromScreen(cam, sx, sy) {
  const f = focal(cam);
  let x = (sx - cam.width / 2) / f;
  let y = -(sy - cam.height / 2) / f;
  let z = -1;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}
