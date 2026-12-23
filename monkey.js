import * as T from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { grain, hide } from './materials.js'

// Unlocated model, metre units. The zoo's Jan 2024 notice describes complex
// terrain with multiple cavities. An older search snippet mentions "飞跃4米隔离沟".
// Interpreting 4 m as horizontal clearance is a hypothesis. Neither the moat
// depth, plan, cave geometry/count, island scale nor population is surveyed.
// Sources: https://github.com/nuz007/qqnews/blob/4299fdae51a7486005f046e03b6cb9cfe2c8f82f/2024-01-27/昆明动物园：决定立即采用诱捕方式将猫移出猴山.md#L11
// https://github.com/frankyZhang/User_Preference_Prediction/blob/faf7f4fd788cbde71eff7b61adc6f0bc60990ca4/SERP_sogou/美猴王_sogou.html#L1197-L1200
export const MONKEY_STUDY=Object.freeze({
 islandRadius:18,ditchWidth:4,ditchDepth:3.4,outerRadius:34,
 summit:6.8,deckLevel:.05,islandLevel:-.24,railHeight:.94,
})
const V=T.Vector3
const TAU=Math.PI*2
function mesh(root,geo,mat,x=0,y=0,z=0){
 const m=new T.Mesh(geo,mat)
 m.castShadow=m.receiveShadow=true
 root.add(m);m.position.set(x,y,z)
 return m
}

// Subtract three long arched tunnels from the positive rock volume. Two open
// to daylight on opposite sides, and one is a recessed chamber. Undercuts
// cannot be represented by simple height-field terrain.
function grotto(root,sand){
 const {summit,islandLevel}=MONKEY_STUDY
 const material=new T.MeshStandardMaterial({map:sand,bumpMap:sand,bumpScale:.09,vertexColors:true,roughness:.95})
 const size=76
 const surface=new MarchingCubes(size,material,false,false,64000)
 const field=surface.field
 surface.isolation=0
 const sections=[
   // cx,cz, X and Z semi-axes, crown height
   [-1.9,-1.72,6.71,6.07,summit],
   [5.46,1.2,6.6,6.61,4.5],
   [-6.51,4.72,5.14,4.94,3.67],
   [1.05,5.36,4.67,4.85,4.04],
   [-8.32,-3.51,4.52,5.81,2.92],
   [7.8,-4.9,3.99,4.8,3.69]
 ]
 const maxX=14.8,maxZ=13,y0=-1.57,span=summit-y0+.78
 for(let k=0;k<size;k++){
  const z=(2*k/size-1)*maxZ
  for(let i=0;i<size;i++){
    const x=(2*i/size-1)*maxX
    let crown=-4
    for(const [cx,cz,w,d,h] of sections){
      const a=Math.abs(x-cx)/w,b=Math.abs(z-cz)/d
      crown=Math.max(crown,h*(1-a**4-b**4))
    }
    // Broken terraces cut across the buttresses.
    const seam=.084*Math.sin(x*1.74+z)+.195*Math.cos(x-.92*z)
    const arch1=((x+6.16+.29*Math.sin(z*.67))/1.87)**2
    const arch2=((x-2.82+.38*Math.cos(z*.55))/1.99)**2
    const arch3=((z-2.18)/1.61)**2
    for(let j=0;j<size;j++){
      const y=y0+j*span/size
      const fracture=.173*Math.sin(4.34*y+seam*6)+.149*Math.cos(z*3.5+x*y)+.12*Math.sin(x*3.9-z*.57+y)
      const base=Math.min(crown+seam+.32*fracture-y,y-islandLevel+.46)
      const ceiling= Math.min(arch1+((y-.56)/1.81)**2+Math.max(0,1.2-z)**2/3,
       arch2+((y-.79)/1.87)**2,
       arch3+((y-.42)/1.44)**2+Math.max(0,-x)**2/6)
      const level= Math.min(base,ceiling-1+fracture*.38)
      field[i+size*(j+size*k)]=Math.min(level,summit-y)
    }
  }
 }
 surface.update()
 const geo=new T.BufferGeometry()
 const p=surface.geometry.attributes.position.array
 const verts=[],uv=[],colors=[]
 for(let i=0;i<surface.count*3;i+=3){
   const x=p[i]*maxX,y=y0+(p[i+1]+1)*span/2,z=p[i+2]*maxZ
   verts.push(x,y,z)
   uv.push(x*.071+z*.061,y*.125-z*.023)
   const ia=Math.floor((p[i]+1)*size*.5),ib=Math.floor((p[i+1]+1)*size*.5),ic=Math.floor((p[i+2]+1)*size*.5)
   let blocked=0
   for(let q=3;q<=18;q+=3)if(ib+q<size&&field[ia+size*(ib+q+size*ic)]>0)blocked++
   const vein=.08*Math.sin(z*2.8+1.64*x)+.112*Math.cos(x*4.2+y)+.062*Math.sin(y*18+x)
   const value=(.69+.16*y/summit+vein)*Math.max(.113,1-blocked*.185)
   colors.push(value*.875,value*.938,value*1.04)
 }
 for(const [k,a,n] of [['position',verts,3],['uv',uv,2],['color',colors,3]])geo.setAttribute(k,new T.Float32BufferAttribute(a,n))
 geo.computeVertexNormals()
 surface.geometry.dispose()
 return mesh(root,geo,material)
}
function ring(root,r1,r2,y,material,repeat){
 const geo=new T.RingGeometry(r1,r2,128,2).rotateX(-Math.PI/2)
 const p=geo.attributes.position
 for(let i=0;i<p.count;i++)geo.attributes.uv.setXY(i,p.getX(i)/repeat,p.getZ(i)/repeat)
 return mesh(root,geo,material,0,y)
}

