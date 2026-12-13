import {buildOriginalPreview} from './build-original-preview.mjs';

const [destination,mode] = process.argv.slice(2);
if (!destination || (mode !== undefined && mode !== '--emulator')) {
    throw Error('Usage: node tools/build-academy-preview.mjs <new-directory> [--emulator]');
}
console.log(await buildOriginalPreview(destination,{academy:true,emulator:mode==='--emulator'}));
