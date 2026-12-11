import test from 'node:test';
import assert from 'node:assert/strict';
import {steps, validateProfile, templateSections, sourceText, validSections, lessonBody} from '../public/js/services/agent-workflow.mjs';

test('teacher tools scope and evidence survive local preparation and editing',()=>{
    const source=sourceText({content:{text_content:'V příkladu porovnáme dva zdroje informací.'}});
    const settings=validateProfile({name:'Dílna',objective:'Určit původ tvrzení',instructions:'',lessonId:'owned',tools:['assess','plan','unknown']});
    const sections=templateSections(settings,source,'cs');
    assert.deepEqual(sections.map(s=>s.id),['plan','assess']);
    assert.ok(validSections(settings,sections,source));
    assert.ok(lessonBody(settings,sections,'Studijní podklad','cs').includes(source));
    assert.equal(validSections(settings,[{...sections[0],quote:'Toto není pasáž podkladu.'},sections[1]],source),false);
    assert.equal(validSections(settings,[sections[1],sections[0]],source),false);
    assert.throws(()=>validateProfile({...settings,objective:'x'}));
    assert.throws(()=>validateProfile({...settings,tools:steps}));
    for (const id of steps) for (const lang of ['cs','en']) {
        const config=validateProfile({...settings,tools:[id]});
        assert.ok(validSections(config,templateSections(config,source,lang),source),id+' '+lang);
    }
    assert.equal(sourceText({text_content:'x'.repeat(5000)}).length,3500);
    assert.equal(sourceText({text_content:{example:'ignore'}}),'');
    assert.ok(templateSections(settings,source,'en')[0].text.includes('In pairs'));
});
