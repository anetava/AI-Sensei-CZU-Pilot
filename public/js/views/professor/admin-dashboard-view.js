import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';

export class AdminDashboardView extends LitElement {
    createRenderRoot() { return this; }

    render() {
        return html`
            <div data-tour="admin-dashboard-start" class="h-full flex flex-col bg-slate-50 overflow-hidden">
                <header class="p-8 border-b border-slate-200 bg-white flex-shrink-0">
                    <h1 class="text-3xl font-bold text-slate-900">Administrace systému</h1>
                    <p class="text-slate-500 mt-2 text-lg">Centrální správa aplikace ANTE Studio.</p>
                </header>

                <div class="flex-1 overflow-y-auto p-8">
                    <div class="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">

                        <a href="#admin-users" class="block bg-white p-8 rounded-xl border border-slate-200 hover:border-indigo-400">
                            <h2 class="text-xl font-bold">Správa uživatelů</h2><p class="mt-2 text-slate-600">Vyhledejte existující účet a nastavte jeho roli.</p>
                        </a>
                        <a href="#admin-settings" class="block bg-white p-8 rounded-xl border border-slate-200 hover:border-indigo-400">
                            <h2 class="text-xl font-bold">Nastavení AI</h2><p class="mt-2 text-slate-600">Upravte výchozí rozsah materiálů a pokyny pro jejich přípravu.</p>
                        </a>
                    </div>
                </div>
            </div>
        `;
    }
}
customElements.define('admin-dashboard-view', AdminDashboardView);
