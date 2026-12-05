(() => {
  'use strict';
  function pointDistance(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy,t=sq?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/sq)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
  function inside(p,coords){let hit=false;for(let i=0,j=coords.length-1;i<coords.length;j=i++){const a=coords[i],b=coords[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
  function intersects(a,b,c,d){const cross=(u,v,w)=>(v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0]);return Math.max(a[0],b[0])>=Math.min(c[0],d[0])&&Math.max(c[0],d[0])>=Math.min(a[0],b[0])&&Math.max(a[1],b[1])>=Math.min(c[1],d[1])&&Math.max(c[1],d[1])>=Math.min(a[1],b[1])&&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;}
  function nearAreas(edge,data){
    const a=data.nodes[edge.a],b=data.nodes[edge.b],buffer=60/data.metersPerUnit,kinds=new Set(),ids=[];
    for(const area of data.environmentAreas||[]){
      const box=area.bounds;if(Math.max(a[0],b[0])+buffer<box[0]||Math.min(a[0],b[0])-buffer>box[2]||Math.max(a[1],b[1])+buffer<box[1]||Math.min(a[1],b[1])-buffer>box[3])continue;
      let nearby=false;
      for(const p of [a,b]){if(area.rings.some(r=>r.role!=='inner'&&inside(p,r.coords))&&!area.rings.some(r=>r.role==='inner'&&inside(p,r.coords)))nearby=true;}
      for(const ring of area.rings){const coords=ring.coords;for(let i=1;!nearby&&i<coords.length;i++){const c=coords[i-1],d=coords[i];if(intersects(a,b,c,d)||Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b))<=buffer)nearby=true;}}
      if(nearby){kinds.add(area.kind);ids.push(area.id);}
    }return Object.assign([...kinds].sort(),{ids});
  }
  function build(route,data,graph,from,to) {
    if(!route||!route.segments.length)return {anchors:[],stages:[]};
    const edges=route.segments, nodes=route.indices, cumulative=[0];
    for(const edge of edges)cumulative.push(cumulative.at(-1)+edge.length);
    function closest(p,part=edges) {
      let best={distance:Infinity,progress:0,index:0},passed=0;
      part.forEach((edge,index)=>{
        const a=data.nodes[edge.a],b=data.nodes[edge.b],dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy;
        const t=sq?Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/sq)):0;
        const distance=Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy)*data.metersPerUnit;
        if(distance<best.distance)best={distance,progress:passed+t*edge.length,index};
        passed+=edge.length;
      });return best;
    }
    const edgeAreas=edges.map(e=>nearAreas(e,data)),candidates=[];
    for(let i=1;i<edges.length;i++) {
      const prev=edges[i-1],next=edges[i],a=data.nodes[prev.a],b=data.nodes[prev.b],c=data.nodes[next.b];
      const u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]],len=Math.hypot(...u)*Math.hypot(...v);
      const angle=len?Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/len)))*180/Math.PI:0;
      const branches=(graph[prev.b]||[]).filter(e=>e.road>=0).length;
      const oldRoad=data.roads[prev.road]?.[0],newRoad=data.roads[next.road]?.[0];
      if(angle>=40||branches>=3||(newRoad&&oldRoad&&newRoad!==oldRoad))candidates.push({index:i,progress:cumulative[i],title:newRoad&&newRoad!==oldRoad?newRoad+'衔接处':angle>=40?'道路转折处':'道路交会处',kind:angle>=40?'转折':'路口',score:angle>=40?3:2});
      const added=edgeAreas[i].filter(k=>!edgeAreas[i-1].includes(k));
      if(added.length)candidates.push({index:i,progress:cumulative[i],title:added.includes('water')?'水体邻近段':added.includes('sport')?'运动场地邻近段':'绿地邻近段',kind:'环境线索',score:4});
    }
    const relevant=data.places.filter(p=>['study','landscape','sport','food','service'].includes(p.type)&&p.id!==from.id&&p.id!==to.id);
    for(const p of relevant.filter(p=>p.confidence!=='reference')) {
      const hit=closest(p);if(hit.distance>80)continue;
      const index=hit.index+1;
      candidates.push({index,progress:cumulative[index],title:'近'+(p.short||p.name),kind:'地标',place:p,score:p.type==='landscape'||p.id==='library'?5:4});
    }
    const chosen=[];
    for(const c of candidates.sort((a,b)=>b.score-a.score||a.progress-b.progress)) {
      if(c.progress<55||route.length-c.progress<55||chosen.some(n=>Math.abs(n.progress-c.progress)<85)||(c.kind==='地标'&&chosen.filter(n=>n.kind==='地标').length>=2)||(c.kind==='环境线索'&&chosen.filter(n=>n.kind==='环境线索').length>=2))continue;
      chosen.push(c);if(chosen.length===4)break;
    }
    const anchors=[{index:0,progress:0,title:from.short||from.name,kind:'起点'},...chosen.sort((a,b)=>a.progress-b.progress),{index:edges.length,progress:route.length,title:to.short||to.name,kind:'终点'}];
    const stages=anchors.slice(1).map((end,i)=>{
      const start=anchors[i],part=edges.slice(start.index,end.index);
      const nearby=relevant.concat(to).filter(p=>['study','landscape','sport','food','service'].includes(p.type)).map(p=>({p,d:closest(p,part).distance})).filter(x=>x.d<=80).sort((a,b)=>a.d-b.d);
      const tags=[];
      const areas=[...new Set(edgeAreas.slice(start.index,end.index).flat())];
      const areaIds=[...new Set(edgeAreas.slice(start.index,end.index).flatMap(a=>a.ids))];
      for(const kind of ['water','sport','green'].filter(k=>areas.includes(k)))tags.push({water:'邻近水体',green:'邻近绿地',sport:'邻近运动场地'}[kind]);
      if(nearby.some(x=>x.p.type==='study'))tags.push('教学地标');
      if(nearby.some(x=>x.p.type==='landscape'))tags.push('景观线索');
      if(nearby.some(x=>x.p.type==='sport'))tags.push('运动设施');
      if(nearby.some(x=>['food','service'].includes(x.p.type)))tags.push('生活服务');
      if(!tags.length)tags.push('道路衔接');
      return {start:start.progress,end:end.progress,anchor:end,title:(i===anchors.length-2?'抵达':'前往')+end.title,edges:part,nearby,tags,areas,areaIds};
    });
    return {anchors,stages};
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={build};else window.XipuWalkModel={build};
})();
