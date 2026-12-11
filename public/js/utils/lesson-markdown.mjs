import DOMPurify from '../vendor/dompurify-3.5.1/purify.es.mjs';
import { marked } from '../vendor/marked-18.4.1/marked.esm.mjs';

// Return a DOM node to Lit. A raw string is used only as plain interpolated text.
export function renderLessonMarkdown(text) {
    if (!DOMPurify.isSupported) return text;
    const parsed = marked.parse(text, { async: false });
    const fragment = DOMPurify.sanitize(parsed, {
        RETURN_DOM_FRAGMENT: true,
        ALLOWED_TAGS: [
            'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'cite', 'code', 'dd', 'del',
            'details', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3',
            'h4', 'h5', 'h6', 'hr', 'i', 'img', 'input', 'kbd', 'li', 'mark', 'ol', 'p',
            'pre', 's', 'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table',
            'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul'
        ],
        ALLOWED_ATTR: ['align', 'alt', 'checked', 'colspan', 'dir', 'disabled', 'href', 'lang', 'rowspan', 'src', 'start', 'title', 'type'],
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false
    });
    // GitHub-flavored Markdown task lists are read-only in the study view.
    for (const input of fragment.querySelectorAll('input')) {
        if (input.type === 'checkbox') input.disabled = true;
        else input.remove();
    }
    return fragment;
}
