import {collection,doc,getDoc,onSnapshot,orderBy,query,runTransaction,where} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export async function consultationSchool(db, teacher, student) {
    const actor=await getDoc(doc(db,'users',teacher));
    // The inbox was stamped by the server, including for teachers working at several schools.
    try {
        const inbox=await getDoc(doc(db,'conversations',student));
        if(inbox.get('institutionId'))return inbox.get('institutionId');
    } catch(error) {
        if(error.code!=='permission-denied')throw error;
    }
    const schools=actor.get('institutionIds') || [];
    if(actor.get('institutionId'))return actor.get('institutionId');
    if(schools.length>1)throw Error('Vyberte instituci pro tuto konzultaci.');
    return schools[0] || '';
}
function stamp(value) { return value?.toMillis?.() ?? (value?.seconds ? value.seconds*1000 : Date.parse(value) || 0); }

export function watchTeacherConsultation(db, teacher, student, isCurrent, changed, failed) {
    let stop,active=true,lastSeen='';
    const current=()=>active && isCurrent();
    const ref=doc(db,'conversations',student);
    async function acknowledge(rows) {
        const last=rows.at(-1);
        if(!last || last.sender!=='student' || last.id===lastSeen || !current())return;
        await runTransaction(db,async tx=>{
            const inbox=await tx.get(ref);
            if(!current() || !inbox.exists() || !inbox.get('professorHasUnread'))return;
            const latest=inbox.get('lastMessageId');
            const same=latest ? latest===last.id : last.text===inbox.get('lastMessage') &&
                stamp(last.timestamp)>0 && stamp(last.timestamp)===stamp(inbox.get('lastMessageTimestamp'));
            if(same)tx.update(ref,{professorHasUnread:false});
        });
        if(current())lastSeen=last.id;
    }
    consultationSchool(db,teacher,student).then(school=>{
        if(!current())return;
        const messages=collection(ref,'messages');
        const source=school ? query(messages,where('type','==','professor'),where('institutionId','==',school)) :
            query(messages,orderBy('timestamp'));
        stop=onSnapshot(source,{includeMetadataChanges:true},snapshot=>{
            if(!current())return;
            if(snapshot.metadata?.fromCache){changed([]);return;}
            const rows=snapshot.docs.map(item=>({...item.data(),id:item.id}))
                .filter(row=>row.type!=='ai' && row.sender!=='ai' && row.type!=='mission')
                .sort((a,b)=>stamp(a.timestamp)-stamp(b.timestamp) || a.id.localeCompare(b.id));
            changed(rows);
            // Reading remains available if a parallel membership update prevents the receipt.
            acknowledge(rows).catch(()=>{});
        },error=>{if(current()){changed([]);failed(error);}});
    }).catch(error=>{if(current()){changed([]);failed(error);}});
    return ()=>{active=false;stop?.();};
}
