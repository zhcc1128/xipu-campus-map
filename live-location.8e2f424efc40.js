(() => {
  'use strict';
  const nav=window.XipuNav, math=window.XipuLiveMath, $=s=>document.querySelector(s);
  const host=document.createElement('section');host.className='live-location';host.setAttribute('aria-label','定位随行');
  host.innerHTML='<div class="live-heading"><b>定位随行</b><button type="button" id="live-toggle">开启定位</button></div><p id="live-status" role="status">允许定位后显示蓝点；规划路线后可开始随行。</p><div class="live-actions"><button type="button" id="live-origin" disabled>从当前位置附近出发</button><button type="button" id="live-center" disabled>回到我的位置</button><button type="button" id="live-stop" disabled>停止定位</button></div><p class="live-note">位置仅在本机处理。需允许浏览器定位，建议使用手机并保持页面在前台。</p>';
  $('#route-result').before(host);
  const svgNS='http://www.w3.org/2000/svg', marker=document.createElementNS(svgNS,'g');
  marker.setAttribute('pointer-events','none');marker.setAttribute('hidden','');
  marker.innerHTML='<circle id="gps-accuracy" fill="#287ee922" stroke="#287ee9" stroke-width="1"/><circle r="9" fill="#287ee9" stroke="white" stroke-width="4"/><text y="-20" text-anchor="middle" class="gps-label">我的位置</text>';
  $('#campus-map > g')?.append(marker);
  // The map's geometry layer is transformed together with all other map features.
  if(!marker.parentNode)$('#route-lines').parentNode.append(marker);
  let watch=null, following=false, point=null, lastFix=0, resume=false, resumeFollowing=false, arrivalFixes=0, followFrame=0;
  const status=text=>{$('#live-status').textContent=text;};
  function buttons() {
    $('#live-toggle').textContent=watch===null?'开启定位':following?'停止随行':nav.state.route?'开始随行':'停止定位';
    $('#live-stop').disabled=watch===null;
    $('#live-origin').disabled=!point||Date.now()-lastFix>20000||point.accuracy>60;
    $('#live-center').disabled=!point||Date.now()-lastFix>20000;
  }
  function center() {
    if(point&&Date.now()-lastFix<20000)nav.focusPosition(point.x,point.y);
  }
  function progress() {
    if(!point||!following||!nav.state.route||Date.now()-lastFix>20000)return;
    const route=nav.state.route, match=math.match(point,route,nav.data);
    if(point.accuracy>60){status(`定位误差约 ${Math.round(point.accuracy)} 米，暂不更新行程；请到开阔处等待。`);arrivalFixes=0;return;}
    if(!match){status('当前路线无需步行，或缺少可匹配路段。');return;}
    if(match.distance>Math.max(35,point.accuracy)){
      status(`当前位置距所选路线约 ${Math.round(match.distance)} 米，请确认路线；可从当前位置附近重新规划。`);arrivalFixes=0;return;
    }
    const remaining=Math.max(0,route.length-match.progress);
    const end=nav.data.places.find(p=>p.id===nav.state.end);
    const nearEnd=end&&Math.hypot(point.x-end.x,point.y-end.y)*nav.data.metersPerUnit<25;
    arrivalFixes=remaining<25&&nearEnd&&point.accuracy<=25?arrivalFixes+1:0;
    status(arrivalFixes>=2?'已接近目的地，请确认实际入口。':`随行中 · 剩余约 ${Math.round(remaining)} 米 / ${Math.ceil(remaining/75)} 分钟 · 定位误差约 ${Math.round(point.accuracy)} 米`);
    window.dispatchEvent(new CustomEvent('xipu:progress',{detail:{progress:match.progress}}));
  }
  function success(position) {
    const c=position.coords;
    if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||!Number.isFinite(c.accuracy))return;
    if(Date.now()-position.timestamp>20000){status('收到的定位已过期，正在等待新位置。');return;}
    const p=math.project(c.longitude,c.latitude,nav.data), b=nav.data.bounds;
    if(p.x<b[0]-300||p.x>b[2]+300||p.y<b[1]-300||p.y>b[3]+300){
      point=null;marker.setAttribute('hidden','');arrivalFixes=0;buttons();status('当前定位在校园地图范围外，可继续手动查看路线。');return;
    }
    point={...p,accuracy:c.accuracy};lastFix=position.timestamp;
    marker.removeAttribute('hidden');marker.setAttribute('transform',`translate(${p.x} ${p.y})`);
    $('#gps-accuracy').setAttribute('r',Math.max(12,c.accuracy/nav.data.metersPerUnit));
    buttons();
    if(following){progress();if(c.accuracy<=60){cancelAnimationFrame(followFrame);followFrame=requestAnimationFrame(()=>{followFrame=requestAnimationFrame(center);});}}
    else status(`已定位 · 误差约 ${Math.round(c.accuracy)} 米。${nav.state.route?'可点击“开始随行”。':'可从当前位置附近选择起点。'}`);
  }
  function stop(message='已停止定位，可继续手动查看地图。') {
    if(watch!==null)navigator.geolocation.clearWatch(watch);
    watch=null;following=false;point=null;lastFix=0;arrivalFixes=0;cancelAnimationFrame(followFrame);
    marker.setAttribute('hidden','');buttons();status(message);
  }
  function start() {
    if(!navigator.geolocation||!window.isSecureContext){status('此环境不支持定位，请用 HTTPS 页面和支持定位的浏览器打开。');return;}
    if(watch!==null)return;
    status('正在获取位置，请在浏览器提示中允许定位…');
    try {
      watch=navigator.geolocation.watchPosition(success,error=>{
        if(error.code===1)stop('定位权限被拒绝。可在浏览器的网站权限中开启，或继续手动选择起点。');
        else {marker.setAttribute('hidden','');point=null;buttons();status(error.code===3?'获取定位超时，正在等待重试；可停止定位后重新开启。':'暂时无法获取定位，请检查设备定位服务和网络。');}
      },{enableHighAccuracy:true,maximumAge:5000,timeout:15000});buttons();
    } catch {stop('浏览器未能启动定位，请检查网站与系统定位权限。');}
  }
  $('#live-toggle').addEventListener('click',()=>{
    if(watch===null){following=Boolean(nav.state.route);start();return;}
    if(!following&&nav.state.route){following=true;arrivalFixes=0;buttons();status('随行已开启，正在等待有效定位…');progress();center();}
    else stop();
  });
  $('#live-center').addEventListener('click',center);
  $('#live-stop').addEventListener('click',()=>{resume=false;stop();});
  $('#live-origin').addEventListener('click',()=>{
    if(!point||Date.now()-lastFix>20000||point.accuracy>60)return;
    const result=nav.useCurrentOrigin(point.x,point.y);
    status(result.ok?`起点已选为当前位置附近道路，接入距离约 ${Math.round(result.distance)} 米，请确认实际可通行。`:'当前位置附近未找到可靠道路接入，请手动选择起点。');
  });
  window.addEventListener('xipu:route',()=>{arrivalFixes=0;if(!nav.state.route)following=false;buttons();if(point)progress();});
  const timer=setInterval(()=>{
    if(point&&Date.now()-lastFix>20000){marker.setAttribute('hidden','');buttons();status('定位暂未更新，行程进度已暂停，正在等待新位置。');}
  },5000);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){resume=watch!==null;resumeFollowing=following;stop('页面已进入后台，定位暂停。');}
    else if(resume){resume=false;following=resumeFollowing;start();}
  });
  window.addEventListener('pagehide',()=>{resume=false;stop();clearInterval(timer);});
  if(navigator.permissions&&navigator.geolocation){
    navigator.permissions.query({name:'geolocation'}).then(permission=>{
      if(permission.state==='granted'&&!document.hidden)start();
      permission.addEventListener('change',()=>{if(permission.state!=='granted'&&watch!==null)stop('定位授权已更改，请重新开启定位。');});
    }).catch(()=>{});
  }
})();
