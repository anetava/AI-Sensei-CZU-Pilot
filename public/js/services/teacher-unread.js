import {collection, onSnapshot, query, where} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth, db} from '../firebase-init.js';
import {watchRosterDocuments} from './learner-roster.js';
import {teachingSignalId} from './teaching-signals.js';

function messageTime(stamp) {
    return stamp?.toMillis?.() ?? (typeof stamp?.seconds==='number' ? stamp.seconds*1000 : Date.parse(stamp) || 0);
}

async function unreadNotice(uid, row) {
    const stamp=row.lastMessageTimestamp;
    const time=messageTime(stamp);
    const messageVersion=[time,stamp?.nanoseconds || 0,time ? '' : row.lastMessage || ''];
    const id=await teachingSignalId([uid,'unread',row.id,messageVersion]);
    return {
        id,time,source:typeof row.studentName==='string' && row.studentName.trim() ? row.studentName.trim().slice(0,150) : 'Student vaší třídy',
        title:'Nepřečtená zpráva od studenta',count:1,priority:'high',
        href:'#student-profile/'+encodeURIComponent(row.id)+'/chat',
        limit:'Podle nepřečtené konverzace studenta z vaší třídy.',
        next:'Otevřete konverzaci a přečtěte si novou zprávu.',
    };
}

// Both entry points consume the same authorized summaries. Message bodies stay in the conversation.
export function watchUnreadConversations(uid, changed, failed) {
    let active=true,stopRows,rosterKey,version=0;
    const current=()=>active && auth.currentUser?.uid===uid;
    const stopGroups=onSnapshot(query(collection(db,'groups'),where('ownerId','==',uid)),snapshot=>{
        if(!current())return;
        const rooms=snapshot.metadata?.fromCache ? [] : snapshot.docs.filter(row=>row.get('ownerId')===uid);
        const ids=[...new Set(rooms.flatMap(row=>row.get('studentIds') ?? row.get('students') ?? []))]
            .filter(id=>typeof id==='string' && id && !id.includes('/')).sort();
        const key=JSON.stringify(ids);
        if(rosterKey===key)return;
        rosterKey=key;version++;stopRows?.();changed([]);
        stopRows=watchRosterDocuments(db,'conversations',ids,async records=>{
            const ticket=++version;
            try {
                const messages=await Promise.all(records.filter(row=>row.professorHasUnread===true).map(row=>unreadNotice(uid,row)));
                if(current() && rosterKey===key && ticket===version)changed(messages.sort((a,b)=>b.time-a.time || a.id.localeCompare(b.id)));
            } catch(error) {
                if(current() && ticket===version)failed(error);
            }
        },error=>{if(current() && rosterKey===key)failed(error);});
    },error=>{
        if(!current())return;
        version++;rosterKey=undefined;stopRows?.();changed([]);failed(error);
    });
    return ()=>{active=false;version++;stopRows?.();stopGroups();};
}
