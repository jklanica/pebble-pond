import { T, TAU, shoreline, geometry, vec } from "./scenery.js";
import { createWaveField } from "./pond-waves.js";
import { createBedTexture, createWaterDetail } from "./water-textures.js";

function surfaceGeometry(cfg) {
  const pos = [0, 0, 0],
    indices = [];
  for (let ring = 1; ring <= cfg.rings; ring++)
    for (let j = 0; j < cfg.segments; j++) {
      const a = (TAU * j) / cfg.segments,
        t = ring / cfg.rings,
        d = shoreline(a) * t * 1.038;
      pos.push(Math.cos(a) * cfg.rx * d, 0, Math.sin(a) * cfg.rz * d);
      const i = 1 + (ring - 1) * cfg.segments + j,
        next = 1 + (ring - 1) * cfg.segments + ((j + 1) % cfg.segments);
      if (ring === 1) indices.push(0, next, i);
      else indices.push(i - cfg.segments, next - cfg.segments, i, next - cfg.segments, next, i);
    }
  return geometry(pos, indices);
}
export function createWater(scene, renderer, cfg, sun) {
  const field = createWaveField(cfg),
    optics = cfg.optics,
    maxHits = cfg.wave.visible;
  const mirror = new T.PerspectiveCamera(),
    clip = new T.Plane(vec(0, 1, 0), -0.018);
  const target = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
  });
  const uniforms = {
    clock: { value: 0 },
    reflection: { value: target.texture },
    mirrorVP: { value: new T.Matrix4() },
    bed: { value: null },
    detail: { value: createWaterDetail(optics.detailSize) },
    state: { value: null },
    fieldUV: { value: new T.Vector4() },
    radii: { value: new T.Vector2() },
    sunDir: { value: sun.position.clone().sub(sun.target.position).normalize() },
    lightMap: { value: null },
    lightVP: { value: sun.shadow.matrix },
    hasShadow: { value: 0 },
    shadowTexel: { value: 1 / sun.shadow.mapSize.x },
    wind: { value: cfg.wave.wind.map((w) => new T.Vector4(...w)) },
    absorption: { value: vec(...optics.absorption) },
    deepTint: { value: vec(...optics.deepTint) },
    fall: { value: new T.Vector3() },
    hitCount: { value: 0 },
    hits: { value: Array.from({ length: maxHits }, () => new T.Vector4()) },
    bearings: { value: Array.from({ length: maxHits }, () => new T.Vector2()) },
    padShadows: { value: Array.from({ length: cfg.padCount }, () => new T.Vector4()) },
    stoneShadow: { value: new T.Vector4() },
  };
  const shared = `
    uniform float clock;
    uniform sampler2D state;
    uniform vec4 fieldUV;
    varying vec2 windSlope;
    varying float surfaceDepth;`;
  const basin = `
    uniform vec2 radii;
    float bedDepth(vec2 p){
      vec2 uv=p/radii;float a=atan(uv.y,uv.x);
      float shore=1.+.047*sin(3.*a+.6)+.029*cos(5.*a-.7);
      float bank=max(0.,shore-length(uv));
      float floorRelief=.16*sin(p.x*1.13+p.y*.67)+.10*sin(p.y*1.81-p.x*.55);
      return .035+smoothstep(0.,.52,bank)*(${optics.depth.toFixed(3)}+floorRelief)+.22*bank;
    }`;
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `${shared}${basin}
      uniform vec4 wind[${cfg.wave.wind.length}];
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec2 packedHeight=texture2D(state,world.xz*fieldUV.xy+fieldUV.zw).rg;
        world.y+=(dot(packedHeight,vec2(65280.,255.))/65535.-.5)*${(cfg.wave.maxHeight * 2).toFixed(4)};
        windSlope=vec2(0.);
        for(int i=0;i<${cfg.wave.wind.length};i++){
          vec4 w=wind[i];float a=dot(world.xz,w.xy)+clock*w.z;
          world.y+=w.w*sin(a);windSlope+=w.w*cos(a)*w.xy;
        }
        surfaceDepth=bedDepth(world.xz);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `${shared}${basin}
      #include <packing>
      uniform sampler2D reflection,bed,detail,lightMap;
      uniform mat4 mirrorVP,lightVP;
      uniform vec2 bearings[${maxHits}];
      uniform vec3 sunDir,fall,absorption,deepTint;
      uniform vec4 hits[${maxHits}],padShadows[${cfg.padCount}],stoneShadow;
      uniform int hitCount;
      uniform float hasShadow,shadowTexel;
      varying vec3 world;

      float shadeTap(vec2 uv,float depth){return step(depth-.0015,unpackRGBAToDepth(texture2D(lightMap,uv)));}
      float sunlight(vec3 pos){
        if(hasShadow<.5)return 1.;
        vec4 sc=lightVP*vec4(pos,1.);vec3 q=sc.xyz/sc.w;
        vec2 s=vec2(shadowTexel*1.75,0.);
        return .25*(shadeTap(q.xy+s.xy,q.z)+shadeTap(q.xy-s.xy,q.z)+shadeTap(q.xy+s.yx,q.z)+shadeTap(q.xy-s.yx,q.z));
      }
      void main(){
        vec2 p=world.xz;
        vec2 surfaceSlope=(texture2D(state,p*fieldUV.xy+fieldUV.zw).ba*255.-128.)*
          ${(cfg.wave.slopeRange / 127).toFixed(8)}+windSlope;
        vec2 windA=texture2D(detail,p*vec2(.21,.27)+clock*vec2(.018,.012)).rg-.502;
        vec2 windB=texture2D(detail,vec2(p.y,-p.x)*.56+clock*vec2(-.013,.018)).rg-.502;
        float breeze=.61+.39*sin(dot(p,vec2(.48,.94))+clock*.45);
        vec2 slopes=surfaceSlope+windA*.166*breeze+vec2(-windB.y,windB.x)*.050;
        // Short capillary waves change reflection and refraction behind the resolved gravity wave.
        float wakeFoam=0., footprint=length(fwidth(p));
        for(int i=0;i<${maxHits};i++){
          if(i>=hitCount)break;
          vec4 hit=hits[i];float t=hit.z;vec2 dir=bearings[i],delta=p-hit.xy;
          float front=t*${cfg.wave.capillarySpeed.toFixed(3)},r2=dot(delta,delta);
          if(r2>(front+.12)*(front+.12))continue;
          float d=sqrt(r2),behind=front-d;
          vec2 radial=delta/max(d,.001);
          float k=6.283185/${cfg.wave.capillaryLength.toFixed(3)};
          float packet=smoothstep(-.12,.09,behind)*exp(-2.4*max(behind,0.))/(1.+.69*d);
          float fade=1.-smoothstep(.45,${cfg.wave.life.toFixed(3)},t);
          float phase=k*(d-t*2.28)+.56*dot(radial,dir)+.23*sin(4.3*p.y+2.1*p.x);
          float resolvable=1.-smoothstep(.9,3.14,k*footprint);
          slopes+=radial*(${cfg.wave.capillarySlope.toFixed(3)}*hit.w*packet*fade*resolvable*cos(phase));
          if(t<${cfg.splash.foamLife.toFixed(3)}){
            vec2 q=vec2(dot(delta,dir)-t*.18,dot(delta,vec2(dir.y,-dir.x)));
            q/=vec2(.13+.48*t,.084+.32*t)*(.75+.4*hit.w);
            wakeFoam+=clamp(1.-dot(q,q)*.42,0.,1.)*exp(-t*3.7);
          }
        }
        vec3 n=normalize(vec3(-slopes.x,1.,-slopes.y));
        vec3 eye=normalize(cameraPosition-world);
        float facing=max(.001,dot(n,eye));
        float fresnel=.0204+.9796*pow(1.-facing,5.);

        // Trace a refracted view ray through the sloping basin, then attenuate by its actual path length.
        vec3 ray=refract(-eye,n,1./1.333);
        float travel=surfaceDepth/max(.18,-ray.y);
        vec2 bottom=p+ray.xz*travel;
        travel=mix(travel,bedDepth(bottom)/max(.18,-ray.y),.72);
        bottom=p+ray.xz*travel;
        vec3 sediment=texture2D(bed,bottom/(radii*2.25)+.5).rgb;
        float lit=sunlight(vec3(bottom.x,-travel*(-ray.y),bottom.y));
        vec2 flow=texture2D(detail,bottom*.205+clock*vec2(.012,-.009)).rg-.5;
        vec2 lightUV=(bottom+sunDir.xz*travel*.29)*.24+flow*.068+surfaceSlope*.047;
        float net=texture2D(detail,lightUV+clock*vec2(.006,-.009)).b;
        float second=texture2D(detail,lightUV*1.32+vec2(.38,.15)-clock*vec2(.008,.004)).b;
        float caustics=(net*.62+min(net,second)*1.26)*smoothstep(.02,.23,travel)*exp(-travel*.89);
        vec3 transmission=exp(-absorption*travel);
        vec3 bedLight=sediment*(.42+.49*lit+caustics*lit*1.20);
        vec3 color=bedLight*transmission+deepTint*(1.-transmission)*(.72+.28*lit);

        // The reflected trees and the waterfall are rendered from the current mirrored camera.
        vec2 warped=p+slopes*(.72+2.35*(1.-facing));
        vec4 projected=mirrorVP*vec4(warped.x,0.,warped.y,1.);
        vec2 uv=clamp(projected.xy/projected.w*.5+.5,.003,.997);
        vec3 reflected=textureLod(reflection,uv,1.0+.86*(1.-facing)+.35*breeze).rgb;
        // Outdoor sky in canopy openings is brighter than the diffuse light on the bed.
        float sky=smoothstep(.18,.76,dot(reflected,vec3(.2126,.7152,.0722)));
        reflected*=1.+sky*2.6;
        color=mix(color,reflected,fresnel);
        float open=sunlight(world), halfDot=max(0.,dot(n,normalize(eye+sunDir)));
        color+=vec3(1.,.87,.62)*open*(1.8*pow(halfDot,200.)+.067*pow(halfDot,25.));

        // Bubbles stretch with the outgoing current and break into lace where the sheet hits the pool.
        vec2 f=(p-fall.xy)/vec2(max(.30,fall.z*.70),.65);
        float churn=exp(-dot(f,f)*1.5);
        float bubble=texture2D(detail,p*.68+flow*.09-vec2(0.,clock*.16)).b;
        float noise=texture2D(detail,p*.31+vec2(.04*clock,-.06*clock)).a;
        float foam=churn*(.26+.65*bubble+.24*noise)+wakeFoam*(.16+.79*bubble+.21*noise);
        for(int i=0;i<${cfg.padCount};i++){
          vec4 pad=padShadows[i];vec2 offset=(p-pad.xy-vec2(.026,.019))/vec2(1.,.94);
          float contact=1.-smoothstep(.61*.61,1.12*1.12,dot(offset,offset)*pad.z);
          color*=1.-contact*.34*pad.w;
        }
        color*=1.-(1.-smoothstep(.015,stoneShadow.z,length(p-stoneShadow.xy)))*stoneShadow.w;
        color=mix(color,vec3(.63,.79,.72)*(.79+.21*open),clamp(foam,0.,.88));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const surface = new T.Mesh(surfaceGeometry(cfg), mat);
  // Let the banks, leaves and ranger write depth before shading the water behind them.
  surface.renderOrder = 1;
  scene.add(surface);
  const forward = vec(0, 0, 0),
    look = vec(0, 0, 0),
    drawSize = new T.Vector2();
  let lastReflection = -Infinity,
    bedAspect = 0;
  function reflect(camera) {
    mirror.copy(camera, false);
    mirror.layers.set(0);
    mirror.position.y *= -1;
    camera.getWorldDirection(forward);
    forward.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(look.copy(mirror.position).add(forward));
    mirror.updateMatrixWorld();
    uniforms.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const oldTarget = renderer.getRenderTarget(),
      oldClip = renderer.clippingPlanes,
      needsShadow = renderer.shadowMap.needsUpdate;
    surface.visible = false;
    renderer.shadowMap.needsUpdate = false;
    try {
      renderer.clippingPlanes = [clip];
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(oldTarget);
      renderer.clippingPlanes = oldClip;
      renderer.shadowMap.needsUpdate = needsShadow;
      surface.visible = true;
    }
  }
  return {
    field,
    resize(sx) {
      const desiredAspect = sx < 0.39 ? 0.3 : sx < 0.57 ? 0.48 : sx < 0.82 ? 0.7 : sx < 1.09 ? 0.95 : 1.22;
      if (desiredAspect !== bedAspect) {
        uniforms.bed.value?.dispose();
        uniforms.bed.value = createBedTexture(cfg, desiredAspect);
        bedAspect = desiredAspect;
      }
      field.resize(sx);
      field.uvTransform(uniforms.fieldUV.value);
      surface.scale.x = sx;
      uniforms.radii.value.set(cfg.rx * sx, cfg.rz);
      uniforms.fall.value.set(cfg.falls.x * sx, cfg.falls.z + 0.09, sx);
      renderer.getDrawingBufferSize(drawSize);
      const scale = Math.min(1, cfg.reflectionSize / Math.max(drawSize.x, drawSize.y));
      target.setSize(
        Math.max(1, Math.round(drawSize.x * scale)),
        Math.max(1, Math.round(drawSize.y * scale)),
      );
      lastReflection = -Infinity;
    },
    reset() {
      field.reset();
      lastReflection = -Infinity;
    },
    get reflectionTime() { return lastReflection; },
    update(time, waves, pads, pebble, camera, allowReflection) {
      uniforms.clock.value = time;
      uniforms.state.value = field.upload();
      if (sun.shadow.map) {
        uniforms.lightMap.value = sun.shadow.map.texture;
        uniforms.hasShadow.value = 1;
      }
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        const radius = Math.max(0.001, p.size * p.amount);
        uniforms.padShadows.value[i].set(p.x, p.z, 1 / (radius * radius), p.amount);
      }
      const shadow = uniforms.stoneShadow.value;
      if (pebble) shadow.set(pebble.x, pebble.z, 0.16 + pebble.y * 0.065, 0.35 / (1 + pebble.y));
      else shadow.set(0, 0, 0.1, 0);
      let count = 0;
      for (let i = Math.max(0, waves.length - maxHits); i < waves.length; i++) {
        const w = waves[i],
          t = time - w.born;
        if (t > cfg.wave.life) continue;
        uniforms.hits.value[count].set(w.x, w.z, t, w.force);
        uniforms.bearings.value[count++].set(w.dirX, w.dirZ);
      }
      uniforms.hitCount.value = count;
      if (!Number.isFinite(lastReflection) || time < lastReflection ||
          (allowReflection && time - lastReflection >= 1 / optics.reflectionRate)) {
        reflect(camera);
        lastReflection = time;
        return true;
      }
      return false;
    },
  };
}

