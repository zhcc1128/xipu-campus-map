(() => {
  'use strict';
  const api = {
    project(lon,lat,data) {
      const m=data.projection,u=(lon-m.lon0)*m.rx,v=-(lat-m.lat0)*m.ry;
      return {x:m.a*u-m.b*v+m.ox,y:m.b*u+m.a*v+m.oy};
    },
    match(point,route,data) {
      let best=null, passed=0;
      for(const edge of route.segments) {
        const a=data.nodes[edge.a],b=data.nodes[edge.b],dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy;
        const t=sq?Math.max(0,Math.min(1,((point.x-a[0])*dx+(point.y-a[1])*dy)/sq)):0;
        const distance=Math.hypot(point.x-a[0]-t*dx,point.y-a[1]-t*dy)*data.metersPerUnit;
        if(!best||distance<best.distance)best={distance,progress:passed+t*edge.length};
        passed+=edge.length;
      }
      return best;
    }
  };
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.XipuLiveMath=api;
})();
