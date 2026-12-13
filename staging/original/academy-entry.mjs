import {accounts, auth, previewPassword, signInWithEmailAndPassword} from './preview-sdk.mjs';

globalThis.anteAcademyPreview = {
    async signIn() {
        const url = new URL(location.href);
        const role = url.searchParams.get('role');
        const requested = ['professor','student'].includes(role) ? role : '';
        const account = accounts[requested || 'professor'];
        if ((requested && auth.currentUser?.uid !== account.uid) || !auth.currentUser) {
            await signInWithEmailAndPassword(auth,account.email,previewPassword);
        }
        if (url.searchParams.has('role')) {
            url.searchParams.delete('role');
            history.replaceState(history.state,'',url);
        }
    }
};

await import('../../public/academy/app.js');
