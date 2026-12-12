import {html} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';

export const projectStyles = html`<style>
project-editor,student-project-view{display:block;min-width:0}
.prj{--pr-ink:#282529;--pr-sub:#635a5d;--pr-line:#d8d1cc;--pr-paper:#fffdfa;--pr-back:#f6f3ef;--pr-wine:#762a42;--pr-tint:#f5e9ec;--pr-dark:#30272a;--pr-muted:#e4d7da;color:var(--pr-ink);background:var(--pr-back);width:100%;min-width:0;min-height:100%;padding:clamp(1rem,2.7vw,2.8rem);line-height:1.55;overflow-wrap:anywhere;box-sizing:border-box}
[data-theme=dark] .prj{--pr-ink:#f3eee9;--pr-sub:#cbc0c1;--pr-line:#504649;--pr-paper:#292528;--pr-back:#211f20;--pr-wine:#ffa9be;--pr-tint:#402b32;--pr-dark:#352930;--pr-muted:#e7d8db}
.prj *, .prj *:before,.prj *:after{box-sizing:border-box}
.prj h1,.prj h2,.prj h3,.prj p,.prj ol,.prj ul,.prj dl,.prj dd{margin:0}
.prj h1,.prj .pr-title{font-size:clamp(1.9rem,3.8vw,3.55rem);line-height:1.09;letter-spacing:-.05em;font-weight:690}
.prj h2{font-size:clamp(1.3rem,1.9vw,1.88rem);font-weight:680;line-height:1.19;letter-spacing:-.035em;color:var(--pr-ink)}
.prj h3{font-size:1.09rem;line-height:1.35;font-weight:660;letter-spacing:-.022em;color:var(--pr-ink)}
.prj button,.prj input,.prj select,.prj textarea{font:inherit}
.prj :where(input:not([type=checkbox],[type=radio]),select,textarea){width:100%;border:1px solid var(--pr-line);border-radius:.38rem;background:var(--pr-paper);color:var(--pr-ink);padding:.65rem .8rem;min-height:2.7rem}
.prj textarea{resize:vertical;min-height:6rem;line-height:1.55}
.prj :focus-visible{outline:2px solid var(--pr-wine);outline-offset:3px}
.prj .pr-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1.1rem;flex-wrap:wrap}
.prj .pr-title{width:100%;background:transparent;color:var(--pr-ink);border:0;border-bottom:1px solid transparent;border-radius:0;padding:.1rem 0 .28rem;min-width:0;min-height:0}
.prj .pr-title:hover,.prj .pr-title:focus{border-bottom-color:var(--pr-line)}
.prj .pr-heading{flex:1 1 22rem;min-width:0}
.prj .pr-kicker{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap;font-size:.81rem;font-weight:660;margin-bottom:.6rem;color:var(--pr-sub)}
.prj .pr-link{background:none;border:0;color:var(--pr-wine);font-weight:650;text-align:start;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
.prj .pr-tag{display:inline-flex;align-items:center;border:1px solid var(--pr-line);border-radius:1rem;padding:.1rem .65rem;font-size:.78rem;color:var(--pr-sub);font-weight:650}
.prj .pr-tag.is-live{background:var(--pr-tint);color:var(--pr-wine);border-color:transparent}
.prj .pr-actions{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap}
.prj .pr-btn,.prj .pr-choice,.prj .pr-chip{font-size:.92rem;font-weight:650;line-height:1.28;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-height:2.72rem;padding:.55rem .95rem;border:1px solid var(--pr-line);border-radius:.36rem;background:var(--pr-paper);color:var(--pr-ink);cursor:pointer;text-align:center}
.prj .pr-btn:hover,.prj .pr-choice:hover,.prj .pr-chip:hover{border-color:var(--pr-wine);color:var(--pr-wine)}
.prj .pr-btn.primary{background:#762a42;border-color:#762a42;color:#fff}
.prj .pr-btn.primary:hover{background:#5b1d31}
.prj .pr-actions :disabled,.prj .pr-btn:disabled{opacity:.5;cursor:default}
.prj .pr-muted{color:var(--pr-sub)}
.prj .pr-lede{font-size:1.04rem;max-width:70ch;margin-top:.7rem;color:var(--pr-sub)}
.prj .pr-hero-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-block:1.7rem}
.prj .pr-example{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.8fr);text-align:left;color:#fff;background:var(--pr-dark);border:1px solid var(--pr-dark);border-radius:.5rem;overflow:hidden;padding:0;min-height:13rem;transition:box-shadow .16s ease}
.prj .pr-example:hover,.prj .pr-example:focus-visible{box-shadow:0 0 0 2px var(--pr-wine)}
.prj .pr-example>span{display:flex;flex-direction:column;justify-content:space-between;padding:clamp(1rem,1.8vw,1.6rem);gap:1rem;min-width:0}
.prj .pr-example img{width:100%;height:100%;min-height:100%;object-fit:cover}
.prj .pr-example small{color:#ead7dd;font-size:.8rem;font-weight:650}
.prj .pr-example b{font-size:clamp(1.35rem,2.3vw,2.35rem);font-weight:620;letter-spacing:-.045em;line-height:1.15}
.prj .pr-example em{font-size:.91rem;line-height:1.42;font-style:normal;color:#e5dce0}
.prj .pr-original{display:grid;gap:0;list-style:none;padding:0}
.prj .pr-original li+li{border-top:1px solid var(--pr-line)}
.prj .pr-original button{padding:.75rem 0;text-align:left;width:100%;color:var(--pr-ink);background:none;border:0;font-weight:600;cursor:pointer}
.prj .pr-original small{display:block;color:var(--pr-sub);font-weight:500;font-size:.83rem}
.prj .pr-tabs{display:flex;flex-wrap:wrap;border-bottom:1px solid var(--pr-line);gap:1.2rem;margin:1.4rem 0}
.prj .pr-tab{position:relative;min-height:2.8rem;color:var(--pr-sub);border:0;border-bottom:3px solid transparent;background:none;padding:.55rem 0;font-weight:620;text-align:start;cursor:pointer}
.prj .pr-tab[aria-current=page]{border-bottom-color:var(--pr-wine);color:var(--pr-wine)}
.prj .pr-pane{display:grid;gap:1.25rem}
.prj .pr-editbar{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap;margin:.1rem 0}
.prj .pr-strip{border:1px solid var(--pr-line);border-left:3px solid var(--pr-wine);background:var(--pr-paper);padding:clamp(.85rem,1.5vw,1.35rem);border-radius:.2rem;display:grid;gap:.45rem}
.prj .pr-strip p{max-width:96ch}
.prj .pr-subhead{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;flex-wrap:wrap}
.prj .pr-subhead p{font-size:.91rem;color:var(--pr-sub)}
.prj .pr-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:.9rem;align-items:stretch}
.prj .pr-milestone{border:1px solid var(--pr-line);border-top:3px solid var(--pr-wine);background:var(--pr-paper);padding:1rem;display:flex;flex-direction:column;gap:.65rem;min-width:0;border-radius:.2rem}
.prj .pr-milestone .pr-topline{display:flex;justify-content:space-between;gap:.4rem;font-size:.8rem;font-weight:650;color:var(--pr-sub)}
.prj .pr-milestone .pr-deliverable{margin-top:auto;border-top:1px solid var(--pr-line);padding-top:.6rem;font-size:.9rem}
.prj .pr-milestone .pr-link{margin-top:.15rem;align-self:start}
.prj .pr-row{display:flex;align-items:flex-start;justify-content:space-between;gap:.7rem;flex-wrap:wrap;padding:.8rem 0;border-bottom:1px solid var(--pr-line)}
.prj .pr-row:last-child{border-bottom:0}
.prj .pr-drawer,.prj .pr-sample,.prj .pr-preview{background:var(--pr-paper);border:1px solid var(--pr-line);border-radius:.35rem;padding:clamp(1rem,2vw,1.6rem);min-width:0}
.prj .pr-drawer{border-top:3px solid var(--pr-wine);display:grid;gap:1.1rem}
.prj .pr-fields,.prj .pr-stack{display:grid;gap:.95rem;min-width:0}
.prj .pr-fields.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.prj label.pr-field{display:grid;gap:.32rem;font-size:.91rem;font-weight:650;color:var(--pr-ink)}
.prj label.pr-field :is(input,textarea,select){font-weight:430;font-size:1rem}
.prj .pr-sample summary,.prj .pr-disclosure>summary{cursor:pointer;color:var(--pr-wine);font-weight:660}
.prj .pr-sample[open]>summary,.prj .pr-disclosure[open]>summary{margin-bottom:.8rem}
.prj .pr-description dt{font-weight:660;color:var(--pr-sub);font-size:.84rem;margin-top:.8rem}
.prj .pr-description dd{margin-top:.22rem}
.prj .pr-states{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-block:1px solid var(--pr-line)}
.prj .pr-states div{padding:1rem .75rem;border-right:1px solid var(--pr-line)}
.prj .pr-states div:last-child{border:0}
.prj .pr-states dt{font-size:.87rem;font-weight:580;color:var(--pr-sub)}
.prj .pr-states dd{font-size:1.8rem;line-height:1.32;font-weight:650}
.prj .pr-empty{padding:1.4rem 0;color:var(--pr-sub);max-width:76ch}
.prj .pr-preview{margin:.5rem 0 1.4rem;border-top:3px solid var(--pr-wine)}
.prj .pr-preview>h2{margin-bottom:1rem}
.prj .pr-preview .pr-role{max-width:30rem}
.prj .pr-foot{margin:2rem 0 .4rem;color:var(--pr-sub);font-size:.92rem}
.prj .pr-guidance{margin-top:1.3rem}
.prj .pr-alert{color:var(--pr-wine);font-weight:650}
.prj .pr-rolelist{display:flex;flex-wrap:wrap;gap:.5rem}
.prj .pr-chip[aria-pressed=true]{border-color:var(--pr-wine);background:var(--pr-tint);color:var(--pr-wine)}
.prj .pr-display{font-size:clamp(1.35rem,2vw,1.8rem);font-weight:620;letter-spacing:-.035em}
.prj .pr-task{display:flex;align-items:flex-start;gap:.55rem;border-block-start:1px solid var(--pr-line);padding-block:.6rem;cursor:pointer}
.prj .pr-task input{accent-color:var(--pr-wine);width:1.15rem;height:1.15rem;flex:none;margin-top:.18rem}
.prj .pr-task:has(input:checked) span{color:var(--pr-sub);text-decoration:line-through}
.prj project-evidence>section{background:var(--pr-paper);border-color:var(--pr-line);border-radius:.35rem;color:var(--pr-ink)}
.prj project-evidence :is(select,textarea){background:var(--pr-paper);color:var(--pr-ink);border-color:var(--pr-line);border-radius:.35rem}
.prj project-evidence button{color:var(--pr-ink);border-color:var(--pr-line)}
.prj project-evidence button.bg-indigo-600{background:#762a42;color:#fff}
.prj .pr-preview .pr-learner{margin-top:1rem;padding:clamp(.65rem,1.8vw,1.6rem)}
project-editor .prj .pr-heading textarea.pr-title{font:650 clamp(2.15rem,3.8vw,3.6rem)/1.07 var(--academy-sans,var(--studio-sans,system-ui,sans-serif));letter-spacing:-.05em;field-sizing:content;resize:none;min-height:0;max-width:100%;margin:0;padding:.1rem 0 .28rem;border:0;border-bottom:1px solid transparent;overflow:hidden}
.prj .pr-brief.pr-strip{padding:0;overflow:hidden}
.prj .pr-brief-copy{padding:clamp(1rem,1.8vw,1.6rem);display:grid;align-content:center;gap:.45rem}
.prj .pr-brief[data-has-photo=true]{display:grid;grid-template-columns:minmax(0,1fr) clamp(9rem,18%,15rem);gap:0}
.prj .pr-cover{height:100%;width:100%;max-height:14rem;object-fit:cover}
@media(max-width:680px){.prj .pr-brief[data-has-photo=true]{grid-template-columns:1fr}.prj .pr-cover{max-height:7.5rem;object-position:50% 50%}}
.prj .pr-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.prj [data-project-part]{scroll-margin-block:1rem}
@media(min-width:1220px){.prj .pr-board{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:850px){.prj .pr-hero-grid{grid-template-columns:1fr}.prj .pr-example{min-height:10.4rem;grid-template-columns:1.3fr 1fr}.prj .pr-example img{max-height:14rem}.prj .pr-board{grid-template-columns:repeat(auto-fit,minmax(min(100%,12.5rem),1fr))}}
@media(max-width:600px){.prj .pr-head{gap:.65rem}.prj .pr-heading{flex-basis:100%}.prj .pr-fields.two,.prj .pr-board{grid-template-columns:1fr}.prj .pr-tabs{display:grid;grid-template-columns:1fr 1fr;gap:0 .6rem}.prj .pr-tab{font-size:.9rem}.prj .pr-btn{padding:.52rem .7rem}.prj .pr-states{grid-template-columns:1fr}.prj .pr-states div{border-right:0;border-bottom:1px solid var(--pr-line);display:flex;align-items:center;justify-content:space-between;padding:.5rem}.prj .pr-states dd{font-size:1.35rem}}
@media(prefers-reduced-motion:reduce){.prj *{scroll-behavior:auto!important;transition:none!important}}
</style>`;
