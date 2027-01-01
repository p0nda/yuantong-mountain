import * as T from 'three'

// Single scene pass. Reconstruct positions from the same depth buffer that
// resolved the alpha-tested leaves, rather than rendering a second scene.
export function createFilmPass(renderer) {
  const size = new T.Vector2()
  const hdr =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  // Small devices without HDR color attachments retain direct WebGL output.
  if (!hdr) return (scene, camera) => renderer.render(scene, camera)
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    generateMipmaps: false,
  })
  const uniforms = {
    radiance: { value: target.texture },
    depthBuffer: { value: target.depthTexture },
    pixel: { value: new T.Vector2() },
    frustum: { value: new T.Vector4() },
    detail: { value: 0 },
    evening: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      uniform sampler2D radiance;
      uniform sampler2D depthBuffer;
      uniform vec2 pixel;
      uniform vec4 frustum;
      uniform float detail;
      uniform float evening;
      varying vec2 vUv;
      vec3 eyePoint(vec2 at){
        float z=texture2D(depthBuffer,at).r;
        float dist=frustum.z/(1.-z*frustum.w);
        return vec3((2.*at-1.)*frustum.xy,-1.)*dist;
      }
      // Normal from the shallower depth change on each axis. This prevents
      // an animal silhouette from also darkening the landscape behind it.
      vec3 slope(vec3 p,vec2 axis){
        vec3 a=eyePoint(vUv+axis)-p,b=p-eyePoint(vUv-axis);
        return abs(a.z)<abs(b.z)?a:b;
      }
      float occlusion(){
        vec3 p=eyePoint(vUv);
        if(-p.z>68.)return 1.;
        vec3 normal=cross(slope(p,vec2(pixel.x,0.)),slope(p,vec2(0.,pixel.y)));
        normal*=inversesqrt(max(dot(normal,normal),1.e-24));
        float radius=clamp(-p.z*.062,.15,1.15);
        float projected=clamp(radius/(-2.*p.z*frustum.y*pixel.y),5.,56.);
        float amount=0.;
        // Fixed spiral in pixel coordinates avoids temporal noise in pans.
        vec2 dir=vec2(.8,.6);
        for(int i=0;i<16;i++){
          if(i==10 && detail<.5)break;
          float f=(float(i)+.5)/(10.+6.*detail);
          vec2 offset=dir*(1.6+f*f*projected);
          vec3 d=eyePoint(vUv+floor(offset+.5)*pixel)-p;
          float d2=max(dot(d,d),.0000001);
          float c=max(0.,dot(d,normal)*inversesqrt(d2)-.105);
          amount+=c*max(0.,1.-d2/(radius*radius));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        float weight=(1.-smoothstep(32.,68.,-p.z))*2.6/(10.+6.*detail);
        return max(.43,1.-amount*weight);
      }
      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      vec3 filterEdge(){
        vec3 m=texture2D(radiance,vUv).rgb;
        vec3 n=texture2D(radiance,vUv+vec2(0.,pixel.y)).rgb;
        vec3 s=texture2D(radiance,vUv-vec2(0.,pixel.y)).rgb;
        vec3 w=texture2D(radiance,vUv-vec2(pixel.x,0.)).rgb;
        vec3 e=texture2D(radiance,vUv+vec2(pixel.x,0.)).rgb;
        vec2 axis=vec2(luma(n-s),luma(w-e));
        float intensity=length(axis);
        float edge=smoothstep(.17,.85,intensity/(.06+luma(m)));
        vec2 stepUv=axis/max(.001,intensity)*pixel*.67;
        vec3 along=.5*(texture2D(radiance,vUv+stepUv).rgb+texture2D(radiance,vUv-stepUv).rgb);
        return mix(m,along,.59*edge);
      }
      void main(){
        vec3 c=max(filterEdge(),vec3(0.));
        float ao=occlusion();
        c*=mix(vec3(.99,1.,1.016),vec3(1.,.982,.96),evening)*ao;
        // Small lens falloff and a controlled highlight shoulder. Apply the
        // renderer's display transform once, after the linear-light operations.
        vec2 r=vUv*2.-1.;
        c*=1.035-.069*dot(r,r);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        gl_FragColor.rgb=mix(vec3(luma(gl_FragColor.rgb)),gl_FragColor.rgb,.92);
        #include <colorspace_fragment>
      }
    `,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  plane.frustumCulled = false
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return (scene, camera, high, sunset) => {
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x, size.y)
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    const m = camera.projectionMatrix.elements
    uniforms.frustum.value.set(
      1 / m[0],
      1 / m[5],
      camera.near,
      1 - camera.near / camera.far,
    )
    uniforms.detail.value = Number(high)
    uniforms.evening.value = Number(sunset)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(plane, ortho)
  }
}
