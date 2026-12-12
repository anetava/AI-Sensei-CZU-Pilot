// Model coordinates are abstract squares. Distances describe this assignment only.
const number = new Intl.NumberFormat('cs-CZ', {maximumFractionDigits:2});
export const fmt = value => number.format(value);
export const pointText = ([x,y]) => '('+fmt(x)+' / '+fmt(y)+')';
export const hotspotIds = ['first','second','station'];
const floorPlaces = [
  [[3,2],[4,4.55],[6.7,4.65]],
  [[4,4.55],[5.5,3.2],[1.45,3.55]],
];

function mobile(kind, name, size, names, prompt, explanation) {
  const positions = floorPlaces[kind.startsWith('table') ? 0 : 1];
  return {kind, name, width:size[0], depth:size[1], height:size[2], prompt, explanation,
    places:names.map((name,i) => ({name,x:positions[i][0],y:positions[i][1]}))};
}
function station(kind, name, prompt, explanation) {
  return {kind,name,prompt,explanation,x:1.9,y:5.87,width:2.5,depth:0.22,height:kind==='station-storage'?1.10:kind==='station-kitchen'?.90:.84};
}
function route(name, radius, points, sections, variant) {
  return {name,radius,points,sections,
    color:variant?'#00675c':'#6740a2',wash:variant?'#bce3d8':'#e2d6f7',dashed:variant};
}
function paths(first, second, change) {
  return [
    route(first,0.35,change ? [[7.65,4.6],[5.5,4.6],[5.5,2.1]] : [[0.35,2],[5.5,2],[5.5,4.6]],
      change ? ['od náhradního vstupu k odbočení','od odbočení k novému cíli'] :
      ['od vstupu k odbočení','od odbočení k cílovému místu'],false),
    route(second,0.40,[[1,5.2],[4,5.2],[4,3.8]],['od pultu k odbočení','od odbočení k přejímacímu místu'],true),
  ];
}
function workplace(title, goal, change, firstRoute, secondRoute, objects) {
  return {title,goal,change,objects,routes:paths(firstRoute,secondRoute,false),transfer:paths(firstRoute,secondRoute,true)};
}

export const workplaceTemplates = {
  restaurant:workplace('Restaurace','Připravte uspořádání sálu pro příchod hosta a pro práci obsluhy.',
    'Host nyní přichází z terasy východním vstupem. Zkontrolujte nový směr jeho trasy a zachovejte cestu obsluhy.','Host','Obsluha',[
      mobile('table-dining','Stůl',[1.50,1.02,0.81],['U vstupu','Ve středu sálu','U východní stěny'],
        'Najděte místo, kde má mít host připravenou prostřenou plochu.','Stůl poznáte podle dvojice talířů. Při přesunu se mění jeho poloha vůči oběma trasám.'),
      mobile('cart-service','Servírovací vozík',[0.72,0.70,0.81],['U výdejní uličky','U odbočení ke stolům','U západní stěny'],
        'Najděte pojízdnou pomůcku obsluhy se dvěma odkládacími úrovněmi.','Vozík má kola a dvě police. I odstavený vozík zabírá část modelového koridoru.'),
      station('station-pass','Výdejní pult','Najděte pevný bod, u kterého obsluha přebírá pokrmy.','Pult při jižní stěně zůstává na místě. Začíná u něj trasa obsluhy.'),
    ]),
  hotel:workplace('Hotelová hala','Uspořádejte odbavovací místo a zavazadlový vozík tak, aby host i hotelový zaměstnanec prošli halou.',
    'Skupina přichází od autobusového stání na východní straně haly. Zachovejte i přístup zaměstnance k předání zavazadel.','Host','Zavazadlová služba',[
      mobile('table-reception','Odbavovací stolek',[1.44,0.94,1.12],['U hlavního vstupu','Uprostřed haly','U východní stěny'],
        'Vyberte místo se zobrazovací jednotkou, kde recepční přijímá příchozí hosty.','Na odbavovacím stolku je monitor. Žádné skutečné údaje hostů se v modelu nepoužívají.'),
      mobile('cart-luggage','Zavazadlový vozík',[0.76,0.66,1.11],['Před úschovnou','Na odbočce k recepci','U západní stěny'],
        'Najděte přepravní pomůcku s madlem a dvěma modelovými kufry.','Zavazadlový vozík poznáte podle kufrů na nízké ložné ploše.'),
      station('station-storage','Pult úschovny','Najděte pevné místo předání zavazadel hotelové službě.','Označený pult úschovny při jižní stěně je počátkem trasy zaměstnance.'),
    ]),
  kitchen:workplace('Cvičná kuchyně','Přesuňte přípravný stůl a zásobovací vozík tak, aby zůstaly současně volné obě vyznačené trasy.',
    'Modelová dodávka přichází z východní strany. Přizpůsobte příjem a zachovejte vyznačený přístup k předávacímu místu.','Zásobování','Předání vybavení',[
      mobile('table-prep','Přípravný stůl',[1.54,0.90,0.94],['U příjmu','Uprostřed kuchyně','U východní stěny'],
        'Určete stabilní pracovní plochu s miskami pro přípravu.','Přípravný stůl má plnou desku a dvě modelové misky. Cílem je posoudit jeho polohu v půdorysu.'),
      mobile('cart-supply','Zásobovací vozík',[0.78,0.64,0.90],['V uličce k pultu','U odbočení','U západní stěny'],
        'Určete pojízdný předmět se dvěma zásobníky.','Zásobovací vozík má kola a zásobníky. V této úloze se sleduje pouze jeho obsazená plocha.'),
      station('station-kitchen','Předávací pult','Určete pevný pult, od něhož vede přerušovaná trasa.','Předávací pult při jižní stěně určuje začátek přerušované trasy vybavení.'),
    ]),
};

