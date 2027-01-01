import {
  ACESFilmicToneMapping,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  RingGeometry,
  Scene,
  ShadowMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { DronePose, StageSlot } from './dronePose'

/** Mô hình drone nông nghiệp vẽ chung cho mọi dòng, chỉ để minh hoạ trạng thái, không theo kích thước của mẫu nào. */
export interface DroneModelState {
  /** Đổi drone thì mô hình xoay vào lại một nhịp. */
  key: string
  pose: DronePose
  slots: StageSlot[]
  selected: number | null
  onPick: (slot: number) => void
}

const colors = { green: '#1b8257', amber: '#d27f1e', blue: '#2f7fc4', gray: '#9aa39c', lime: '#c5dc7a' }
const landed = 0
const hover = 0.36
const ground = -0.72

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))

export function createDroneModel(
  host: HTMLElement,
  still: boolean,
  place: (slot: number, x: number, y: number) => void,
) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  host.prepend(canvas)

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.55
  scene.add(new HemisphereLight('#ffffff', '#c9d6c4', 0.9))
  const sun = new DirectionalLight('#fff6e4', 2.4)
  sun.position.set(2.4, 4.5, 2.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 6
  sun.shadow.normalBias = 0.02
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 9 })
  scene.add(sun)

  const camera = new PerspectiveCamera(30, 1, 0.1, 40)
  camera.position.set(2.9, 2.35, 4)
  const controls = new OrbitControls(camera, canvas)
  controls.enableZoom = false
  controls.enablePan = false
  controls.enableDamping = !still
  controls.minPolarAngle = 0.5
  controls.maxPolarAngle = 1.45
  controls.autoRotate = !still
  controls.autoRotateSpeed = 0.7
  controls.target.set(0, -0.2, 0)
  controls.addEventListener('start', () => (controls.autoRotate = false))
  // Vuốt dọc trên điện thoại vẫn cuộn trang, vuốt ngang mới xoay drone.
  canvas.style.touchAction = 'pan-y'

  const shell = new MeshStandardMaterial({ color: '#f3f5ef', roughness: 0.42 })
  const carbon = new MeshStandardMaterial({ color: '#2a312d', roughness: 0.5, metalness: 0.25 })
  const metal = new MeshStandardMaterial({ color: '#8d9690', roughness: 0.35, metalness: 0.7 })
  const accent = new MeshStandardMaterial({ color: colors.lime, roughness: 0.45 })
  const tank = new MeshStandardMaterial({ color: '#dfe8e0', roughness: 0.2, transparent: true, opacity: 0.82 })
  const painted = [shell, carbon, metal, accent, tank].map((material) => ({ material, color: material.color.clone() }))

  const add = (parent: Group, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r)
  const rod = (from: Vector3, to: Vector3, radius: number, material: Material, end = radius) => {
    const length = from.distanceTo(to)
    const mesh = add(drone, new CylinderGeometry(end, radius, length, 16), material)
    mesh.position.copy(from).lerp(to, 0.5)
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())
    return mesh
  }

  const drone = new Group()
  scene.add(drone)
  // Thân, mũi và bình chứa.
  add(drone, box(0.78, 0.2, 1.2, 0.09), shell, 0, 0.02, 0)
  add(drone, box(0.5, 0.05, 0.3, 0.02), accent, 0, 0.125, 0.4)
  add(drone, box(0.34, 0.17, 0.16, 0.05), carbon, 0, -0.02, 0.63)
  const lens = add(drone, new CylinderGeometry(0.05, 0.05, 0.05, 24), metal, 0, -0.02, 0.72)
  lens.rotation.x = Math.PI / 2
  add(drone, box(0.62, 0.4, 0.68, 0.12), tank, 0, -0.27, -0.04)
  add(drone, new CylinderGeometry(0.09, 0.09, 0.05, 24), accent, 0, -0.27, 0.32).rotation.x = Math.PI / 2
  // Chân đáp.
  for (const side of [-1, 1]) {
    const foot = (z: number) => new Vector3(side * 0.5, ground + 0.03, z)
    rod(foot(-0.55), foot(0.55), 0.026, carbon)
    for (const z of [-0.34, 0.34]) rod(new Vector3(side * 0.3, -0.04, z), foot(z * 1.15), 0.022, carbon)
  }
  // Bốn tay, mô-tơ, đèn, vòi phun và cánh quạt.
  const blade = new Shape()
  blade.moveTo(0.02, -0.022)
  blade.quadraticCurveTo(0.2, -0.06, 0.5, -0.014)
  blade.quadraticCurveTo(0.52, 0.008, 0.49, 0.016)
  blade.quadraticCurveTo(0.2, 0.036, 0.02, 0.022)
  const bladeGeometry = new ExtrudeGeometry(blade, { depth: 0.008, bevelEnabled: false, curveSegments: 10 })
  bladeGeometry.rotateX(-Math.PI / 2 + 0.16)
  const lamp = new MeshStandardMaterial({ color: '#ffffff', emissive: colors.green, emissiveIntensity: 2 })
  const blur = new MeshBasicMaterial({
    color: '#3c4740',
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  })
  const rotors = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].map(([x, z]) => {
    const motor = new Vector3(x * 0.98, 0.1, z * 0.86)
    rod(new Vector3(x * 0.3, 0.02, z * 0.36), motor, 0.05, carbon, 0.036)
    add(drone, new CylinderGeometry(0.052, 0.052, 0.07, 20), accent, x * 0.42, 0.034, z * 0.455).rotation.z =
      Math.PI / 2
    add(drone, new CylinderGeometry(0.075, 0.085, 0.13, 28), metal, motor.x, motor.y + 0.02, motor.z)
    add(drone, new SphereGeometry(0.03, 16, 12), lamp, motor.x, motor.y - 0.07, motor.z)
    add(drone, new CylinderGeometry(0.012, 0.012, 0.2, 10), metal, motor.x, motor.y - 0.17, motor.z)
    add(drone, new CylinderGeometry(0.03, 0.018, 0.05, 14), carbon, motor.x, motor.y - 0.28, motor.z)
    const rotor = new Group()
    rotor.position.set(motor.x, motor.y + 0.105, motor.z)
    rotor.rotation.y = x * z * 0.7
    add(rotor, bladeGeometry, carbon)
    add(rotor, bladeGeometry, carbon).rotation.y = Math.PI
    add(rotor, new CylinderGeometry(0.035, 0.04, 0.04, 20), accent)
    const disc = add(rotor, new CircleGeometry(0.5, 48), blur, 0, 0.004)
    disc.rotation.x = -Math.PI / 2
    disc.castShadow = disc.receiveShadow = false
    drone.add(rotor)
    return { rotor, turn: x * z }
  })

  // Mặt đất: bóng đổ và vòng màu theo trạng thái.
  const floor = new Mesh(new PlaneGeometry(9, 9), new ShadowMaterial({ opacity: 0.2 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = ground
  floor.receiveShadow = true
  const ringMaterial = new MeshBasicMaterial({
    color: colors.green,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  })
  const ring = new Mesh(new RingGeometry(1.44, 1.48, 96), ringMaterial)
  const wave = new Mesh(new RingGeometry(1.42, 1.44, 96), ringMaterial.clone())
  for (const mesh of [ring, wave]) {
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = ground + 0.004
  }
  scene.add(floor, ring, wave)

  // Khoang pin dựng lại khi số vị trí đổi; pin trong khoang cập nhật tại chỗ.
  const bay = new Group()
  bay.position.set(0, 0.12, -0.16)
  drone.add(bay)
  const edge = new MeshStandardMaterial({ color: colors.amber, emissive: colors.amber, emissiveIntensity: 0.6 })
  interface Cell {
    slot: number
    pack: Group
    fill: Mesh<BufferGeometry, MeshStandardMaterial>
    hollow: Group
    lift: number
    level: number
  }
  let cells: Cell[] = []
  const release = (group: Group) => {
    group.traverse((item) => {
      if (item instanceof Mesh) (item.geometry as BufferGeometry).dispose()
    })
    group.clear()
  }
  const buildBay = (slots: StageSlot[]) => {
    for (const { fill } of cells) fill.material.dispose()
    release(bay)
    const gap = 0.03
    const width = Math.min(0.36, (0.7 - gap * (slots.length - 1)) / Math.max(1, slots.length))
    cells = slots.map(({ slot }, index) => {
      const x = (index - (slots.length - 1) / 2) * (width + gap)
      const pack = new Group()
      pack.userData.slot = slot
      add(pack, box(width, 0.27, 0.5, 0.045), carbon, 0, 0.135, 0)
      add(pack, box(width * 0.8, 0.02, 0.36, 0.008), shell, 0, 0.272, 0)
      const fill = new Mesh(
        box(width * 0.62, 0.016, 0.3, 0.007),
        new MeshStandardMaterial({
          color: colors.green,
          emissive: colors.green,
          emissiveIntensity: 0.25,
          roughness: 0.4,
        }),
      )
      fill.position.y = 0.284
      pack.add(fill)
      const handle = add(pack, new TorusGeometry(width * 0.26, 0.014, 10, 24, Math.PI), metal, 0, 0.16, -0.25)
      handle.rotation.x = -Math.PI / 2.4
      const hollow = new Group()
      const [w, d] = [width / 2, 0.25]
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        add(hollow, new CylinderGeometry(0.01, 0.01, 0.24, 8), edge, a * w, 0.12, b * d)
      for (const y of [0.01, 0.24]) {
        for (const side of [-1, 1]) {
          add(hollow, new CylinderGeometry(0.01, 0.01, width, 8), edge, 0, y, side * d).rotation.z = Math.PI / 2
          add(hollow, new CylinderGeometry(0.01, 0.01, 0.5, 8), edge, side * w, y, 0).rotation.x = Math.PI / 2
        }
      }
      pack.position.x = hollow.position.x = x
      hollow.userData.slot = slot
      bay.add(pack, hollow)
      return { slot, pack, fill, hollow, lift: 0.5, level: 0 }
    })
  }

  const poseColors: Record<DronePose, Color> = {
    ready: new Color(colors.green),
    flying: new Color(colors.blue),
    repair: new Color(colors.amber),
    waiting: new Color(colors.amber),
    retired: new Color(colors.gray),
  }

  let state: DroneModelState | undefined
  let [height, speed, tilt, entry, clock, gray] = [landed, 0, 0, 0, 0, 0]
  const signal = new Color(colors.green)
  const dull = new Color('#b9bfba')
  const point = new Vector3()

  const advance = (dt: number) => {
    if (!state) return
    const { pose, slots, selected } = state
    clock += dt
    const flying = pose === 'flying'
    height = ease(height, flying ? hover : landed, 2.2, dt)
    speed = ease(speed, flying ? 34 : pose === 'ready' ? 2.6 : 0, 1.8, dt)
    tilt = ease(tilt, flying ? 1 : 0, 2, dt)
    entry = ease(entry, 0, 3.4, dt)
    gray = ease(gray, pose === 'retired' ? 0.75 : 0, 4, dt)
    drone.position.y = height + Math.sin(clock * 1.7) * 0.035 * tilt
    drone.rotation.set(Math.sin(clock * 1.1) * 0.03 * tilt, entry, Math.cos(clock * 1.3) * 0.03 * tilt)
    for (const { rotor, turn } of rotors) rotor.rotation.y += turn * speed * dt
    blur.opacity = Math.min(0.16, speed / 200)
    for (const { material, color } of painted) material.color.copy(color).lerp(dull, gray)
    signal.lerp(poseColors[pose], 1 - Math.exp(-5 * dt))
    const beat = pose === 'repair' && !still ? 0.5 + Math.sin(clock * 4) * 0.5 : 1
    lamp.emissive.copy(signal)
    lamp.emissiveIntensity = pose === 'retired' ? 0 : 0.4 + beat * 2
    ringMaterial.color.copy(signal)
    ringMaterial.opacity = 0.35 + beat * 0.3
    const spread = still || pose === 'retired' ? 0 : (clock * 0.35) % 1
    wave.scale.setScalar(1 + spread * 0.28)
    wave.material.color.copy(signal)
    wave.material.opacity = spread ? 0.45 * (1 - spread) : 0
    for (const cell of cells) {
      const data = slots.find((item) => item.slot === cell.slot)
      if (!data) continue
      cell.pack.visible = data.filled
      cell.hollow.visible = !data.filled && pose !== 'retired'
      cell.lift = ease(cell.lift, selected === cell.slot ? 0.3 : 0, 6, dt)
      cell.level = ease(cell.level, (data.soh ?? 0) / 100, 4, dt)
      cell.pack.position.y = cell.lift
      cell.fill.scale.z = Math.max(0.001, cell.level)
      cell.fill.position.z = (1 - cell.level) * 0.15
      cell.fill.material.color.set(data.expired ? colors.amber : colors.green)
      cell.fill.material.emissive.copy(cell.fill.material.color)
    }
    edge.emissiveIntensity = still ? 0.8 : 0.7 + Math.sin(clock * 3.2) * 0.5
  }

  const draw = () => {
    renderer.render(scene, camera)
    const { clientWidth, clientHeight } = host
    for (const cell of cells) {
      cell.pack.getWorldPosition(point)
      point.y += 0.42
      point.project(camera)
      place(cell.slot, ((point.x + 1) / 2) * clientWidth, ((1 - point.y) / 2) * clientHeight)
    }
  }
  const resize = () => {
    const { clientWidth, clientHeight } = host
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight)
    camera.aspect = clientWidth / clientHeight
    camera.zoom = Math.min(0.94, camera.aspect / 1.35)
    camera.updateProjectionMatrix()
    draw()
  }

  let [frame, before, seen] = [0, 0, true]
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - before) / 1000)
    before = now
    controls.update(dt)
    advance(dt)
    draw()
    frame = requestAnimationFrame(loop)
  }
  const run = () => {
    cancelAnimationFrame(frame)
    if (still || !seen) return
    before = performance.now()
    frame = requestAnimationFrame(loop)
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  // Cuộn khuất thì ngừng vẽ cho đỡ tốn máy.
  const views = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting
    run()
  })
  views.observe(host)
  if (still) controls.addEventListener('change', draw)

  const ray = new Raycaster()
  const down = new Vector2()
  const press = (event: PointerEvent) => down.set(event.clientX, event.clientY)
  const pick = (event: PointerEvent) => {
    // Kéo để xoay thì không tính là bấm.
    if (down.distanceTo(new Vector2(event.clientX, event.clientY)) > 5) return
    const area = canvas.getBoundingClientRect()
    const at = new Vector2(
      ((event.clientX - area.left) / area.width) * 2 - 1,
      1 - ((event.clientY - area.top) / area.height) * 2,
    )
    ray.setFromCamera(at, camera)
    const hit = ray.intersectObjects(
      cells.flatMap(({ pack, hollow }) => [pack, hollow].filter((item) => item.visible)),
      true,
    )[0]
    const slot: unknown = hit?.object.parent?.userData.slot
    if (typeof slot === 'number') state?.onPick(slot)
  }
  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointerup', pick)

  return {
    set(next: DroneModelState) {
      const slotsChanged = next.slots.map(({ slot }) => slot).join() !== state?.slots.map(({ slot }) => slot).join()
      if (slotsChanged) buildBay(next.slots)
      if (state && state.key !== next.key && !still) {
        entry = 1.1
        for (const cell of cells) Object.assign(cell, { lift: 0.5, level: 0 })
      }
      state = next
      if (still) {
        // Máy bật giảm chuyển động: nhảy thẳng tới dáng cuối, không có hoạt họa.
        advance(1000)
        draw()
      }
    },
    dispose() {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      views.disconnect()
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointerup', pick)
      controls.dispose()
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return
        ;(item.geometry as BufferGeometry).dispose()
        for (const material of [item.material as Material | Material[]].flat()) material.dispose()
      })
      room.dispose()
      environment.dispose()
      pmrem.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export type DroneModel = ReturnType<typeof createDroneModel>