export function createFalls(parent, cfg) {
  const time = { value: 0 };
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `uniform float time; varying vec2 v; varying vec3 wp;
      void main(){v=uv;vec3 q=position;
        q.x+=.019*sin(uv.y*14.-time*4.1+uv.x*17.)*uv.y;
        q.z+=.024*sin(uv.x*28.+uv.y*6.-time*3.2)*uv.y;
        wp=(modelMatrix*vec4(q,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader: `uniform float time;varying vec2 v;varying vec3 wp;
      float hash(vec2 p){p=fract(p*vec2(.1031,.11369));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        float flow=sqrt(max(.004,v.y))-.91*time;
        float braid=noise(vec2(v.x*5.2,flow*2.7));
        float s=v.x+(braid-.5)*.075+.013*sin(flow*4.8+v.x*12.);
        float filaments=noise(vec2(s*36.,flow*5.3))*.63+noise(vec2(s*78.,flow*13.))*.37;
        float fringe=.008+.048*noise(vec2(v.x*18.,flow*6.));
        float edge=smoothstep(fringe,fringe+.065,min(v.x,1.-v.x));
        float air=smoothstep(.32,.84,.50*filaments+.34*braid+.25*v.y);
        float glint=smoothstep(.63,.89,filaments)*(.36+.64*v.y);
        vec3 color=mix(vec3(.096,.32,.295),vec3(.74,.90,.82),air);
        color+=vec3(.41,.47,.39)*glint;
        gl_FragColor=vec4(color,edge*(.33+.55*air+.10*glint));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  function ribbon(x, top, z0, bottom, z1, width) {
    const pts = [],
      uv = [],
      idx = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      for (let j = 0; j <= 8; j++) {
        const s = j / 8;
        pts.push(
          x + (s - 0.5) * width * (0.92 + t * 0.18) + 0.07 * Math.sin(t * 3.7),
          top + (bottom - top) * t * t + 0.023 * Math.sin(s * 19) * (1 - t),
          z0 + (z1 - z0) * t + 0.055 * Math.cos(s * 12),
        );
        uv.push(s, t);
        if (i && j) {
          const k = i * 9 + j;
          idx.push(k - 10, k - 1, k, k - 10, k, k - 9);
        }
      }
    }
    const g = geometry(pts, idx);
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const m = new T.Mesh(g, mat);
    parent.add(m);
  }
  const { x, z } = cfg;
  ribbon(x + 0.25, 2.91, -7.83, 1.55, -5.67, 1.1);
  ribbon(x, 1.61, -5.88, 0.025, z, 1.32);
  ribbon(x - 0.99, 1.33, -5.86, 0.02, z - 0.07, 0.34);
  // A small, backlit veil forms where the falling sheet entrains air on each ledge.
  const mistGeometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const count = cfg.mistCount,
    seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds.set([(i * 0.618034) % 1, (i * 0.414214) % 1, (i * 0.732051) % 1, i % 4 === 0 ? 1 : 0], i * 4);
  }
  mistGeometry.setAttribute("mistSeed", new T.InstancedBufferAttribute(seeds, 4));
  mistGeometry.instanceCount = count;
  const mistMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `attribute vec4 mistSeed;uniform float time;varying vec2 v;varying float density;
      void main(){float age=fract(time*(.53+.27*mistSeed.y)+mistSeed.x);
        float a=6.28318*mistSeed.z;float top=mistSeed.w;
        vec3 center=vec3(${x.toFixed(3)}-.13+cos(a)*(.10+age*.64),mix(.035,1.55,top),
          mix(${z.toFixed(3)},-5.68,top)+sin(a)*age*.16+age*.20);
        center.y+=age*(.16+.38*mistSeed.y);
        vec4 mv=modelViewMatrix*vec4(center,1.);
        mv.xy+=position.xy*(.19+.42*age)*vec2(1.27,.81+.25*mistSeed.z);
        density=sin(age*3.14159)*(.55+.45*mistSeed.z);v=uv*2.-1.;
        gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 v;varying float density;
      void main(){float a=max(0.,1.-dot(v,v));gl_FragColor=vec4(.76,.88,.81,a*a*a*density*.18);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mist = new T.Mesh(mistGeometry, mistMaterial);
  mist.frustumCulled = false;
  parent.add(mist);
  // Foam rolls outward from the plunge pool, then shrinks back below the surface.
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshStandardMaterial({ color: 0xd7ede0, roughness: 0.55 }),
    38,
  );
  bubbles.frustumCulled = false;
  parent.add(bubbles);
  const bead = new T.Object3D();
  return (t) => {
    time.value = t;
    for (let i = 0; i < bubbles.count; i++) {
      const phase = (t * (0.42 + (i % 5) * 0.047) + i * 0.618034) % 1;
      const a = i * 2.39996,
        f = Math.sin(phase * Math.PI),
        scatter = 0.24 + phase * 0.72;
      bead.position.set(
        x - 0.19 + Math.cos(a) * scatter * 0.94,
        0.025 + f * (0.06 + 0.058 * (i % 4)),
        z + Math.sin(a) * scatter * 0.35 + phase * 0.41,
      );
      const size = (0.033 + 0.019 * (i % 5)) * f;
      bead.scale.set(size * 1.2, size * 0.76, size);
      bead.updateMatrix();
      bubbles.setMatrixAt(i, bead.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  };
}

// A low, open sheet flares to the sides of a skipping stone. The lip breaks up before the base subsides.
export function createSplashSheets(parent, cfg) {
  const points = [],
    uv = [],
    idx = [],
    segments = 28;
  // Two open side jets, one taller and one wider. Their torn lips sweep downrange.
  for (const side of [-1, 1]) {
    const first = points.length / 3;
    for (let j = 0; j <= 5; j++)
      for (let i = 0; i <= segments; i++) {
        const u = i / segments,
          v = j / 5,
          a = (-0.3 + u * 2.66) * side;
        const scallop = 0.78 + 0.12 * Math.sin(u * 19 + side) + 0.1 * Math.sin(u * 41 - side);
        const wing = 0.16 + 0.88 * Math.sin(Math.PI * u) ** 0.6;
        const radius = 0.22 + v * 0.8 + 0.09 * v * v;
        points.push(
          Math.sin(a) * radius * (side > 0 ? 1.12 : 0.88),
          v * scallop * wing * (side > 0 ? 0.72 : 1.0),
          Math.cos(a) * radius * 0.69 + 0.55 * v * v + 0.22 * u,
        );
        uv.push(u, v);
        if (i && j) {
          const k = first + j * (segments + 1) + i;
          idx.push(k - segments - 2, k - 1, k, k - segments - 2, k, k - segments - 1);
        }
      }
  }
  const g = geometry(points, idx);
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const ages = new T.InstancedBufferAttribute(new Float32Array(cfg.wave.visible * 2), 2);
  g.setAttribute("sheetAge", ages);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec2 sheetAge; varying float age;varying vec2 v;varying vec3 wp;
    void main(){age=sheetAge.x;v=uv;vec3 sheet=position;
      sheet.y*=1.+.24*uv.y*sin(uv.x*26.+sheetAge.y);
      sheet.x+=uv.y*uv.y*.15*sin(uv.x*11.+sheetAge.y+age*3.);
      wp=(modelMatrix*instanceMatrix*vec4(sheet,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader: `varying vec3 wp;varying float age;varying vec2 v;
    void main(){
      float flutes=sin(v.x*83.+2.2*sin(v.x*29.)+v.y*2.);
      float holes=sin(v.x*167.+v.y*9.)*.5+.5*cos(v.y*18.-v.x*69.);
      float lace=smoothstep(-.65,-.43,holes+.99-age*2.77+.87*(1.-v.y));
      float rim=smoothstep(.83,.98,v.y);
      vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
      float sheen=pow(1.-abs(dot(n,normalize(cameraPosition-wp))),2.);
      float opacity=(.093+.48*sheen+.32*rim+.09*flutes)*lace*(1.-smoothstep(.53,1.,age));
      vec3 c=mix(vec3(.19,.44,.40),vec3(.94,.99,.86),clamp(.2+rim*.58+sheen*.45+flutes*.13,0.,1.));
      gl_FragColor=vec4(c,clamp(opacity,0.,.91));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const sheets = new T.InstancedMesh(g, mat, cfg.wave.visible),
    pose = new T.Object3D();
  sheets.count = 0;
  sheets.frustumCulled = false;
  parent.add(sheets);
  return (time, waves) => {
    let count = 0;
    for (let i = Math.max(0, waves.length - cfg.wave.visible); i < waves.length; i++) {
      const w = waves[i],
        age = (time - w.born) / cfg.splash.sheetLife;
      if (age < 0 || age >= 1) continue;
      const fall = Math.sin(Math.PI * Math.pow(age, 0.69)),
        radius = (0.09 + 0.44 * age ** 0.66) * w.force;
      pose.position.set(w.x + w.dirX * age * 0.14, w.surfaceY + 0.013, w.z + w.dirZ * age * 0.14);
      pose.rotation.y = Math.atan2(w.dirX, w.dirZ);
      pose.scale.set(radius * 1.26, fall * cfg.splash.sheetHeight * w.force, radius * 1.43);
      pose.updateMatrix();
      sheets.setMatrixAt(count, pose.matrix);
      ages.setXY(count++, age, w.x * 2.46 + w.z * 1.91);
    }
    sheets.count = count;
    ages.needsUpdate = true;
    sheets.instanceMatrix.needsUpdate = true;
  };
}
