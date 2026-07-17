import { useRef, useEffect } from 'react';

const VERT = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;

const FRAG = `precision highp float;
uniform vec2 resolution;uniform float time,waveSpeed,waveFrequency,waveAmplitude,mouseRadius,colorNum,pixelSize;
uniform vec3 waveColor;uniform vec2 mousePos;uniform int enableMouseInteraction;

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}

float fbm(vec2 p){float v=0.0,amp=1.0,freq=waveFrequency;for(int i=0;i<4;i++){v+=amp*abs(noise(p)*2.0-1.0);p*=freq;amp*=waveAmplitude;}return v;}

float bayer8(vec2 p){
  const float m[64]=float[64](0.0,48.0,12.0,60.0,3.0,51.0,15.0,63.0,32.0,16.0,44.0,28.0,35.0,19.0,47.0,31.0,8.0,56.0,4.0,52.0,11.0,59.0,7.0,55.0,40.0,24.0,36.0,20.0,43.0,27.0,39.0,23.0,2.0,50.0,14.0,62.0,1.0,49.0,13.0,61.0,34.0,18.0,46.0,30.0,33.0,17.0,45.0,29.0,10.0,58.0,6.0,54.0,9.0,57.0,5.0,53.0,42.0,26.0,38.0,22.0,41.0,25.0,37.0,21.0);
  return(m[int(mod(p.x,8.0))*8+int(mod(p.y,8.0))]/64.0)-0.25;
}

void main(){
  vec2 uv=gl_FragCoord.xy/resolution.xy-0.5;uv.x*=resolution.x/resolution.y;
  float f=fbm(uv+fbm(uv-time*waveSpeed));
  if(enableMouseInteraction==1&&mousePos.x>0.0){
    vec2 m=(mousePos/resolution.xy)-0.5;m.y=-m.y;m.x*=resolution.x/resolution.y;
    float dist=length(uv-m),effect=1.0-smoothstep(0.0,mouseRadius,dist);
    f-=0.5*effect;
  }
  vec3 col=mix(vec3(0.0),waveColor,f);
  float b=bayer8(gl_FragCoord.xy/pixelSize),step=1.0/(colorNum-1.0);
  col+=b*step;col=clamp(col-0.2,0.0,1.0);col=floor(col*(colorNum-1.0)+0.5)/(colorNum-1.0);
  gl_FragColor=vec4(col,1.0);
}`;

export default function DitherBg() {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cleanup = () => {};
    const canvas = canvasRef.current;
    if (!canvas) return;

    import('three').then(THREE => {
      try {
        const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio || 1);
        const dpr = renderer.getPixelRatio();
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;';

        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
        camera.position.z = 1;
        const scene = new THREE.Scene();

        const uniforms = {
          time: { value: 0 }, resolution: { value: new THREE.Vector2(window.innerWidth * dpr, window.innerHeight * dpr) },
          waveSpeed: { value: 0.04 }, waveFrequency: { value: 2.8 }, waveAmplitude: { value: 0.22 },
          waveColor: { value: new THREE.Color(0.98, 0.98, 0.98) }, mousePos: { value: new THREE.Vector2(0, 0) },
          enableMouseInteraction: { value: 1 }, mouseRadius: { value: 0.3 },
          colorNum: { value: 4.5 }, pixelSize: { value: 2.0 },
        };

        const geo = new THREE.PlaneGeometry(2, 2);
        const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
        scene.add(new THREE.Mesh(geo, mat));

        // Direct screen→shader mouse mapping (no raycaster needed)
        const onMove = e => {
          uniforms.mousePos.value.set(e.clientX * dpr, e.clientY * dpr);
        };
        window.addEventListener('pointermove', onMove);

        const onResize = () => {
          const w = window.innerWidth, h = window.innerHeight;
          renderer.setSize(w, h);
          uniforms.resolution.value.set(w * dpr, h * dpr);
        };
        window.addEventListener('resize', onResize);

        const clock = new THREE.Clock();
        let anim;
        function animate() {
          uniforms.time.value = clock.getElapsedTime();
          renderer.render(scene, camera);
          anim = requestAnimationFrame(animate);
        }
        anim = requestAnimationFrame(animate);

        cleanup = () => { cancelAnimationFrame(anim); window.removeEventListener('pointermove', onMove); window.removeEventListener('resize', onResize); renderer.dispose(); };
      } catch (e) { console.error('DitherBg:', e); }
    });

    return () => cleanup();
  }, []);

  return <canvas ref={canvasRef} id="dither-bg" />;
}
