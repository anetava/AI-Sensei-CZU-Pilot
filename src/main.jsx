import React,{createContext,useContext,useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/source-serif-4'
import {Sun,BookOpen,Users,Library,Leaf,ChevronDown,ChevronLeft,ChevronRight,Search,Bell,Plus,CalendarDays,ArrowRight,ArrowUpRight,Menu,X,School,MapPin,UserRound,NotebookPen,ShieldCheck,Check,Clock3,FolderOpen,GraduationCap,BriefcaseBusiness,ChevronsUpDown,Settings2,BookMarked,FilePenLine,Eye,Copy,ArrowLeft,ClipboardCheck,Globe2,Printer,RefreshCw,Layers3,Trash2,ArrowUp,ArrowDown,ImagePlus,Camera,PenLine,Bookmark,CheckCircle2,PanelLeft,Compass} from 'lucide-react'
import {today,offset,profiles,templates,people,modes,prepare,blocks,status,checks,quiz,covers} from './model'
import './style.css'
import {Rehearsal} from './Rehearsal'
const AppContext=createContext(null)
const useApp=()=>useContext(AppContext)
const nav={
teacher:[['Dnes','Today',Sun],['Moje výuka','Teaching',BookOpen],['Moji žáci','Learners',Users],['Moje knihovna','Library',Library],['Můj rozvoj','Development',Leaf]],
learner:[['Dnes','Today',Sun],['Výuka','Learning',BookOpen],['Odborný výcvik','Training',ClipboardCheck],['Portfolio','Portfolio',FolderOpen],['Kariéra','Career',Compass]]}
const dates=(day,en=false,short=false)=>new Date(day+'T12:00Z').toLocaleDateString(en?'en-GB':'cs-CZ',{weekday:short?undefined:'long',day:'numeric',month:short?'short':'long',year:short?undefined:'numeric'})
const fmt=d=>new Date(d).toLocaleString('cs-CZ',{dateStyle:'short',timeStyle:'short'})
const picture=id=>id==='meal'?'/meal.webp':'/api/photo/'+id
const workFor=(data,l,user=data.user)=>data.works.find(w=>w.user===user&&w.lesson===l.id)
const waiting=w=>['submitted','ready'].includes(w.state)
const sortLessons=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time)
function Avatar({id}){return <img className="avatar" alt="" src={'/'+id+'.webp'}/>}
function Cover({l}){return <img className="cover" alt="" src={'/'+l.cover+'.webp'}/>}
function Icon({label,children,...rest}){return <button type="button" className="icon" title={label} aria-label={label} {...rest}>{children}</button>}
function Badge({value}){return <span className={'badge '+value}>{status[value]||value}</span>}
function Heading({title,children}){return <div className="heading"><h1>{title}</h1>{children}</div>}
async function request(payload){
 const res=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json','X-Ante':'demo'},body:JSON.stringify(payload)})
 const data=await res.json()
 if(!res.ok)throw Error(data.error)
 return data
}
function App(){
 const [data,setData]=useState(null), [route,setRoute]=useState({page:0}),[modal,setModal]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[en,setEn]=useState(localStorage.anteLang==='en')
 const t=(a,b)=>en?b:a
 const timer=useRef()
 function toast(message){setNotice(message);clearTimeout(timer.current);timer.current=setTimeout(()=>setNotice(''),3400)}
 function go(page=0,extra={}){setError('');setModal('');setRoute({page,...extra});window.scrollTo(0,0)}
 function show(key){setError('');setModal(key)}
 async function post(action,body={},after){
  if(busy)return
  setBusy(true);setError('')
  try{const next=await request({action,actor:data?.user,version:data?.version,...body});setData(next);after?.(next)}
  catch(e){setError(e.message==='Failed to fetch'?'Spojení se přerušilo. Zkuste to znovu.':e.message)}
  finally{setBusy(false)}
 }
 useEffect(()=>{post('open')},[])
 useEffect(()=>{
  if(!data||busy)return
  let active=true,loading=false
  async function sync(){
   if(document.hidden||loading)return
   loading=true
   try{
    const next=await request({action:'sync',version:data.version,actor:data.user})
    if(!active||next.unchanged)return
    if(next.room!==data.room||next.user!==data.user){go();setData(next);return}
    if(next.version>data.version){
      if(route.page==='editor'&&route.id){
       const found=next.lessons.find(l=>l.id===route.id)
       if(JSON.stringify(found)!==JSON.stringify(data.lessons.find(l=>l.id===route.id))){
        setError('Tento koncept se změnil na jiném zařízení. Před další úpravou jej znovu otevřete.')
        return
       }
      }
      setData(next)
    }
   }catch(e){if(active&&navigator.onLine)setError(e.message)}
   finally{loading=false}
  }
  const timer=setInterval(sync,5500)
  window.addEventListener('focus',sync)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',sync)}
 },[data,busy,route])
 useEffect(()=>{
  document.documentElement.lang=en?'en':'cs'
  const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show('search')}}
  window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key)
 },[en])
 if(!data)return <div className="loading">{error||'Načítám výuku…'}{error&&<button onClick={()=>post('open')}>Opakovat</button>}</div>
 const {user}=data,teacher=user==='teacher', profile=profiles[user],items=nav[teacher?'teacher':'learner']
 const pending=data.works.filter(w=>teacher?waiting(w):['approved','allowed','returned'].includes(w.state))
 const {page}=route
 const lesson=id=>data.lessons.find(l=>l.id===id)
 function open(l,who=user){if(l)go(!l.published?'editor':'detail',{id:l.id,who,back:typeof page==='number'?page:1})}
 function edit(l=prepare()){go('editor',{initial:l,back:typeof page==='number'?page:1})}
 const Pages=teacher?[Today,Lessons,Learners,LibraryPage,Growth]:[Today,Lessons,Diary,Portfolio,Career]
 const Page=Pages[page]||({editor:Editor,detail:Detail}[page])
 function sidebar(){return <>
 <button className="brand" onClick={()=>go()}><img src="/mark.svg" alt=""/><span>ANTE<small>ACADEMY</small></span></button>
 <nav>{items.map(([cs,eng,I],i)=><button key={i} className={(typeof page==='number'?page:route.back)===i?'active':''} onClick={()=>go(i)}><I/>{t(cs,eng)}{teacher&&i===4&&<span className="adapt">ADAPTIO</span>}</button>)}</nav>
 <div className="bottom"><button className="sideAction" onClick={()=>show('settings')}><Settings2/>{t('Nastavení','Settings')}</button>
 <button className="profile" onClick={()=>show('roles')}><Avatar id={user}/><span><b>{profile.name}</b><small>{profile.role} · {profile.group}</small></span><ChevronsUpDown size={16}/></button></div></>}
 const value={data,user,teacher,pending,go,show,route,post,toast,open,edit,lesson,profile,items,busy,t,en,setEn,setError}
 return <AppContext.Provider value={value}>
 <aside>{sidebar()}</aside>
 <div className="shell">
 <header><span className="mobile"><Icon label="Menu" onClick={()=>show('menu')}><Menu/></Icon><img width="32" src="/mark.svg" alt="Ante"/></span>
 <div className="school"><School/>Akademie hotelnictví a cestovního ruchu <span>Plzeň</span></div>
 <div className="tools"><button onClick={()=>show('search')} className="search"><Search/><span>{t('Hledat','Search')}</span><kbd>⌘ K</kbd></button>
 <Icon label={t('Oznámení','Notifications')} onClick={()=>show('alerts')}><Bell/>{!!pending.length&&<i/>}</Icon>
 <button className="demo" onClick={()=>show('roles')}><span>Demo</span>{profile.role}<ChevronDown size={15}/></button></div></header>
 <main key={page+':'+(route.id||'')+':'+user}><Page/></main>
 </div>
 {modal&&<Popup key={modal} modal={modal} error={error}>{modal==='menu'&&sidebar()}</Popup>}
 {error&&!modal&&<div className="toast error" role="alert">{error}<Icon label="Zavřít" onClick={()=>setError('')}><X/></Icon></div>}
 {notice&&<div className="toast" role="status"><Check/>{notice}</div>}
 </AppContext.Provider>
}
function Popup({modal,children,error}){
 const ref=useRef(),[q,Q]=useState(''),{data,user,go,show,post,open,teacher,en,setEn,t}=useApp()
 useEffect(()=>{ref.current.showModal()},[])
 const choices=data.lessons.filter(l=>(l.title+' '+l.skill+' '+l.place).toLowerCase().includes(q.toLowerCase()))
 return <dialog ref={ref} onCancel={()=>show('')} onClick={e=>{if(e.target===ref.current)show('')}}>
 <div className="modal"><div className="row split"><h2>{{search:t('Hledat ve výuce','Search lessons'),roles:t('Vyzkoušet jinou roli','Try another role'),alerts:t('Oznámení','Notifications'),settings:t('Nastavení','Settings')}[modal]}</h2><Icon label="Zavřít" onClick={()=>show('')}><X/></Icon></div>
 {children}
 {modal==='roles'&&<><p>Samostatné demo s fiktivní třídou. Všechny role sdílejí jednu ukázku. Vkládejte pouze zkušební údaje.</p>{Object.entries(profiles).map(([id,p])=><button key={id} className="listrow" onClick={()=>post('switch',{user:id},()=>go())}><Avatar id={id}/><div><b>{p.name}</b><small>{p.role} · {p.group}</small></div>{id===user?<Check/>:<ChevronRight/>}</button>)}<button className="link" onClick={()=>show('settings')}>Propojit další zařízení <ArrowRight/></button></>}
 {modal==='settings'&&<><label><Globe2/> {t('Jazyk navigace','Navigation language')}<select value={en?'en':'cs'} onChange={e=>{localStorage.anteLang=e.target.value;setEn(e.target.value==='en')}}><option value="cs">Čeština</option><option value="en">English · preview</option></select></label><hr/><h3>Propojení zařízení</h3><p>Kód dává přístup ke všem rolím této ukázky. Zadejte ho jen na svém dalším zařízení. Data se po 14 dnech nečinnosti smažou.</p><code>{data.room}</code><label>Kód jiného dema<input value={q} onChange={e=>Q(e.target.value.trim())}/></label><button disabled={!q} className="primary" onClick={()=>post('join',{room:q,user},()=>go())}>Přejít do dema</button></>}
 {modal==='alerts'&&<Queue/>}
 {modal==='search'&&<><input aria-label="Hledat" autoFocus placeholder="Název, obor nebo učebna" value={q} onChange={e=>Q(e.target.value)}/>{choices.map(l=><button className="listrow" key={l.id} onClick={()=>open(l)}><Cover l={l}/><div><b>{l.title}</b><small>{l.skill}</small></div><ChevronRight/></button>)}{!choices.length&&<p>Žádné výsledky. Zkuste jiný výraz.</p>}</>}
 {error&&<p role="alert">{error}</p>}</div></dialog>
}
function Queue(){
 const {pending,lesson,open,teacher,t}=useApp()
 return <div>{pending.length===0&&<p>{t('Vše je vyřízeno.','All caught up.')}</p>}{pending.map(w=>{
 const l=lesson(w.lesson)
 return <button className="listrow queue" key={l.id+w.user} onClick={()=>open(l,w.user)}>
 <span className={'symbol '+w.state}>{w.state==='ready'?<ShieldCheck/>:w.state==='submitted'?<NotebookPen/>:<BookMarked/>}</span>
 <div><b>{({submitted:'Ohodnotit práci',ready:'Ověřit připravenost',returned:'Zapracovat připomínky',approved:'Doplnit reflexi',allowed:'Zahájit výcvik'})[w.state]}</b><small>{teacher&&profiles[w.user].name+' · '}{l.title}</small></div><ChevronRight/></button>
 })}</div>
}
function Today(){
 const {profile,teacher,data,go,edit,open,pending,show,t,en}=useApp()
 const [day,setDay]=useState(today())
 const lessons=data.lessons.filter(l=>l.date===day).sort(sortLessons)
 const primary=data.lessons.find(l=>pending.some(w=>w.lesson===l.id))||lessons.find(l=>!workFor(data,l))||data.lessons.find(l=>!workFor(data,l))
 return <>
 <Heading title={t('Dobrý den, ','Hello, ')+profile.voc+'.'}>
 <div className="date"><CalendarDays/>{dates(today(),en)}</div>
 </Heading>
 <section className="hero"><div>
 <h2>{teacher?t('Co dnes chcete učit?','What will you teach today?'):primary?.title||'Tvůj pokrok'}</h2>
 <div className="actions"><button className="primary" onClick={()=>teacher?edit():primary?open(primary):go(3)}>{teacher?<Plus/>:<ArrowRight/>}{teacher?t('Připravit novou výuku','Plan a lesson'):primary?'Otevřít zadání':'Moje portfolio'}</button>
 <button className="plain" onClick={()=>go(teacher?3:1)}>{teacher?<Library/>:<BookOpen/>}{teacher?t('Z knihovny','From library'):'Moje výuka'}</button></div></div></section>
 <div className="columns home"><section>
 <div className="sectionTitle"><h2>{day===today()?t('Dnešní výuka','Today’s lessons'):dates(day,en,true)}</h2><div className="row">
 {day!==today()&&<button className="link" onClick={()=>setDay(today())}>Dnes</button>}
 <Icon label="Předchozí den" onClick={()=>setDay(offset(day,-1))}><ChevronLeft/></Icon>
 <Icon label="Další den" onClick={()=>setDay(offset(day,1))}><ChevronRight/></Icon>
 </div></div>
 {lessons.map(l=><LessonRow l={l} key={l.id}/>)}
 {!lessons.length&&<div className="empty"><CalendarDays/><p>Na tento den není naplánovaná výuka.</p>{teacher&&<button className="link" onClick={()=>edit(prepare('','lesson',day))}><Plus/>Přidat výuku</button>}</div>}
 <button className="link" onClick={()=>go(1)}>{t('Veškerá výuka','All lessons')} <ArrowRight/></button>
 </section><section className="attention"><div className="sectionTitle"><h2>{t('K vyřízení','To do')}</h2><span className="count">{pending.length}</span></div><Queue/>
 <button className="link" onClick={()=>show('roles')}>{t('Změnit roli v demu','Switch demo role')} <ArrowRight/></button></section>
 </div></>
}
function LessonRow({l,full=false}){
 const {open,data,teacher,en}=useApp()
 const w=workFor(data,l)
 const mins=Number(l.time.slice(0,2))*60+Number(l.time.slice(3))+l.minutes
 return <button className="lesson" onClick={()=>open(l)}>
 <span className="time"><b>{l.time}</b><small>{full?dates(l.date,en,true):String(Math.floor(mins/60)%24).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')}</small></span>
 <Cover l={l}/><div className="info"><b>{l.title}</b><small><Users/>2. A <em/> <MapPin/>{l.place}</small></div>
 <Badge value={teacher?(l.published?'published':'draft'):w?.state||'Zadáno'}/><ChevronRight/></button>
}
function Lessons(){
 const {teacher,edit,data,t}=useApp(),[filter,set]=useState(0)
 const filtered=data.lessons.filter(l=>filter===0||(filter===1?teacher?!l.published:workFor(data,l)?.state!=='done':teacher?l.published:workFor(data,l)?.state==='done')).sort(sortLessons)
 return <><Heading title={teacher?t('Moje výuka','Teaching'):t('Výuka','Learning')}>{teacher&&<button className="primary" onClick={()=>edit()}><Plus/>Připravit novou výuku</button>}</Heading>
 <Tabs items={teacher?['Vše','Rozpracováno','Zveřejněno']:['Vše','Probíhající','Dokončeno']} active={filter} set={set}/>
 {filtered.map(l=><LessonRow key={l.id} full l={l}/>)}{!filtered.length&&<p>Žádná výuka v této části.</p>}</>
}
function Tabs({items,active,set}){return <div className="tabs">{items.map((s,i)=><button key={i} type="button" aria-pressed={i===active} onClick={()=>set(i)}>{s}</button>)}</div>}
function Learners(){
 const {data,lesson,open}=useApp()
 return <><Heading title="Moji žáci"/><h2>2. A · Odborná škola</h2><div className="grid">{people.map(id=><article key={id}><div className="row"><Avatar id={id}/><h3>{profiles[id].name}</h3></div><p>{data.works.filter(w=>w.user===id&&w.state==='done').length} dokončeno z {data.lessons.filter(l=>l.published).length} zadání</p>
 {data.works.filter(w=>w.user===id).map(w=><button className="listrow" key={w.lesson} onClick={()=>open(lesson(w.lesson),id)}><div><b>{lesson(w.lesson).title}</b><small>{status[w.state]}</small></div><ChevronRight/></button>)}</article>)}</div></>
}
function LibraryPage(){
 const {edit}=useApp()
 return <><Heading title="Moje knihovna"/><p>Upravitelné náměty pro výuku v Plzni. Obsah čeká na odborné schválení školy.</p>
 <div className="gallery">{templates.map(l=><button className="tile" key={l.title} onClick={()=>edit({...l,date:today()})}><Cover l={l}/><small>{l.skill} · {l.minutes} min</small><h3>{l.title} <ArrowUpRight/></h3><p>{l.goal}</p></button>)}</div></>
}
function Back({children='Zpět',dirty=false}){const {go,route}=useApp();return <button className="back" onClick={()=>{if(!dirty||window.confirm('Opustit přípravu bez uložení změn?'))go(route.back)}}><ArrowLeft/>{children}</button>}
function Editor(){
 const {route,lesson,post,toast,go,busy,setError}=useApp()
 const [l,L]=useState(route.initial||lesson(route.id)),[preview,P]=useState(0)
 const dirty=JSON.stringify(l)!==JSON.stringify(route.initial||lesson(route.id))
 useEffect(()=>{
  if(!dirty)return
  const confirmExit=e=>{e.preventDefault();e.returnValue=true}
  window.addEventListener('beforeunload',confirmExit)
  return ()=>window.removeEventListener('beforeunload',confirmExit)
 },[dirty])
 const change=part=>L(old=>({...old,...part}))
 function setBlock(i,part){change({blocks:l.blocks.map((b,j)=>j===i?{...b,...part}:b)})}
 function move(i,n){const list=l.blocks.slice();list.splice(i+n,0,list.splice(i,1)[0]);change({blocks:list})}
 function field(label,key,max=100,multi=false){
  const El=multi?'textarea':'input'
  return <label>{label}<El maxLength={max} value={l[key]} onChange={e=>change({[key]:e.target.value})}/></label>
 }
 function save(action){
  post(action,{lesson:l},next=>{toast(action==='draft'?'Koncept uložen':'Zveřejněno pro 2. A');go(action==='draft'?1:'detail',{id:next.saved,back:1})})
 }
 const mode=m=>{
  const [name,guide,task,type]=modes[m]
  const kept=l.blocks.filter(b=>!Object.values(modes).some(a=>a[2]===b.text))
  change({mode:m,guide:Object.values(modes).some(a=>a[1]===l.guide)?guide:l.guide,blocks:[...kept,{type,text:task}],cover:l.title?l.cover:m==='practice'?'service':'study'})
 }
 return <><Back dirty={dirty}/><Heading title={l.id?'Upravit přípravu':'Nová výuka'}/>
 <div className="row split wrap editorBar"><Tabs items={['Pohled učitele','Pohled studenta']} active={preview} set={P}/><div className="actions"><button disabled={busy} className="plain" onClick={()=>save('draft')}>Uložit koncept</button><button disabled={busy} className="primary" onClick={()=>save('publish')}>Zveřejnit pro 2. A <ArrowRight/></button></div></div>
 {preview?<><p>Náhled bez uložení odpovědí</p><Activity l={l} preview/></>:<div className="columns editor">
 <section>
 <label>Co dnes chcete učit?<input className="large" placeholder="Název výuky" maxLength={120} value={l.title} onChange={e=>change({title:e.target.value})}/></label>
 <div className="choices">{Object.entries(modes).map(([m,[name]])=><button key={m} aria-pressed={l.mode===m} onClick={()=>m!==l.mode&&mode(m)}>{name}</button>)}</div>
 {field('Cíl výuky','goal',500,true)}
 {field('Postup učitele','guide',1200,true)}
 {l.mode==='practice'&&<Confirm checked={!!l.table} set={table=>change({table})}>Zařadit 3D nácvik prostírání</Confirm>}
 {l.mode==='practice'&&field('BOZP a pracovní pomůcky','safety',1200,true)}
 <div className="sectionTitle"><h2>Aktivita žáka</h2><label className="file"><Plus/>Načíst text<input type="file" accept=".txt" onChange={async e=>{const f=e.target.files[0];if(!f)return;const s=await f.slice(0,12001).text();if(s.length>3000||s.includes('\0'))return setError('Použijte prostý text do 3 000 znaků.');change({blocks:[{type:'note',text:s},...l.blocks]})}}/></label></div>
 {l.blocks.map((b,i)=><div className="block" key={i}><div className="row"><select aria-label={'Druh bloku '+(i+1)} value={b.type} onChange={e=>setBlock(i,{type:e.target.value})}>{Object.entries(blocks).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><Icon label="Nahoru" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp/></Icon><Icon label="Dolů" disabled={i===l.blocks.length-1} onClick={()=>move(i,1)}><ArrowDown/></Icon><Icon label="Odebrat blok" onClick={()=>change({blocks:l.blocks.filter((_,j)=>j!==i)})}><Trash2/></Icon></div>
 <textarea aria-label={'Obsah bloku '+(i+1)} maxLength={3000} placeholder="Pokyny pro žáky…" value={b.text} onChange={e=>setBlock(i,{text:e.target.value})}/></div>)}
 <button className="plain" disabled={l.blocks.length>=24} onClick={()=>change({blocks:[...l.blocks,{type:'question',text:''}]})}><Plus/>Přidat blok</button>
 </section><section>
 <article><h3>2. A · Plán výuky</h3>
 <label>Datum<input type="date" value={l.date} onChange={e=>change({date:e.target.value})}/></label><div className="grid"><label>Začátek<input type="time" value={l.time} onChange={e=>change({time:e.target.value})}/></label><label>Minuty<input type="number" min="5" max="480" value={l.minutes||''} onChange={e=>change({minutes:+e.target.value})}/></label></div>
 {field('Místo','place')}<div className="covers">{covers.map((c,i)=><button key={c} aria-pressed={l.cover===c} aria-label={'Fotografie '+(i+1)} onClick={()=>change({cover:c})}><img src={'/'+c+'.webp'} alt=""/></button>)}</div></article>
 <article><h3>Výsledek a hodnocení</h3><p>{l.mode==='practice'?'Fotografie výkonu a odpovědi':'Písemný výstup'} · Po hodnocení a reflexi se práce uloží do portfolia.</p>
 {field('Kompetence','skill')}{l.criteria.map((c,i)=><label key={i}>Kritérium {i+1}<input maxLength={200} value={c} onChange={e=>change({criteria:l.criteria.map((v,j)=>i===j?e.target.value:v)})}/></label>)}</article>
 </section></div>}
 </>
}
function Detail(){
 const {data,lesson,route,teacher,edit,user,post,toast}=useApp()
 const l=lesson(route.id)
 const [tab,T]=useState(0),[who,W]=useState(people.includes(route.who)?route.who:people.find(id=>waiting(workFor(data,l,id)||{}))||people[0])
 if(!l)return <Back/>
 const w=workFor(data,l,teacher?who:user)
 return <><Back/><Heading title={l.title}>{teacher&&<button className="plain" onClick={()=>edit({...l,id:undefined,published:false,date:today()})}><Copy/>Vytvořit kopii</button>}</Heading>
 {teacher&&<Tabs items={['Pohled učitele','Pohled studenta']} active={tab} set={T}/>}
 {(!teacher||tab===1)?<Activity l={l} w={teacher?undefined:w} preview={teacher}/>:<>
 <div className="columns editor grading"><section>
 <h2>Práce žáků</h2><div className="choices">{people.map(id=><button key={id} onClick={()=>W(id)} aria-pressed={who===id}>{profiles[id].name} · {status[workFor(data,l,id)?.state]||'Zadáno'}</button>)}</div>
 {!w&&<p>Žák zatím neodevzdal práci.</p>}
 {w&&<Review w={w} l={l} key={who+w.state}/>}
 </section><section><Summary l={l}/><article><h3>Postup učitele</h3><p>{l.guide}</p>{l.mode==='practice'&&<p>{l.safety}</p>}<h3>Výstup žáka</h3>{l.table&&<p>3D nácvik prostírání · volitelné procvičení</p>}{l.blocks.filter(b=>b.type!=='note').map((b,i)=><p key={i}>{b.text}</p>)}<h3>Kritéria</h3><p>{l.criteria.join(' · ')}</p><small>Po schválení a reflexi se výsledek propojí s portfoliem.</small></article></section>
 </div></>}
 </>
}
function Summary({l}){return <article className="summary"><Cover l={l}/><small>{modes[l.mode][0]} · {l.skill}</small><h3>{l.title||'Nová výuka'}</h3><p>{l.goal}</p><small>{dates(l.date,false,true)} · {l.time} · {l.minutes} min · {l.place}</small></article>}
function Confirm({checked,set,children}){return <label className="check"><input type="checkbox" checked={checked} onChange={e=>set(e.target.checked)}/>{children}</label>}
function Safety({l,start}){
 const [checked,C]=useState(checks.map(()=>false)),[answer,A]=useState(-1)
 return <article><h2>Než začneš</h2><p>{l.safety}</p>
 <h3>Co uděláš při zjištění závady na pomůcce?</h3>
 {quiz.map((q,i)=><label className="check" key={i}><input type="radio" name="quiz" checked={answer===i} onChange={()=>A(i)}/>{q}</label>)}
 <hr/><h3>Kontrola připravenosti</h3>
 {checks.map((q,i)=><Confirm key={i} checked={checked[i]} set={v=>C(checked.map((a,j)=>j===i?v:a))}>{q}</Confirm>)}
 <p>Digitální příprava nenahrazuje poučení ani dohled na pracovišti. Vyčkej na osobní souhlas vyučujícího.</p>
 <button className="primary" disabled={!checked.every(Boolean)||answer<0} onClick={()=>start({checked,answer})}>Požádat o souhlas</button></article>
}
function Activity({l,w,preview=false}){
 const {post,toast,busy,setError}=useApp()
 const [answers,A]=useState(l.blocks.map((_,i)=>w?.rounds.at(-1)?.answers[i]||'')),[photo,F]=useState(''),[reflect,R]=useState(''),[ok,O]=useState(false),[mock,M]=useState('new')
 const [layout,setLayout]=useState([null,null,null,null])
 const state=preview?mock:w?.state||'new',practical=l.mode==='practice'
 const ready=(!practical&&state==='new')||state==='allowed'||state==='returned'
 const act=(action,payload)=>{
 if(preview){
 if(action==='ready'&&payload.answer!==1)return setError('Zopakuj si, co uděláš při zjištění závady.')
 setError('');M(action==='ready'?'allowed':'submitted');toast('Pouze náhled · bez uložení');return
 }
 post(action,{...payload,id:l.id},()=>{toast('Uloženo');window.scrollTo(0,0)})
 }
 return <div className="columns editor learning"><section>
 {preview&&<p>Pohled studenta · Ukázka bez uložení. Souhlas učitele se v náhledu simuluje.</p>}
 {practical&&state==='new'&&<>{l.blocks.filter(b=>b.type==='note').map((b,i)=><p className="prose" key={i}>{b.text}</p>)}<Safety l={l} start={p=>act('ready',p)}/></>}
 {state==='ready'&&<article><h2>Čekáš na souhlas učitele</h2><p>Začni až po osobním ověření učitelem.</p></article>}
 {state==='submitted'&&<article><h2>Práce odevzdána</h2><p>{preview?'Zkušební průchod je hotový.':'Jakmile učitel práci zkontroluje, uvidíš zde zpětnou vazbu.'}</p>{preview&&<button className="plain" onClick={()=>M('new')}>Projít znovu</button>}</article>}
 {w?.rounds.length>0&&<History l={l} w={w}/>}
 {ready&&l.table&&<Rehearsal layout={layout} set={setLayout}/>}
 {ready&&<><h2>{state==='returned'?'Oprava práce':'Tvoje zadání'}</h2>
 {l.blocks.map((b,i)=><article key={i}><small>{blocks[b.type]}</small><p className="prose">{b.text}</p>{b.type!=='note'&&<textarea placeholder="Tvoje odpověď…" aria-label={'Odpověď '+(i+1)} maxLength={4000} value={answers[i]} onChange={e=>A(answers.map((a,j)=>i===j?e.target.value:a))}/>}</article>)}
 <article><label><Camera/> Fotografie výsledku {practical?'· povinná':'· volitelná'}
 <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
 const f=e.target.files[0];F('');if(!f)return
 if(f.size>4500000){e.target.value='';return setError('Zvol menší fotografii do 4,5 MB.')}
 const fr=new FileReader();fr.onload=()=>F(fr.result);fr.readAsDataURL(f)
 }}/></label><small>Jen ukázkové snímky bez lidí a osobních údajů. JPG, PNG nebo WebP do 4,5 MB.</small>
 {practical&&<button className="link" onClick={async()=>{const r=await fetch('/'+l.cover+'.webp');const fr=new FileReader();fr.onload=()=>F(fr.result);fr.readAsDataURL(await r.blob())}}>Použít ukázkovou fotografii</button>}
 {photo&&<img className="attachment" src={photo} alt="Vybraná ukázka"/>}</article>
 <button disabled={busy} className="primary" onClick={()=>act('submit',{answers,photo,layout})}>Odevzdat práci <ArrowRight/></button></>}
 {state==='approved'&&<article><h2>Reflexe</h2><p>{dates(l.date)} · {l.place} · {l.minutes} min · {l.skill}</p><label>Co se ti povedlo a co příště změníš?<textarea value={reflect} maxLength={2000} onChange={e=>R(e.target.value)}/></label><Confirm checked={ok} set={O}>Potvrzuji správnost záznamu.</Confirm><button disabled={!ok||busy} className="primary" onClick={()=>act('reflect',{reflection:reflect,confirm:ok})}>Uložit do portfolia</button></article>}
 {state==='done'&&<NextStep w={w} l={l}/>}
 </section><section><Summary l={l}/><article><h3>Jak se práce hodnotí</h3>{l.criteria.map((c,i)=><p key={i}>{i+1}. {c} · 1–4 body</p>)}<small>Po schválení práce doplníš reflexi a uložíš výsledek do portfolia.</small></article></section></div>
}
function History({l,w,pin,setPin}){
 return w.rounds.map((r,i)=>{
 const editable=setPin&&!r.review,point=r.review?.pin||(!r.review&&pin)
 return <article key={r.at}><small>Verze {i+1} · {fmt(r.at)}</small>
 {r.practiceScore!==undefined&&<p>Digitální nácvik · správně umístěno {r.practiceScore} ze 4</p>}{r.answers.map((a,j)=>a&&<div key={j}><h3>{l.blocks[j].text}</h3><p className="prose">{a}</p></div>)}
 {r.photo&&<><div className={'pin '+(editable?'mark':'')} onClick={e=>{if(editable){const rect=e.currentTarget.getBoundingClientRect();setPin([(e.clientX-rect.x)/rect.width,(e.clientY-rect.y)/rect.height])}}}><img alt="Výsledek práce" src={picture(r.photo)}/>{point&&<i style={{left:point[0]*100+'%',top:point[1]*100+'%'}}/>}</div>{editable&&(point?<button className="link" onClick={()=>setPin(null)}>Zrušit označení</button>:<small>Klepnutím na fotografii označte detail pro zpětnou vazbu.</small>)}</>}
 {r.review&&<div className="review"><Badge value={r.review.result==='approved'?'Schváleno':'K opravě'}/><p className="prose">{r.review.feedback}</p>{l.criteria.map((c,j)=><small key={j}>{c} · {r.review.scores[j]} / 4</small>)}<small>{profiles.teacher.name} · {fmt(r.review.at)}</small></div>}</article>
 })
}
function Review({l,w}){
 const {post,toast,busy}=useApp()
 const [confirm,C]=useState(false),[feedback,F]=useState(''),[scores,S]=useState([0,0]),[pin,P]=useState(null)
 const act=(action,body)=>post(action,{id:l.id,user:w.user,...body},()=>toast('Uloženo'))
 const review=result=>act('review',{result,feedback,scores,pin,confirm})
 return <><Badge value={w.state}/>
 {w.requested&&<article><h3>BOZP · {fmt(w.requested)}</h3><p>Vstupní otázka zodpovězena správně.</p>{w.checked.map(c=><small key={c}>✓ {c}</small>)}
 {w.allowed?<p>Souhlas vyučujícího · {fmt(w.allowed)}</p>:<><Confirm checked={confirm} set={C}>Osobně jsem ověřila připravenost, poučení a zajištění dohledu.</Confirm><button disabled={!confirm||busy} className="primary" onClick={()=>act('allow',{confirm})}>Povolit výcvik</button></>}</article>}
 <History l={l} w={w} pin={pin} setPin={P}/>
 {w.state==='submitted'&&<article><h2>Hodnocení</h2><small>1 · začíná &nbsp; 2 · s pomocí &nbsp; 3 · samostatně &nbsp; 4 · s jistotou</small>
 {l.criteria.map((c,i)=><div key={i}><h3>{c}</h3><Tabs items={[1,2,3,4]} active={scores[i]-1} set={n=>S(scores.map((s,j)=>i===j?n+1:s))}/></div>)}
 <label>Zpětná vazba<textarea value={feedback} maxLength={2000} onChange={e=>F(e.target.value)}/></label>
 {l.mode==='practice'&&<Confirm checked={confirm} set={C}>Potvrzuji skutečné provedení výkonu.</Confirm>}
 <div className="actions"><button className="plain" disabled={busy} onClick={()=>review('returned')}>Vrátit k opravě</button><button className="primary" disabled={busy} onClick={()=>review('approved')}>Schválit práci</button></div></article>}
 {w.reflection&&<article><h3>Reflexe žáka</h3><p>{w.reflection}</p></article>}</>
}
function NextStep({w,l}){
 const {go}=useApp()
 const scores=w.rounds.at(-1).review.scores
 return <article><h3>Moje reflexe</h3><p>{w.reflection}</p><h3>Další krok</h3><p>{Math.min(...scores)<3?'Procvič si s učitelem kritérium „'+l.criteria[scores.indexOf(Math.min(...scores))]+'“. Zkus postup vysvětlit na druhém příkladu.':'Zvládáš obě kritéria samostatně. Ukaž spolužákovi, jak postup upravíš pro jinou situaci.'}</p><button className="link" onClick={()=>go(3)}>Moje portfolio <ArrowRight/></button></article>
}
function Diary(){
 const {data,lesson,open}=useApp()
 const [tab,T]=useState(0),[from,F]=useState(''),[to,D]=useState('')
 const list=data.lessons.filter(l=>l.mode==='practice').sort(sortLessons)
 const entries=data.works.filter(w=>{const l=lesson(w.lesson);return l.mode==='practice'&&w.state==='done'&&(!from||l.date>=from)&&(!to||l.date<=to)})
 return <><Heading title="Odborný výcvik"/><Tabs items={['Zadání','Deník výcviku']} active={tab} set={T}/>
 {!tab?list.map(l=><LessonRow l={l} full key={l.id}/>):<>
 <h2>Deník výcviku · {profiles[data.user].name}</h2><div className="actions filters"><label>Od<input type="date" value={from} onChange={e=>F(e.target.value)}/></label><label>Do<input type="date" value={to} onChange={e=>D(e.target.value)}/></label><button className="plain" disabled={!entries.length} onClick={()=>window.print()}><Printer/>Tisk / PDF</button></div>
 {!entries.length&&<p>V tomto období zatím nejsou žádné potvrzené výkony. Po hodnocení doplň reflexi.</p>}
 {entries.map(w=>{const l=lesson(w.lesson),r=w.rounds.at(-1);return <article key={l.id}><h2>{l.title}</h2><p>{dates(l.date)} · {l.place} · {l.minutes} min · {l.skill}</p><p>{r.answers.join(' ')}</p><img className="attachment" src={picture(r.photo)} alt="Doklad výkonu"/><p>{profiles.teacher.name} · {fmt(r.review.at)} · {r.review.feedback}</p><p>{l.criteria.map((c,i)=>c+' '+r.review.scores[i]+'/4').join(' · ')}</p><p>Reflexe · {fmt(w.completed)} · {w.reflection}</p><button className="link" onClick={()=>open(l)}>Zobrazit postup <ArrowRight/></button></article>})}</>}
 </>
}
function Portfolio(){
 const {data,lesson,open,go}=useApp()
 const done=data.works.filter(w=>w.state==='done')
 return <><Heading title="Moje portfolio"/><p>{profiles[data.user].name} · {done.length} dokončených prací · Soukromá sbírka</p>
 {!done.length&&<article><h2>První práce v portfoliu</h2><p>Odevzdej zadání, projdi si hodnocení a doplň reflexi. Tady pak najdeš výstup i s potvrzenou kompetencí.</p><button className="primary" onClick={()=>go(1)}>Vybrat zadání</button></article>}
 <div className="gallery">{done.map(w=>{const l=lesson(w.lesson),r=w.rounds.at(-1);return <button key={l.id} className="tile" onClick={()=>open(l)}><img className="cover" src={r.photo?picture(r.photo):'/'+l.cover+'.webp'} alt=""/><small>{l.skill} · {dates(l.date,false,true)}</small><h3>{l.title}<ArrowUpRight/></h3><p>{w.reflection}</p></button>})}</div></>
}
function Career(){
 const {data,lesson,go}=useApp()
 const done=data.works.filter(w=>w.state==='done').map(w=>lesson(w.lesson).skill)
 return <><Heading title="Kariéra"/><p>Prozkoumej obory podle vlastních prací. Přehled je soukromý a vychází z názvů kompetencí.</p>
 {['Koordinátor akcí','Průvodce cestovního ruchu','Vedoucí restaurace'].map((role,i)=><article key={i}><h2>{role}</h2>{[[1,3],[2,4],[0,5]][i].map(j=><button className="listrow" key={j} onClick={()=>go(done.includes(templates[j].skill)?3:1)}><div><b>{templates[j].skill}</b><small>{done.includes(templates[j].skill)?'Doloženo v portfoliu':'Námět k procvičení · '+templates[j].title}</small></div><ChevronRight/></button>)}</article>)}</>
}
function Growth(){
 const {post,data,toast}=useApp(),[goal,G]=useState(''),[proof,P]=useState('')
 return <><Heading title="Můj rozvoj"/><section className="hero"><div><small>ADAPTIO · MIKROLEKCE · 5 MIN</small><h2>Počkejte na odpověď.</h2></div></section>
 <div className="columns editor"><article><h2>Práce s tichem</h2><p>Po otevřené otázce vydržte alespoň tři sekundy. Žáci získají čas uspořádat si myšlenky. Než někoho vyvoláte, nechte všechny napsat první větu odpovědi.</p>
 <label>Můj cíl<input value={goal} placeholder="Čeho si chci všimnout?" maxLength={300} onChange={e=>G(e.target.value)}/></label>
 <h3>Vyzkoušejte si to</h3><p>Položte kolegovi otázku „Jak byste přivítali nespokojeného hosta?“ Odpočítejte tři sekundy a nechte ho domluvit. Postup pak použijte ve třídě.</p>
 <label>Reflexe a důkaz z výuky<textarea value={proof} maxLength={2000} onChange={e=>P(e.target.value)} placeholder="Co se změnilo? Uveďte příklad bez osobních údajů."/></label>
 <button className="primary" onClick={()=>post('growth',{goal,proof},()=>{toast('Uloženo');P('');G('')})}>Uložit do profesního portfolia</button></article><section><h2>Profesní portfolio</h2>{!data.growth.length&&<p>Po mikrolekci sem uložte první postřeh z praxe.</p>}{data.growth.map(r=><article key={r.at}><small>{fmt(r.at)}</small><h3>{r.goal}</h3><p>{r.proof}</p></article>)}</section></div></>
}
createRoot(document.getElementById('root')).render(<App/>)
