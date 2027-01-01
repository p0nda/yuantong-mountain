import * as T from 'three'

function texture(name, color = false) {
  const map = new T.TextureLoader().load(
    import.meta.env.BASE_URL + 'karst/' + name + '_1k.jpg',
  )
  map.wrapS = map.wrapT = T.RepeatWrapping
  if (color) map.colorSpace = T.SRGBColorSpace
  return map
}

// Three projections of the same 1.39 m rock scan. Use world coordinates so
// loose blocks, the taller fins and the excavated cliff share texel density.
// The shader only runs on visible rock fragments, with no extra geometry pass.
export function rockSurface() {
  const albedo = texture('rock_boulder_cracked_diff', true)
  const relief = texture('rock_boulder_cracked_nor_gl')
  const arm = texture('rock_boulder_cracked_arm')
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
  })
  material.customProgramCacheKey = () => 'monkey-hill-rock-v1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cliffColor = { value: albedo }
    shader.uniforms.cliffNormal = { value: relief }
    shader.uniforms.cliffArm = { value: arm }
    shader.vertexShader =
      'varying vec3 vStone;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec4 stonePosition=vec4(position,1.0);
      #ifdef USE_INSTANCING
        stonePosition=instanceMatrix*stonePosition;
      #endif
      vStone=(modelMatrix*stonePosition).xyz/1.39;
    `,
      )
    shader.fragmentShader =
      `
      varying vec3 vStone;
      uniform sampler2D cliffColor;
      uniform sampler2D cliffNormal;
      uniform sampler2D cliffArm;
      vec3 projectScan(sampler2D tex,vec3 w) {
        return texture2D(tex,vStone.zy).rgb*w.x
             + texture2D(tex,vStone.xz).rgb*w.y
             + texture2D(tex,vStone.xy).rgb*w.z;
      }
    ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec3 stoneN = inverseTransformDirection(normal,viewMatrix);
      vec3 weight=stoneN*stoneN;
      weight*=weight;
      weight/=max(dot(weight,vec3(1.0)),0.00001);
      vec3 stoneArm=projectScan(cliffArm,weight);
      diffuseColor.rgb*=projectScan(cliffColor,weight)*mix(.25,1.,stoneArm.r);
      roughnessFactor=clamp(stoneArm.g,.48,.98);
      // Perturb in world space with the two tangent derivatives from each
      // projection. Removing the normal component maintains the macro slope.
      vec2 nx=texture2D(cliffNormal,vStone.zy).rg*2.-1.;
      vec2 ny=texture2D(cliffNormal,vStone.xz).rg*2.-1.;
      vec2 nz=texture2D(cliffNormal,vStone.xy).rg*2.-1.;
      vec3 delta=weight.x*vec3(0.,nx.y,nx.x)
                +weight.y*vec3(ny.x,0.,ny.y)
                +weight.z*vec3(nz,0.);
      delta-=stoneN*dot(stoneN,delta);
      normal=normalize(normal+mat3(viewMatrix)*delta*.75);
    `,
      )
  }
  return material
}

export function concreteSurface(weathering) {
  const cracks = texture('cracked_concrete_wall_diff', true)
  cracks.repeat.set(3.85, 1.9)
  const wall = new T.MeshStandardMaterial({
    map: weathering,
    roughness: 0.94,
    bumpMap: cracks,
    bumpScale: 0.012,
    side: T.DoubleSide,
  })
  wall.customProgramCacheKey = () => 'monkey-hill-wall-v1'
  wall.onBeforeCompile = (shader) => {
    shader.uniforms.weatheredStone = { value: cracks }
    shader.fragmentShader =
      'uniform sampler2D weatheredStone;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 coat=texture2D(weatheredStone,vBumpMapUv).rgb;
      diffuseColor.rgb*=vec3(.25)+1.53*coat;
    `,
      )
  }
  return wall
}
