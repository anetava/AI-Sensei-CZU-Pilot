const photo = {href:'/ukazky/fotografie-vysledek.png',cs:'Vyplněný rozbor dřevěného spoje',en:'Reviewed wood joint analysis',pt:'Análise de uma junta de madeira'};
const portfolio = {href:'/ukazky/portfolio-z-praxe.pdf',cs:'Vyplněné portfolio z praxe (PDF)',en:'Completed teaching portfolio (PDF)',pt:'Portfólio de estágio preenchido (PDF)'};

// Only editorial examples captured with fictitious test accounts are bundled.
export function workedExample(module, language = 'cs') {
  const file = ['workshop-photo','practice'].includes(module) ? photo :
    ['practice-portfolio','pedagogical-practice'].includes(module) ? portfolio : null;
  if (!file) return null;
  return {href:file.href,label:file[language === 'pt-br' ? 'pt' : language] || file.cs};
}
