import * as T from 'three'
const pi = Math.PI

function paint(size, draw, height = size) {
  let seed = 3912
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = height
  const c = canvas.getContext('2d')
  function oval(x, y, w, h, a, color) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, a, 0, 2 * pi)
    c.fill()
  }
  draw(c, random, oval, size, height)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

// Smooth procedural IBL environment map matching Kunming spring sky + warm hillside ground
export function parkEnvironment(renderer) {
  const w = 256,
    h = 128
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  const grad = c.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0.0, '#1f5b9e')
  grad.addColorStop(0.32, '#78aad6')
  grad.addColorStop(0.49, '#dfe9ee')
  grad.addColorStop(0.52, '#a8b594')
  grad.addColorStop(0.75, '#6b7752')
  grad.addColorStop(1.0, '#3e4730')
  c.fillStyle = grad
  c.fillRect(0, 0, w, h)
  // Soft sun lobe matching directional sun direction
  const sunG = c.createRadialGradient(w * 0.62, h * 0.24, 2, w * 0.62, h * 0.24, 38)
  sunG.addColorStop(0, 'rgba(255,244,218,0.95)')
  sunG.addColorStop(0.35, 'rgba(255,228,184,0.45)')
  sunG.addColorStop(1, 'rgba(255,228,184,0)')
  c.fillStyle = sunG
  c.fillRect(0, 0, w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.colorSpace = T.SRGBColorSpace
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(tex).texture
  tex.dispose()
  pmrem.dispose()
  return env
}

export function grain(kind) {
  const bark = kind === 'bark',
    sand = kind === 'sand'
  return paint(512, (c, r, oval) => {
    c.fillStyle = bark ? '#927d6b' : sand ? '#c4a281' : '#8c9557'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 37000; i++) {
      const x = r() * 512,
        y = r() * 512,
        l = 1 + r() ** 3 * (bark ? 42 : sand ? 3 : 9)
      const color = r() < 0.5 ? '#291b1390' : '#fff0cc70'
      oval(
        x,
        y,
        r() * 1.4,
        l,
        bark ? 0.09 * Math.sin(y * 0.02) : r() * 3,
        color,
      )
    }
    if (bark)
      for (let i = 0; i < 450; i++)
        oval(r() * 512, r() * 512, 1 + r() * 15, 0.3 + r() * 2, 0, '#e5d7c299')
  })
}

// Yunnan bluestone/granite ashlar masonry with mortar seams and subtle weathering
export function ashlarStone(baseHex = '#9b9a92') {
  return paint(512, (c, r, oval) => {
    c.fillStyle = baseHex
    c.fillRect(0, 0, 512, 512)
    const rows = 8,
      cols = 4
    const rh = 512 / rows,
      cw = 512 / cols
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * (cw * 0.5)
      for (let i = -1; i <= cols; i++) {
        const x = i * cw + off
        const y = j * rh
        const shade = Math.round(128 + (r() - 0.5) * 44)
        const tint = Math.round((r() - 0.5) * 10)
        c.fillStyle = `rgb(${shade + tint},${shade + tint - 1},${shade - 4})`
        c.fillRect(x + 2, y + 2, cw - 4, rh - 4)
        // subtle moss/damp edge near bottom of course
        if (r() < 0.35) {
          c.fillStyle = 'rgba(72,82,58,0.14)'
          c.fillRect(x + 2, y + rh - 10, cw - 4, 8)
        }
        // chiselled speckles
        for (let k = 0; k < 28; k++) {
          oval(
            x + 4 + r() * (cw - 8),
            y + 4 + r() * (rh - 8),
            1 + r() * 2.5,
            0.8 + r() * 1.6,
            r() * 3,
            r() < 0.5 ? 'rgba(35,34,30,0.16)' : 'rgba(245,242,232,0.16)',
          )
        }
      }
    }
    // mortar seams
    c.strokeStyle = 'rgba(54,54,49,0.58)'
    c.lineWidth = 3.5
    for (let j = 0; j <= rows; j++) {
      c.beginPath()
      c.moveTo(0, j * rh)
      c.lineTo(512, j * rh)
      c.stroke()
    }
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * (cw * 0.5)
      for (let i = 0; i <= cols; i++) {
        const x = (i * cw + off) % 512
        c.beginPath()
        c.moveTo(x, j * rh)
        c.lineTo(x, (j + 1) * rh)
        c.stroke()
      }
    }
  })
}

