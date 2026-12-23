import * as T from 'three'
const pi = Math.PI
// Each texture has an independent seed so texture changes never move the trees.
function paint(size, draw) {
  let seed = 3912
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  function oval(x, y, w, h, a, color) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, a, 0, 2 * pi)
    c.fill()
  }
  draw(c, random, oval)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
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
// A small repeating noise tile gives the high clouds several scales of detail.
export function sky(scene){
 const bytes=new Uint8Array(256*256)
 let seed=173
 for(let i=0;i<bytes.length;i++)bytes[i]=(seed=seed*16807%2147483647)%256
 const noise=new T.DataTexture(bytes,256,256,T.RedFormat)
 noise.wrapS=noise.wrapT=T.RepeatWrapping
 noise.magFilter=noise.minFilter=T.LinearFilter
 noise.needsUpdate=true
 const dome=new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,
   uniforms:{noiseMap:{value:noise}},
   vertexShader:`varying vec3 direction;
   void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`
    uniform sampler2D noiseMap;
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
      float sun=max(0.,dot(d,normalize(vec3(34.,54.,-22.))));
      vec3 sky=mix(vec3(.85,.89,.9),vec3(.075,.285,.621),pow(h,.47));
      float density=clouds(.014*d.xz/(h+.055)+.241)*smoothstep(.015,.4,h);
      vec3 color=mix(sky,vec3(1.,.98,.95),density*.91);
      color+=vec3(1.,.84,.6)*(.28*pow(sun,9.)+2.*pow(sun,310.)+20.*pow(sun,5000.));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`
 }))
 dome.renderOrder=-10
 scene.add(dome)
 return camera=>{dome.position.copy(camera.position);dome.scale.setScalar(camera.far*.97)}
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
