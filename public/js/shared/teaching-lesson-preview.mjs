import {lessonPayload} from './journeys/lessons.mjs';
import {studyText,readablePost,podcastTranscript,youtubeVideoId} from '../utils/lesson-materials.mjs';
import {readCards} from '../views/student/retrieval-schedule.mjs';

const plain=value=>typeof value==='string'?value:'';
const arr=(v,field)=>Array.isArray(v)?v:Array.isArray(v?.[field])?v[field]:[];
/** Read-only projection. Only student-facing fields are copied into a teacher's rehearsal. */
export function lessonPreviewBlocks(lesson={},locale='cs'){
  const en=locale==='en',blocks=[];
  const add=(id,type,cs,title,detail)=>blocks.push({id:'ante-material-'+id,type,title:en?title:cs,...detail});
  const body=studyText(lesson.text_content??lesson.content);
  if(body)add('text','reading','Studijní text','Reading',{body,markdown:true});
  const slides=arr(lessonPayload(lesson.presentation??lesson.presentationData),'slides');
  if(slides.length)add('presentation','presentation','Prezentace','Presentation',{slides:slides.map(s=>({title:plain(s?.title),body:arr(s?.points).filter(x=>typeof x==='string').join('\n')}))});
  for(const [type,raw,cs,title] of [['quiz',lesson.quiz??lesson.quizData,'Kvíz','Quiz'],['test',lesson.test??lesson.testData,'Test','Test']]){
    const qs=arr(lessonPayload(raw),'questions').map(q=>({question:plain(q?.question_text||q?.question||q?.text),options:arr(q?.options).map(plain).filter(Boolean)})).filter(q=>q.question);
    if(qs.length)add(type,'questionnaire',cs,title,{questions:qs});
  }
  const vid=youtubeVideoId(lesson.videoUrl??lesson.youtube_link);
  if(vid)add('movie','video','Video','Video',{youtube:vid});
  const podcast=podcastTranscript(lesson.podcast_script||(!lesson.post?.content&&lesson.post));
  const audio=plain(lesson.podcast_audio_url||lesson.podcast_audio_path);
  if(podcast||audio)add('audio',audio?'audio':'reading','Podcast','Podcast',{body:podcast,url:audio});
  const post=readablePost(lesson.social_post||lesson.postContent||lesson.postData||lesson.post);
  if(post)add('post','reading','Příspěvek','Post',{body:post.content});
  const cards=readCards(lesson.flashcards);
  if(cards.length)add('cards','studyCards','Studijní kartičky','Flashcards',{cards});
  const panels=arr(lessonPayload(lesson.comic_script??lesson.comic),'panels').map(p=>({title:plain(p?.title||p?.caption),body:plain(p?.dialogue||p?.text||p?.scene_description||p?.visual_description),url:plain(p?.imageUrl||p?.image_url)})).filter(p=>p.title||p.body||p.url);
  if(panels.length)add('comic','presentation','Komiks','Comic',{slides:panels});
  if(plain(lesson.mindmap))add('mindmap','reading','Myšlenková mapa','Mind map',{body:lesson.mindmap});
  const method=lesson.methodScenario;
  if(Array.isArray(method?.steps)){
    const steps=method.steps.map(s=>({title:plain(s?.title),body:plain(s?.prompt||s?.studentTask||s?.instruction)})).filter(s=>s.title||s.body);
    if(steps.length)add('method','presentation','Metodický scénář','Learning scenario',{slides:steps});
  }
  const roles=arr(lesson.mission_config?.roles).map(r=>plain(r?.title)).filter(Boolean);
  if(lesson.mission_config?.active && roles.length)add('mission','reading','Týmové role','Team roles',{body:roles.join('\n')});
  return blocks;
}
