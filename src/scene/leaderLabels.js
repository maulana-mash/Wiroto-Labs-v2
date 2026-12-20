import {Box3,Vector3} from 'three';

export function modelInsets(host){
  const panel=host.parentElement?.querySelector('.hud-panel:not([hidden])');
  const wide=host.clientWidth>=740;
  return {left:wide&&panel?panel.offsetWidth+20:0,bottom:!wide&&panel?panel.offsetHeight+114:102};
}

// Pack projected anchors on two rails, with a leader to the moving assembly.
export function labelRails(host,overlay,items){
  const svgTag=name=>document.createElementNS('http://www.w3.org/2000/svg',name);
  const svg=svgTag('svg');
  svg.style.cssText='width:100%;height:100%;position:absolute;inset:0';
  overlay.prepend(svg);
  for(const item of items){
    item.line=svgTag('path');item.dot=svgTag('circle');
    item.dot.setAttribute('r',3);
    item.line.setAttribute('stroke','#31516c');
    item.line.setAttribute('fill','none');
    item.dot.setAttribute('fill','#f59e0b');
    item.dot.setAttribute('stroke','#192637');
    svg.append(item.line,item.dot);
    item.caption=item.btn.textContent;
    item.btn.setAttribute('aria-label',item.caption);
    item.btn.title=item.caption;
    item.btn.style.transform='translateY(-50%)';
    item.point=new Vector3();
  }
  const bounds=new Box3();
  return (camera,selected)=>{
    const w=host.clientWidth,h=host.clientHeight;
    const {left,bottom}=modelInsets(host);
    const usable=h-bottom-66;
    const compact=w-left<720||usable<340;
    const shown=[];
    camera.updateMatrixWorld();
    items.forEach((it,index)=>{
      const v=it.point;
      if(it.anchor)v.copy(it.anchor);
      else bounds.setFromObject(it.obj).getCenter(v);
      v.project(camera);it.x=Math.round((1+v.x)*w/2);it.y=Math.round((1-v.y)*h/2);
      const visible=v.z>=-1&&v.z<=1&&it.x>=left&&it.x<w&&it.y>=0&&it.y<h-bottom;
      const display=visible?'block':'none';
      for(const node of [it.btn,it.line,it.dot])node.style.display=display;
      if(!visible)return;
      const text=compact?String(index+1):it.caption;
      if(it.btn.textContent!==text)it.btn.textContent=text;
      it.btn.style.background=selected(it,index)?'#1d4ed8':'#0f2438ed';
      it.btn.style.padding=compact?'2px 5px':'4px 8px';
      shown.push(it);
    });
    shown.sort((a,b)=>a.x-b.x);
    const split=Math.ceil(shown.length/2);
    [shown.slice(0,split),shown.slice(split)].forEach((rail,side)=>{
      rail.sort((a,b)=>a.y-b.y);
      const step=Math.min(49,usable/rail.length);
      rail.forEach(({btn,x,y,line,dot},i)=>{
        const ty=Math.round(66+usable/2+(i-(rail.length-1)/2)*step);
        const tx=side?w-9-btn.offsetWidth:left+9;
        btn.style.left=tx+'px';btn.style.top=ty+'px';
        const start=side?tx:tx+btn.offsetWidth;
        line.setAttribute('d','M'+start+' '+ty+' L'+(start+(side?-12:12))+' '+ty+' L'+x+' '+y);
        dot.setAttribute('cx',x);dot.setAttribute('cy',y);
      });
    });
  };
}
