import {writeLessonFields,readAssessmentKey,protectPublishedAssessments} from '../../services/lesson-assessment-keys.js';
import {assessmentPayload,restoreAssessment,unprotectedAssessments} from '../../shared/assessment-document.mjs';
import '../../components/teaching-composition.js';
import {designFor, publicBlocks, takeAuthoringIntent} from '../../shared/teaching-composition.mjs';
import '../../components/module-guide.js';
import {lessonEditorGuide, materialAction, materialTypes, hasMaterial} from '../../shared/journeys/lessons.mjs';
import { html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { BaseView } from './base-view.js';
import { doc, getDoc, updateDoc, setDoc, collection, getDocs, where, query, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, getDownloadURL, uploadString } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { db, auth, functions, storage } from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { translationService } from '../../utils/translation-service.js';
import { callGenerateContent, callGenerateImage } from '../../gemini-api.js';

// Imports of all editors
import './editor/editor-view-text.js';
import './editor/editor-method-scenario.js';
import {methodText} from '../../pedagogy/method-ui.js';
import './editor/editor-view-presentation.js';
import './editor/editor-view-quiz.js';
import './editor/editor-view-test.js';
import './editor/editor-view-post.js';
import './editor/editor-view-ai.js';
import './editor/editor-view-video.js';
import './editor/editor-view-comic.js';
import './editor/editor-view-flashcards.js';
import './editor/editor-view-mindmap.js';
import './editor/editor-view-audio.js';
import './editor/editor-view-whiteboard.js';
import './editor/editor-view-mission.js';
import './editor/ai-generator-panel.js';
import './editor/professor-header-editor.js';

import { processFileForRAG, uploadMultipleFiles, uploadSingleFile, renderMediaLibraryFiles, getSelectedFiles, clearSelectedFiles } from '../../utils/upload-handler.js';

// Reopening a lesson while its previous write is still in flight reuses that writer.
const unfinishedWrites = new Map();

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- HELPER: Deep Sanitize for Firestore ---
function deepSanitize(obj) {
    if (obj === undefined) return null;
    if (obj === null || typeof obj !== 'object') return obj;

    if (Array.isArray(obj)) {
        return obj.map(deepSanitize);
    }

    const newObj = {};
    for (const key in obj) {
        const val = deepSanitize(obj[key]);
        if (val !== undefined) {
            newObj[key] = val;
        }
    }
    return newObj;
}

// --- HELPER: Retry Logic for AI calls ---
async function callWithRetry(fn, args = [], retries = 3, delayTime = 2000) {
    for (let i = 0; i < retries; i++) {
        try {
            return await fn(...args);
        } catch (error) {
            if (error.message && (error.message.includes('INVALID_ARGUMENT') || error.message.includes('safety'))) {
                throw error;
            }
            
            console.warn(`Attempt ${i + 1} failed:`, error);
            if (i === retries - 1) throw error;
            await delay(delayTime);
        }
    }
}

export class LessonEditor extends BaseView {
  static properties = {
    lesson: { type: Object },
    isSaving: { type: Boolean },
    _isLoading: { state: true, type: Boolean },
    _selectedClassIds: { state: true, type: Array },
    _availableClasses: { state: true, type: Array },
    _availableSubjects: { state: true, type: Array },
    _showDeleteConfirm: { state: true, type: Boolean },
    _uploading: { state: true },
    _processingRAG: { state: true },
    _uploadedFiles: { state: true, type: Array },
    _wizardMode: { state: true, type: Boolean },
    focusMode: { type: Boolean, reflect: true, attribute: 'focus-mode' },
    _activeTool: { state: true, type: String },
    _isGenerating: { state: true, type: Boolean },
    _magicStatus: { state: true, type: String },
    _longLoading: { state: true, type: Boolean },
    _protectingAssessments: { state: true }
  };

  constructor() {
    super();
    this.lesson = null;
    this.isSaving = false;
    this._isLoading = false;
    this._selectedClassIds = [];
    this._availableClasses = [];
    this._availableSubjects = [];
    this._showDeleteConfirm = false;
    this._uploading = false;
    this._processingRAG = false;
    this._uploadedFiles = [];
    this._unsubscribe = null;
    this._authUnsubscribe = null;
    this._magicUnsubscribe = null;
    this.focusMode = false;
    this._wizardMode = true;
    this._activeTool = null;
    this._isGenerating = false;
    this._magicStatus = '';
    this._loadingTimeout = null;
    this._editSession = null;
    this._saveFailed = false;
  }

  createRenderRoot() { return this; } // Light DOM enabled

  _isActive(session) {
      return !!session && this.isConnected && this._editSession === session &&
          auth.currentUser?.uid === session.uid && (this.lesson?.id || null) === session.id &&
          (session.id || this.lesson?.createdAt === session.draftStamp);
  }

  _sessionForLesson() {
      if (this._isActive(this._editSession)) return this._editSession;
      const previous = this._editSession;
      this._editSession = null;
      if (previous?.id) this._finishSession(previous);
      this._magicUnsubscribe?.();
      this._magicUnsubscribe = null;
      this._activeTool = null;
      this._isLoading = false;
      this._uploading = false;
      this._processingRAG = false;
      this._saveFailed = false;
      this.isSaving = false;
      if (!this.lesson || !auth.currentUser || !this.isConnected ||
          (this.lesson.ownerId && this.lesson.ownerId !== auth.currentUser.uid)) return null;
      const id = this.lesson.id || null;
      const uid = auth.currentUser.uid;
      const key = id ? JSON.stringify([uid, id]) : null;
      this._editSession = unfinishedWrites.get(key) || {
          id, uid, key, draftStamp: this.lesson.createdAt,
          pending: {}, writing: {}, timer: null, task: null, creating: null
      };
      this._editSession.editor = this;
      this._editSession.keys ||= {};
      this._editSession.expected ||= Object.fromEntries(['quiz','test'].map(kind=>[kind,this.lesson[kind+'KeyRevision']||null]));
      this.isSaving = !!this._editSession.task;
      if (id && !this.isSaving && Object.keys(this._editSession.pending).length) {
          this._saveFailed = true;
      }
      return this._editSession;
  }

  willUpdate(changedProperties) {
      if (changedProperties.has('lesson')) {
          const session = this._sessionForLesson();
          // A parent refresh may race an outstanding write. Only keep locally edited fields
          // from this document and account. Explicit empty values are meaningful edits.
          if (session && (Object.keys(session.pending).length || Object.keys(session.writing).length)) {
              this.lesson = { ...this.lesson, ...session.writing, ...session.pending };
          }
      }
      super.willUpdate(changedProperties);
  }

  updated(changedProperties) {
    if (this.lesson && this._loadingTimeout) {
        clearTimeout(this._loadingTimeout);
        this._loadingTimeout = null;
    }

    if (changedProperties.has('lesson')) {
        const oldLesson = changedProperties.get('lesson');
        const newLesson = this.lesson;

        if (this.lesson) {
            this._longLoading = false;
            if (this._loadingTimeout) {
                clearTimeout(this._loadingTimeout);
                this._loadingTimeout = null;
            }
        }

        if (newLesson && newLesson.id) {
            this._selectedClassIds = newLesson.assignedToGroups || [];
            this._uploadedFiles = newLesson.files || [];

            const isSameLesson = oldLesson && newLesson && oldLesson.id === newLesson.id;

            if (!isSameLesson) {
                this._wizardMode = false;
                const intent=takeAuthoringIntent(auth.currentUser?.uid,'lesson-editor/'+newLesson.id);
                if(intent?.kind==='test')this._openTool('test');
            }
        } else {
            const isForceReset = newLesson && newLesson._forceReset;
            const isIntentOrEmpty = !newLesson || !newLesson.createdAt;

            if (isForceReset || isIntentOrEmpty) {
                this._selectedClassIds = [];
                this._uploadedFiles = [];
                this._initNewLesson();
            }
        }

        if (this.lesson && this.lesson.magicStatus === 'generating') {
            this._startMagicListener();
        }
    }
  }

  async connectedCallback() {
      super.connectedCallback();
      this.addEventListener('publish-changed', this._handlePublishChanged);
      this._unsubscribe = translationService.subscribe(() => this.requestUpdate());

      this._authUnsubscribe = auth.onAuthStateChanged(async (user) => {
          if (this._editSession && this._editSession.uid !== user?.uid) {
              this._availableClasses = [];
              this._availableSubjects = [];
              this.lesson = null;
              this._sessionForLesson();
          }
          if (user) {
              await Promise.all([
                  this._fetchAvailableClasses(),
                  this._fetchAvailableSubjects()
              ]);
          } else {
             this._availableClasses = [];
             this._availableSubjects = [];
          }
      });

      // Safety guard: if lesson is not initialized within 3s, force a new draft
      this._loadingTimeout = setTimeout(() => {
          if (!this.lesson) {
              console.warn("Lesson initialization timed out, forcing draft mode.");
              this._initNewLesson();
          }
      }, 3000);

      if (!this.lesson) {
          this._initNewLesson();
      } else if (this.lesson.id) {
          this._wizardMode = false;
      }
  }

  disconnectedCallback() {
      super.disconnectedCallback();
      this.removeEventListener('publish-changed', this._handlePublishChanged);
      if (this._unsubscribe) this._unsubscribe();
      if (this._authUnsubscribe) this._authUnsubscribe();
      this._magicUnsubscribe?.();
      this._magicUnsubscribe = null;
      const previous = this._editSession;
      this._editSession = null;
      if (previous?.id) this._finishSession(previous);
      if (this._loadingTimeout) clearTimeout(this._loadingTimeout);
  }

  _finishSession(session) {
      clearTimeout(session.timer);
      if (session.editor === this) session.editor = null;
      if (session.uid === auth.currentUser?.uid) {
          this._flush(session).catch(() => {});
      } else {
          session.pending = {};
          if (unfinishedWrites.get(session.key) === session) unfinishedWrites.delete(session.key);
      }
  }

  _handleLessonUpdatedEvent(e) {
      e.stopPropagation();
      if (e.currentTarget.lesson?.id !== this.lesson?.id) return;
      this._applyPatch(e.detail?.partial || e.detail);
  }

  _notifyParent(detail, type = 'lesson-updated') {
      // Only the active editor can update the router's cached lesson.
      const creating = type === 'lesson-saved' && location.hash === '#editor';
      if (!creating && location.hash !== '#editor/' + encodeURIComponent(detail.id)) return;
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  _applyPatch(fields, immediate = false) {
      const session = this._sessionForLesson();
      if (!session || !fields) return;
      // Identity and ownership come from the document, never a tool event.
      const { id, ownerId, createdAt, updatedAt, ...changes } = fields;
      const patch = deepSanitize(changes);
      if (!Object.keys(patch).length) return;
      this.lesson = { ...this.lesson, ...patch };
      session.pending = { ...session.pending, ...patch };
      if (!session.id) return;
      unfinishedWrites.set(session.key, session);
      this._notifyParent({ id: session.id, ...patch });
      this._saveFailed = false;
      this.isSaving = true;
      clearTimeout(session.timer);
      if (immediate) return this._flush(session);
      session.timer = setTimeout(() => this._flush(session).catch(() => {}), 2000);
  }

  _flush(session) {
      clearTimeout(session.timer);
      if (session.task) return session.task;
      if (!session.id || !Object.keys(session.pending).length) return Promise.resolve();
      const write = async () => {
          while (Object.keys(session.pending).length) {
              if (auth.currentUser?.uid !== session.uid) {
                  session.pending = {};
                  return;
              }
              session.writing = session.pending;
              session.pending = {};
              try {
                  const privateKeys=await writeLessonFields(doc(db,'lessons',session.id),{
                      ...session.writing,updatedAt:new Date().toISOString()
                  },session.uid,{expected:session.expected});
                  this._rememberAssessmentKeys(session,privateKeys);
              } catch (error) {
                  if (auth.currentUser?.uid === session.uid) {
                      session.pending = { ...session.writing, ...session.pending };
                      if (session.editor?._isActive(session)) {
                          session.editor._saveFailed = true;
                          showToast(error?.message||translationService.t('common.error'), true);
                      }
                  }
                  throw error;
              } finally {
                  session.writing = {};
              }
          }
      };
      session.task = write().finally(() => {
          session.task = null;
          if (!Object.keys(session.pending).length && unfinishedWrites.get(session.key) === session) {
              unfinishedWrites.delete(session.key);
          }
          if (session.editor?._isActive(session)) {
              session.editor.isSaving = false;
              session.editor.requestUpdate();
          }
      });
      return session.task;
  }

  _handlePublishChanged(e) {
      const isPublished = e.detail.isPublished;
      this._applyPatch({ isPublished, status: isPublished ? 'published' : 'draft' }, true)?.catch(() => {});
  }

  _initNewLesson() {
      const intent = this.lesson?.intent || null;

      // Check for global files from Dashboard upload
      const globalFiles = getSelectedFiles();
      let initialFiles = [];

      if (globalFiles && globalFiles.length > 0) {
          initialFiles = globalFiles.map(f => ({
              id: f.id || 'unknown',
              name: f.name,
              url: '',
              storagePath: f.fullPath,
              uploadedAt: new Date().toISOString()
          }));
          // Clear global files so they don't duplicate if called again
          clearSelectedFiles();
      }

      this.lesson = {
          title: '',
          subject: '',
          topic: '',
          contentType: 'text',
          content: { blocks: [] },
          assignedToGroups: [],
          status: 'draft',
          isPublished: false,
          files: initialFiles,
          createdAt: new Date().toISOString(),
          intent: intent || null
      };

      this._uploadedFiles = initialFiles;
      this._wizardMode = true;
      this._activeTool = null;
      this.requestUpdate();

      if (initialFiles.length > 0) {
          showToast(translationService.t('professor.editor.library_files_added', { count: initialFiles.length }));
      }
  }

  async _fetchAvailableClasses() {
      try {
          const user = auth.currentUser;
          if (!user) return;

          const q = query(collection(db, 'groups'), where('ownerId', '==', user.uid));
          const querySnapshot = await getDocs(q);
          if (!this.isConnected || auth.currentUser?.uid !== user.uid) return;
          this._availableClasses = querySnapshot.docs.map(doc => ({
              id: doc.id,
              ...doc.data()
          }));
      } catch (error) {
          console.error("Error fetching classes:", error);
          showToast(translationService.t('professor.error_create_class'), true);
      }
  }

  async _fetchAvailableSubjects() {
      try {
          const user = auth.currentUser;
          if (!user) return;

          const q = query(collection(db, 'lessons'), where('ownerId', '==', user.uid));
          const querySnapshot = await getDocs(q);
          if (!this.isConnected || auth.currentUser?.uid !== user.uid) return;
          const subjects = new Set();
          querySnapshot.docs.forEach(doc => {
              const data = doc.data();
              if (data.subject) subjects.add(data.subject);
          });
          this._availableSubjects = Array.from(subjects).sort();
      } catch (e) {
          console.error("Error fetching subjects", e);
      }
  }

  async _handleSave() {
      const session = this._sessionForLesson();
      if (!session) throw new Error(translationService.t('media.login_required'));
      if (session.id) {
          this._saveFailed = false;
          this.isSaving = true;
          try {
              await this._flush(session);
          } finally {
              if (this._isActive(session)) this.isSaving = false;
          }
          return this._isActive(session) ? session.id : null;
      }
      if (!this.lesson.title && this._wizardMode) return null;
      if (session.creating) return session.creating;
      const newRef = doc(collection(db, 'lessons'));
      const timestamp = new Date().toISOString();
      const data = deepSanitize({
          ...this.lesson, id: newRef.id, ownerId: session.uid,
          title: this.lesson.title || translationService.t('lesson.new'),
          language: translationService.currentLanguage || 'cs', createdAt: timestamp, updatedAt: timestamp
      });
      session.pending = {};
      this.isSaving = true;
      session.creating = (async () => {
          try {
              const privateKeys=await writeLessonFields(newRef,data,session.uid,{create:true});
              this._rememberAssessmentKeys(session,privateKeys);
              const active = this._isActive(session);
              session.id = newRef.id;
              session.key = JSON.stringify([session.uid, session.id]);
              if (Object.keys(session.pending).length) unfinishedWrites.set(session.key, session);
              if (active) {
                  this.lesson = { ...data, ...session.pending };
                  this._notifyParent(this.lesson, 'lesson-saved');
              }
              await this._flush(session);
              if (!this._isActive(session)) return null;
              showToast(translationService.t('common.saved'));
              return session.id;
          } catch (error) {
              if (this._isActive(session)) {
                  this._saveFailed = true;
                  showToast(translationService.t('common.error'), true);
              }
              throw error;
          } finally {
              session.creating = null;
              if (this._isActive(session)) this.isSaving = false;
          }
      })();
      return session.creating;
  }

  _rememberAssessmentKeys(session,keys) {
      const revisions={};
      for(const [kind,key] of Object.entries(keys)){
          session.keys[kind]=key;
          session.expected[kind]=key.revision;
          revisions[kind+'KeyRevision']=key.revision;
      }
      if(Object.keys(revisions).length && this._isActive(session)){
          this.lesson={...this.lesson,...revisions};
          if(session.id)this._notifyParent({id:session.id,...revisions});
      }
  }

  async _openTool(kind) {
      if(!['quiz','test'].includes(kind)) {this._activeTool=kind;return;}
      const session=this._sessionForLesson();
      if(!session)return;
      const revision=this.lesson[kind+'KeyRevision']||session.expected[kind];
      const raw=assessmentPayload(this.lesson,kind);
      if(revision){
          try{
              const cached=session.keys[kind];
              const key=cached?.revision===revision?cached:await readAssessmentKey(session.id,kind);
              if(!this._isActive(session))return;
              const latest=this.lesson[kind+'KeyRevision']||session.expected[kind];
              if(latest!==revision || key?.revision!==revision)throw Error();
              this.lesson={...this.lesson,[kind]:restoreAssessment(assessmentPayload(this.lesson,kind),key,revision)};
              session.keys[kind]=key;
              session.expected[kind]=revision;
          }catch{
              if(this._isActive(session))showToast('Soukromý klíč se nepodařilo načíst. Otevřete aktuální verzi otázek.',true);
              return;
          }
      }else if(raw!=null){
          this.lesson={...this.lesson,[kind]:raw};
      }
      this._activeTool=kind;
  }

  async _protectAssessmentKeys(){
      const session=this._sessionForLesson();
      if(!session?.id||this.isSaving||this._protectingAssessments===session)return;
      this._protectingAssessments=session;
      const english=translationService.currentLanguage==='en';
      try{
          await this._flush(session);
          const {keys,assessmentFields}=await protectPublishedAssessments(doc(db,'lessons',session.id),session.uid);
          if(!this._isActive(session))return;
          const changes={...assessmentFields,...session.writing,...session.pending};
          Object.assign(session.keys,keys);
          for(const kind of ['quiz','test']){
              session.expected[kind]=assessmentFields[kind+'KeyRevision']||null;
          }
          this.lesson={...this.lesson,...changes};
          this._notifyParent({id:session.id,...changes});
          showToast(english?'Answer keys are stored separately.':'Klíče jsou uložené odděleně.');
      }catch(error){
          if(this._isActive(session))showToast(english?'Could not separate the keys. Check the questions and try again.':error.message,true);
      }finally{
          if(this._protectingAssessments===session)this._protectingAssessments=null;
      }
  }

  _renderAssessmentProtection(){
      const lesson=this.lesson;
      if(!lesson.id||!lesson.isPublished||lesson.ownerId!==auth.currentUser?.uid||!unprotectedAssessments(lesson).length)return nothing;
      const english=translationService.currentLanguage==='en';
      const busy=this._protectingAssessments===this._editSession;
      return html`
          <section aria-label=${english?'Assessment answer keys':'Klíče k hodnocení'} class="ante-assessment-keys">
              <p>${english
                  ?'This lesson still includes answer keys in its published questions. Store them separately to restrict access to the author.'
                  :'Tato lekce má klíče k hodnocení stále ve zveřejněném zadání. Oddělte je, aby k nim měl přístup pouze autor.'}</p>
              <button type="button" ?disabled=${busy||this.isSaving} @click=${this._protectAssessmentKeys}>
                  ${busy?(english?'Separating keys…':'Odděluji klíče…'):(english?'Separate answer keys':'Oddělit klíče k hodnocení')}
              </button>
          </section>`;
  }

  _handleBackToHub() {
      this._activeTool = null;
      this.requestUpdate();
  }

  _handleBackClick() {
      if (this._activeTool) {
          this._handleBackToHub();
          return;
      }
      if (this._wizardMode) {
          this.dispatchEvent(new CustomEvent('navigate', {
              detail: { view: 'dashboard' },
              bubbles: true,
              composed: true
          }));
          return;
      }
      this.dispatchEvent(new CustomEvent('editor-exit', {
          detail: { view: 'library' },
          bubbles: true,
          composed: true
      }));
  }

  _handleClassToggle(classId) {
      const idStr = String(classId);
      const currentIds = (this.lesson?.assignedToGroups || []).map(String);
      const assignedToGroups = currentIds.includes(idStr) ? currentIds.filter(id => id !== idStr) : [...currentIds, idStr];
      this._selectedClassIds = assignedToGroups;
      this._applyPatch({ assignedToGroups }, true)?.catch(() => {});
  }

  async _handleFilesSelected(e) {
      const allFiles = Array.from(e.target.files);
      if (allFiles.length === 0) return;

      const files = allFiles.filter(f => f.name.toLowerCase().endsWith('.pdf'));
      if (files.length !== allFiles.length) {
          showToast(translationService.t('professor.editor.pdf_only') || 'Only PDF files are allowed.', true);
      }
      if (files.length === 0) {
          e.target.value = '';
          return;
      }

      if (!this.lesson.title) {
          showToast(translationService.t('professor.editor.title_required'), true);
          e.target.value = '';
          return;
      }

      const session = this._sessionForLesson();
      if (!session) return;
      if (!this.lesson.id) {
          showToast(translationService.t('lesson.draft_creating'), false);
          try {
              if (!await this._handleSave()) return;
          } catch (err) {
              console.error("Auto-save failed before upload", err);
              e.target.value = '';
              return;
          }
      }

      this._uploading = true;
      try {
          const user = auth.currentUser;
          if (!user) throw new Error(translationService.t('media.login_required'));

          const courseId = user.uid;

          const uploadResult = await uploadMultipleFiles(files, courseId, (progress) => {
              console.log('Upload progress:', progress);
          });

          if (!this._isActive(session)) return;
          const newFiles = uploadResult.successful.map(f => ({
              id: f.fileId,
              name: f.fileName,
              url: f.url,
              storagePath: f.storagePath,
              uploadedAt: new Date().toISOString()
          }));

          this._uploadedFiles = [...this._uploadedFiles, ...newFiles];
          await this._applyPatch({ files: this._uploadedFiles }, true);
          if (!this._isActive(session)) return;

          if (uploadResult.failed.length) {
              showToast(uploadResult.failed.map(({file,error}) => file.name + ' · ' + error.message).join(' / '), true);
          }
          if (typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__) {
              if (newFiles.length) showToast(translationService.t('media.local_files'));
              return;
          }
          this._processingRAG = true;
          for (const file of newFiles) {
              if (!this._isActive(session)) return;
              if (file.name.toLowerCase().endsWith('.pdf') || file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.docx')) {
                  try {
                        await processFileForRAG(file.id);
                        showToast(`${translationService.t('common.success')}: ${file.name}`);
                  } catch (err) {
                      console.error("RAG processing failed for", file.name, err);
                      showToast(`${translationService.t('lesson.upload_ai_failed_specific', { filename: file.name })}`, true);
                  }
              }
          }

      } catch (error) {
          console.error("Upload error:", error);
          showToast(translationService.t('lesson.upload_error'), true);
      } finally {
          if (this._isActive(session)) {
              this._uploading = false;
              this._processingRAG = false;
          }
          e.target.value = '';
      }
  }

  async _handleDeleteFile(fileIndex) {
      this._uploadedFiles = this._uploadedFiles.filter((_, i) => i !== fileIndex);
      await this._applyPatch({ files: this._uploadedFiles }, true);
  }

  _handleOpenLibrary() {
      const modal = document.getElementById('media-library-modal');
      if (!modal) return;

      const user = auth.currentUser;
      const courseId = user ? user.uid : null;
      const session = this._sessionForLesson();
      if (!session) return;
      clearSelectedFiles();
      // Pass user.uid, but the handler logic will be updated to fetch all user files
      renderMediaLibraryFiles(courseId, "modal-media-list");
      modal.classList.remove('hidden');

      const close = () => { modal.classList.add('hidden'); cleanup(); };

      const confirm = async () => {
          if (!this._isActive(session)) { close(); return; }
          const selected = getSelectedFiles();
          if (selected.length > 0) {
               const newFiles = selected.map(f => ({
                   id: f.id || 'unknown',
                   name: f.name,
                   url: '',
                   storagePath: f.fullPath,
                   uploadedAt: new Date().toISOString()
               }));

               const currentPaths = this._uploadedFiles.map(f => f.storagePath);
               const uniqueNewFiles = newFiles.filter(f => !currentPaths.includes(f.storagePath));

               if (uniqueNewFiles.length > 0) {
                   this._uploadedFiles = [...this._uploadedFiles, ...uniqueNewFiles];
                   await this._applyPatch({ files: this._uploadedFiles }, true);
                   showToast(translationService.t('professor.editor.library_files_added', { count: uniqueNewFiles.length }));
               }
          }
          close();
      };

      const cleanup = () => {
           document.getElementById('modal-confirm-btn')?.removeEventListener('click', confirm);
           document.getElementById('modal-cancel-btn')?.removeEventListener('click', close);
           document.getElementById('modal-close-btn')?.removeEventListener('click', close);
      }

      const confirmBtn = document.getElementById('modal-confirm-btn');
      if(confirmBtn) {
          const newBtn = confirmBtn.cloneNode(true);
          confirmBtn.parentNode.replaceChild(newBtn, confirmBtn);
          newBtn.addEventListener('click', confirm);
      }
      const cancelBtn = document.getElementById('modal-cancel-btn');
      if(cancelBtn) cancelBtn.addEventListener('click', close);
      const closeBtn = document.getElementById('modal-close-btn');
      if(closeBtn) closeBtn.addEventListener('click', close);
  }

  async _uploadBase64Image(base64Data, path) {
    const storageRef = ref(storage, path);
    const metadata = {
        contentType: 'image/png',
        customMetadata: {
            'ownerId': auth.currentUser.uid,
            'generatedBy': 'ANTE Studio'
        }
    };
    await uploadString(storageRef, base64Data, 'base64', metadata);
    return await getDownloadURL(storageRef);
  }

  _normalizeToGsUrl(file) {
      const p = file.storagePath || file.fullPath || file.path || file.url || (file.file && file.file.fullPath);
      if (typeof p !== 'string' || !p) return null;

      if (p.startsWith('gs://')) return p;

      // STRICT: Use the specific bucket requested
      const bucketName = "ai-sensei-czu-pilot.firebasestorage.app";
      const relativePath = p.startsWith('/') ? p.slice(1) : p;
      return `gs://${bucketName}/${relativePath}`;
  }

  async _callAiGeneration(type, promptData, filePaths) {
      const generateContentFunc = httpsCallable(functions, 'generateContent');

      // Force language
      const language = translationService.currentLanguage || 'cs';

      try {
          const result = await generateContentFunc({
              contentType: type,
              promptData: promptData,
              filePaths: filePaths,
              language: language
          });

          let responseData = result.data;

          if (typeof responseData === 'string') {
              const cleanJson = responseData.replace(/^```json\s*|\s*```$/g, '').trim();
              try {
                  responseData = JSON.parse(cleanJson);
              } catch (e) {
                  console.warn("Failed to parse JSON even after cleaning:", e);
                  // If it's just text (e.g. for audio/text types), return it as is
                  if (type === 'text' || type === 'audio') {
                      // Keep it as string
                  } else {
                      throw new Error("Model returned malformed JSON");
                  }
              }
          }

          if (responseData && (responseData.error || responseData.chyba)) {
              const msg = responseData.message || responseData.zpráva || responseData.error || responseData.chyba;
              throw new Error(msg);
          }

          return responseData;

      } catch (error) {
          console.error(`AI Generation failed for ${type}:`, error);
          if (error.message && error.message.includes('No source text')) {
             throw new Error(translationService.t('lesson.error_no_source_text'));
          }
          throw error;
      }
  }

  async _generateImagesForSlides(slides) {
      this._magicStatus = `🎨 ${translationService.t('professor.editor.generating_images')}`;
      this.requestUpdate();

      const updatedSlides = [...slides];

      for (const [index, slide] of updatedSlides.entries()) {
          // Robust check: Ensure prompt exists and is not empty
          if (slide.visual_idea && slide.visual_idea.trim().length > 0) {
              let base64Data = '';
              try {
                  const imgResult = await callWithRetry(callGenerateImage, [slide.visual_idea], 3);
                  base64Data = imgResult.imageBase64 || imgResult;
              } catch (err) {
                   console.warn(`Image generation failed for slide ${index}:`, err.message);
                   // Fallback: Safe prompt
                   if (err.message && (err.message.includes("safety") || err.message.includes("INVALID_ARGUMENT") || err.message.includes("Imagen"))) {
                      try {
                          const safePrompt = `Educational illustration: ${this.lesson.title}, minimalist`;
                          const imgResult = await callGenerateImage(safePrompt);
                          base64Data = imgResult.imageBase64 || imgResult;
                      } catch (e) { console.warn("Fallback failed"); }
                   }
              }

              if (base64Data && base64Data.length > 100) {
                  try {
                      const fileName = `slide_${Date.now()}_${index}.png`;
                      const storagePath = `courses/${auth.currentUser.uid}/media/generated/${fileName}`;
                      const url = await this._uploadBase64Image(base64Data, storagePath);
                      updatedSlides[index] = { ...slide, imageUrl: url };
                      if ('backgroundImage' in updatedSlides[index]) delete updatedSlides[index].backgroundImage;
                  } catch (e) { console.warn("Upload failed", e); }
              }
          } else {
              console.warn(`Slide ${index} missing visual_idea. Skipping image generation.`);
              // Optional: Assign a placeholder or keep existing background
          }
      }
      return updatedSlides;
  }

  async _generateImagesForComic(panels) {
       this._magicStatus = `🖍️ ${translationService.t('professor.editor.generating_comic')}`;
       this.requestUpdate();

       const updatedPanels = [...panels];

       for (const [index, panel] of updatedPanels.entries()) {
           // Robust check: Ensure prompt exists
           if (panel.description && panel.description.trim().length > 0) {
              let base64Data = '';
              try {
                  const imgResult = await callWithRetry(callGenerateImage, [`Comic style, ${panel.description}`], 3);
                  base64Data = imgResult.imageBase64 || imgResult;
              } catch (err) {
                  console.warn("Comic gen failed", err.message);
                   if (err.message && (err.message.includes("safety") || err.message.includes("INVALID_ARGUMENT"))) {
                      try {
                           const safePrompt = `Comic panel: ${this.lesson.title}`;
                           const imgResult = await callGenerateImage(safePrompt);
                           base64Data = imgResult.imageBase64 || imgResult;
                      } catch (e) {}
                   }
              }
              if (base64Data && base64Data.length > 100) {
                   try {
                       const fileName = `comic_${Date.now()}_${index}.png`;
                       const storagePath = `courses/${auth.currentUser.uid}/media/generated/${fileName}`;
                       const url = await this._uploadBase64Image(base64Data, storagePath);
                       updatedPanels[index] = { ...panel, imageUrl: url };
                   } catch (e) {}
              }
           } else {
               console.warn(`Panel ${index} missing description. Skipping image generation.`);
           }
       }
       return updatedPanels;
  }

  _resolveStoragePath(file) {
      if (!file) return null;

      let candidatePath = null;

      // 1. Direct storagePath check
      if (file.storagePath &&
          file.storagePath !== 'undefined' &&
          file.storagePath !== 'null' &&
          file.storagePath.includes('/') &&
          file.storagePath.includes('.')) {
          candidatePath = file.storagePath;
      }
      // 2. Metadata check
      else if (file.metadata && file.metadata.fullPath) {
          candidatePath = file.metadata.fullPath;
      }
      // 3. Canonical Construction
      else if (file.name) {
          const user = auth.currentUser;
          if (user && user.uid) {
             // FIX: Include 'media' folder in the path construction
             candidatePath = `courses/${user.uid}/media/${file.name}`;
          }
      }

      // 4. Final Validation
      if (candidatePath) {
          // Check extension
          const validExtensions = ['.pdf', '.docx', '.txt'];
          const hasValidExt = validExtensions.some(ext => candidatePath.toLowerCase().endsWith(ext));

          if (hasValidExt) {
              return candidatePath;
          }
      }

      console.warn("Invalid file path resolution:", file, candidatePath);
      return null;
  }

  async _handleAutoMagic() {
      // 1. Strict Guard: Check files BEFORE anything else
      if (!this._uploadedFiles || this._uploadedFiles.length === 0) {
          showToast(translationService.t('lesson.magic_requires_files') || "Please upload source files first", true);
          return;
      }

      if (!this.lesson.title) {
          showToast(translationService.t('professor.editor.title_required'), true);
          return;
      }

      // 2. Resolve paths
      const validFiles = this._uploadedFiles
          .map(f => ({ file: f, path: this._resolveStoragePath(f) }))
          .filter(item => item.path !== null);
      const filePaths = validFiles.map(item => item.path);

      if (filePaths.length === 0) {
          showToast("System Error: No valid file paths found. Please re-upload documents.", true);
          return;
      }

      console.log("Starting Magic Generation with files:", filePaths);
      this._isLoading = true;
      this._magicStatus = translationService.t('common.magic_status_generating') || "Starting magic...";
      this.requestUpdate();

      const session = this._sessionForLesson();
      try {
          const id = await this._handleSave();
          if (!id || !this._isActive(session)) return;
          this._startMagicListener(true);
          const generate = httpsCallable(functions, 'startMagicGeneration', { timeout: 540000 });
          await generate({ lessonId: id, filePaths, lessonTopic: this.lesson.topic || '' });
          if (!this._isActive(session)) return;
          // The callable persists the final presentation including image URLs. Its response is
          // an earlier generation result; writing it back would discard images and later edits.
          const saved = await getDoc(doc(db, 'lessons', id));
          if (this._isActive(session) && saved.exists()) this._receiveMagicSnapshot(session, saved.data());
      } catch (error) {
          if (!this._isActive(session)) return;
          console.error('Magic generation failed:', error);
          this._magicUnsubscribe?.();
          this._magicUnsubscribe = null;
          this._isLoading = false;
          showToast(translationService.t('lesson.magic_failed'), true);
      }
  }

  _startMagicListener(waitForStart = false) {
      const session = this._sessionForLesson();
      if (!session?.id || this._magicUnsubscribe) return;
      this._magicUnsubscribe = onSnapshot(doc(db, 'lessons', session.id), snapshot => {
          if (!this._isActive(session) || !snapshot.exists()) return;
          const data = snapshot.data();
          if (waitForStart && data.magicStatus !== 'generating') return;
          waitForStart = false;
          this._receiveMagicSnapshot(session, data);
      }, error => {
          if (!this._isActive(session)) return;
          this._magicUnsubscribe = null;
          console.error('Magic listener error:', error);
      });
  }

  _receiveMagicSnapshot(session, data) {
      const fields = { ...data };
      // Accept both the older wrapper schema and the newer arrays.
      if (data.test?.questions) fields.test = data.test.questions;
      if (data.podcast_script?.script) fields.podcast_script = data.podcast_script.script;
      if (data.comic_script?.panels) fields.comic_script = data.comic_script.panels;
      if (!('comic_script' in data) && data.comic?.panels) fields.comic_script = data.comic.panels;
      if (data.mindmap?.mermaid !== undefined) fields.mindmap = data.mindmap.mermaid;
      const wasLoading = this._isLoading;
      this.lesson = { ...fields, ...session.writing, ...session.pending, id: session.id };
      this._notifyParent(this.lesson);
      if (data.magicStatus === 'generating') {
          this._isLoading = true;
          this._magicStatus = data.magicProgress || translationService.t('common.magic_status_generating');
      } else if (data.magicStatus === 'ready' || data.magicStatus === 'error') {
          this._magicUnsubscribe?.();
          this._magicUnsubscribe = null;
          this._isLoading = false;
          this._magicStatus = '';
          if (data.magicStatus === 'ready') {
              this._wizardMode = false;
              if (wasLoading) showToast(translationService.t('lesson.magic_done'));
          } else if (wasLoading) {
              showToast(translationService.t('lesson.magic_failed'), true);
          }
      }
  }

  async _handleManualCreate() {
      if (!this.lesson.title) {
          showToast(translationService.t('professor.editor.title_required'), true);
          return;
      }
      
      try {
          if (!await this._handleSave()) return;
          this._wizardMode = false;
          this._activeTool = null;
          this.requestUpdate();
      } catch (e) {
          // Toast is already shown in _handleSave
      }
  }

  async _handleMagicGeneration(e) {
      const { prompt } = e.detail;
      const filePaths = this._uploadedFiles.map(f => f.storagePath).filter(Boolean);

      const generationParams = {
          prompt: prompt,
          contentType: this._activeTool || this.lesson.contentType,
          filePaths: filePaths
      };

      if ((this._activeTool || this.lesson.contentType) === 'audio') {
          generationParams.episode_count = 3;
      }

      const activeEditor = this.querySelector('#active-editor');
      if (activeEditor && activeEditor.handleAiGeneration) {
           try {
               await activeEditor.handleAiGeneration(generationParams);
               this.requestUpdate();
               showToast(translationService.t('lesson.magic_done'));
           } catch (e) {
               console.error("AI Gen Error", e);
               showToast(translationService.t('common.error'), true);
           }
      } else {
          console.error("Active editor not found or handleAiGeneration missing", activeEditor);
      }
  }

  _hasMeaningfulContent(type) {
      return Boolean(this.lesson && hasMaterial(this.lesson, type));
  }

  _renderWizardMode() {
      if (this._isLoading || this._isGenerating) {
          return html`
              <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm">
                 <div class="spinner w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                 <h2 class="text-2xl font-bold text-slate-800 animate-pulse">✨ ${translationService.t('lesson.magic_creating_title')}</h2>
                 <p class="text-slate-500 mt-2">${this._magicStatus || translationService.t('lesson.magic_creating_desc')}</p>
              </div>
           `;
      }
      const t = key => translationService.t(key);
      const localPreview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;
      const hasFiles = this._uploadedFiles.length > 0;
      return html`
        <section class="via-wizard" data-tour="editor-layout" aria-labelledby="via-lesson-heading"
            @keydown=${event => {
                if (event.key === 'Escape' && this.focusMode) {
                    this.focusMode = false;
                    this.querySelector('.via-focus')?.focus();
                }
            }}>
            <header class="via-hero">
                <div class="via-hero-tools">
                    <button class="via-back" type="button" @click=${this._handleBackClick}>
                        <span aria-hidden="true">←</span> ${t('common.back')}
                    </button>
                    <button type="button" class="via-focus" @click=${() => { this.focusMode = !this.focusMode; }}
                        aria-pressed=${String(Boolean(this.focusMode))}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>
                        ${t(this.focusMode ? 'lesson_workspace.restore' : 'lesson_workspace.expand')}
                    </button>
                </div>
                <h1 id="via-lesson-heading">${t('lesson.new')}</h1>
                <p>${t('lesson_workspace.intro')}</p>
            </header>
            <ante-module-guide .guide=${lessonEditorGuide(this.lesson)} step="draft" audience="teacher"></ante-module-guide>
            <div class="via-columns">
                <section class="via-brief" aria-labelledby="via-brief-title">
                    <h2 id="via-brief-title">${t('lesson_workspace.details')}</h2>
                    <div class="via-fields">
                        <label for="via-title">${t('professor.editor.title')} <span aria-hidden="true">*</span></label>
                        <input id="via-title" type="text" required .value=${this.lesson.title || ''}
                            @input=${e => this._applyPatch({ title: e.target.value })}
                            placeholder=${t('professor.editor.lessonTitlePlaceholder')}>
                        <label for="via-subject">${t('professor.editor.subject')}</label>
                        <input id="via-subject" type="text" list="subjects-list" .value=${this.lesson.subject || ''}
                            @input=${e => this._applyPatch({ subject: e.target.value })}
                            placeholder=${t('professor.editor.subject_placeholder')}>
                        <datalist id="subjects-list">${this._availableSubjects.map(sub => html`<option value=${sub}></option>`)}</datalist>
                        <label for="lesson-topic">${t('lesson_workspace.description')}</label>
                        <textarea id="lesson-topic" rows="6" .value=${this.lesson.topic || ''}
                            @input=${e => this._applyPatch({ topic: e.target.value })}
                            placeholder=${t('lesson_workspace.description_hint')}></textarea>
                    </div>
                    <button type="button" class="via-primary" @click=${this._handleManualCreate}>
                        ${t('lesson_workspace.manual')} <span aria-hidden="true">→</span>
                    </button>
                </section>
                <aside class="via-sources" aria-labelledby="via-sources-title">
                    <h2 id="via-sources-title">${t('lesson_workspace.sources')}</h2>
                    <p>${t('lesson_workspace.sources_hint')}</p>
                    <div class="via-source-tray">
                        <span class="via-file-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6"/></svg>
                        </span>
                        ${this._uploading ? html`<p role="status">${t('lesson.upload_uploading')}</p>`
                          : !hasFiles ? html`<p>${t('lesson_workspace.no_sources')}</p>` : ''}
                        ${hasFiles ? html`<ul class="via-source-list">
                            ${this._uploadedFiles.map((file, index) => html`<li><span>${file.name}</span>
                                <button type="button" aria-label=${t('lesson_workspace.remove') + ' · ' + file.name}
                                    @click=${() => this._handleDeleteFile(index)}>×</button></li>`)}
                        </ul>` : ''}
                        <div class="via-source-actions">
                            <label class="via-attach"><span>${t('lesson_workspace.upload')}</span>
                                <input type="file" multiple accept=".pdf" @change=${this._handleFilesSelected} ?disabled=${this._uploading}>
                            </label>
                            <button type="button" class="via-quiet" @click=${this._handleOpenLibrary}>${t('professor.editor.library_btn')}</button>
                        </div>
                    </div>
                    <button type="button" class="via-generate" @click=${this._handleAutoMagic}
                        ?disabled=${localPreview || !hasFiles || this._uploading || this._isGenerating}
                        aria-describedby=${localPreview || !hasFiles ? 'via-ai-note' : nothing}>
                        ${t('lesson_workspace.generate')}
                    </button>
                    ${localPreview || !hasFiles ? html`<p class="via-note" id="via-ai-note">${t(localPreview ? 'lesson_workspace.offline' : 'lesson_workspace.disabled')}</p>` : ''}
                </aside>
            </div>
        </section>
      `;
  }

  _renderFilesSection() { return html``; }
  
  _renderContentTypeOption(value, icon, label) {
      const isSelected = this.lesson.contentType === value;
      return html`
        <button @click="${() => this._applyPatch({ contentType: value })}"
            class="flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all ${isSelected ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-100 hover:border-slate-200 bg-white text-slate-500'}">
            <span class="text-2xl mb-1">${icon}</span>
            <span class="text-xs font-bold text-center">${label}</span>
        </button>
      `;
  }

  _renderClassesPanel() {
      return html`
         <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col h-full hover:shadow-md transition-shadow">
            <div class="flex items-center gap-3 mb-4 border-b border-slate-50 pb-2">
                 <span class="text-xl">👥</span>
                 <h3 class="font-bold text-slate-800">${translationService.t('professor.editor.classAssignment')}</h3>
            </div>
            ${this._availableClasses.length === 0 ? html`
                <p class="text-sm text-slate-400 text-center">${translationService.t('professor.no_classes_yet')}</p>
            ` : html`
                <div class="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                    ${this._availableClasses.map(group => html`
                        <label class="flex items-center justify-between p-2 rounded-xl border ${(this._selectedClassIds || []).map(String).includes(String(group.id)) ? 'border-indigo-200 bg-indigo-50/50' : 'border-slate-100 hover:bg-slate-50'} cursor-pointer text-sm">
                            <span class="font-semibold text-slate-700">${group.name}</span>
                            <input type="checkbox" .checked="${(this._selectedClassIds || []).map(String).includes(String(group.id))}" @change="${() => this._handleClassToggle(String(group.id))}" class="rounded text-indigo-600 focus:ring-indigo-500"/>
                        </label>
                    `)}
                </div>
            `}
         </div>
      `;
  }

  _renderFilesPanel() {
      return html`
         <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col h-full hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between gap-3 mb-4 border-b border-slate-50 pb-2">
                 <div class="flex items-center gap-2">
                    <span class="text-xl">📚</span>
                    <h3 class="font-bold text-slate-800">${translationService.t('professor.editor.filesAndRag')}</h3>
                 </div>
                 <div class="flex gap-1">
                     <button @click="${this._handleOpenLibrary}" class="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="${translationService.t('common.files_library')}">📂</button>
                     <label class="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer" title="${translationService.t('media.upload_title')}">
                        📤 <input type="file" multiple accept=".pdf" class="hidden" @change="${this._handleFilesSelected}" ?disabled="${this._uploading}">
                     </label>
                 </div>
            </div>
            <div class="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                ${this._uploadedFiles.map((file, index) => html`
                    <div class="flex items-center justify-between bg-slate-50 p-2 rounded-lg text-sm">
                        <span class="truncate max-w-[150px]" title="${file.name}">${file.name}</span>
                        <button @click="${() => this._handleDeleteFile(index)}" class="text-slate-400 hover:text-red-500">×</button>
                    </div>
                `)}
            </div>
         </div>
      `;
  }

  _renderLessonHub() {
      if (this._isLoading) {
          return html`
              <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm">
                 <div class="spinner w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                 <h2 class="text-2xl font-bold text-slate-800 animate-pulse">✨ ${translationService.t('lesson.magic_creating_title')}</h2>
                 <p class="text-slate-500 mt-2">${this._magicStatus || translationService.t('lesson.magic_creating_desc')}</p>
              </div>
           `;
      }
      return html`
      <div class="h-full flex flex-col bg-slate-50/50 relative" data-tour="editor-layout">
        <style>
          .ante-lesson-guidance summary{cursor:pointer;font-weight:600;color:inherit;padding:.45rem 0}.ante-lesson-guidance[open] summary{margin-bottom:.55rem}
          .ante-material-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));border-top:1px solid var(--studio-line,#c9bfbe)}
          .ante-material-tools button{border:0;border-bottom:1px solid var(--studio-line,#c9bfbe);display:flex;align-items:start;gap:.45rem;justify-content:space-between;text-align:left;background:transparent;color:inherit;padding:.65rem .65rem .65rem 0;min-height:44px;font-size:.94rem}
          .ante-material-tools button span{font-size:.77rem;line-height:1.6;color:var(--studio-muted,#655b5d)}.ante-material-tools button:focus-visible{outline:2px solid #883751;outline-offset:2px}
          [data-theme=dark] .ante-material-tools button span{color:#cdbdc2}
          .ante-assessment-keys{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:.5rem 1rem;border-block:1px solid var(--studio-line,#c9bfbe);padding:.75rem 0}
          .ante-assessment-keys p{flex:1 1 24rem;margin:0}
          .ante-assessment-keys button{min-height:44px;border:1px solid currentColor;border-radius:.375rem;padding:.4rem .8rem;font-weight:600}
          .ante-assessment-keys button:focus-visible{outline:2px solid currentColor;outline-offset:3px}
          .ante-assessment-keys button:disabled{opacity:.55}
        </style>
        ${this._renderHeader()}

        <div class="flex-1 overflow-hidden relative">
          <div class="absolute inset-0 overflow-y-auto custom-scrollbar">
            <div class="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
              <teaching-composer .design=${designFor(this.lesson)} .scope=${this.lesson.id} .lesson=${this.lesson}
                .locale=${translationService.currentLanguage} @design-change=${e=>{
                   const design=e.detail.design;
                   this._applyPatch({learningDesign:design,...(design.subject!==undefined?{subject:design.subject}:{})});
                }}></teaching-composer>
              <details class="ante-lesson-guidance"><summary>${translationService.currentLanguage==='en'?'Teaching steps':'Postup přípravy a zveřejnění'}</summary>
              <ante-module-guide .guide=${lessonEditorGuide(this.lesson, this._availableClasses)}
                  .step=${this._editorStep()} audience="teacher"></ante-module-guide></details>

              <section class="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div><h3 class="text-xl font-bold text-slate-800">${methodText('title')}</h3><p class="mt-1 text-slate-600">${methodText('intro')}</p></div>
                <button type="button" class="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white" @click=${() => { this._activeTool = 'method-scenario'; }}>${methodText(this.lesson?.methodScenario ? 'revise' : 'edit')}</button>
              </section>

              <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
                 ${this._renderClassesPanel()}
                 ${this._renderFilesPanel()}
              </div>

              <div class="space-y-4">
                  <div class="flex items-center justify-between">
                     <h3 class="font-bold text-slate-800 text-xl flex items-center gap-2">
                        ${translationService.currentLanguage==='en'?'Teaching materials':'Výukové materiály'}
                     </h3>
                  </div>

                  ${this._renderAssessmentProtection()}
                  <div class="ante-material-tools">
                      ${this._renderContentCard('text', translationService.t('content_types.text'), this._hasMeaningfulContent('text'))}
                      ${this._renderContentCard('presentation', translationService.t('content_types.presentation'), this._hasMeaningfulContent('presentation'))}
                      ${this._renderContentCard('quiz', translationService.t('content_types.quiz'), this._hasMeaningfulContent('quiz'))}
                      ${this._renderContentCard('test', translationService.t('content_types.test'), this._hasMeaningfulContent('test'))}
                      ${this._renderContentCard('post', translationService.t('content_types.post'), this._hasMeaningfulContent('post'))}
                      ${this._renderContentCard('video', translationService.t('content_types.video'), this._hasMeaningfulContent('video'))}
                      ${this._renderContentCard('audio', translationService.t('content_types.audio'), this._hasMeaningfulContent('audio'))}
                      ${this._renderContentCard('comic', translationService.t('content_types.comic'), this._hasMeaningfulContent('comic'))}
                      ${this._renderContentCard('flashcards', translationService.t('content_types.flashcards'), this._hasMeaningfulContent('flashcards'))}
                      ${this._renderContentCard('mindmap', translationService.t('content_types.mindmap'), this._hasMeaningfulContent('mindmap'))}
                      ${this._renderContentCard('whiteboard', translationService.t('content_types.whiteboard'), this._hasMeaningfulContent('whiteboard'))}
                      ${this._renderContentCard('mission', translationService.t('editor.tabs.mission'), this._hasMeaningfulContent('mission'))}
                  </div>
              </div>

            </div>
          </div>
        </div>
      </div>
      `;
  }

  _editorStep() {
      if (this.lesson.isPublished && this._selectedClassIds?.length) return 'publish';
      if (!publicBlocks(this.lesson.learningDesign).length && !materialTypes.some(type => this._hasMeaningfulContent(type)) && !this.lesson.methodScenario) return 'content';
      if (!this._selectedClassIds?.length) return 'assign';
      return 'publish';
  }

  _renderContentCard(type, label, hasContent) {
      return html`
          <button type="button" @click=${() => this._openTool(type)} title=${materialAction(type)}>
              <strong>${label}</strong>
              <span>${type === 'whiteboard' ? 'Otevřít tabuli' : hasContent ? 'Upravit obsah' : 'Vytvořit obsah'}</span>
          </button>`;
  }

  _renderSpecificToolEditor() {
      return this._renderSpecificEditor();
  }

  _renderHeader() {
    return html`
      <div data-tour="editor-header" class="bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex flex-col md:flex-row justify-between items-center py-4 gap-4">

            <div class="flex items-center gap-4 w-full">
              <button aria-label="Zpět do knihovny" @click="${this._handleBackClick}"
                      class="p-2 -ml-2 text-slate-400 hover:text-indigo-600 hover:bg-white/50 rounded-xl transition-all">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                </svg>
              </button>

              <div class="flex-1">
                  <input type="text"
                          .value="${this.lesson.title}"
                          @input="${e => this._applyPatch({ title: e.target.value })}"
                          class="w-full bg-transparent border-none p-0 text-2xl font-extrabold text-slate-800 placeholder-slate-300 focus:ring-0 focus:outline-none"
                          placeholder="${translationService.t('professor.editor.lessonTitlePlaceholder')}">

                   <div class="flex gap-2 text-xs text-slate-500 mt-1">
                        <span>${this.lesson.subject || translationService.t('common.no_subject') || 'Bez předmětu'}</span>
                        <span>•</span>
                        <span>${this.lesson.topic || translationService.t('common.no_topic') || 'Bez tématu'}</span>
                   </div>
              </div>
            </div>

            <div class="flex items-center gap-3 flex-shrink-0">
               <button @click="${() => this._handlePublishChanged({ detail: { isPublished: !this.lesson.isPublished } })}"
                       class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-full shadow-sm text-white transition-all ${this.lesson?.isPublished ? 'bg-green-600 hover:bg-green-700' : 'bg-slate-500 hover:bg-slate-600'}"
                       title="${this.lesson?.isPublished ? (translationService.t('lesson.status_published') || 'Publikované') : (translationService.t('lesson.status_draft') || 'Koncept')}">

                   ${this.lesson?.isPublished ? 'Publikováno · stáhnout' : 'Koncept · zveřejnit'}
               </button>

                <div class="flex items-center px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${this.isSaving ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'}">
                    ${this.isSaving ? html`
                        <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-indigo-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>${translationService.t('common.saving') || 'Ukládání...'}</span>
                    ` : this._saveFailed ? html`
                        <button @click=${() => this._handleSave().catch(() => {})}>
                            ${translationService.t('common.error')} · ${translationService.t('common.save')}
                        </button>
                    ` : html`
                        <span class="mr-1.5">☁️</span>
                        <span>${translationService.t('all_saved') || 'Vše uloženo'}</span>
                    `}
                </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderSpecificEditor() {
      const handleUpdate = this._handleLessonUpdatedEvent.bind(this);
      const files = this.lesson?.files || [];

      switch (this._activeTool) {
          case 'method-scenario':
              return html`<editor-method-scenario .lesson=${this.lesson} @back=${this._handleBackToHub}
                @method-approved=${event => {
                    if (this.lesson.id !== event.detail.id) return;
                    this.lesson = {...this.lesson, methodScenario:event.detail.scenario};
                    this.dispatchEvent(new CustomEvent('lesson-saved', {detail:{id:event.detail.id, methodScenario:event.detail.scenario}, bubbles:true, composed:true}));
                }}></editor-method-scenario>`;
          case 'text': 
              return html`<editor-view-text @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate} 
                  id="active-editor" class="w-full h-full block"></editor-view-text>`;
          
          case 'presentation': 
              return html`<editor-view-presentation @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-presentation>`;
          
          case 'quiz': 
              return html`<editor-view-quiz @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-quiz>`;
          
          case 'test': 
              return html`<editor-view-test @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-test>`;
          
          case 'post': 
              return html`<editor-view-post @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-post>`;
          
          case 'video': 
              return html`<editor-view-video @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate} 
                  id="active-editor" class="w-full h-full block"></editor-view-video>`;
          
          case 'comic': 
              return html`<editor-view-comic @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-comic>`;
          
          case 'flashcards': 
              return html`<editor-view-flashcards @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-flashcards>`;
          
          case 'mindmap': 
              return html`<editor-view-mindmap @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-mindmap>`;

          case 'audio':
              return html`<editor-view-audio @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-audio>`;

          case 'whiteboard':
              return html`<editor-view-whiteboard @lesson-updated=${handleUpdate} @back=${this._handleBackToHub}
                  .lesson=${this.lesson} .isSaving=${this.isSaving}
                  id="active-editor" class="w-full h-full block"></editor-view-whiteboard>`;

          case 'mission':
              return html`<editor-view-mission @back=${this._handleBackToHub} @save=${this._handleSave}
                  .lesson=${this.lesson} .files="${files}" .isSaving=${this.isSaving}
                  @lesson-updated=${handleUpdate}
                  id="active-editor" class="w-full h-full block"></editor-view-mission>`;
                  
          default: return html`<div class="p-4 text-center text-red-500">${translationService.t('common.unknown_type')}</div>`;
      }
  }

  render() {
      if (!this.lesson) {
          if (this._longLoading) {
             return html`
                <div data-tour="lesson-editor-start" class="flex flex-col justify-center items-center h-full space-y-4">
                    <p class="text-slate-500">${translationService.t('common.loading_slow') || 'Nahrávání trvá déle než obvykle...'}</p>
                    <button @click="${() => window.location.reload()}"
                            class="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm">
                        ${translationService.t('common.reload') || 'Načíst znovu'}
                    </button>
                </div>
             `;
          }
          return html`<div class="flex justify-center items-center h-full"><div class="spinner"></div></div>`;
      }
      if (this._wizardMode) {
          return this._renderWizardMode();
      }
      if (this._activeTool) {
          return this._renderSpecificEditor();
      }
      return this._renderLessonHub();
  }
}
customElements.define('lesson-editor', LessonEditor);
