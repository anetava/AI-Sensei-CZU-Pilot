import {caseTemplates} from '../../public/js/case-studio/templates.mjs';
import {demoOpportunities,normalizeOffer} from '../../public/js/career/domain.mjs';

export const careerAccounts=Object.freeze({
  candidate:{uid:'preview-adult',email:'dospely@ante.test',role:'student',displayName:'Dospělý zájemce',careerDesk:true},
  employer:{uid:'preview-company',email:'firma@ante.test',role:'student',displayName:'Partnerská firma',careerDesk:true},
});
export function schoolLabDocuments(){
  const school='horizont',group='ukazkova-trida',owner='preview-ucitel';
  const org='model-praxe',company='Modelová společnost pro odbornou praxi';
  const records={
    ['careerCompanies/'+org]:{name:company,verified:true,synthetic:true},
    ['careerTestActors/'+careerAccounts.candidate.uid]:{role:'candidate',adult:true,synthetic:true},
    ['careerTestActors/'+careerAccounts.employer.uid]:{role:'employer',companyId:org,synthetic:true},
  };
  records['careerPilotInvites/horizont-pokus']={synthetic:true,remaining:100};
  records['careerTestActors/preview-student-3']={role:'candidate',adult:true,synthetic:true};
  const partnerId='meziborovy-projekt';
  records['institutions/'+school+'/partnerOffers/'+partnerId]={title:'Interpretace výzkumných dat pro vzdělávání zaměstnanců',body:'Připravte pro modelové pracoviště vyhodnocení dvou odborných článků a navrhněte malé ověření ve výuce.',ownerId:'preview-instruktor',status:'approved',date:'2026-12-01',version:2};
  records['pilotLicenceScopes/institution_'+school]={synthetic:true,currency:'CZK',version:0};
  records['pilotLicenceScopes/employer_'+org]={synthetic:true,currency:'CZK',version:0};
  const academicId='horizont-seminar';
  const academic={id:academicId,audience:'learner',title:'Modelová fakulta · odborná obhajoba v semináři',programme:'Modelový program vzdělávání dospělých',
    source:'Cvičné rozhodnutí modelové programové rady č. 1/2026 pro tuto testovací instituci.',sourceUrl:'',version:2,
    approvedAt:Date.UTC(2026,11,1),criteria:[
      {id:'metoda',title:'Vysvětlit způsob získání důkazu',criterion:'Studující identifikuje použitou metodu a přesné místo v metodice.',evidence:'Odkaz na metodu a vlastní odůvodnění zvoleného postupu.'},
      {id:'hranice',title:'Vymezit podmínky zobecnění',criterion:'Studující při změně situace obhájí, kdy by závěr změnil.',evidence:'První stanovisko, změněná podmínka a odůvodněná reakce.'}
    ]};
  const academicRoot='institutions/'+school+'/academicFrameworks/'+academicId;
  records[academicRoot]=academic;
  records[academicRoot+'/revisions/2']=academic;
  records['institutions/'+school+'/academicFrameworkDrafts/'+academicId]={...academic,status:'approved',approvedVersion:2,updatedAt:academic.approvedAt,approvedBy:'preview-reditelka'};
  const teachingId='horizont-vs-didaktika';
  const teaching={id:teachingId,audience:'educator',title:'Modelová fakulta · vysokoškolská didaktika',programme:'Profesní rozvoj vyučujících seminářů',
    source:'Cvičné rozhodnutí modelové programové rady č. 2/2026 pro tuto testovací instituci.',sourceUrl:'',version:2,approvedAt:academic.approvedAt,
    criteria:[{id:'obhajoba',title:'Vést obhajobu odborného tvrzení',criterion:'Vyučující vyžádá konkrétní doklad, dává studujícímu prostor vysvětlit použitou metodu a podle odpovědi pokládá navazující otázku.',evidence:'Anonymizovaný úryvek zadání, vlastní otázka vyučujícího a popis navazující úpravy semináře.'}]};
  const teachingRoot='institutions/'+school+'/academicFrameworks/'+teachingId;
  records[teachingRoot]=teaching;
  records[teachingRoot+'/revisions/2']=teaching;
  records['institutions/'+school+'/academicFrameworkDrafts/'+teachingId]={...teaching,status:'approved',approvedVersion:2,updatedAt:teaching.approvedAt,approvedBy:'preview-reditelka'};
  for(const person of Object.values(careerAccounts))records['users/'+person.uid]={name:person.displayName,email:person.email,role:person.role,memberOfGroups:[]};
  for(const entry of demoOpportunities) records['careerOpportunities/'+entry.id]={id:entry.id,companyId:org,company,offer:normalizeOffer(entry),active:true,version:1};
  for(const id of ['porce','studie','recepce']){
    const sample=caseTemplates.find(t=>t.id===id);
    if(!sample)throw Error('Chybí výchozí sada '+id);
    const set=JSON.parse(JSON.stringify(sample.set));
    if(id==='studie')Object.assign(set,{institutionId:school,partnerId,industryProject:records['institutions/'+school+'/partnerOffers/'+partnerId].title,frameworkId:academicId,frameworkVersion:2,criterionIds:['metoda','hranice'],academicFramework:academic.title,faculty:'Modelová fakulta',programme:'Vzdělávání dospělých',courseCode:'MET-01',outcomes:'Student porovná zdroj, výsledek měření a hranice přenosu závěru.'});
    if(id==='recepce')set.cards[0].cases[0].xr={environment:'hotel',first:0,second:0,hotspot:'station',brief:'Určete obslužné místo a ověřte modelovou průchodnost obou tras.',hotspotNote:'Pozorujte vztah stanoviště k oběma trasám.'};
    const partner=records['institutions/'+school+'/partnerOffers/'+partnerId];
    const approvedCourse=id==='studie'?{partner:{id:partnerId,title:partner.title,brief:partner.body},framework:{id:academicId,title:academic.title,version:2,criteria:academic.criteria}}:{};
    const bank='users/'+owner+'/caseBank/'+id;
    records[bank]={title:set.title,subject:set.subject,version:1,updatedAt:0};
    records[bank+'/versions/1']={set,version:1,createdAt:0};
    records['institutions/'+school+'/classes/'+group+'/caseReleases/'+id]={modelExample:true,approvedCourse,setId:id,owner,version:1,title:set.title,subject:set.subject,count:set.cards.length,active:true,createdAt:0};
  }
  return records;
}
