import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { getBlob, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';
import { storage } from '../firebase-init.js';

export function practicalResult(row) {
    return row?.humanReview
        ? {
              ...row,
              ...row.humanReview,
              status: 'evaluated',
              result: row.humanReview.grade === 'F' ? 'fail' : 'pass',
          }
        : row;
}

class PracticalPhoto extends LitElement {
    static properties = { path: {}, legacyUrl: {}, label: {}, url: { state: true }, failed: { state: true } };
    createRenderRoot() {
        return this;
    }
    updated(changed) {
        if (changed.has('path') || changed.has('legacyUrl')) this.load();
    }
    connectedCallback() {
        super.connectedCallback();
        if (this.hasUpdated) this.load();
    }
    disconnectedCallback() {
        this.token = null;
        this.clear();
        super.disconnectedCallback();
    }
    clear() {
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
        this.url = '';
    }
    async load() {
        const token = (this.token = Symbol());
        this.clear();
        this.failed = false;
        if (!this.path) {
            try {
                const u = new URL(this.legacyUrl);
                if (u.protocol === 'https:') this.url = u.href;
            } catch {}
            return;
        }
        try {
            const blob = await getBlob(ref(storage, this.path), 12 * 1024 * 1024);
            if (this.token !== token) return;
            this.objectUrl = URL.createObjectURL(blob);
            this.url = this.objectUrl;
        } catch {
            if (this.token === token) this.failed = true;
        }
    }
    render() {
        return this.url
            ? html`<img
                  style="max-width:100%;max-height:28rem;object-fit:contain"
                  src=${this.url}
                  alt=${this.label}
              />`
            : this.failed
              ? html`<button type="button" class="underline" @click=${this.load}>Načíst fotografii znovu</button>`
              : nothing;
    }
}
customElements.define('practical-photo', PracticalPhoto);
