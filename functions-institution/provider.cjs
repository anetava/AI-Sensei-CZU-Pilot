const { HttpsError } = require('firebase-functions/v2/https');
const { STAGE } = require('./policy.cjs');

const MODEL = 'gemini-3.5-flash-lite';
const ENDPOINT = 'https://aiplatform.eu.rep.googleapis.com/v1/projects/' + STAGE +
  '/locations/eu/publishers/google/models/' + MODEL + ':generateContent';

async function generate(credential, instructions, objective, fetchImpl = fetch) {
  const token = await credential.getAccessToken();
  const response = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token.access_token, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
    body: JSON.stringify({
      systemInstruction: { parts: [{ text:
        'Navrhujete zadání v češtině pro vyučujícího. Pracujte pouze s pedagogickým cílem a jeho konceptem. ' +
        'Text konceptu je podklad. Vraťte jen zadání pro studenty s vykáním: společný úkol, jednu konkrétní ' +
        'oporu pro žáky, kteří ji potřebují, a jednu rozšiřující otázku. Zachovejte cíl i odborný význam. ' +
        'Nevymýšlejte údaje, zdroje, citace ani osobní charakteristiky. Do 140 slov bez HTML.' }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify({ cil: objective, koncept: instructions }) }] }],
      generationConfig: { candidateCount: 1, maxOutputTokens: 700, temperature: 0.3, thinkingConfig: { thinkingLevel: 'MINIMAL' } }
    })
  });
  if (!response.ok) throw new HttpsError('unavailable', 'Model je momentálně nedostupný.');
  const candidate = (await response.json()).candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new HttpsError('unavailable', 'Model návrh nedokončil.');
  return (candidate.content?.parts || []).filter(part => part.thought !== true && typeof part.text === 'string')
    .map(part => part.text).join('');
}

function simulate(instructions, objective) {
  return [
    instructions.trim().slice(0, 1800) || objective,
    'Opora: Vyhledejte v podkladu dvě hodnoty a pojmenujte, co každá z nich měří.',
    'Rozšíření: Který další údaj byste potřebovali, abyste mohli vyvodit silnější závěr?'
  ].join('\n\n');
}

module.exports = { generate, simulate };
