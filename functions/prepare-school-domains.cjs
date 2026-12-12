const {mkdirSync,copyFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const output=join(__dirname,'lib');
mkdirSync(output,{recursive:true});
for(const [file,target] of [['case-studio/audit-model.mjs','case-audit'],['career/domain.mjs','career-domain']]){
  copyFileSync(join(__dirname,'../public/js',file),join(output,target+'.mjs'));
}
writeFileSync(join(output,'school-domains.cjs'),"module.exports=async()=>({audit:await import('./case-audit.mjs'),career:await import('./career-domain.mjs')});\n");
