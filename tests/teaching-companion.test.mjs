import test from 'node:test';
import assert from 'node:assert/strict';
import {companionContext, companionSources, companionDraft, orderedSections, worksheetText} from '../public/js/services/companion-workflow.mjs';
import {validSections} from '../public/js/services/agent-workflow.mjs';

const lesson={id:'own',ownerId:'teacher',title:'Měření',text_content:'Kontrolu proveďte podle výkresu a zaznamenejte místo měření.'};

test('contextual work uses owned source extracts and preserves canonical approval order separately from teaching order',()=>{
    assert.deepEqual(companionSources([lesson,{...lesson,id:'other',ownerId:'someone-else'},{...lesson,id:'empty',text_content:'x'}],'teacher'),[lesson]);
    assert.deepEqual(companionSources([lesson],''),[]);
    for(const [route,scope] of Object.entries({editor:'lesson','project-editor/id':'project',practice:'practice','case-studio':'audit',university:'audit',analytics:'feedback',feedback:'feedback','adaptio/mentor':'growth'})){
        const area=companionContext(route);
        assert.equal(area.id,scope);
        const draft=companionDraft(area,'Posoudit a doložit rozhodnutí',lesson);
        assert.ok(validSections(draft.profile,draft.sections,draft.source));
        assert.deepEqual(orderedSections(area,draft).map(s=>s.id),area.tools);
        assert.ok(worksheetText(area,draft,lesson.title).includes(lesson.text_content));
    }
});

test('manual worksheets do not fabricate source passages or grades and allow qualified teacher focus text',()=>{
    const area=companionContext('project-editor','en');
    const draft=companionDraft(area,'Compare the $& difference with the brief',undefined);
    assert.ok(!draft.source && draft.sections.every(s=>!s.quote));
    const text=worksheetText(area,{...draft,mode:'template'});
    assert.ok(text.includes('$& difference'));
    assert.ok(text.indexOf('First working version')<text.indexOf('Defend the revision'));
    assert.ok(!text.includes('Source ·'));
    assert.throws(()=>companionDraft(area,'   ',lesson),/profile/);
});
