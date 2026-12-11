export async function showLessonDiagram(container, source) {
    const code = typeof source === 'string' ? source : source?.mermaid || source?.code || source?.mindmap;
    if (typeof code !== 'string' || !code.trim() || !window.mermaid) throw Error('Diagram unavailable');
    const node = document.createElement('div');
    node.className = 'mermaid';
    node.textContent = code.replace(/^\s*```mermaid\s*\n?|\n?```\s*$/g, '').trim();
    // Keep the source out of the visible page while the renderer builds its SVG.
    node.style.visibility = 'hidden';
    container.replaceChildren(node);
    try {
        await window.mermaid.run({ nodes: [node], suppressErrors: false });
        if (!node.querySelector('svg')) throw Error('Diagram unavailable');
        node.style.visibility = '';
    } catch (error) {
        node.remove();
        throw error;
    }
}