// Warm sandstone flagstone paving for secondary footways
export function flagstoneTex() {
  return paint(512, (c, r, oval) => {
    c.fillStyle = '#9b9180'
    c.fillRect(0, 0, 512, 512)
    const rows = 6,
      cols = 4
    const rh = 512 / rows,
      cw = 512 / cols
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * (cw * 0.42)
      for (let i = -1; i <= cols; i++) {
        const x = i * cw + off
        const y = j * rh
        const rv = Math.round(182 + (r() - 0.5) * 28)
        const gv = Math.round(173 + (r() - 0.5) * 24)
        const bv = Math.round(154 + (r() - 0.5) * 22)
        c.fillStyle = `rgb(${rv},${gv},${bv})`
        c.fillRect(x + 3, y + 3, cw - 6, rh - 6)
        for (let k = 0; k < 42; k++) {
          oval(
            x + 5 + r() * (cw - 10),
            y + 5 + r() * (rh - 10),
            1 + r() * 3,
            1 + r() * 2,
            r() * 3,
            r() < 0.5 ? 'rgba(65,56,42,0.12)' : 'rgba(255,248,232,0.18)',
          )
        }
      }
    }
  })
}

// Yunnan clay-tile pitched roof texture
export function tileRoofTex() {
  return paint(512, (c, r) => {
    c.fillStyle = '#3d4f52'
    c.fillRect(0, 0, 512, 512)
    const ribs = 16,
      courses = 12
    const rw = 512 / ribs,
      ch = 512 / courses
    for (let i = 0; i < ribs; i++) {
      const x = i * rw
      const g = c.createLinearGradient(x, 0, x + rw, 0)
      g.addColorStop(0, '#2a3739')
      g.addColorStop(0.45, '#52676b')
      g.addColorStop(0.75, '#46595c')
      g.addColorStop(1, '#253133')
      c.fillStyle = g
      c.fillRect(x, 0, rw, 512)
    }
    for (let j = 0; j < courses; j++) {
      const y = j * ch
      c.fillStyle = 'rgba(18,24,25,0.42)'
      c.fillRect(0, y, 512, 4)
      c.fillStyle = 'rgba(180,194,186,0.08)'
      c.fillRect(0, y + 4, 512, 3)
      // slight lichen patches
      for (let i = 0; i < 4; i++) {
        if (r() < 0.35) {
          c.fillStyle = 'rgba(110,122,94,0.16)'
          c.fillRect(r() * 480, y + 6, 12 + r() * 24, ch - 8)
        }
      }
    }
  })
}

// Authentic Yunnan park/zoo building wall facade with dado plinth, plaster & windows
export function parkFacade(style = 'park') {
  const palettes = {
    house: { wall: '#d5cbb8', dado: '#8b8378', trim: '#5f4738', win: '#2a3b42' },
    theatre: { wall: '#c9c2b4', dado: '#716e66', trim: '#3f5355', win: '#23333a' },
    retail: { wall: '#dfd1ba', dado: '#927864', trim: '#7a4636', win: '#2d3f44' },
    stone: { wall: '#b8b2a6', dado: '#7c786e', trim: '#4f4e48', win: '#273438' },
    park: { wall: '#d8d2c6', dado: '#858075', trim: '#4e5d56', win: '#26393d' },
  }
  const p = palettes[style] || palettes.park
  return paint(512, (c, r) => {
    // upper stucco wall
    c.fillStyle = p.wall
    c.fillRect(0, 0, 512, 512)
    // subtle plaster mottling & vertical rain weathering
    for (let i = 0; i < 260; i++) {
      const x = r() * 512,
        y = r() * 512
      c.fillStyle = r() < 0.5 ? 'rgba(65,58,48,0.045)' : 'rgba(255,250,238,0.07)'
      c.fillRect(x, y, 8 + r() * 40, 20 + r() * 80)
    }
    // cornice frieze band at top
    c.fillStyle = p.trim
    c.fillRect(0, 0, 512, 34)
    c.fillStyle = 'rgba(0,0,0,0.22)'
    c.fillRect(0, 34, 512, 10)
    // stone dado base plinth at bottom
    c.fillStyle = p.dado
    c.fillRect(0, 392, 512, 120)
    c.strokeStyle = 'rgba(42,40,36,0.35)'
    c.lineWidth = 2.5
    for (let y = 392; y < 512; y += 30) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(512, y)
      c.stroke()
    }
    for (let i = 0; i < 4; i++) {
      const x = i * 128 + 32
      // stone window frame + mullioned glass panes
      c.fillStyle = p.trim
      c.fillRect(x - 6, 130, 76, 146)
      c.fillStyle = p.win
      c.fillRect(x, 136, 64, 134)
      // subtle sky reflection gradient inside glass
      const wg = c.createLinearGradient(x, 136, x + 64, 270)
      wg.addColorStop(0, 'rgba(155,190,210,0.3)')
      wg.addColorStop(0.5, 'rgba(85,120,136,0.1)')
      wg.addColorStop(1, 'rgba(25,38,44,0.25)')
      c.fillStyle = wg
      c.fillRect(x, 136, 64, 134)
      // mullions
      c.fillStyle = p.trim
      c.fillRect(x + 30, 136, 4, 134)
      c.fillRect(x, 198, 64, 4)
      // sill
      c.fillStyle = '#e5ded2'
      c.fillRect(x - 9, 276, 82, 9)
    }
  })
}

