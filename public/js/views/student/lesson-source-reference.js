import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import * as firebase from '../../firebase-init.js';
import {translationService} from '../../utils/translation-service.js';

const labels={
  model:['Otázka AI podle studijního textu','AI question grounded in the lesson','Pergunta da IA com base na aula'],
  'source-prompt':['Nápověda ze studijního textu · bez AI','Study-text hint · no AI','Pista do texto de estudo · sem IA'],
  'no-material':['Bez dostupného studijního textu','No study text available','Sem texto de estudo disponível'],
  open:['Otevřít úryvek','Open passage','Abrir trecho'],close:['Skrýt úryvek','Hide passage','Ocultar trecho'],
  error:['Úryvek již není dostupný nebo se změnil přístup.','The passage is no longer available or access has changed.','O trecho não está mais disponível ou o acesso mudou.'],
  sample:['Jak mohu ověřit tvrzení ve studijním textu?', 'How can I verify a claim in the study text?', 'Como posso verificar uma afirmação no texto de estudo?'],
  local:['Nápověda z textu bez AI','Study-text hint without AI','Pista do texto sem IA']
};
export const tutorLabel = key => labels[key]?.[translationService.currentLanguage==='en'?1:translationService.currentLanguage==='pt-br'?2:0] || '';
class LessonSourceReference extends LitElement {
  static properties={lessonId:{},referenceId:{},number:{type:Number},mode:{},answer:{},passage:{state:true},error:{state:true},loading:{state:true}};
  createRenderRoot(){return this;}
  willUpdate(changed){
    if (changed.has('lessonId') || changed.has('referenceId')) {this.passage='';this.error=false;this.loading=false;}
  }
  async open(){
    if (this.passage){this.passage='';return;}
    const lesson=this.lessonId,id=this.referenceId,actor=firebase.auth.currentUser?.uid;
    this.error=false;this.loading=true;
    try {
      const result=await httpsCallable(firebase.functions,'getAiAssistantResponse')({mode:'lesson-reference',lessonId:lesson,referenceId:id});
      if (this.lessonId === lesson && this.referenceId === id && firebase.auth.currentUser?.uid===actor && this.isConnected) this.passage=result.data.passage.text;
    } catch { if(this.lessonId===lesson && this.referenceId===id) this.error=true; }
    finally {if(this.lessonId===lesson && this.referenceId===id) this.loading=false;}
  }
  render(){return html`<aside class="clear-both mb-2 px-2 text-sm text-slate-600">
      <p class="font-semibold text-indigo-700">${tutorLabel(this.mode)}</p><p class="my-2 whitespace-pre-wrap text-slate-800">${this.answer}</p>
      ${this.referenceId ? html`<button type="button" class="ml-2 font-semibold text-indigo-700" aria-expanded=${String(Boolean(this.passage))} ?disabled=${this.loading} @click=${this.open}>${tutorLabel(this.passage?'close':'open')} · ${this.number}</button>`:nothing}
      ${this.passage?html`<blockquote class="mt-2 border-l-2 border-indigo-500 pl-3 whitespace-pre-wrap">${this.passage}</blockquote>`:nothing}
      ${this.error?html`<p role="status">${tutorLabel('error')}</p>`:nothing}
    </aside>`;}
}
customElements.define('lesson-source-reference',LessonSourceReference);
