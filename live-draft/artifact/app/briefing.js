import { known } from '../src/market/index.js';
import { cv, pageNow } from './core.js';
import { showSym } from './layout.js';
import { api } from './team.js';
import { mountDocuments } from './mountDocuments.js';
import { message } from './documents.js';
import { articleOpened } from './activity.js';

let page, dispose;
export function syncBriefing() {
  if (pageNow() !== 'briefing') {
    if (page) { dispose(); page.remove(); page = null }
    return;
  }
  if (page) return;
  page = document.createElement('div');
  page.className = 'jay-briefing';
  const news = document.createElement('section');
  news.className = 'jay-documents';
  news.dataset.block = 'brNews';
  news.setAttribute('aria-label', '뉴스와 공시');
  page.append(news);
  cv.append(page);
  dispose = mountDocuments(news, {
    read: async (path, signal) => {
      const result = await api(path, undefined, false, 'GET', signal);
      if (!result.ok) throw Error(message(result.status, path));
      return result.data;
    },
    canOpen: known,
    onRead: articleOpened,
    openStock: showSym,
  });
}
