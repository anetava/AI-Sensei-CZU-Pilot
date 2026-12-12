import {prepareAssessmentWrite} from '../shared/assessment-document.mjs';
import {overviewMetrics} from './analytics-overview.mjs';
import { collection, getDocs, query, orderBy, where, doc, updateDoc, addDoc, serverTimestamp, limit, writeBatch, runTransaction, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, auth } from '../firebase-init.js';
import { showToast, getCollectionPath } from '../utils/utils.js';

export class ProfessorDataService {
    constructor() {
        this.db = db;
        this.auth = auth;
    }

    // --- PRACTICAL TRAINING ---

    async createPracticalSession(groupId, activeTask = '') {
        if (!this.db || !this.auth.currentUser) return null;
        try {
            const group = doc(this.db,'groups',groupId);
            const newSessionRef = doc(collection(this.db,'practical_sessions'));
            await runTransaction(this.db, async tx => {
                const room = (await tx.get(group)).data();
                if (room?.ownerId !== this.auth.currentUser?.uid) throw Error('Třída se změnila.');
                if (room.activeSessionId) {
                    const previous = doc(this.db,'practical_sessions',room.activeSessionId);
                    const current = (await tx.get(previous)).data();
                    if (current?.status === 'active' && current.groupId === groupId)
                        tx.update(previous,{status:'ended',endedAt:serverTimestamp()});
                }
                tx.set(newSessionRef,{groupId,professorId:room.ownerId,status:'active',task:activeTask,
                    startTime:serverTimestamp(),createdAt:serverTimestamp()});
                tx.set(doc(group,'live_status','current'),{activeSessionId:newSessionRef.id,task:activeTask,status:'active',startTime:serverTimestamp()});
                tx.update(group,{activeSessionId:newSessionRef.id,activeTask,sessionStatus:'active',sessionStartTime:serverTimestamp()});
            });
            return newSessionRef.id;
        } catch (error) {
            console.error(`%c[Tracepoint B] Service Layer: Error creating practical session:`, "color: red; font-weight: bold", error);
            showToast("Chyba při vytváření výcviku.", "error");
            return null;
        }
    }

    async updateActiveTask(sessionId, task) {
        const session=doc(this.db,'practical_sessions',sessionId);
        await runTransaction(this.db,async tx=>{
            const current=(await tx.get(session)).data();
            if (!current || current.status!=='active') throw Error('Výcvik byl ukončen.');
            const group=doc(this.db,'groups',current.groupId);
            const room=(await tx.get(group)).data();
            if (room?.activeSessionId!==sessionId || room.ownerId!==this.auth.currentUser?.uid) throw Error('Výcvik se změnil.');
            tx.update(session,{task});
            tx.update(group,{activeTask:task});
            tx.set(doc(group,'live_status','current'),{task},{merge:true});
        });
    }

    async endPracticalSession(sessionId) {
        if (!this.db) return;
        try {
            const sessionRef = doc(this.db, 'practical_sessions', sessionId);
            await runTransaction(this.db,async tx => {
                const session=(await tx.get(sessionRef)).data();
                if (!session || session.status!=='active') return;
                const group=doc(this.db,'groups',session.groupId);
                const room=(await tx.get(group)).data();
                tx.update(sessionRef,{status:'completed',endTime:serverTimestamp()});
                if (room?.activeSessionId===sessionId) {
                    tx.set(doc(group,'live_status','current'),{status:'ended',activeSessionId:null,task:null},{merge:true});
                    tx.update(group,{sessionStatus:'ended',activeSessionId:null,activeTask:null});
                }
            });
        } catch (error) {
             console.error("Error ending session:", error);
        }
    }

    async getActiveSession(groupId) {
        if (!this.db) return null;
        try {
            const q = query(
                collection(this.db, 'practical_sessions'),
                where('groupId', '==', groupId),
                where('status', '==', 'active'),
                orderBy('startTime', 'desc'),
                limit(1)
            );
            const snapshot = await getDocs(q);
            if (!snapshot.empty) {
                return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
            }
            return null;
        } catch (error) {
             console.error("Error fetching active session:", error);
             return null;
        }
    }

