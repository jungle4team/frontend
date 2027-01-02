import { activity } from './collector.js';
const intents = ['buySelect', 'sellSelect', 'buyReview', 'sellReview'];
export function observeBlocks(valid, locate, server) {
    const controls = new AbortController();
    const { signal } = controls;
    void activity.start(valid, server);
    document.addEventListener('jay:document-read', event => {
        if (!valid() || document.hidden || !(event instanceof CustomEvent))
            return;
        if (!(event.target instanceof Element) || !event.target.matches('[data-block=brNews]') || event.target.closest('[inert],[data-example]'))
            return;
        const { symbol, screen, contentId } = event.detail ?? {};
        if (screen === 'news' || screen === 'file')
            activity.view({ type: 'screen_view', symbol, screen, contentId });
    }, { signal });
    const read = (target) => target instanceof Element ? locate(target) : undefined;
    const observe = (event) => {
        if (!event.isTrusted || document.hidden || !valid())
            return;
        const block = read(event.target);
        if (!block)
            return;
        if (event.type === 'mouseover' && read(event.relatedTarget)?.root === block.root)
            return;
        const action = event.type === 'click' ? 'click' : event.type === 'wheel' ? 'wheel' : 'hover';
        activity.count(block.key, action);
        if (action !== 'click' || !(event.target instanceof Element))
            return;
        const control = event.target.closest('[data-intent]');
        if (!control || control.matches(':disabled,[aria-disabled=true]') || !block.root.contains(control))
            return;
        const intent = control.dataset.intent;
        if (intents.some(value => value === intent))
            activity.count(block.key, intent);
    };
    for (const type of ['click', 'mouseover', 'wheel']) {
        document.addEventListener(type, observe, { signal, capture: true, passive: true });
    }
    if (server) {
        const timer = window.setInterval(() => { void activity.flush(); }, 10000);
        signal.addEventListener('abort', () => clearInterval(timer), { once: true });
        document.addEventListener('visibilitychange', () => { if (document.hidden)
            void activity.flush(); }, { signal });
    }
    return () => {
        controls.abort();
        activity.stop();
    };
}
