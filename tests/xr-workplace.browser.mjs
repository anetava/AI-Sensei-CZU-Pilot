import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';

const stageRequire=createRequire(new URL('../staging/original/package.json',import.meta.url));
const site='http://127.0.0.1:39147';
const markup='<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body><ante-xr-workplace id="room"></ante-xr-workplace><ante-xr-author id="author"></ante-xr-author><script type="module" src="/room.js"></script></body></html>';

async function harness(t) {
  const bundle=await build({entryPoints:[fileURLToPath(new URL('../public/js/xr/workplace.js',import.meta.url))],platform:'browser',format:'esm',bundle:true,write:false,
    plugins:[{name:'project-lit',setup(b){b.onResolve({filter:/^https:\/\/cdn\.jsdelivr\.net\/gh\/lit\//},()=>({path:stageRequire.resolve('lit')}));}}]});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:980,height:850}});
  const failures=[];page.on('pageerror',e=>failures.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==site){failures.push('Unexpected request '+url.hostname);return route.abort();}
    return route.fulfill(url.pathname==='/room.js'?{contentType:'text/javascript',body:bundle.outputFiles[0].text}:{contentType:'text/html',body:markup});
  });
  return {page,failures};
}
test('a learner identifies an object, corrects the actual geometry, transfers the solution and attaches a reflection', {timeout:60000},async t=>{
  const {page,failures}=await harness(t);
  await page.goto(site);
  const room=page.locator('#room');
  await room.getByRole('button',{name:'1. Stůl'}).waitFor();
  await page.evaluate(()=>{
    document.querySelector('#room').config={environment:'hotel',hotspot:'station',hotspotNote:'Pozorujte předání mezi směnami.'};
    window.progress=[];window.saved=[];
    document.addEventListener('ante-xr-progress',e=>window.progress.push(e.detail));
    document.addEventListener('ante-xr-result',e=>window.saved.push(e.detail));
  });
  await expect(room.getByRole('heading',{name:'Hotelová hala · prostorový nácvik'})).toBeVisible();
  await room.getByRole('button',{name:'1. Odbavovací stolek'}).click();
  await expect(room.getByText(/má v modelu jinou úlohu/)).toBeVisible();
  await room.getByRole('button',{name:'3. Pult úschovny'}).focus();
  await page.keyboard.press('Enter');
  await expect(room.getByText(/Pozorujte předání mezi směnami/)).toBeVisible();
  await room.getByRole('button',{name:'Ověřit obě trasy'}).click();
  await expect(room.getByText(/Host má na trase překážku/)).toBeVisible();
  await room.getByLabel('Poloha · Odbavovací stolek').selectOption('2');
  await room.getByLabel('Poloha · Zavazadlový vozík').selectOption('2');
  await room.getByRole('button',{name:'Ověřit obě trasy'}).click();
  await expect(room.getByRole('heading',{name:'Vyřešte změnu provozu'})).toBeVisible();
  await page.evaluate(()=>{
    const old=document.querySelector('#room'),replacement=document.createElement('ante-xr-workplace');
    replacement.id='room';replacement.config=old.config;replacement.progress=window.progress.at(-1);old.replaceWith(replacement);
  });
  await room.getByRole('button',{name:'Ověřit obě trasy'}).click();
  await expect(room.getByText(/od náhradního vstupu k odbočení/)).toBeVisible();
  await room.getByLabel('Poloha · Odbavovací stolek').selectOption('0');
  await room.getByRole('button',{name:'Ověřit obě trasy'}).click();
  await room.getByRole('button',{name:'Připojit výsledek simulace k řešení'}).click();
  assert.equal(await page.evaluate(()=>window.saved.length),0);
  await room.getByLabel('Co se v nové situaci změnilo',{exact:false}).fill('Trasa se přesunula na východ. Stolek jsem přemístil k původnímu vstupu.');
  await room.getByLabel('Co ověříte při přenosu',{exact:false}).fill('Změřím skutečné rozměry a proberu uspořádání s instruktorem.');
  await room.getByRole('button',{name:'Připojit výsledek simulace k řešení'}).click();
  const outcome=await page.evaluate(()=>window.saved.at(-1));
  assert.deepEqual(Object.keys(outcome).sort(),['checks','configuration','nextStep','reflection','scene']);
  assert.equal(outcome.scene,'hotel');assert.match(outcome.configuration,/Simulovaný výkon/);
  assert.match(outcome.checks,/2 \/ 2/);assert.match(outcome.reflection,/východ/);
  await page.evaluate(()=>{const el=document.querySelector('#room');el.readOnly=true;el.result=window.saved[0];});
  await expect(room.getByText(outcome.reflection,{exact:true})).toBeVisible();
  await expect(room.getByRole('button',{name:'Připojit výsledek simulace k řešení'})).toHaveCount(0);
  await room.getByRole('button',{name:'Půdorys 2D'}).click();
  await expect(room.getByRole('button',{name:'Půdorys 2D'})).toHaveAttribute('aria-pressed','true');
  await room.getByText('Textový půdorys a trasy').click();
  await expect(room.getByText(/půdorys 1,44/)).toBeVisible();
  await page.setViewportSize({width:320,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));

  const author=page.locator('#author');
  await author.getByLabel('Modelové pracoviště').selectOption('kitchen');
  await author.getByLabel('Interaktivní bod k určení').selectOption('second');
  await author.getByLabel('Výchozí poloha · Přípravný stůl').selectOption('1');
  await author.getByLabel('Vlastní pokyn k tomuto pracovišti').fill('Porovnejte přístup ke dvěma místům.');
  await author.getByLabel('Vysvětlení po nalezení bodu').focus();
  await author.getByRole('button',{name:'Vyzkoušet upravené pracoviště'}).click();
  const authorPreview=author.locator('ante-xr-workplace');
  await expect(authorPreview.getByText('Porovnejte přístup ke dvěma místům.')).toBeVisible();
  await authorPreview.getByRole('button',{name:'2. Zásobovací vozík'}).click();
  await expect(authorPreview.getByLabel('Poloha · Přípravný stůl')).toHaveValue('1');
  assert.deepEqual(failures,[]);
});

for(const mode of ['immersive-vr','immersive-ar']) test('WebXR uses WebGL and a controller to select, verify and exit in simulated '+mode, {timeout:60000},async t=>{
  const {page,failures}=await harness(t);
  const enter=mode==='immersive-vr'?'Otevřít ve VR':'Otevřít v AR';
  const unavailable=mode==='immersive-vr'?'Otevřít v AR':'Otevřít ve VR';
  await page.addInitScript(supported=>{
    window.xrFrames=0;window.xrDrawCalls=0;window.xrEnded=0;
    const glPrototype=window.WebGLRenderingContext?.prototype;
    if(glPrototype){
      glPrototype.makeXRCompatible=async()=>{};
      const draw=glPrototype.drawArrays;
      glPrototype.drawArrays=function(...args){window.xrDrawCalls++;return draw.apply(this,args);};
      const clear=glPrototype.clearColor;
      glPrototype.clearColor=function(...args){window.xrClearAlpha=args[3];return clear.apply(this,args);};
    }
    const identity=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    const ray=identity(),view=identity();
    const frame={getViewerPose:()=>({transform:{matrix:view},views:[{projectionMatrix:identity(),transform:{inverse:{matrix:view}}}]}),
      getPose:()=>({transform:{matrix:ray}})};
    class Session extends EventTarget{
      constructor(){super();this.inputSources=[{targetRaySpace:{}}];this.alive=true;}
      updateRenderState(){}
      async requestReferenceSpace(){return {};}
      requestAnimationFrame(fn){return requestAnimationFrame(t=>{if(this.alive){window.xrFrames++;fn(t,frame);}});}
      async end(){if(this.alive){this.alive=false;window.xrEnded++;this.dispatchEvent(new Event('end'));}}
    }
    window.XRWebGLLayer=class {
      constructor(_s,gl){this.framebuffer=null;this.width=gl.drawingBufferWidth;this.height=gl.drawingBufferHeight;}
      getViewport(){return {x:0,y:0,width:this.width,height:this.height};}
    };
    Object.defineProperty(navigator,'xr',{configurable:true,value:{isSessionSupported:async m=>m===supported,
      requestSession:async m=>{if(m!==supported)throw Error('Unsupported device mode');const s=new Session();window.sessionForXrTest=s;return s;}}});
    window.aimAt=(x,y,z,vertical=false)=>{
      ray[12]=x;ray[13]=y;ray[14]=z;ray[8]=0;ray[9]=vertical?1:0;ray[10]=vertical?0:1;
      const e=new Event('select');e.frame=frame;e.inputSource=window.sessionForXrTest.inputSources[0];window.sessionForXrTest.dispatchEvent(e);
    };
  },mode);
  await page.goto(site);
  const room=page.locator('#room');
  await room.getByRole('button',{name:enter}).click();
  await expect.poll(()=>page.evaluate(()=>window.xrDrawCalls)).toBeGreaterThan(1);
  assert.equal(await page.evaluate(()=>window.xrClearAlpha),mode==='immersive-ar'?0:1);
  await expect(room.getByRole('button',{name:unavailable})).toHaveCount(0);
  await page.evaluate(()=>window.aimAt((1.9-4)*.14,1,(5.87-3)*.14-1.03,true));
  await expect(room.getByRole('heading',{name:'Uvolněte obě trasy'})).toBeVisible();
  await page.evaluate(()=>window.aimAt(-.25,.02,0));
  await expect(room.getByText(/Host má na trase překážku/)).toBeVisible();
  await page.evaluate(()=>window.aimAt(.25,.02,0));
  await expect.poll(()=>page.evaluate(()=>window.xrEnded)).toBe(1);
  await expect(room.getByRole('button',{name:enter})).toBeEnabled();
  assert.deepEqual(failures,[]);
});

test('denying the XR session keeps the learner in the same interactive desktop case',async t=>{
  const {page,failures}=await harness(t);
  await page.addInitScript(()=>{
    window.XRWebGLLayer=class {};
    Object.defineProperty(navigator,'xr',{configurable:true,value:{isSessionSupported:async m=>m==='immersive-ar',
      requestSession:async()=>{throw new DOMException('Denied','NotAllowedError');}}});
  });
  await page.goto(site);
  const room=page.locator('#room');
  await room.getByRole('button',{name:'3. Výdejní pult'}).click();
  await room.getByLabel('Poloha · Stůl').selectOption('2');
  await room.getByRole('button',{name:'Otevřít v AR'}).click();
  await expect(room.getByText('Spuštění XR nebylo povoleno.',{exact:false})).toBeVisible();
  await expect(room.getByLabel('Poloha · Stůl')).toHaveValue('2');
  await room.getByRole('button',{name:'Půdorys 2D'}).click();
  await room.getByLabel('Poloha · Servírovací vozík').selectOption('2');
  await room.getByRole('button',{name:'Ověřit obě trasy'}).click();
  await expect(room.getByRole('heading',{name:'Vyřešte změnu provozu'})).toBeVisible();
  assert.deepEqual(failures,[]);
});
