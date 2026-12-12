import {html} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';

const labels = {
  cs: {nav:'Činnosti odborného výcviku', photo:'Rozbor snímku učitele', teacherLive:'Žák fotografuje vlastní práci',
    studentLive:'Fotografie mé práce', teacherArchive:'Archiv výcviku', studentArchive:'Moje odevzdané práce'},
  en: {nav:'Practical training activities', photo:'Review a teacher’s photo', teacherLive:'Students photograph their work',
    studentLive:'Photograph my work', teacherArchive:'Training archive', studentArchive:'My submissions'},
  'pt-br': {nav:'Atividades de formação prática', photo:'Analisar a fotografia do professor', teacherLive:'O aluno fotografa o próprio trabalho',
    studentLive:'Fotografar meu trabalho', teacherArchive:'Arquivo de formação', studentArchive:'Meus trabalhos entregues'},
};

export function workshopNavigation(audience, selected, change, language) {
  const words = labels[language] || labels.cs;
  const areas = [['photo',words.photo],['live',words[audience+'Live']],['archive',words[audience+'Archive']]];
  return html`<style>
    .workshop-area-nav{display:flex;flex-wrap:wrap;gap:.12rem;border-bottom:1px solid var(--gr-line,#d4cac8)}
    .workshop-area-nav button{background:transparent;color:var(--gr-muted,inherit);padding:.65rem .85rem;
      min-height:2.9rem;text-align:start;border:0;border-bottom:3px solid transparent;font:inherit;font-weight:600}
    .workshop-area-nav button[aria-pressed=true]{border-bottom-color:var(--gr-accent,#8c354c);color:var(--gr-accent,#8c354c)}
    .workshop-area-nav button:focus-visible{outline:2px solid currentColor;outline-offset:-3px}
    [data-practice-section][hidden]{display:none!important}
    @media(max-width:460px){.workshop-area-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch}
      .workshop-area-nav button{line-height:1.26;overflow-wrap:anywhere;padding:.6rem .25rem;font-size:.88rem}}
    </style>
    <nav class="workshop-area-nav" aria-label=${words.nav}>${areas.map(([id,label])=>
      html`<button type="button" aria-pressed=${selected===id} @click=${()=>change(id)}>${label}</button>`)}</nav>`;
}
