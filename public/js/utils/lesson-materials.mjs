function storedValue(value) {
    if (typeof value !== 'string' || !/^[\s]*[\[{]/.test(value)) return value;
    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}

export function podcastTranscript(raw) {
    const value = storedValue(raw);
    if (typeof value === 'string') return value.trim();
    const lines = value?.script ?? value?.podcast_script ?? value;
    if (typeof lines === 'string') return lines.trim();
    if (!Array.isArray(lines)) return '';
    return lines
        .map((line) => {
            if (typeof line === 'string') return line.trim();
            if (typeof line?.text !== 'string' || !line.text.trim()) return '';
            return [typeof line.speaker === 'string' && line.speaker.trim(), line.text.trim()]
                .filter(Boolean)
                .join(' — ');
        })
        .filter(Boolean)
        .join('\n\n');
}

export function readablePost(raw) {
    const post = storedValue(raw);
    const content = typeof post === 'string' ? post : post?.content;
    if (typeof content !== 'string' || !content.trim()) return null;
    const tags = Array.isArray(post.hashtags)
        ? post.hashtags
        : typeof post.hashtags === 'string'
          ? post.hashtags.split(/[\s,]+/)
          : [];
    return {
        content: content.trim(),
        platform: typeof post.platform === 'string' ? post.platform : '',
        hashtags: tags.filter((v) => typeof v === 'string' && v.trim()),
    };
}

export function studyText(raw) {
    const value = storedValue(raw);
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    const sections = Array.isArray(value) ? value : value.sections;
    if (Array.isArray(sections))
        return sections
            .map((item) => {
                if (typeof item === 'string') return item;
                if (!item || typeof item !== 'object') return '';
                const body = item.content ?? item.text ?? item.body;
                return [typeof item.title === 'string' && '## ' + item.title, typeof body === 'string' && body]
                    .filter(Boolean)
                    .join('\n\n');
            })
            .filter(Boolean)
            .join('\n\n');
    const body = value.text_content ?? value.text ?? value.body ?? value.content;
    return typeof body === 'string' ? body : '';
}
