/* Prisma de Lumen. La aplicación controla el reloj y el tamaño del lienzo. */
(() => {
  "use strict";
  const {sin,cos,PI,min,max,hypot,exp,pow} = Math;
  const lerp = (a,b,t) => a + (b-a)*t;
  const clip = (x,a=0,b=1) => max(a,min(x,b));
  function smooth(a,b,x) {
    const k = clip((x-a)/(b-a));
    return k*k*(3-2*k);
  }
  const between = (a,b,k) => [lerp(a[0],b[0],k),lerp(a[1],b[1],k)];
  const length = (a,b) => hypot(a[0]-b[0],a[1]-b[1]);
  const angle = (a,b) => Math.atan2(b[1]-a[1],b[0]-a[0]);
  const white = "#ffffff";

  // El abanico se genera una vez. Su sección se ensancha con la distancia.
  // Las seis bandas se superponen ópticamente sin aristas rectas entre ellas.
  function makeSpectrum(canvas) {
    const w=600, h=900;
    const sheet = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(w,h)
      : canvas.ownerDocument
        ? canvas.ownerDocument.createElement("canvas")
        : new canvas.constructor(w,h);
    sheet.width=w; sheet.height=h;
    const c=sheet.getContext("2d");
    const colors = [
      [0,"#ff488400"],[.09,"#ff48840a"],[.17,"#ff488429"],
      [.235,"#ff407557"],[.265,"#ff5a7d8f"],[.295,"#ff729775"],
      [.32,"#ff857557"],[.36,"#ff9c548a"],[.391,"#ffaf6666"],
      [.416,"#ffcb654d"],[.455,"#ffce398f"],[.483,"#f9da5c56"],
      [.504,"#97efbb43"],[.546,"#15eac98a"],[.57,"#1cdeed6d"],
      [.598,"#40c3fb5e"],[.635,"#3284ffa4"],[.66,"#5686fe77"],
      [.689,"#8274ff6a"],[.735,"#9863ffaa"],[.762,"#9f6ffa79"],
      [.81,"#aa70ff3a"],[.891,"#ad78ff11"],[1,"#a67dff00"]
    ];
    for(let i=0; i<w; i++) {
      const r=h*(.017+.483*i/(w-1));
      const g=c.createLinearGradient(0,h/2-r,0,h/2+r);
      for(const [stop,color] of colors)g.addColorStop(stop,color);
      c.fillStyle=g;
      c.fillRect(i,0,1,h);
    }
    return sheet;
  }
  window.PrismScene = function PrismScene(canvas) {
    const ctx=canvas.getContext("2d",{alpha:true});
    let W=0,H=0,D=1, dead=false;
    let spectral=makeSpectrum(canvas);
    const dust=Array.from({length:54},(_,i)=>[
      (i*0.61803399)%1,(i*0.34416867)%1,(i*0.78275897)%1
    ]);
    function resize(width,height,dpr=1) {
      if(dead)return;
      W=max(1,width); H=max(1,height); D=clip(dpr,1,2);
      const w=Math.round(W*D),h=Math.round(H*D);
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      ctx.setTransform(w/W,0,0,h/H,0,0);
      ctx.lineJoin="round";ctx.lineCap="round";
    }
    function grad(a,b,stops) {
      const g=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
      for(let i=0;i<stops.length;i++){
        const v=stops[i];
        if(typeof v==="string")g.addColorStop(i/(stops.length-1),v);
        else g.addColorStop(v[0],v[1]);
      }
      return g;
    }
    // Redondeo de los vértices en el plano de cada faceta.
    function shape(points,r=0) {
      ctx.beginPath();
      if(r>0){
        const n=points.length;
        for(let i=0;i<n;i++){
          const a=points[i],b=points[(i+n-1)%n],c=points[(i+1)%n];
          const p=between(a,b,min(.42,r/(length(a,b)||1)));
          const q=between(a,c,min(.42,r/(length(a,c)||1)));
          if(i===0)ctx.moveTo(...p);else ctx.lineTo(...p);
          ctx.quadraticCurveTo(...a,...q);
        }
      }else{
        ctx.moveTo(...points[0]);
        for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
      }
      ctx.closePath();
    }
    function face(points,fill,r=0,stroke=null,width=1){
      shape(points,r);
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
    }
    function line(a,b,color,size=1) {
      if(size<=0)return;
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
    }
    function light(p,rx,ry,color,alpha,rotation=0) {
      if(alpha<.003||rx<.01||ry<.01)return;
      ctx.save();ctx.translate(...p);
      if(rotation)ctx.rotate(rotation);
      ctx.scale(rx,ry);ctx.globalAlpha*=clip(alpha);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,color);g.addColorStop(.18,color+"c6");
      g.addColorStop(.5,color+"52");g.addColorStop(.82,color+"0d");
      g.addColorStop(1,color+"00");
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    function flare(p,r,alpha,azimuth=0){
      if(alpha<=0)return;
      light(p,r,r,"#80d9ff",alpha*.56);
      light(p,r*.57,r*.57,white,alpha);
      light(p,r*1.62,r*.048,white,alpha,azimuth);
      light(p,r*.6,r*.027,white,alpha*.75,azimuth+PI/2);
      light(p,r*.18,r*.18,white,alpha);
    }
    function shaft(a,b,wide,internal,energy) {
      const w=length(a,b);if(w<.1||energy<=0)return;
      ctx.save();ctx.translate(...a);ctx.rotate(angle(a,b));ctx.globalAlpha*=energy;
      const stops=internal ? [
        [0,"#4795ff00"],[.24,"#8543ff25"],[.38,"#df5bff88"],
        [.423,"#ff897ec5"],[.465,"#ffdc94bd"],[.493,"#fffffce6"],
        [.535,"#bffffee3"],[.565,"#64c9ffd9"],[.63,"#4058fe85"],
        [.79,"#5764ff15"],[1,"#6d68ff00"]
      ] : [
        [0,"#95d9ff00"],[.2,"#84cfff16"],[.32,"#60bcff34"],
        [.39,"#8ba2ff52"],[.432,"#6ebafa7f"],[.462,"#ecffffd9"],
        [.489,"#ffffffff"],[.521,"#ffffffff"],[.55,"#fff9ffd9"],
        [.573,"#d8beff86"],[.621,"#e7adfe3b"],[.76,"#b7abff17"],
        [1,"#b7b5ff00"]
      ];
      ctx.fillStyle=grad([0,-wide],[0,wide],stops);
      ctx.fillRect(0,-wide,w,wide*2);
      ctx.restore();
    }
    function fan(p,r,rotation,spread,t,power) {
      if(power<.001)return;
      const reach=1.8*(W-p[0])+r*.25;
      const h=reach*spread;
      ctx.save();ctx.translate(...p);ctx.rotate(rotation);
      ctx.globalAlpha*=power;
      ctx.drawImage(spectral,0,-h/2,reach,h);
      // Finas nubes de luz que viajan dentro de cada banda.
      for(let i=0;i<6;i++){
        const u=(.19*t+(.12*i)+.035*sin(t*1.2))%1;
        const d=reach*u*.8,v=spread*(.0935*(i-2.5));
        const a=[d,d*v];
        light(a,r*.75,(d+r*.18)*.061,white,.32*sin(u*PI),Math.atan(v));
      }
      ctx.restore();
    }
    function draw({time=0,x=0,y=0,scroll=0,mobile=false,reduced=false,gentle=false}={}) {
      if(dead||!W||!H)return;
      ctx.clearRect(0,0,W,H);
      const t=reduced?3:max(0,time),s=reduced?0:clip(scroll);
      x=reduced?0:clip(x,-1,1);y=reduced?0:clip(y,-1,1);
      const enter=(1-smooth(0,1.8,t))*(gentle?.22:1);
      const settle=exp(-2.4*t)*cos(t*3.8)*(gentle?.24:1);
      const scale=mobile ? min(W*.269,H*.373) : min(W*.153,H*.315);
      const r=scale*(1-.098*settle+.245*s);
      const cx=W*(mobile?.493:.698)+scale*(.022*x+.18*enter-.52*s);
      const cy=H*(mobile?.528:.532)+scale*(.033*sin(t*.94-.65)+.03*y+.16*enter-.17*s);
      const yaw=.425+.075*sin(.69*t)+.115*x+.32*settle+.26*s;
      const pitch=.199+.032*cos(.92*t)-.035*y+.059*settle+.024*s;
      const roll=-.107+.026*sin(.78*t)+.036*x-.11*settle-.16*s;
      const ca=cos(yaw),sa=sin(yaw),cb=cos(pitch),sb=sin(pitch),cc=cos(roll),sc=sin(roll);
      // Cámara de perspectiva. La profundidad determina el paralaje de los cantos.
      function project(px,py,pz) {
        const lateral=px*ca+pz*sa,depth=pz*ca-px*sa;
        const vertical=py*cb-depth*sb, z=py*sb+depth*cb;
        const k=r*6.7/(6.7-z);
        return [cx+(lateral*cc-vertical*sc)*k,cy+(lateral*sc+vertical*cc)*k];
      }
      const plate=(z,k=1)=>[project(0,-.994*k,z),project(-k,.738*k,z),project(k,.738*k,z)];
      const front=plate(.401),back=plate(-.401);
      const [A,B,C]=front,[a,b,c]=back;
      const edge=r*.0048,corner=r*.042;
      const focus=.5*x+.5*y;
      const shine=.5+.5*sin(t*.89+x*.7);
      const f=.35+.18*shine;
      const u=.61+.048*y+.019*sin(t*.76);
      const v=.57-.051*y-.023*cos(t*.63);
      const entry=between(between(a,b,u),between(A,B,u),.41);
      const exit=between(between(a,c,v),between(A,C,v),.69);
      const whiteAngle=.695+.112*focus+.03*cos(t*.55);
      const from=[entry[0]-.93*W,entry[1]+.93*W*whiteAngle];
      const sweep=smooth(0,.55,t),inside=smooth(.5,.84,t),split=smooth(.69,1.27,t);
      const fl=exp(-pow((t-.82)/.22,2));
      const hotspot=.15+.55*fl+.11*sin(1.54*t);
      const spectrumAngle=.018+.165*focus+.031*sin(.59*t)-.16*enter;
      const spread=1.76+.15*sin(.78*t)+.25*y;
      const base=[cx+.045*r,max(b[1]+.14*r,cy+r*(1.085-.032*sin(.94*t)))];
      const basePower=1-.28*s;
      // Luz ambiental y cáustica sobre el suelo.
      light([cx+.14*r,cy-.04*r],r*1.52,r*1.46,"#bfd8ff",.37);
      light([cx-.19*r,cy-.29*r],r*1.19,r,white,.85);
      light(base,r*.94,r*.13,"#5c76bb",.24*basePower);
      light([base[0]-.19*r,base[1]+.009*r],r*.54,r*.042,"#5277ce",.23*basePower,-.022);
      light([base[0]+.31*r,base[1]],r*.53,r*.087,"#93dfff",.64*basePower,-.06);
      light([base[0]+.21*r,base[1]-.032*r],r*.4,r*.018,white,.95*basePower,-.069);
      light([base[0]-.41*r,base[1]+.02*r],r*.54,r*.045,"#9581f9",.22*basePower,.025);
      light([base[0]-.33*r,base[1]-.025*r],r*.31,r*.018,white,.7*basePower,.045);
      // Cara posterior y reflejos refractados en el interior del material.
      face(back,grad(a,b,["#c1dafaab","#f9feffbb","#cde4ff96","#869cfa98"]),
           corner,"#7595db79",edge);
      face([a,c,C,A],grad(a,C,[[0,"#a7c2ffb0"],[.13,"#719ee974"],[.32,"#ffffffbe"],
        [.49,"#fefeffc2"],[.53,"#86dcfbb1"],[.68,"#808df574"],[.86,"#bdaaff85"],[1,"#5f66dbbb"]]),
        corner,"#adbeff88",edge);
      face([c,C,B,b],grad(b,C,["#144ba2ba","#bfd8ffc5","#ffffffee","#9296fbaa","#7158edb1","#decbffbe"]),
        corner,"#556ca697",edge);
      face([a,A,B,b],grad(a,B,[[0,"#7aabda"],[.04,"#e9fbff"],[.1,"#72beff"],[.21,"#2459b3"],
        [.294,"#224994"],[.36,"#6faff5"],[.399,"#cbe6ff"],[.453,"#f6feff"],[.47,"#b9def9"],
        [.5,"#5f8fd8"],[.534,"#2c66c0"],[.65,"#2174cb"],[.78,"#669bde"],[.855,"#f7ffff"],
        [.882,"#cee5ff"],[.94,"#4b61b8"],[1,"#a1b4ff"]]),corner,"#92bcf381",edge);
      ctx.save();
      shape([a,A,B,b],corner);ctx.clip();
      face([a,A,B,b],grad(between(a,b,.5),between(A,B,.5),[
        [0,"#11347285"],[.07,"#1895e894"],[.23,"#84e8ff73"],[.65,"#eeffff35"],[.89,"#ffffff99"],[1,"#dafeff3a"]
      ]));
      face([a,between(a,A,.78),between(b,B,.33),b],grad(a,b,["#ffffffa1","#ffffff00","#7eccff25","#0416726a"]));
      face([between(a,A,.72),A,B,between(b,B,.68)],grad(A,B,["#ffffff54","#7cb4ff57","#2258aa70","#eaffff9c","#758eff40"]));
      const sideMid=between(a,b,.29+.10*shine);
      light(sideMid,r*.40,r*.066,"#c5ecff",.82,roll-.31);
      light(between(a,b,.78-.10*shine),r*.38,r*.064,"#99fcff",.61,roll-.48);
      light(between(b,B,.6),r*.22,r*.085,"#7c65ff",.41,roll);
      light(entry,r*.35,r*.43,"#e6ffff",.75);
      ctx.restore();
      // Pequeñas facetas pulidas en las aristas de la cara izquierda.
      const polish=grad(a,b,["#c6fbff","#285ea0","#ffffff","#0e68ab","#97efff","#354c93"]);
      line(between(a,b,.017),between(b,a,.025),polish,edge*.86);
      line(between(a,A,.07),between(b,B,.07),"#f4ffffb4",edge*.89);
      line(between(a,A,.935),between(b,B,.935),"#f3ffff9c",edge*.77);
      line(between(a,A,.06),between(A,a,.08),grad(a,A,["#589cf7","#8dedff","#5791ff","#96baff"]),edge*2.1);
      line(between(a,A,.08),between(A,a,.1),white,edge*.92);
      line(between(b,B,.08),between(B,b,.06),"#f8ffff",edge*1.22);
      line(between(c,a,.02),between(a,c,.012),"#85a6f581",edge*.78);
      line(between(c,b,.02),between(b,c,.02),"#7273cc80",edge*.94);
      line(between(c,C,.05),between(C,c,.07),"#f4cbffc9",edge*1.3);
      const rim=grad(B,C,[[0,"#456cb6"],[.04,"#6fb8f9"],[.112,"#c8f8ff"],[.212,"#355da9"],
        [.35,"#5f7ee7"],[.5,"#e8fcff"],[.612,"#94bcff"],[.77,"#6445d7"],[.915,"#9765ff"],[1,"#dce5ff"]]);
      face([B,b,c,C],rim,corner,"#c1c6ef",edge*.5);
      face([B,b,c,C],grad(between(B,C,.5),between(b,c,.5),["#ffffffb2","#5d76dc36","#5368dc45","#898ffe3f","#f5fdffcb"]),corner);
      const bevel=grad(b,c,["#2c4e9f","#32afff","#9dfdff","#4772c9","#c9faff","#a3b7ff","#725df8","#754ab7"]);
      line(between(b,c,.024),between(c,b,.012),bevel,edge*1.6);
      line(between(b,B,.19),between(c,C,.14),"#ffffff94",edge*1.2);
      line(between(b,B,.8),between(c,C,.82),"#ffffffbf",edge*1.17);
      line(between(b,B,.29),between(c,C,.27),grad(b,c,["#317ec065","#ffffff5a","#f5e0ff68","#af74ec7c"]),edge*.98);
      // Luz incidente, reflexión interna y espectro emergente.
      const head=between(from,entry,sweep);
      shaft(from,head,r*.163,false,1);
      if(t<.64)flare(head,r*.23,1-smooth(.4,.64,t),-Math.atan(whiteAngle));
      shaft(entry,between(entry,exit,inside),r*.169,true,1);
      fan(exit,r,spectrumAngle,spread*(.59+.41*split),t,split);
      // Cara delantera y corte de los tres biseles.
      ctx.save();
      shape(front,corner);ctx.clip();
      face(front,grad(A,between(B,C,.41),[[0,"#b1e9ffbf"],[.15,"#ebfaff8d"],
        [.345,"#ffffff94"],[.465,"#ccedff60"],[.57,"#94b7ff34"],[.7,"#a0a7ee4a"],[1,"#8084ed90"]]));
      face(front,grad(B,C,[[0,"#5bacf68f"],[.16,"#7cccf843"],[.38,"#e8feff72"],
        [.55,"#c8eeff47"],[.8,"#9b9ffd30"],[1,"#8e61ed78"]]));
      // Reflejo suave y móvil de una fuente de luz amplia.
      const stop=clip(f+.09*x+.012*y,.2,.8);
      const tilt=r*(.16+.11*shine);
      const start=[B[0]+tilt,B[1]-r*1.08],end=[C[0]+tilt,C[1]-.73*r];
      face(front,grad(start,end,[[0,"#ffffff00"],[stop-.19,"#ffffff00"],
        [stop-.05,"#ffffff35"],[stop,"#ffffff84"],[stop+.022,"#ffffff28"],
        [stop+.149,"#ffffff08"],[1,"#ffffff00"]]));
      const h0=between(A,C,.73);
      face([h0,between(B,C,.56),C],grad(h0,C,["#b8dbff17","#c6c8ff3b","#ba9afb71"]));
      face([between(A,B,.59),between(A,C,.42),A],grad(A,B,["#ffffff00","#ffffff23","#82c8fb21"]));
      light([cx-.23*r,cy+r*.37],r*.73,r*.33,"#c4fdff",.49,-.21);
      light([cx+.57*r,cy+r*.42],r*.67,r*.42,"#8a64ff",.29,-.35);
      light([cx-.05*r,cy+r*.50],r*.56,r*.16,white,.78,-.13);
      ctx.restore();
      const [da,db,dc]=plate(.402,.955);
      const glintA=grad(A,B,[[0,"#f7ffff"],[.095,"#7dc4f6"],[.24,"#ffffff"],[.42,"#70cefb"],
        [.6,"#fffde9"],[.695,"#aaeeff"],[.82,"#5887e4"],[.96,"#e8ffff"],[1,"#b4e7ff"]]);
      const glintB=grad(A,C,["#82a4eb","#ecfcff","#adb7fb","#d9f8ff","#a494f9","#f7fcff","#beb1ff"]);
      face([A,da,db,B],glintA,corner*.34);
      face([A,da,dc,C],glintB,corner*.34);
      face([B,db,dc,C],rim,corner*.39);
      face(plate(.402,.956),null,corner*.72,"#ffffffbb",edge*.92);
      face(plate(.402,.977),null,corner*.76,"#ffffff98",edge*.67);
      face(front,null,corner,"#f5ffffd1",edge*1.42);
      line(between(A,C,.034),between(C,A,.04),"#5571dd66",edge*.6);
      line(between(B,C,.035),between(C,B,.042),"#5f70d467",edge*.77);
      // Cáusticas del rayo y destello de entrada.
      if(sweep>.90){
        const energy=smooth(.90,1,sweep);
        light(entry,r*.42,r*.24,"#5b9bff",.27*energy);
        flare(entry,r*(.25+.30*fl),energy*.98,roll);
      }
      if(inside>.83){
        const intensity=smooth(.83,1,inside);
        light(exit,r*.45,r*.35,"#fff8df",.44*intensity);
        flare(exit,r*(.26+.42*fl),intensity,roll);
        light(exit,r*(.84+fl*.97),r*.036,white,intensity*.82,spectrumAngle);
      }
      flare(between(A,B,.055),r*.19,.87,-.12);
      flare(between(B,C,.46+.23*sin(t*.56)),r*.22,.74+hotspot*.32,angle(B,C));
      flare(between(A,C,.81),r*.11,.79,roll);
      if(!reduced){
        for(let i=0;i<(mobile?18:42);i++){
          const [d,e,m]=dust[i],cycle=(e+t*.067)%1;
          const px=cx+r*((d-.5)*2.86+.071*cos(1.45*t+i));
          const py=cy+r*(.96-cycle*2.11);
          const alpha=sin(PI*cycle)*(.18+.08*sin(2.2*t+i));
          ctx.globalAlpha=alpha;
          ctx.fillStyle=m<.28?"#4195f5":white;
          ctx.beginPath();ctx.arc(px,py,(.45+1.10*m)*min(1.4,r/157),0,2*PI);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
      if(!mobile){
        ctx.save();ctx.globalCompositeOperation="destination-out";
        ctx.fillStyle=grad([0,0],[W*.56,0],[[0,"#000000ff"],[.45,"#000000ee"],
          [.71,"#00000071"],[.94,"#00000000"],[1,"#00000000"]]);
        ctx.fillRect(0,H*.32,W*.53,H*.68);
        ctx.restore();
      }
    }
    function destroy(){
      dead=true;spectral=null;ctx.clearRect(0,0,W,H);
    }
    return {resize,draw,destroy};
  };
})();
