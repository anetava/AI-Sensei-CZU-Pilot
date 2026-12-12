import test from 'node:test';
import assert from 'node:assert/strict';
import {workplaceTemplates,normalizeWorkplaceConfig,hotspotIds,layoutItems,evaluateLayout,describeLayout} from '../public/js/xr/scene.mjs';
import {roomMesh} from '../public/js/xr/renderer.mjs';
import {immersiveTarget,supportedImmersiveModes} from '../public/js/xr/immersive.mjs';

test('each workplace has reachable initial and transfer routes with different solutions',()=>{
  for(const [id,t] of Object.entries(workplaceTemplates)){
    const goals=[];
    for(const routes of [t.routes,t.transfer]){
      for(const path of routes){
        assert.equal(path.sections.length,path.points.length-1);
        for(let i=1;i<path.points.length;i++){const [x,y]=path.points[i-1],[u,v]=path.points[i];assert.ok((x===u)!==(y===v));}
      }
      const accepted=[];
      for(let f=0;f<3;f++)for(let s=0;s<3;s++){
        const items=layoutItems(t,f,s),out=evaluateLayout(items,routes);
        if(out.every(row=>row.clear))accepted.push([f,s]);
        for(const row of out)assert.ok(row.text.length>20);
      }
      assert.equal(accepted.length,1,id+' should have one solution to this challenge');
      goals.push(accepted[0]);
    }
    assert.deepEqual(goals,[[2,2],[0,2]],id);
    assert.ok(evaluateLayout(layoutItems(t,1,0),t.routes).some(row=>!row.clear && row.text.includes('společnou plochu')));
    assert.ok(describeLayout(t,2,2).includes(t.objects[0].places[2].name));
    for(const id of hotspotIds)assert.ok(t.objects[hotspotIds.indexOf(id)].prompt);
  }
});
test('route boundary is strict in model units and distinguishes clearance from overlap',()=>{
  const route={name:'Zkušební cesta',radius:.5,points:[[0,0],[4,0]],sections:['napříč modelem']};
  const item={name:'Krychle',x:2,y:1,width:1,depth:1};
  assert.equal(evaluateLayout([item],[route])[0].clear,false);
  assert.equal(evaluateLayout([{...item,y:1.02}],[route])[0].clear,true);
  assert.equal(evaluateLayout([{...item,x:-1,y:0}],[route])[0].clear,false);
  assert.equal(evaluateLayout([{...item,x:-1.1,y:.51}],[route])[0].clear,true);
});
test('author config limits allowlisted shapes and stores bounded text',()=>{
  const normal=normalizeWorkplaceConfig({environment:'hotel',first:2,second:1,hotspot:'second',brief:'  Zadání  '});
  assert.deepEqual(normal,{environment:'hotel',first:2,second:1,hotspot:'second',brief:'Zadání',hotspotNote:''});
  const bad=normalizeWorkplaceConfig({environment:'__proto__',first:-8,second:255,hotspot:'secret',brief:{},hotspotNote:'a'.repeat(1600)});
  assert.equal(bad.environment,'restaurant');assert.deepEqual([bad.first,bad.second],[0,0]);
  assert.equal(bad.hotspot,'station');assert.equal(bad.brief,'');assert.equal(bad.hotspotNote.length,600);
});
test('the ordinary scene supplies finite, original triangle surfaces and selectable objects for the headset',async()=>{
  for(const t of Object.values(workplaceTemplates)){
    const items=layoutItems(t,2,2),mesh=roomMesh(items,t.routes);
    assert.ok(mesh.length>80 && mesh.length<1500);
    const simple=roomMesh(items,t.routes,true);
    assert.ok(simple.length<mesh.length*.70);
    assert.equal(simple.filter(f=>f.object>=0).length,3);
    for(const f of mesh){
      assert.ok(f.points.length>=3);assert.match(f.color,/^#[0-9a-f]{6}$/i);
      assert.ok(f.points.every(p=>p.length===3 && p.every(Number.isFinite)));
    }
    for(const [i,it] of items.entries()){
      const x=(it.x-4)*.14,z=(it.y-3)*.14-1.03;
      assert.equal(immersiveTarget([x,1,z],[0,-1,0],items),hotspotIds[i]);
    }
    assert.equal(immersiveTarget([-.25,.02,0],[0,0,-1],items),'check');
    assert.equal(immersiveTarget([.25,.02,0],[0,0,-1],items),'exit');
    assert.equal(immersiveTarget([2,1,0],[0,0,-1],items),'');
  }
  assert.deepEqual(await supportedImmersiveModes(),[]);
});