    async getStudentsByGroup(groupId) {
        if (!this.db) return [];
        try {
            const studentsPath = getCollectionPath('users');
            const q = query(
                collection(this.db, studentsPath),
                where('memberOfGroups', 'array-contains', groupId)
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id, name: doc.data().name || doc.data().displayName || doc.data().email || 'Student' }));
        } catch (error) {
            console.error("Error fetching students for group:", error);
            return [];
        }
    }

    async fetchLessonById(id) {
        try {
            if (!this.db) return null;

            const user = this.auth.currentUser;
            if (!user) return null;

            const lessonsPath = getCollectionPath('lessons');
            // Older lesson records may not duplicate their Firestore ID in the payload.
            let record;
            try {
                record = await getDoc(doc(this.db, lessonsPath, id));
            } catch (error) {
                // A missing physical document is hidden by the same rule as a foreign one.
                if (error.code !== 'permission-denied') throw error;
            }
            if (record?.exists() && record.data().ownerId === user.uid) return { ...record.data(), id: record.id };
            const q = query(
                collection(this.db, lessonsPath),
                where('id', '==', id),
                where('ownerId', '==', user.uid)
            );

            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const doc = querySnapshot.docs[0];
                return { ...doc.data(), id: doc.id };
            }
            return null;
        } catch (error) {
            console.warn("Lekcia sa nenašla alebo chýbajú práva:", error);
            return null;
        }
    }

    async createLesson(lessonData) {
        try {
            if (!this.db || !this.auth.currentUser) return null;

            const finalData = {
                ...lessonData,
                ownerId: this.auth.currentUser.uid,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            const newDocRef = doc(collection(this.db, 'lessons'));
            finalData.id = newDocRef.id; // Consistent with LessonEditor

            const {patch,keys}=prepareAssessmentWrite(finalData);
            const batch=writeBatch(this.db);
            batch.set(newDocRef,patch);
            for(const [kind,key] of Object.entries(keys))batch.set(doc(newDocRef,'assessmentKeys',kind),{...key,ownerId:finalData.ownerId});
            await batch.commit();
            return {...finalData,...patch};
        } catch (error) {
            console.error("Error creating lesson:", error);
            showToast("Chyba při vytváření lekce.", "error");
            return null;
        }
    }

    async batchCreateLessons(lessonsDataArray) {
        try {
            if (!this.db || !this.auth.currentUser) return false;
            if (!lessonsDataArray || lessonsDataArray.length === 0) return true;

            const batch = writeBatch(this.db);
            const commonData = {
                ownerId: this.auth.currentUser.uid,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            lessonsDataArray.forEach(data => {
                const newDocRef = doc(collection(this.db, 'lessons'));
                const finalData = {
                    ...data,
                    ...commonData,
                    id: newDocRef.id
                };
                const {patch,keys}=prepareAssessmentWrite(finalData);
                batch.set(newDocRef,patch);
                for(const [kind,key] of Object.entries(keys))batch.set(doc(newDocRef,'assessmentKeys',kind),{...key,ownerId:finalData.ownerId});
            });

            await batch.commit();
            return true;
        } catch (error) {
            console.error("Error creating batch lessons:", error);
            showToast("Chyba při hromadném vytváření.", "error");
            return false;
        }
    }

    async updateLessonSchedule(lessonId, availableFrom, availableUntil) {
        try {
            if (!this.db || !this.auth.currentUser) return false;

            const lessonRef = doc(this.db, 'lessons', lessonId);
            await updateDoc(lessonRef, {
                availableFrom: availableFrom ? new Date(availableFrom) : null,
                availableUntil: availableUntil ? new Date(availableUntil) : null,
                isScheduled: !!availableFrom
            });
            return true;
        } catch (error) {
            console.error("Error updating lesson schedule:", error);
            showToast("Chyba při plánování lekce.", "error");
            return false;
        }
    }

    async ownedClassNames() {
        const owner=this.auth.currentUser?.uid;
        if(!owner)return new Map();
        const snapshot=await getDocs(query(collection(this.db,'groups'),where('ownerId','==',owner)));
        return new Map(snapshot.docs.map(d=>[d.id,d.data().name]));
    }

    async fetchLessons() {
        try {
            if (!this.db) {
                console.warn("DB not ready yet.");
                return [];
            }

            // 1. Čakáme na prihlásenie používateľa
            if (!this.auth.currentUser) {
                console.log("Waiting for user auth...");
                return [];
            }

            // 2. FIX: Pridaný filter 'where', aby sme splnili Security Rules
            // DÔLEŽITÉ: Používame 'ownerId', lebo tak je to v firestore.rules
            const lessonsPath = getCollectionPath('lessons');
            const q = query(
                collection(this.db, lessonsPath),
                where("ownerId", "==", this.auth.currentUser.uid),
                orderBy("createdAt", "desc")
            );

            const querySnapshot = await getDocs(q);
            return querySnapshot.docs.map(doc => ({
                ...doc.data(),
                id: doc.id
            }));

        } catch (error) {
            console.error("Error fetching lessons:", error);

            // 3. Ošetrenie chýbajúceho indexu (časté pri where + orderBy)
            if (error.code === 'failed-precondition') {
                console.warn("⚠️ Chýba index! Otvorte tento odkaz z konzoly prehliadača a vytvorte ho.");
                showToast("Systém: Je potrebné vytvoriť index v databáze (viď konzola).", "warning");
            } else if (error.code === 'permission-denied') {
                showToast("Chyba oprávnení: Nemáte prístup k zoznamu lekcií.", "error");
            } else {
                showToast("Chyba pri načítaní dát.", "error");
            }
            return [];
        }
    }

    async getAdvancedAnalytics() {
        const uid = this.auth.currentUser?.uid;
        if (!uid || !this.db) throw new Error('analytics-unavailable');
        const fetchOwned = async name => {
            const result = await getDocs(query(collection(this.db, getCollectionPath(name)), where('ownerId','==',uid)));
            return result.docs.map(record => record.id);
        };
        const fetchBatches = async (name, field, operator, ids, size) => {
            const queries = [];
            for (let i=0; i<ids.length; i+=size) {
                queries.push(getDocs(query(collection(this.db, getCollectionPath(name)), where(field,operator,ids.slice(i,i+size)))));
            }
            const result = new Map();
            for (const snapshot of await Promise.all(queries)) {
                for (const record of snapshot.docs) result.set(record.id,{...record.data(),id:record.id});
            }
            return Array.from(result.values());
        };
        const [groups,lessons] = await Promise.all([fetchOwned('groups'),fetchOwned('lessons')]);
        const [students,quizzes,tests] = await Promise.all([
            fetchBatches('users','memberOfGroups','array-contains-any',groups,10),
            fetchBatches('quiz_submissions','lessonId','in',lessons,30),
            fetchBatches('test_submissions','lessonId','in',lessons,30)
        ]);
        if (uid!==this.auth.currentUser?.uid) throw new Error('analytics-account-changed');
        return overviewMetrics(students.filter(user=>user.role==='student'),[...quizzes,...tests]);
    }
}