export function monkeyStudy(scene,s,macaque){
 const {islandRadius:r,ditchWidth,ditchDepth,summit,outerRadius,islandLevel,deckLevel,railHeight}=MONKEY_STUDY
 const wall=r+ditchWidth
 const root=new T.Group()
 root.name='Monkey Hill • hypothetical scale study'
 root.position.set(s.look[0],0,s.look[1])
 scene.add(root)
 const sand=grain('sand')
 sand.repeat.set(2,2)
 const surface=color=>new T.MeshStandardMaterial({map:sand,bumpMap:sand,bumpScale:.025,color,side:T.DoubleSide})
 const rock=surface(0xb5b2a7),concrete=surface(0xd2ddf6),paving=surface(0xebeeef)
 const iron=new T.MeshStandardMaterial({color:0x35403d,metalness:.5,roughness:.61})
 ring(root,wall,outerRadius,deckLevel,paving,12)
 ring(root,r,wall,-ditchDepth,surface(0x716458),8)
 ring(root,.0001,r,islandLevel,surface(0xddd4b7),10)
 for(const [radius,top,mat] of [[r,islandLevel,rock],[wall,deckLevel,concrete]]){
  const geo=new T.CylinderGeometry(radius,radius,top+ditchDepth,128,4,true)
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*19)
  mesh(root,geo,mat,0,(top-ditchDepth)/2)
 }
 const curb=new T.CylinderGeometry(wall+.41,wall+.41,.21,128,1,true)
 mesh(root,curb,concrete,0,deckLevel+.105)
 mesh(root,new T.CylinderGeometry(wall,wall,.21,128,1,true),concrete,0,deckLevel+.105)
 ring(root,wall,wall+.41,deckLevel+.21,concrete,9)
 for(const h of [railHeight,.51]){
   const rail=mesh(root,new T.TorusGeometry(wall+.2,.039,8,160),iron,0,deckLevel+h)
   rail.rotation.x=Math.PI/2
 }
 const posts=new T.InstancedMesh(new T.CylinderGeometry(.047,.06,railHeight,10),iron,80)
 for(let j=0;j<posts.count;j++){
  const a=TAU*(j+.5)/posts.count
  posts.setMatrixAt(j,new T.Matrix4().makeTranslation((wall+.2)*Math.sin(a),deckLevel+railHeight*.5,(wall+.2)*Math.cos(a)))
 }
 posts.castShadow=true;root.add(posts)
 const hill=grotto(root,sand)
 root.updateMatrixWorld(true)
 const source=new V(),ray=new T.Raycaster()
 const skin=new T.MeshStandardMaterial({color:0xa78b61,roughness:.95,map:hide(true)})
 const updates=[]
 // Find actual ledges instead of hovering above an analytic height proxy.
 const poses=[[-2.18,-.84,.6],[-6,4.55,-.19],[1.32,5.92,.24],[6.6,1.95,-.79],
 [-3.45,12.5,.59],[-2.64,12.06,-.66],[4.3,13.32,-.24],[8.57,8.24,-1.2]]
 poses.forEach(([x,z,yaw],i)=>{
   source.set(root.position.x+x,summit+3,root.position.z+z)
   ray.set(source,new V(0,-1,0))
   const hit=ray.intersectObject(hill,false)[0]
   const y=hit?.point.y??islandLevel
   const g=new T.Group()
   g.position.set(x,y-.018,z)
   g.rotation.y=yaw
   g.scale.setScalar(i===5?.724:1)
   root.add(g)
   const animate=macaque(g,skin)
   updates.push(t=>animate(t+1.9*i))
   const shadow=mesh(root,new T.CircleGeometry(.305,18),new T.MeshBasicMaterial({color:0x1c1812,transparent:true,opacity:.38}),x,y+.009,z)
   shadow.quaternion.setFromUnitVectors(new V(0,0,1),hit?.face.normal??new V(0,1,0))
   shadow.castShadow=false
 })
 return t=>updates.forEach(fn=>fn(t))
}