// Upgraded sky dome with Kunming spring / golden-sunset mood AND distant Western Hills (西山) silhouette
export function sky(scene) {
  const bytes = new Uint8Array(256 * 256)
  let seed = 173
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = (seed = (seed * 16807) % 2147483647) % 256
  const noise = new T.DataTexture(bytes, 256, 256, T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = noise.minFilter = T.LinearFilter
  noise.needsUpdate = true

  const uniforms = {
    noiseMap: { value: noise },
    uSunDir: { value: new T.Vector3(42, 62, -26).normalize() },
    uSunset: { value: 0.0 },
  }

  const dome = new T.Mesh(
    new T.SphereGeometry(1, 36, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      uniform sampler2D noiseMap;
      uniform vec3 uSunDir;
      uniform float uSunset;
      varying vec3 direction;
      float clouds(vec2 p) {
        float value=0., weight=.54;
        for(int i=0;i<6;i++){
          value+=weight*texture2D(noiseMap,p).r;
          p=mat2(1.7,-1.19,1.19,1.7)*p+.145;
          weight*=.49;
        }
        return smoothstep(.53,.77,value);
      }
      void main(){
        vec3 d=normalize(direction);
        float h=max(d.y,0.);
        vec3 sd=normalize(uSunDir);
        float sun=max(0.,dot(d,sd));
        // Spring sky vs Golden sunset gradient
        vec3 dayHorizon=vec3(.86,.90,.92);
        vec3 dayZenith=vec3(.075,.285,.621);
        vec3 duskHorizon=vec3(.99,.60,.36);
        vec3 duskZenith=vec3(.13,.22,.46);
        vec3 horizon=mix(dayHorizon,duskHorizon,uSunset);
        vec3 zenith=mix(dayZenith,duskZenith,uSunset);
        vec3 col=mix(horizon,zenith,pow(h,.47));
        // Soft sunlit clouds
        float density=clouds(.014*d.xz/(h+.055)+.241)*smoothstep(.015,.38,h);
        vec3 cloudCol=mix(vec3(1.,.98,.95),vec3(1.,.74,.56),uSunset*(.45+.55*pow(sun,2.)));
        col=mix(col,cloudCol,density*.90);
        // Solar disc & warm aureole
        vec3 sunTint=mix(vec3(1.,.86,.62),vec3(1.,.55,.28),uSunset);
        col+=sunTint*(.28*pow(sun,8.)+2.0*pow(sun,280.)+16.*pow(sun,4200.));
        // Distant Kunming Western Hills (西山) layered ridge silhouettes along the horizon
        float az=atan(d.x,d.z);
        float ridgeFar=.032+.024*sin(az*3.0+.8)+.014*sin(az*7.0+2.1)+.007*cos(az*15.0-.4);
        float ridgeNear=.015+.016*sin(az*4.0+1.9)+.009*cos(az*9.0+.5)+.004*sin(az*19.0);
        // Slightly taller Sleeping Beauty (睡美人) hills to the west-southwest
        ridgeFar+=.026*exp(-pow(az+1.85,2.)/0.45);
        float farMask=smoothstep(ridgeFar+.004,ridgeFar-.004,d.y);
        float nearMask=smoothstep(ridgeNear+.003,ridgeNear-.003,d.y);
        vec3 farCol=mix(vec3(.56,.66,.72),vec3(.56,.41,.42),uSunset);
        vec3 nearCol=mix(vec3(.42,.52,.50),vec3(.36,.28,.30),uSunset);
        col=mix(col,farCol,farMask*.62);
        col=mix(col,nearCol,nearMask*.75);
        float groundMask=smoothstep(0.006,-0.045,d.y);
        vec3 valleyCol=mix(vec3(.37,.48,.41),vec3(.31,.24,.25),uSunset);
        col=mix(col,valleyCol,groundMask*0.92);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  dome.renderOrder = -10
  scene.add(dome)
  const api = (camera) => {
    dome.position.copy(camera.position)
    dome.scale.setScalar(camera.far * 0.97)
  }
  api.setMood = (sunsetFactor, sunDir) => {
    uniforms.uSunset.value = sunsetFactor
    if (sunDir) uniforms.uSunDir.value.copy(sunDir).normalize()
  }
  return api
}

// Animated GLSL pond water with ripples, Fresnel sky reflection, depth tint & scene fog
export function waterMaterial(clock, center, fogColor, fogDensity) {
  const uniforms = {
    uTime: clock,
    uSunDir: { value: new T.Vector3(42, 62, -26).normalize() },
    uSunset: { value: 0.0 },
    uCenter: { value: new T.Vector2(center[0], center[1]) },
    uFogColor: { value: new T.Color(fogColor) },
    uFogDensity: { value: fogDensity },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uSunset;
      uniform vec2 uCenter;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vec2 p = vWorld.xz * 0.55;
        float t = uTime * 0.85;
        float dx = cos(p.x * 2.1 + t) * 0.045 + cos(p.x * 4.3 - p.y * 2.7 + t * 1.4) * 0.025 + sin(p.y * 6.5 + t * 1.9) * 0.015;
        float dz = sin(p.y * 2.3 - t * 0.9) * 0.045 + sin(p.y * 4.1 + p.x * 3.1 + t * 1.3) * 0.025 + cos(p.x * 5.8 - t * 1.6) * 0.015;
        vec3 N = normalize(vec3(dx, 1.0, dz));
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 L = normalize(uSunDir);
        float fresnel = 0.14 + 0.86 * pow(1.0 - max(0.0, dot(N, V)), 3.2);
        float dCenter = length(vWorld.xz - uCenter);
        float shallow = 1.0 - smoothstep(10.0, 27.0, dCenter);
        vec3 deepCol = mix(vec3(0.08, 0.25, 0.26), vec3(0.10, 0.20, 0.24), uSunset);
        vec3 edgeCol = mix(vec3(0.22, 0.40, 0.37), vec3(0.24, 0.32, 0.30), uSunset);
        vec3 waterCol = mix(edgeCol, deepCol, shallow);
        vec3 skyRef = mix(vec3(0.62, 0.78, 0.88), vec3(0.95, 0.62, 0.42), uSunset);
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 96.0);
        vec3 sunCol = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.68, 0.38), uSunset);
        vec3 col = mix(waterCol, skyRef, fresnel * 0.72) + sunCol * spec * 1.35;
        // Distance exponential fog matching scene.fog
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.92);
        #include <colorspace_fragment>
      }`,
  })
  mat.setMood = (sunsetFactor, sunDir, fCol, fDens) => {
    uniforms.uSunset.value = sunsetFactor
    if (sunDir) uniforms.uSunDir.value.copy(sunDir).normalize()
    if (fCol) uniforms.uFogColor.value.copy(fCol)
    if (fDens !== undefined) uniforms.uFogDensity.value = fDens
  }
  return mat
}

// Fine wrinkles cross broader creases. Use the same field for colour and relief.
export function hide(fur) {
  return paint(512, (ctx, r, oval) => {
    ctx.fillStyle = '#ede4dc'
    ctx.fillRect(0, 0, 512, 512)
    for (let k = 0; k < 82000; k++) {
      const x = r() * 512,
        y = r() * 512
      oval(
        x,
        y,
        0.33 + r(),
        fur ? 2 + r() * 9 : 0.7 + r() * 1.6,
        fur ? Math.sin(y * 0.02) * 0.24 : r() * Math.PI,
        r() > 0.46 ? '#4231264a' : '#fffef9a6',
      )
    }
    if (fur) return
    for (let j = 0; j < 190; j++) {
      const x = r() * 512,
        y = r() * 512
      ctx.lineWidth = r() * 2 + 0.45
      ctx.strokeStyle = '#503e3442'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + 10, y + 18, x - 21, y + 32, x - 15, y + 67 * r())
      ctx.stroke()
    }
  })
}
