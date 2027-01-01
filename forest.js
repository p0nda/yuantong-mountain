import * as T from 'three'
import { height } from './park.js'

const V = T.Vector3,
  tau = 2 * Math.PI,
  up = new V(0, 1, 0)
const direction = (a, y = 0) => new V(Math.sin(a), y, Math.cos(a))
function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function texture(name, normal = false) {
  const map = new T.TextureLoader().load(
    import.meta.env.BASE_URL + 'forest/' + name,
  )
  map.colorSpace = normal ? T.NoColorSpace : T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 2
  return map
}

// Sweep bark rings along a curved centreline; transport the seam with the bend.
// Vertex colour darkens the root flare and inner twigs under the crown.
function branchBuilder() {
  const vertices = [],
    uv = [],
    colors = [],
    index = []
  function stem(points, radii, sides) {
    const seam = new V(1, 0, 0)
    let v = 0
    points.forEach((p, j) => {
      const axis = points[Math.min(points.length - 1, j + 1)]
        .clone()
        .sub(points[Math.max(0, j - 1)])
        .normalize()
      seam.addScaledVector(axis, -axis.dot(seam)).normalize()
      const tangent = new V().crossVectors(axis, seam)
      if (j) v += p.distanceTo(points[j - 1]) / 2
      for (let k = 0; k <= sides; k++) {
        const i = vertices.length / 3,
          a = (tau * k) / sides
        const r =
          radii[j] *
          (1 + 0.07 * Math.cos(3 * a + j * 0.25) + 0.046 * Math.sin(5 * a))
        const pos = p
          .clone()
          .addScaledVector(seam, r * Math.cos(a))
          .addScaledVector(tangent, r * Math.sin(a))
        vertices.push(...pos)
        uv.push((k / sides) * Math.min(1, radii[0] * 3.5), v)
        const c = T.MathUtils.lerp(
          0.45,
          0.95,
          T.MathUtils.smoothstep(p.y, -0.05, 1.05),
        )
        colors.push(c, c * 0.95, c * 0.92)
        if (j && k < sides)
          index.push(i - sides - 1, i - sides, i, i, i - sides, i + 1)
      }
    })
  }
  return {
    stem,
    finish() {
      const geo = new T.BufferGeometry()
      for (const [name, array, count] of [
        ['position', vertices, 3],
        ['uv', uv, 2],
        ['color', colors, 3],
      ])
        geo.setAttribute(name, new T.Float32BufferAttribute(array, count))
      geo.setIndex(index)
      geo.computeVertexNormals()
      return geo
    },
  }
}