const clean = value => typeof value === 'string' ? value.trim().slice(0,600) : '';
const placeIndex = value => Number.isInteger(value) && value>=0 && value<3 ? value : 0;
export function normalizeWorkplaceConfig(input) {
  const c=input || {};
  return {environment:Object.hasOwn(workplaceTemplates,c.environment)?c.environment:'restaurant',
    first:placeIndex(c.first),second:placeIndex(c.second),hotspot:hotspotIds.includes(c.hotspot)?c.hotspot:'station',
    brief:clean(c.brief),hotspotNote:clean(c.hotspotNote)};
}
export function geometry(item,index) {
  return item.places ? {...item,...item.places[placeIndex(index)],name:item.name} : item;
}
export function layoutItems(template,first,second) {
  return [geometry(template.objects[0],first),geometry(template.objects[1],second),template.objects[2]];
}
export function bounds(item) {
  return [item.x-item.width/2,item.y-item.depth/2,item.x+item.width/2,item.y+item.depth/2];
}
function routeCheck(route,items) {
  const checks = [];
  for (let i=1;i<route.points.length;i++) {
    const [ax,ay]=route.points[i-1], [bx,by]=route.points[i];
    for (const item of items) {
      const [x0,y0,x1,y1]=bounds(item);
      // All route segments in the catalogue are orthogonal. Interval gaps give the exact distance.
      const dx=Math.max(0,x0-Math.max(ax,bx),Math.min(ax,bx)-x1);
      const dy=Math.max(0,y0-Math.max(ay,by),Math.min(ay,by)-y1);
      checks.push({section:route.sections[i-1],name:item.name.toLocaleLowerCase('cs'),distance:Math.hypot(dx,dy)});
    }
  }
  const hits=checks.filter(check=>check.distance<=route.radius+1e-8);
  if (hits.length) {
    const text=hits.map(hit=>'Úsek '+hit.section+' – '+hit.name+' (odstup od osy '+fmt(hit.distance)+')').join('. ');
    return {clear:false,text:route.name+' má na trase překážku. '+text+'. Požadovaný odstup je větší než '+fmt(route.radius)+' políčka.'};
  }
  const nearest=checks.reduce((a,b)=>a.distance<=b.distance?a:b);
  return {clear:true,text:route.name+' má volnou trasu. Nejtěsnější úsek vede '+nearest.section+'. Nejblíž stojí '+nearest.name+', rezerva za okrajem koridoru je '+fmt(nearest.distance-route.radius)+' políčka.'};
}
export function evaluateLayout(items,routes) {
  const result=routes.map(route=>routeCheck(route,items));
  for (const [i,first] of items.entries()) {
    for (const other of items.slice(i+1)) {
      const w=(first.width+other.width)/2-Math.abs(first.x-other.x);
      const h=(first.depth+other.depth)/2-Math.abs(first.y-other.y);
      if (w>1e-8 && h>1e-8) result.push({clear:false,text:first.name+' a '+other.name.toLocaleLowerCase('cs')+' mají společnou plochu '+fmt(w*h)+' čtverečního políčka.'});
    }
  }
  return result;
}
export function describeLayout(template,first,second) {
  return [first,second].map((p,i)=>{
    const part=template.objects[i],place=part.places[placeIndex(p)];
    return part.name+' – '+place.name+' '+pointText([place.x,place.y]);
  }).join('. ');
}
