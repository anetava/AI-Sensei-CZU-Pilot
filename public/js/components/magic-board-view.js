import { LitElement, html, css } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../utils/localization-mixin.js';
import { auth, db, functions } from '../firebase-init.js';
import { showToast } from '../utils/utils.js';
import { doc, onSnapshot, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

export class MagicBoardView extends Localized(LitElement) {
    static properties = {
        lessonId: { type: String },
        readOnly: { type: Boolean },
        _isGenerating: { state: true },
        _isSaving: { state: true },
        _activeTool: { state: true },
        _error: { state: true },
        _ready: { state: true }
    };

    constructor() {
        super();
        this._activeTool = 'select';
        this._unsubscribe = null;
        this.canvas = null;
        this._saveTimeout = null;
    }

    createRenderRoot() {
        return this; // Light DOM for Fabric.js compatibility
    }

    firstUpdated() {
        this._initCanvas();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._unsubscribe) this._unsubscribe();
        if (this._resizeObserver) this._resizeObserver.disconnect();
        this._flushBoard(this._board);
        this._board = null;
        if (this.canvas) {
            this.canvas.dispose();
        }
    }

    updated(changedProperties) {
        if (changedProperties.has('readOnly') && this.canvas) {
            this._updateCanvasState();
        }
        if (changedProperties.has('lessonId') && this.lessonId) {
            this._setupRealtimeSync();
        }
    }

    _initCanvas() {
        const canvasEl = this.querySelector('canvas');
        if (!canvasEl) return;

        // Initialize Fabric
        this.canvas = new fabric.Canvas(canvasEl, {
            isDrawingMode: false,
            selection: !this.readOnly
        });

        // Resize Observer
        this._resizeObserver = new ResizeObserver(() => this._handleResize());
        this._resizeObserver.observe(this);

        // Event Listeners for Saving
        this.canvas.on('object:modified', () => this._debouncedSave());
        this.canvas.on('object:added', () => this._debouncedSave());
        this.canvas.on('object:removed', () => this._debouncedSave());
        this.canvas.on('path:created', () => this._debouncedSave()); // For drawing mode

        this._updateCanvasState();

    }

    _handleResize() {
        if (!this.canvas) return;
        const rect = this.getBoundingClientRect();
        this.canvas.setDimensions({ width: rect.width, height: rect.height });
        this.canvas.renderAll();
    }

    _updateCanvasState() {
        if (!this.canvas) return;

        this.canvas.selection = !this.readOnly;
        this.canvas.forEachObject(obj => {
            obj.selectable = !this.readOnly;
            obj.evented = !this.readOnly;
        });

        if (this.readOnly) {
            this.canvas.isDrawingMode = false;
        } else if (this._activeTool === 'pencil') {
            this.canvas.isDrawingMode = true;
        }

        this.canvas.requestRenderAll();
    }

    _setupRealtimeSync() {
        if (this._unsubscribe) this._unsubscribe();
        this._flushBoard(this._board);
        this._error = ''; this._ready=false; this._isSaving=false;
        if (!this.lessonId || !this.canvas) return;
        const board = this._board = {ref:doc(db,'lessons',this.lessonId,'features','whiteboard'),
            uid:auth.currentUser?.uid, revision:0, pending:null, writing:false, loading:true};
        this.canvas.clear();
        this._unsubscribe = onSnapshot(board.ref,snap=>{
            if(this._board!==board || board.writing || board.pending) return;
            const data=snap.data();
            if(this._ready && board.revision===(data?.revision||0)) return;
            board.revision=data?.revision||0;
            board.loading=true;
            this.canvas.loadFromJSON(data?.canvasData || {objects:[]},()=>{
                if(this._board!==board)return;
                board.loading=false;this._ready=true;
                this.canvas.renderAll();this._updateCanvasState();
            });
        },()=>{if(this._board===board){this._ready=false;this._error='Tabuli se nepodařilo načíst.';}});
    }

    _debouncedSave() {
        const board=this._board;
        if (!this._ready || this.readOnly || !board || board.loading || !this.canvas) return;
        // Freeze both the drawing and its destination before the user changes lessons.
        board.pending=this.canvas.toJSON();
        this._isSaving=true;
        clearTimeout(board.timer);
        board.timer=setTimeout(()=>this._flushBoard(board),450);
    }

    async _flushBoard(board) {
        if(!board || board.writing || !board.pending || auth.currentUser?.uid!==board.uid)return;
        clearTimeout(board.timer);
        const drawing=board.pending, revision=board.revision;
        board.pending=null; board.writing=true;
        let saved=false;
        try {
            await runTransaction(db,async tx=>{
                const current=(await tx.get(board.ref)).data();
                if((current?.revision || 0)!==revision)throw Error('conflict');
                tx.set(board.ref,{ownerId:board.uid,canvasData:drawing,revision:revision+1,updatedAt:serverTimestamp()});
            });
            saved=true;board.revision=revision+1;
            if(this._board===board)this._error='';
        } catch (error) {
            board.pending=board.pending || drawing;
            if(this._board===board)this._error=error.message==='conflict'?
                'Tabuli mezitím změnil jiný učitel. Otevřete poslední uloženou verzi.':'Tabuli se nepodařilo uložit.';
        } finally {
            board.writing=false;
            if(this._board===board)this._isSaving=false;
        }
        if(saved && board.pending) this._flushBoard(board);
    }

    _setTool(tool) {
        if (this.readOnly || !this._ready) return;
        this._activeTool = tool;

        this.canvas.isDrawingMode = false;

        if (tool === 'pencil') {
            this.canvas.isDrawingMode = true;
            this.canvas.freeDrawingBrush.width = 5;
            this.canvas.freeDrawingBrush.color = "black";
        } else if (tool === 'rectangle') {
            const rect = new fabric.Rect({
                left: 100, top: 100, fill: 'transparent', stroke: 'black', width: 100, height: 100, strokeWidth: 2
            });
            this.canvas.add(rect);
            this.canvas.setActiveObject(rect);
            this._activeTool = 'select'; // Switch back after adding
        } else if (tool === 'circle') {
            const circle = new fabric.Circle({
                left: 100, top: 100, fill: 'transparent', stroke: 'black', radius: 50, strokeWidth: 2
            });
            this.canvas.add(circle);
            this.canvas.setActiveObject(circle);
            this._activeTool = 'select';
        } else if (tool === 'text') {
            const text = new fabric.IText(this.t('whiteboard.toolbar.text'), {
                left: 100, top: 100, fontSize: 20
            });
            this.canvas.add(text);
            this.canvas.setActiveObject(text);
            this._activeTool = 'select';
        }
    }

    _clearCanvas() {
        if (confirm(this.t('common.delete_confirm'))) {
            this.canvas.clear();
            this.canvas.setBackgroundColor('#f8fafc', this.canvas.renderAll.bind(this.canvas));
            this._debouncedSave();
        }
    }

    async _handleMagicGen() {
        const input = this.querySelector('#magic-input');
        const prompt = input.value;
        const board=this._board;
        if (!prompt || this.readOnly || !this._ready || this._isGenerating || !functions?.app) return;

        this._isGenerating = true;
        try {
            const generateDiagram = httpsCallable(functions, 'generateDiagramElement');
            const result = await generateDiagram({ prompt });

            if (this._board!==board || !this.isConnected) return;
            if (result.data && result.data.objects) {
                // Load objects and add them to canvas
                fabric.util.enlivenObjects(result.data.objects, (objects) => {
                    if (this._board!==board || !this.isConnected) return;
                    objects.forEach((o) => {
                        this.canvas.add(o);
                    });
                    this.canvas.renderAll();
                    this._debouncedSave();
                });
            }
            input.value = '';
        } catch (e) {
            console.error("Magic generation failed:", e);
            showToast(this.t('common.magic_error'), true);
        } finally {
            this._isGenerating = false;
        }
    }

    render() {
        return html`
            <style>
                magic-board-view {
                    display: block;
                    width: 100%;
                    height: 100%;
                    position: relative;
                    background-color: #f8fafc;
                    border-radius: 1rem;
                    overflow: hidden;
                }
                .toolbar {
                    position: absolute;
                    top: 1rem;
                    left: 50%;
                    transform: translateX(-50%);
                    background: white;
                    padding: 0.5rem;
                    border-radius: 0.75rem;
                    box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
                    display: flex;
                    gap: 0.5rem;
                    z-index: 10;
                }
                .ai-panel {
                    position: absolute;
                    bottom: 1rem;
                    left: 50%;
                    transform: translateX(-50%);
                    background: white;
                    padding: 0.5rem;
                    border-radius: 0.75rem;
                    box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
                    display: flex;
                    gap: 0.5rem;
                    z-index: 10;
                    width: 90%;
                    max-width: 500px;
                }
                .canvas-container {
                    width: 100%;
                    height: 100%;
                }
                .toolbar button {
                    padding: 0.5rem;
                    border-radius: 0.5rem;
                    border: 1px solid #e2e8f0;
                    background: white;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .toolbar button:hover {
                    background: #f1f5f9;
                }
                .toolbar button.active {
                    background: #eff6ff;
                    border-color: #6366f1;
                    color: #4f46e5;
                }
                .ai-panel input {
                    flex: 1;
                    border: 1px solid #e2e8f0;
                    border-radius: 0.5rem;
                    padding: 0.5rem;
                }
                .ai-panel button {
                    padding: 0.5rem;
                    border-radius: 0.5rem;
                    border: 1px solid #e2e8f0;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .spinner {
                    animation: spin 1s linear infinite;
                }
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            </style>
            <div class="relative w-full h-full bg-slate-50 rounded-xl overflow-hidden shadow-inner border border-slate-200" data-editor-type="magic-board">
                ${this._error ? html`<p role="alert" class="bg-white p-2">${this._error}
                    ${!this.readOnly && this._board?.pending ? html`<button @click=${()=>this._flushBoard(this._board)}>Zkusit uložit znovu</button>` : ''}
                    <button @click=${()=>{if(!this._board?.pending || confirm('Zahodit místní změny a načíst uloženou tabuli?')){if(this._board)this._board.pending=null;this._setupRealtimeSync();}}}>Načíst uloženou verzi</button></p>` : ''}
                ${!this.readOnly ? html`
                    <div class="toolbar" data-tour="magic-board-toolbar">
                        <button ?disabled=${!this._ready} class="${this._activeTool === 'select' ? 'active' : ''}" @click=${() => this._setTool('select')} title="Vybrat objekt">👆</button>
                        <button ?disabled=${!this._ready} class="${this._activeTool === 'pencil' ? 'active' : ''}" @click=${() => this._setTool('pencil')} title="${this.t('whiteboard.toolbar.pencil')}">✏️</button>
                        <button ?disabled=${!this._ready} @click=${() => this._setTool('rectangle')} title="${this.t('whiteboard.toolbar.rectangle')}">⬜</button>
                        <button ?disabled=${!this._ready} @click=${() => this._setTool('circle')} title="${this.t('whiteboard.toolbar.circle')}">⭕</button>
                        <button ?disabled=${!this._ready} @click=${() => this._setTool('text')} title="${this.t('whiteboard.toolbar.text')}">T</button>
                        <div class="w-px bg-slate-200 mx-1"></div>
                        <button @click=${this._clearCanvas} title="${this.t('whiteboard.toolbar.clear')}" class="text-red-500 hover:bg-red-50">🗑️</button>
                        ${this._isSaving ? html`<span class="text-xs text-slate-400 self-center px-2">${this.t('common.saving')}</span>` : ''}
                    </div>

                    ${functions?.app ? html`<div class="ai-panel" data-tour="magic-board-ai-panel">
                        <input id="magic-input" type="text" placeholder="${this.t('whiteboard.ai_prompt_placeholder')}" @keydown=${(e) => e.key === 'Enter' && this._handleMagicGen()}>
                        <button @click=${this._handleMagicGen} class="bg-gradient-to-r from-indigo-500 to-purple-500 text-white border-none font-bold flex items-center gap-2">
                            ${this._isGenerating ? html`<div class="spinner w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>` : '✨'}
                            ${this.t('whiteboard.magic_btn')}
                        </button>
                    </div>` : ''}
                ` : ''}

                <div data-tour="magic-board-canvas" class="canvas-container">
                    <canvas id="c"></canvas>
                </div>
            </div>
        `;
    }
}
customElements.define('magic-board-view', MagicBoardView);
