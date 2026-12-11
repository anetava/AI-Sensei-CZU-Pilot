import { db } from '../firebase-init.js';
import {
    collection,
    addDoc,
    updateDoc,
    doc,
    getDocs,
    getDoc,
    query,
    where,
    orderBy,
    serverTimestamp,
    runTransaction,
    arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { TIMELINE_EVENT_TYPES } from '../shared-constants.js';

function timeMillis(value) {
    return value?.toMillis?.() ?? (typeof value === 'number' ? value : 0);
}

// Preserve previously auto-generated portfolios, including any authored legacy duplicate.
function selectPortfolio(records) {
    const hasWriting = record => [record.selfReflection, ...Object.values(record.swot || {})]
        .some(value => String(value ?? '').trim().length > 0);
    return records.sort((left, right) =>
        Number(hasWriting(right)) - Number(hasWriting(left)) ||
        timeMillis(right.updatedAt) - timeMillis(left.updatedAt) ||
        left.id.localeCompare(right.id)
    )[0] || null;
}

function sameLinks(left = [], right = []) {
    if (left === right) return true;
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    const ids = new Set(left);
    return ids.size === right.length && right.every(id => ids.has(id));
}

export class PracticeService {
    constructor() {
        this.collectionName = 'pedagogical_practice';
    }

    /**
     * Creates a new Observation record.
     * @param {Object} data - Observation data conforming to the schema.
     * @returns {Promise<string>} - The ID of the created document.
     */
    async createObservation(data) {
        try {
            const docRef = await addDoc(collection(db, this.collectionName), {
                ...data,
                type: 'observation',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                timeline: data.timeline || [] // Initialize timeline if not provided
            });
            console.log("Observation created with ID: ", docRef.id);
            return docRef.id;
        } catch (e) {
            console.error("Error creating observation: ", e);
            throw e;
        }
    }

    /**
     * Updates an existing Observation record.
     * @param {string} observationId
     * @param {Object} data
     */
    async updateObservation(observationId, data) {
        try {
            const observationRef = doc(db, this.collectionName, observationId);
            await updateDoc(observationRef, {
                ...data,
                updatedAt: serverTimestamp()
            });
            console.log("Observation updated: ", observationId);
        } catch (e) {
            console.error("Error updating observation: ", e);
            throw e;
        }
    }

    /**
     * Logs a timeline event to an existing observation in real-time.
     * @param {string} observationId
     * @param {string} type - One of TIMELINE_EVENT_TYPES
     * @param {Object} extraData - Optional note or duration
     */
    async logTimelineEvent(observationId, type, extraData = {}) {
        if (!Object.values(TIMELINE_EVENT_TYPES).includes(type)) {
            throw new Error(`Invalid timeline event type: ${type}`);
        }

        const event = {
            type,
            timestamp: Date.now(),
            ...extraData
        };

        try {
            const observationRef = doc(db, this.collectionName, observationId);
            await updateDoc(observationRef, {
                timeline: arrayUnion(event),
                updatedAt: serverTimestamp()
            });

            // Recalculate stats? Or do it on read/analysis.
            // For now, just logging.
            return event;
        } catch (e) {
            console.error("Error logging timeline event: ", e);
            throw e;
        }
    }

    /**
     * Creates a new Analysis record.
     * @param {Object} data - Analysis data.
     */
    async createAnalysis(data) {
        try {
            const docRef = await addDoc(collection(db, this.collectionName), {
                ...data,
                type: 'analysis',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
            return docRef.id;
        } catch (e) {
            console.error("Error creating analysis: ", e);
            throw e;
        }
    }

    async openPortfolio(studentId) {
        const records = collection(db, this.collectionName);
        const snapshot = await getDocs(query(records, where('studentId', '==', studentId)));
        const rows = snapshot.docs.map(record => ({ ...record.data(), id: record.id }));
        const newestFirst = (left, right) =>
            timeMillis(right.createdAt) - timeMillis(left.createdAt) || right.id.localeCompare(left.id);
        const observations = rows.filter(row => row.type === 'observation').sort(newestFirst);
        const analyses = rows.filter(row => row.type === 'analysis').sort(newestFirst);
        let portfolio = selectPortfolio(rows.filter(row => row.type === 'portfolio'));
        // An offline cache can omit records. Only a server snapshot may initialize a portfolio or reconcile links.
        if (snapshot.metadata?.fromCache) {
            if (!portfolio) throw new Error('První otevření portfolia vyžaduje připojení.');
            return { portfolio, observations, analyses };
        }
        const links = {
            linkedObservationIds: observations.map(item => item.id),
            linkedAnalysisIds: analyses.map(item => item.id)
        };
        const matchingLinks = (left, right) => Object.keys(links).every(key => sameLinks(left[key], right[key]));

        if (!portfolio || !matchingLinks(portfolio, links)) {
            const id = portfolio?.id || 'portfolio_' + studentId.replaceAll('~', '~0').replaceAll('/', '~1');
            const target = doc(records, id);
            portfolio = await runTransaction(db, async transaction => {
                const current = await transaction.get(target);
                if (current.exists()) {
                    const data = current.data();
                    if (data.type !== 'portfolio' || data.studentId !== studentId) {
                        throw new Error('Záznam neodpovídá otevřenému portfoliu.');
                    }
                    // If another opener already synchronized newer links, keep its version.
                    if (portfolio && matchingLinks(data, portfolio) && !matchingLinks(data, links)) {
                        transaction.update(target, { ...links, updatedAt: serverTimestamp() });
                        return { ...data, ...links, id };
                    }
                    return { ...data, id };
                }
                if (portfolio) throw new Error('Portfolio bylo mezitím odstraněno.');
                const data = { studentId, type: 'portfolio', ...links, swot: { strengths: [], weaknesses: [] }, selfReflection: '' };
                transaction.set(target, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
                return { ...data, id };
            });
        }
        return { portfolio, observations, analyses };
    }

    async generatePortfolio(studentId) {
        const { portfolio } = await this.openPortfolio(studentId);
        return portfolio.id;
    }

    /**
     * Fetches all observations for a student.
     * @param {string} studentId
     */
    async getObservations(studentId) {
        const q = query(
            collection(db, this.collectionName),
            where('studentId', '==', studentId),
            where('type', '==', 'observation'),
            orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    /**
     * Fetches all analyses for a student.
     * @param {string} studentId
     */
    async getAnalyses(studentId) {
        const q = query(
            collection(db, this.collectionName),
            where('studentId', '==', studentId),
            where('type', '==', 'analysis'),
            orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    /**
     * Fetches the portfolio for a student.
     * @param {string} studentId
     */
    async getPortfolio(studentId) {
        const q = query(
            collection(db, this.collectionName),
            where('studentId', '==', studentId),
            where('type', '==', 'portfolio')
        );
        const snapshot = await getDocs(q);
        return selectPortfolio(snapshot.docs.map(record => ({ ...record.data(), id: record.id })));
    }

    /**
     * Fetches an analysis document by its ID.
     * @param {string} id - The ID of the analysis document.
     */
    async getAnalysis(id) {
        try {
            const docRef = doc(db, this.collectionName, id);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                // We check type just to be safe, though ID is unique
                const data = docSnap.data();
                if (data.type === 'analysis') {
                    return { id: docSnap.id, ...data };
                }
            }
            return null;
        } catch (e) {
            console.error("Error fetching analysis: ", e);
            throw e;
        }
    }

    /**
     * Updates an existing Analysis record.
     * @param {string} id
     * @param {Object} data
     */
    async updateAnalysis(id, data) {
        try {
            const docRef = doc(db, this.collectionName, id);
            await updateDoc(docRef, {
                ...data,
                updatedAt: serverTimestamp()
            });
            console.log("Analysis updated: ", id);
        } catch (e) {
            console.error("Error updating analysis: ", e);
            throw e;
        }
    }

    /**
     * Updates an existing Portfolio record.
     * @param {string} id
     * @param {Object} data
     */
    async updatePortfolio(id, data) {
        try {
            const docRef = doc(db, this.collectionName, id);
            await updateDoc(docRef, {
                ...data,
                updatedAt: serverTimestamp()
            });
            console.log("Portfolio updated: ", id);
        } catch (e) {
            console.error("Error updating portfolio: ", e);
            throw e;
        }
    }

    /**
     * Analyzes a pedagogical goal for active vs passive verbs.
     * @param {string} text - The goal text.
     * @returns {Object} - Analysis result { valid: boolean, feedback: string, passiveVerbs: string[] }
     */
    analyzeGoal(text) {
        if (!text) return { valid: false, feedback: "Text chybí.", passiveVerbs: [] };

        const passiveVerbs = ['rozumět', 'vědět', 'chápat', 'znát', 'osvojit si', 'porozumět', 'naučit se'];
        const activeVerbsSuggestions = ['popsat', 'vysvětlit', 'navrhnout', 'analyzovat', 'aplikovat', 'demonstrovat', 'vytvořit'];

        const lowerText = text.toLowerCase();
        const foundPassive = passiveVerbs.filter(verb => lowerText.includes(verb));

        if (foundPassive.length > 0) {
            return {
                valid: false,
                feedback: `Pozor: Nalezená pasivní slovesa: '${foundPassive.join(", ")}'. Tato slovesa nejsou měřitelná. Zkuste místo nich použít aktivní slovesa, např.: ${activeVerbsSuggestions.join(", ")}.`,
                passiveVerbs: foundPassive
            };
        }

        return {
            valid: true,
            feedback: "Výborně! Cíl je formulován pomocí aktivních sloves.",
            passiveVerbs: []
        };
    }
}
