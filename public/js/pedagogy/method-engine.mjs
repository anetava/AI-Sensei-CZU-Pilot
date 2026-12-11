import {methodPathway} from './method-pathways.mjs';
import {methodCatalog} from './method-catalog.mjs';

export const methodLanguage = language => language === 'en' ? 'en' : 'cs';
export const methods = methodCatalog.map(({id, names}) => ({id, names}));
export const supports = {
  beginner: {
    cs: 'Nejprve projděte jeden vzorový příklad s učitelem. U každého kroku označte místo, kde potřebujete oporu.',
    en: 'Start with one worked example with the teacher. At each step identify where you need support.'
  },
  intermediate: {
    cs: 'Pracujte samostatně. Před odevzdáním porovnejte postup s jedním příkladem z výukových materiálů.',
    en: 'Work independently. Before finishing, compare your approach with an example from the lesson resources.'
  },
  advanced: {
    cs: 'Ověřte svůj postup i pro hraniční případ. Uveďte podmínku, při které by se závěr změnil.',
    en: 'Test your approach on an edge case. Identify a condition under which the conclusion would change.'
  }
};

function validText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function readObjectives(input) {
  const values = typeof input === 'string' ? input.split('\n') : input;
  if (!Array.isArray(values) || values.length > 12 || values.some(value => typeof value !== 'string')) return [];
  return values.map(value => value.trim()).filter(Boolean);
}

function allocateTime(total, weights) {
  const available = total - weights.length;
  const sum = weights.reduce((n, weight) => n + weight, 0);
  const quotas = weights.map(weight => available * weight / sum);
  const minutes = quotas.map(quota => 1 + Math.floor(quota));
  const order = quotas.map((q, i) => ({i, remainder: q % 1})).sort((a,b) => b.remainder - a.remainder);
  const remaining = total - minutes.reduce((a,b) => a+b, 0);
  for (const {i} of order.slice(0, remaining)) minutes[i]++;
  return minutes;
}

export function buildMethodScenario({topic, objectives: input, minutes, level, method, language = 'cs'}) {
  const definition = methodCatalog.find(row => row.id === method);
  const objectives = readObjectives(input);
  if (!definition || !Object.hasOwn(supports, level) || !validText(topic, 300) ||
      !objectives.length || objectives.some(goal => !validText(goal, 500)) ||
      !Number.isInteger(minutes) || minutes < 3 || minutes > 480) {
    throw new RangeError('Invalid lesson scenario parameters.');
  }
  const lang = methodLanguage(language);
  const time = allocateTime(minutes, definition.weights);
  return {
    version: 1, method, topic: topic.trim(), objectives, level, language: lang, minutes,
    support: supports[level][lang], pathway:methodPathway(method,lang),
    steps: definition.phases.map((row, i) => ({id: 'p'+(i+1), ...row[lang], minutes: time[i]}))
  };
}

export function validScenario(s) {
  return Boolean(s && s.version === 1 && ['cs','en'].includes(s.language) &&
    methods.some(m => m.id === s.method) && Object.hasOwn(supports, s.level) &&
    (!s.pathway || (validText(s.pathway.question, 300) && Array.isArray(s.pathway.options) && s.pathway.options.length === 2 &&
      s.pathway.options.every((option,i) => option && option.id === ['a','b'][i] && validText(option.label, 150) && validText(option.instruction, 1000)))) &&
    validText(s.topic, 300) && validText(s.support, 1500) &&
    Array.isArray(s.objectives) && s.objectives.length >= 1 && s.objectives.length <= 12 && s.objectives.every(goal => validText(goal, 500)) &&
    Number.isInteger(s.minutes) && s.minutes >= 3 && s.minutes <= 480 &&
    Array.isArray(s.steps) && s.steps.length === 3 && s.steps.every((step, i) =>
      step && step.id === 'p'+(i+1) && validText(step.title, 150) && validText(step.action, 1500) &&
      validText(step.evidence, 800) && Number.isInteger(step.minutes) && step.minutes >= 1) &&
    s.steps.reduce((n, step) => n + step.minutes, 0) === s.minutes);
}

export function approvedScenario(s) {
  return validScenario(s) && validText(s.approvedBy, 128) && typeof s.revision === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s.revision);
}