// One prototype contains a curved woody skeleton and a set of non-coplanar
// leafy shoots. Store a lighter version for distant parkland.
function specimen(seed, detail, flower) {
  const rand = rng(seed)
  const { stem, finish } = branchBuilder()
  const base = new V(0, -0.18, 0),
    lean = direction(rand() * tau).multiplyScalar(rand() * 0.78 + 0.1)
  const fork = lean.clone()
  fork.y = 1.45 + rand() * 1.08
  const trunk = []
  for (let i = 0; i <= 7; i++) {
    const t = i / 7
    trunk.push(
      base
        .clone()
        .lerp(fork, t)
        .addScaledVector(direction(seed), Math.sin(t * 4) * 0.14),
    )
  }
  stem(
    trunk,
    [0.45, 0.327, 0.277, 0.25, 0.239, 0.234, 0.221, 0.182],
    detail ? 13 : 6,
  )
  if (detail)
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4 + seed
      stem(
        [
          trunk[2],
          direction(a, 0.19).multiplyScalar(0.33),
          direction(a + 0.28, -0.07).multiplyScalar(0.82 + rand() * 0.5),
        ],
        [0.15, 0.151, 0.024],
        6,
      )
    }
  const shots = []
  const n = detail ? 8 : 6
  for (let i = 0; i < n; i++) {
    const a = seed + i * 2.4 + rand() * 0.57,
      spread = i === 0 ? 0.45 : 1.57 + rand() * 1.51
    const src = trunk[4 + Math.floor(rand() * 4)]
    const end = direction(a).multiplyScalar(spread).add(fork)
    end.y = i === 0 ? 6.72 : 3.26 + rand() * 2.55
    const bow = direction(a + Math.PI * 0.5, -0.62).multiplyScalar(
      (rand() - 0.5) * 1.15,
    )
    const b = src.clone().lerp(end, 0.36).add(bow)
    b.y = Math.max(src.y + 0.29, b.y)
    const c = src.clone().lerp(end, 0.68).addScaledVector(bow, 0.66)
    c.y -= 0.22
    stem([src, b, c, end], [0.117, 0.09, 0.064, 0.02], detail ? 8 : 5)
    const children = detail ? 6 : 4
    for (let k = 0; k < children; k++) {
      const start = k === 0 ? b : k <= 3 ? c : end
      const phi = a + 2.4 * k + rand() * 0.45
      const tip = start
        .clone()
        .addScaledVector(
          direction(phi, 0.18 + rand() * 0.96),
          0.59 + rand() * 0.9,
        )
      const mid = start
        .clone()
        .lerp(tip, 0.6)
        .addScaledVector(direction(phi + 1.45, -0.5), 0.19)
      if (detail) stem([start, mid, tip], [0.056, 0.034, 0.011], 5)
      for (let j = 0; j < (detail ? 3 : 2); j++) {
        const t = phi + j * 1.78
        const at = detail ? (j === 0 ? mid : tip) : start
        const length =
          (detail ? (flower ? 1.16 : 1.94) : 2.75) * (0.77 + rand() * 0.5)
        const tilt = (j === 0 ? 1.02 : 0.31) + rand() * 0.97
        const q = new T.Quaternion().setFromEuler(
          new T.Euler(tilt, t, (rand() - 0.5) * 1.6, 'YXZ'),
        )
        const shade =
          (0.54 + 0.55 * rand()) *
          (0.82 + 0.25 * T.MathUtils.smoothstep(at.y, 2, 6))
        shots.push({ at, q, length, shade })
      }
    }
  }
  return { bark: finish(), sprays: shootGeometry(shots) }
}

