export function learningRollup() {
    let classes=0,publishedAssignments=0,photoAssignments=0;
    const submitted=new Set<string>(),reviewed=new Set<string>(),revisions=new Set<string>(),reflections=new Set<string>();
    const totals={submitted:0,reviewed:0,revisions:0,reflections:0};
    const disclose=(actors:Set<string>,n:number)=>actors.size===0 || actors.size>=5 ? n : null;
    return {
        classroom(published:number){classes++;publishedAssignments+=published;},
        photo(){photoAssignments++;},
        answer(uid:string,state:string,reflected:boolean){
            if(!['submitted','accepted','revise'].includes(state))return;
            submitted.add(uid);totals.submitted++;
            if(state==='accepted' || state==='revise'){reviewed.add(uid);totals.reviewed++;}
            if(state==='revise'){revisions.add(uid);totals.revisions++;}
            if(reflected){reflections.add(uid);totals.reflections++;}
        },
        result(){return {classes,publishedAssignments,photoAssignments,threshold:5,
            scope:'Evidence registrovaných tříd školy, zveřejněných institucionálních zadání a fotografických úloh přiřazeného vyučujícího. U prací se započítává poslední stav každé odevzdávky nynějšího člena třídy. Výběr nepokrývá veškerou výuku ani ŠVP.',
            outcome:submitted.size<5 ? null : {contributors:submitted.size,submitted:totals.submitted,reviewed:disclose(reviewed,totals.reviewed),
                revisions:disclose(revisions,totals.revisions),reflections:disclose(reflections,totals.reflections)}};}
    };
}
