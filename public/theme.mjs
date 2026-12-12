const storeKey='ante-color-theme';
function selected(){
    try{return localStorage.getItem(storeKey)==='dark'?'dark':'light';}
    catch{return 'light';}
}
function apply(){
    document.documentElement.dataset.theme=selected();
    document.querySelectorAll('ante-theme-switch').forEach(element=>element.refresh?.());
}
class ThemeSwitch extends HTMLElement {
    connectedCallback(){
        if(!this.button){
            this.button=document.createElement('button');
            this.button.type='button';
            this.button.className='ante-theme-control';
            this.button.addEventListener('click',()=>{
                const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
                try{localStorage.setItem(storeKey,theme);}catch{}
                document.documentElement.dataset.theme=theme;
                document.querySelectorAll('ante-theme-switch').forEach(element=>element.refresh());
            });
            this.append(this.button);
        }
        this.refresh();
    }
    refresh(){
        if(!this.button)return;
        const dark=document.documentElement.dataset.theme==='dark';
        const lang=document.documentElement.lang;
        const label=lang==='en'?'Dark mode':lang.startsWith('pt')?'Modo escuro':'Tmavý režim';
        this.button.textContent=label;
        this.button.setAttribute('aria-pressed',String(dark));
    }
}
if(!customElements.get('ante-theme-switch'))customElements.define('ante-theme-switch',ThemeSwitch);
window.addEventListener('storage',e=>{if(e.key===storeKey)apply();});
new MutationObserver(apply).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
apply();