function shootGeometry(shots) {
  const positions = [],
    uv = [],
    colors = [],
    idx = []
  for (const { at, q, length, shade } of shots) {
    const i = positions.length / 3
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0.5, 0.48],
    ]) {
      const p = new V((u - 0.5) * 1.09, v, u === 0.5 ? 0.11 : 0)
        .multiplyScalar(length)
        .applyQuaternion(q)
        .add(at)
      positions.push(...p)
      uv.push(u, v)
      const l = shade * (0.46 + 0.76 * v)
      colors.push(l * (0.96 + 0.09 * v), l, l * (0.89 + 0.13 * u))
    }
    idx.push(
      i,
      i + 1,
      i + 4,
      i + 1,
      i + 2,
      i + 4,
      i + 2,
      i + 3,
      i + 4,
      i + 3,
      i,
      i + 4,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  // Smooth the normals around each shoot so the canopy reflects skylight as
  // foliage rather than a set of differently oriented flat cutouts.
  const normals = []
  for (let i = 0; i < positions.length; i += 3) {
    const p = new V().fromArray(positions, i)
    p.sub(shots[Math.floor(i / 15)].at)
    p.y += 0.95
    normals.push(...p.normalize())
  }
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  return geo
}
export function foliageMaterial(map, color, clock, light = 0.1) {
  const mat = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.36,
    side: T.DoubleSide,
    color,
    vertexColors: true,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = clock
    shader.vertexShader =
      'uniform float uWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
  #include <begin_vertex>
  vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
  float sway=sin(wp.x*1.4+wp.z*.46+uWind*1.4)+.35*sin(wp.z*2.+uWind*2.9);
  transformed.xz+=vec2(.021,.012)*sway*uv.y*uv.y;
  `,
      )
    // The normal points out of the crown on both sides of a thin leaf.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
    #include <normal_fragment_begin>
    normal *= faceDirection;
  `,
    )
    // Broad back-light transmission through the thin petals, tinted by the albedo.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
   outgoingLight += diffuseColor.rgb * ${light.toFixed(3)};
   #include <opaque_fragment>
  `,
    )
  }
  mat.customProgramCacheKey = () => 'shoot' + light
  return mat
}

export function forest(scene, clock) {
  const random = rng(957)
  const bark = new T.MeshStandardMaterial({
    map: texture('oak_color_1k.jpg'),
    normalMap: texture('oak_normal_1k.jpg', true),
    vertexColors: true,
    roughness: 0.94,
    color: 0xd2c2bc,
  })
  const blossom = texture('blossom.png'),
    oak = texture('oak_color.png'),
    ash = texture('ash_color.png')
  const leaves = [
    foliageMaterial(blossom, 0xfff7fd, clock, 0.49),
    foliageMaterial(blossom, 0xffa5b9, clock, 0.395),
    foliageMaterial(oak, 0xb2bb96, clock, 0.18),
  ]
  const variants = [[], [], []]
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 4; i++) {
      const seed = 2371 + k * 757 + i * 1579
      variants[k].push({
        near: specimen(seed, true, k !== 2),
        far: specimen(seed, false, k !== 2),
        trees: [],
        foliage: leaves[k],
      })
    }
  function plant(x, z, kind, size, near = false) {
    const pick = variants[kind][Math.floor(random() * 4)]
    const y = height(x, z),
      matrix = new T.Matrix4()
        .makeRotationY(random() * tau)
        .scale(new V(size, size * (0.94 + random() * 0.19), size))
    matrix.setPosition(x, y, z)
    pick.trees.push({
      matrix,
      near,
      centre: new V(x, y + size * 3.8, z),
      radius: size * 6,
    })
  }
  // Upload only visible instances. Margin also includes off-camera shadow casters.
  function finish(ground) {
    const batches = variants.flat().filter((v) => v.trees.length)
    // A single, linear, world-space ambient visibility map for the turf.
    // Direct shadows still move with the sun. Avoid multiplying the whole
    // scene with screen-space decals, especially over buildings and animals.
    const mask = document.createElement('canvas')
    mask.width = 1450
    mask.height = 1000
    const ctx = mask.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, mask.width, mask.height)
    ctx.setTransform(1.25, 0, 0, 1.25, 725, 500)
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    shade.addColorStop(0, '#000d')
    shade.addColorStop(0.3, '#0008')
    shade.addColorStop(1, '#0000')
    ctx.fillStyle = shade
    for (const batch of batches)
      for (const { centre, radius } of batch.trees) {
        ctx.save()
        ctx.translate(centre.x, centre.z)
        ctx.scale(radius * 0.94, radius * 0.85)
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
      }
    ground.aoMap = new T.CanvasTexture(mask)
    ground.aoMapIntensity = 0.85
    for (const v of batches) {
      for (const level of [v.near, v.far]) {
        level.meshes = [
          [level.bark, bark],
          [level.sprays, v.foliage],
        ].map(([geo, mat]) => {
          const mesh = new T.InstancedMesh(geo, mat, v.trees.length)
          mesh.frustumCulled = false
          mesh.castShadow = level === v.near
          mesh.receiveShadow = true
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
          scene.add(mesh)
          return mesh
        })
      }
    }
    const frustum = new T.Frustum(),
      proj = new T.Matrix4(),
      sphere = new T.Sphere()
    return (camera) => {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(
        proj.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      )
      for (const v of batches) {
        v.near.count = v.far.count = 0
        for (const tree of v.trees) {
          const d = tree.centre.distanceTo(camera.position)
          if (d > camera.far + tree.radius) continue
          if (d > 31) {
            sphere.center.copy(tree.centre)
            sphere.radius = tree.radius
            if (!frustum.intersectsSphere(sphere)) continue
          }
          const level = d < (tree.near ? 42 : 26) ? v.near : v.far
          for (const mesh of level.meshes)
            mesh.setMatrixAt(level.count, tree.matrix)
          level.count++
        }
        for (const level of [v.near, v.far])
          for (const m of level.meshes) {
            m.count = level.count
            m.visible = !!level.count
            if (!m.visible) continue
            m.instanceMatrix.clearUpdateRanges()
            m.instanceMatrix.addUpdateRange(0, m.count * 16)
            m.instanceMatrix.needsUpdate = true
          }
      }
    }
  }
  return { plant, finish, hedge: foliageMaterial(ash, 0xfff5c1, clock, 0.18) }
}
