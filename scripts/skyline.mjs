// A deterministic city illustration. Build the paths once, outside the Worker.
export function skyline() {
  let seed=46476;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const between=(a,b)=>Math.floor(a+random()*(b-a+1));
  const parts=[];
  const append=text=>parts.push(text);
  const box=(x,y,w,h,c,o=1)=>append('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" opacity="'+o+'"/>');
  const path=(d,c)=>append('<path d="'+d+'" fill="'+c+'"/>');
  const light=(x,y,size=1)=>append('<circle cx="'+x+'" cy="'+y+'" r="'+size+'" fill="#ff9f85"/><circle cx="'+x+'" cy="'+y+'" r="'+(size*5)+'" fill="url(#halo)"/>');
  append(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 320" preserveAspectRatio="none">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#101932"/><stop offset=".32" stop-color="#29345c"/><stop offset=".58" stop-color="#805c86"/><stop offset=".78" stop-color="#e7908a"/><stop offset="1" stop-color="#112635"/></linearGradient>
    <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffefd2"/><stop offset=".45" stop-color="#ffc29b"/><stop offset="1" stop-color="#ff767d"/></linearGradient>
    <linearGradient id="fade"><stop stop-color="#0c1422"/><stop offset=".23" stop-color="#0c1422" stop-opacity=".94"/><stop offset=".52" stop-color="#0c1422" stop-opacity="0"/></linearGradient>
    <radialGradient id="haze"><stop stop-color="#ff9985" stop-opacity=".65"/><stop offset="1" stop-color="#f97894" stop-opacity="0"/></radialGradient>
    <radialGradient id="halo"><stop stop-color="#ffad8a" stop-opacity=".9"/><stop offset="1" stop-color="#ff9985" stop-opacity="0"/></radialGradient>
    <linearGradient id="river" x2="0" y2="1"><stop stop-color="#33436a"/><stop offset="1" stop-color="#0d172a"/></linearGradient>
    <clipPath id="disc"><circle cx="593" cy="157" r="92"/></clipPath>
  </defs>
  <path fill="url(#sky)" d="M0 0h900v320H0z"/>
  <ellipse cx="592" cy="174" rx="330" ry="190" fill="url(#haze)"/>`);
  for(let i=0;i<145;i++){
    const x=between(85,899),y=between(0,149),s=random()<.88?1:2;
    box(x,y,s,s,'#ccffff',between(2,8)/10);
    if(i%21===0) path('M'+x+' '+(y-4)+'l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z','#e3fbff');
  }
  append('<g clip-path="url(#disc)"><path d="M480 65h220v184H480z" fill="url(#sun)"/>');
  for(let i=0;i<12;i++)box(499,135+i*9,188,1+Math.floor(i*.42),'#ae6581',.65);
  append('</g>');
  for(let i=0;i<24;i++){
    let x=between(205,860),y=between(55,184);
    let c=i%3===0?'#fdc3ae':'#ffc4ca';
    box(x,y,between(16,104),between(1,3),c,.26);
    box(x+17,y-3,between(8,41),2,c,.18);
  }
  // Receding hills and rooftops.
  for(let row=0;row<3;row++){
    let d='M0 260';
    for(let x=0;x<=920;x+=20)d+='L'+x+' '+Math.floor(188+row*17+Math.sin(x/45+row)*11+Math.cos(x/27)*5+between(-4,5));
    path(d+'V265H0Z',['#7b5a82','#594978','#41446e'][row]);
  }
  const shore=265;
  function tower(x,w,h,layer,spire=false) {
    const y=shore-h;
    const c=['#484672','#242e55','#121e38','#091629'][layer];
    const side=['#644f78','#39395a','#213252','#142541'][layer];
    const warm=['#ffc995','#ff9694','#ffe1af'];
    const cool=['#84e5eb','#77bef4','#61f2d6'];
    const shade=Math.max(3,Math.floor(w*.22));
    box(x,y,w,h,c);
    box(x,y,shade,h,side);
    box(x,y,w,1,'#e79eab',.54);
    if(spire){
      box(x+3,y-6,w-6,6,c);
      box(x+6,y-11,w-12,5,c);
      const pole=x+Math.floor(w/2);
      box(pole,y-35,1,25,c);
      box(pole-1,y-21,3,12,c);
      light(pole,y-35,1.4);
      box(x+2,y+1,2,h-4,'#72f4ef',.65);
      box(x+w-3,y+1,1,h-4,'#7dc1f6',.8);
    }else if(w>14){
      box(x+3,y-3,between(4,w-7),3,c);
      if(random()>.6)box(x+w-5,y-between(5,14),1,15,c);
    }
    if(!layer)return;
    const windows=[[],[],[],[],[],[]];
    const spacing=layer>=2?6:4;
    const strip=layer>=2 && random()>.58;
    for(let wy=y+5;wy<shore-3;wy+=spacing){
      const color=random()>.65?3:0;
      for(let wx=x+3;wx<x+w-3;wx+=4){
        if(random()>.40)continue;
        const slot=between(0,2)+color;
        windows[slot].push('M'+wx+' '+wy+'h'+(strip?3:2)+'v'+(strip?1:2)+'h-'+(strip?3:2)+'z');
      }
    }
    windows.forEach((list,i)=>{
      if(list.length) append('<path fill="'+[...warm,...cool][i]+'" opacity="'+[.34,.66,.9][i%3]+'" d="'+list.join('')+'"/>');
    });
  }
  for(let x=180;x<900;x+=between(6,11))tower(x,between(6,18),between(22,75),0);
  for(let x=130;x<900;x+=between(11,21))tower(x,between(12,23),between(35,95),1);
  for(const [x,w,h,s] of [[310,35,124,1],[347,42,89],[398,36,108],[446,27,81],[479,25,99,1],[524,39,80],[575,40,69],[625,31,98],[669,19,126],[692,38,158,1],[732,20,131],[766,44,110],[812,32,170,1],[847,55,141]])tower(x,w,h,2,s);
  // An illuminated, stepped radio tower on the skyline.
  path('M380 265L388 130H407L417 265Z','#17203f');
  box(384,132,28,6,'#7fcfdf');box(387,124,22,8,'#1a2a44');
  box(371,118,54,6,'#121d34');box(374,115,48,3,'#ffc999');
  box(378,105,40,10,'#2e3455');box(380,103,36,2,'#ffb68b');box(385,99,26,4,'#1d2c4d');
  for(let x=381;x<=415;x+=5)box(x,107,3,6,'#84ffed',.8);
  box(395,78,6,23,'#142342');box(397,46,2,39,'#12213c');
  for(let y=55;y<96;y+=10)box(396,y,4,2,'#ff9c81');
  light(398,46,1.8);
  for(let y=148;y<239;y+=10)box(391,y,2,6,'#7af6ed',.7);
  for(let x=170;x<900;x+=between(17,28))tower(x,between(18,37),between(19,64),3);
  for(let x=310;x<900;x+=11)box(x,262,between(1,6),1,random()<.55?'#ffceb0':'#64fadc');
  box(0,265,900,55,'url(#river)');
  for(let i=0;i<375;i++){
    const x=between(205,893),y=between(266,319);
    box(x,y,between(2,23),1,Math.abs(x-593)<between(20,100)?'#ffb689':i%2?'#67e8ed':'#0a1427',(320-y)/120);
  }
  // Dark foreground rooftop framing the right edge.
  path('M900 320H814V292H832V274H853V233H874V196H900Z','#0b1525');
  box(885,152,2,49,'#0b1525');light(886,152);
  box(0,0,900,320,'url(#fade)');
  append('</svg>');
  return parts.join('');
}
