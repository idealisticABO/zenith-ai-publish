(()=>{
  const canvas=document.getElementById('dither-bg');
  if(!canvas)return;
  const ctx=canvas.getContext('2d');
  let w,h,t=0;

  function resize(){
    w=canvas.width=window.innerWidth;
    h=canvas.height=window.innerHeight;
  }

  function draw(){
    t+=0.01;
    ctx.clearRect(0,0,w,h);
    const size=6;
    for(let y=0;y<h;y+=size){
      for(let x=0;x<w;x+=size){
        const v=Math.sin(x*0.012+t)+Math.cos(y*0.014+t*1.4)+Math.sin((x+y)*0.006+t*0.8);
        if(v>0.45){
          const alpha=Math.min(0.9,(v-0.45)*0.45);
          ctx.fillStyle='rgba(120,90,255,'+alpha+')';
          ctx.fillRect(x,y,size-1,size-1);
        }
      }
    }
    requestAnimationFrame(draw);
  }

  window.addEventListener('resize',resize);
  resize();
  draw();
})();
