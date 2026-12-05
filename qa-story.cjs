const fs=require('fs'),vm=require('vm'),assert=require('assert'),model=require('./walk-model.436a85df3793.js');
const html=fs.readFileSync('index.html','utf8'),file=html.match(/src="\.\/(nav\.[^"]+\.js)"/)[1],src=fs.readFileSync(file,'utf8');
const data=JSON.parse(src.split('\n')[0].replace(/^window.XIPU_DATA=/,'').replace(/;\r?$/,''));
data.environmentAreas=require("./environment-data.d28d1d5ecade.js");
const sandbox={data};vm.createContext(sandbox);vm.runInContext(src.slice(src.indexOf('  const places ='),src.indexOf('  const escape ='))+'\nglobalThis.routeFn=findRoute;globalThis.graph=graph;',sandbox);
let routes=0,nonUniform=0;
const origins=['westgate','gate','library','gym','f1','t18'];
for(const from of data.places.filter(p=>origins.includes(p.id)))for(const to of data.places.filter(p=>p.navigable)){
 const route=sandbox.routeFn(from.id,to.id);if(!route||!route.segments.length)continue;
 const result=model.build(route,data,sandbox.graph,from,to);routes++;
 assert(result.stages.length>=1&&result.stages.length<=5);
 assert.equal(result.anchors[0].progress,0);assert.equal(result.anchors.at(-1).progress,route.length);
 assert.equal(result.stages.flatMap(s=>s.edges).length,route.segments.length);
 assert(Math.abs(result.stages.reduce((n,s)=>n+s.end-s.start,0)-route.length)<1e-6);
 for(let i=0;i<result.stages.length;i++){const s=result.stages[i];assert(s.edges.length);assert(s.end>s.start);if(i)assert.equal(s.start,result.stages[i-1].end);assert(s.nearby.every(x=>x.d<=80));}
 if(result.stages.length>1&&result.stages.some(s=>Math.abs(s.end-s.start-route.length/result.stages.length)>20))nonUniform++;
}
assert(routes>100);assert(nonUniform>50);assert.equal(model.build(null,data,sandbox.graph,{},{}).stages.length,0);
console.log(JSON.stringify({routesChecked:routes,unequalNodeBasedItineraries:nonUniform,coverageAndAnchorsPassed:true}));
