// Run only with the same local Firestore emulator used for the school pilot.
const {createRequire}=require('node:module');
const {join}=require('node:path');
const localRequire=createRequire(join(__dirname,'../functions/package.json'));
const {initializeApp,deleteApp}=localRequire('firebase-admin/app');
const {getFirestore}=localRequire('firebase-admin/firestore');
const {setTimeout:wait}=require('node:timers/promises');
const host=process.env.FIRESTORE_EMULATOR_HOST||'',projectId=process.env.GCLOUD_PROJECT||'';
if(!/^127\.0\.0\.1:\d+$/.test(host)||!/^demo-ante-[a-z-]+$/.test(projectId))throw Error('Use an isolated local ANTE emulator.');
process.env.ANTE_SYNTHETIC_TALENT='true';
const app=initializeApp({projectId});
const {runStudioCommand}=require('../functions/lib/studio-gateway.js');
async function tick(){
  const db=getFirestore(app),actors=await db.collection('careerTestActors').where('role','==','candidate').get();
  for(const candidate of actors.docs){
    if(candidate.get('adult')!==true||candidate.get('synthetic')!==true)continue;
    await runStudioCommand({auth:{uid:candidate.id,token:{}},data:{action:'scheduled'}},db,'talent');
  }
}
async function run(){
  try{do{await tick();if(!process.argv.includes('--watch'))break;await wait(60000);}while(true);}
  finally{await deleteApp(app);}
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
