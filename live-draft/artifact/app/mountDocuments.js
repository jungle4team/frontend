import { accountsPath, connectedAccounts, detailPath, emptyMessage, feedOf, itemOf, listPath, originalLink, } from './documents.js';
const node = (tag, text = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
};
function button(text, click) {
    const b = node('button', text);
    b.type = 'button';
    b.addEventListener('click', click);
    return b;
}
const errorText = (error) => error instanceof Error ? error.message : '다시 시도해 주세요.';
function select(label) {
    const field = node('select');
    field.setAttribute('aria-label', label);
    return field;
}
function option(value, label = value) {
    const item = node('option', label);
    item.value = value;
    return item;
}
// 브리핑, 홈, 내 탭이 인스턴스별로 조회 조건과 취소 신호를 소유한다.
export function mountDocuments(root, { read, openStock, canOpen, onRead, onAll }) {
    const filters = { kind: '전체', from: '', to: '', sort: 'desc', scope: '전체', sector: '' };
    const head = node('header'), total = node('small'), bar = node('div'), rows = node('div');
    const status = node('p'), more = button('더 보기', () => void load(true));
    const refresh = button('새로고침', () => void load(false, true));
    status.setAttribute('role', 'status');
    bar.className = 'doc-filter';
    more.className = 'doc-more';
    more.hidden = true;
    head.append(node('h2', '뉴스·공시'), total, refresh);
    if (onAll)
        head.append(button('전체 보기', onAll));
    const kinds = ['전체', '기사', '공시'].map(kind => {
        const b = button(kind, () => {
            filters.kind = kind;
            for (const x of kinds)
                x.setAttribute('aria-pressed', String(x === b));
            void load(false);
        });
        b.setAttribute('aria-pressed', String(kind === filters.kind));
        return b;
    });
    bar.append(...kinds);
    const scope = select('종목 범위'), sector = select('업종'), account = select('보유 종목 조회 계좌');
    scope.append(option('전체', '전체 종목'), option('보유', '보유 종목'), option('관심', '관심 종목'));
    sector.append(option('', '전체 업종'));
    account.hidden = true;
    let accounts = [];
    scope.onchange = () => {
        filters.scope = scope.value;
        filters.accountId = undefined;
        accounts = [];
        account.hidden = true;
        account.replaceChildren();
        void load(false);
    };
    sector.onchange = () => { filters.sector = sector.value; void load(false); };
    account.onchange = () => {
        filters.accountId = account.value ? accounts[Number(account.value)] : undefined;
        void load(false);
    };
    bar.append(scope, sector, account);
    for (const name of ['from', 'to']) {
        const input = node('input');
        input.type = 'date';
        input.setAttribute('aria-label', name === 'from' ? '발표 시작일' : '발표 종료일');
        input.onchange = () => { filters[name] = input.value; void load(false); };
        if (name === 'to')
            bar.append(node('span', '–'));
        bar.append(input);
    }
    const sort = button('최신순', () => {
        filters.sort = filters.sort === 'desc' ? 'asc' : 'desc';
        sort.textContent = filters.sort === 'desc' ? '최신순' : '오래된순';
        void load(false);
    });
    bar.append(sort);
    root.classList.toggle('doc-compact', !!onAll);
    root.replaceChildren(head, ...(onAll ? [] : [bar]), rows, status, more);
    let listing;
    let detail;
    let selected;
    let cursor, lastDay = '';
    const panel = node('div');
    panel.className = 'doc-detail';
    const stocks = new Map();
    const seen = new Set();
    function close() {
        detail?.abort();
        selected?.setAttribute('aria-expanded', 'false');
        selected = undefined;
        panel.remove();
    }
    async function expand(b, article, direct) {
        const same = selected === b;
        close();
        if (same)
            return;
        selected = b;
        b.setAttribute('aria-expanded', 'true');
        b.after(panel);
        panel.textContent = '상세 정보를 불러오고 있어요.';
        detail = new AbortController();
        const { signal } = detail;
        try {
            const data = await read(detailPath(article), signal);
            if (signal.aborted)
                return;
            const item = itemOf(data, article);
            panel.replaceChildren();
            if (item.originalId)
                panel.append(node('p', '정정 대상 공시 · ' + item.originalId));
            if (item.access === 'FULL' && item.text)
                panel.append(node('p', item.text));
            const href = originalLink(item.url);
            if (href) {
                const link = node('a', '원문 열기 ↗');
                link.href = href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                panel.append(link);
            }
            else
                panel.append(node('span', '제공된 원문 링크가 없어요.'));
            for (const code of new Set(item.symbols)) {
                const stock = stocks.get(code);
                const title = stock ? [stock.name, stock.sector].filter(Boolean).join(' · ') : code;
                panel.append(stock && canOpen(code) ? button(title, event => openStock(code, event.isTrusted)) : node('span', title));
            }
            if (direct && !document.hidden && root.getClientRects().length)
                onRead?.(item);
        }
        catch (error) {
            if (!signal.aborted)
                panel.textContent = errorText(error);
        }
    }
    function append(item) {
        if (seen.has(item.id))
            return;
        seen.add(item.id);
        if (item.date !== lastDay) {
            rows.append(node('h3', item.date.replaceAll('-', '.')));
            lastDay = item.date;
        }
        const row = button('', event => void expand(row, item, event.isTrusted));
        row.className = 'doc-row';
        row.setAttribute('aria-expanded', 'false');
        const label = node('span', item.kind);
        if (item.kind === '공시')
            label.className = 'doc-filing';
        row.append(node('time', item.time || '—'), label, node('strong', item.title), node('small', item.source));
        rows.append(row);
    }
    async function loadAccounts(signal) {
        const previous = filters.accountId;
        filters.accountId = undefined;
        accounts = [];
        account.hidden = true;
        const result = await read(accountsPath, signal);
        if (signal.aborted)
            return;
        accounts = connectedAccounts(result);
        if (!accounts.length)
            throw Error('연결된 실전 계좌가 없어요. 마이페이지에서 계좌를 연결해 주세요.');
        if (accounts.length === 1) {
            filters.accountId = accounts[0];
            return;
        }
        account.hidden = false;
        account.replaceChildren(option('', '계좌 선택'), ...accounts.map((_, i) => option(String(i), '실전 계좌 ' + (i + 1))));
        if (previous && accounts.includes(previous)) {
            filters.accountId = previous;
            account.value = String(accounts.indexOf(previous));
        }
    }
    function clearList() {
        close();
        cursor = undefined;
        lastDay = '';
        rows.replaceChildren();
        stocks.clear();
        seen.clear();
        total.textContent = '';
    }
    async function load(next, refreshAccounts = false) {
        if (next && !cursor)
            return;
        listing?.abort();
        listing = new AbortController();
        const { signal } = listing;
        if (!next)
            clearList();
        more.hidden = true;
        status.textContent = '불러오는 중이에요.';
        try {
            if (filters.scope === '보유' && (!accounts.length || refreshAccounts)) {
                await loadAccounts(signal);
                if (signal.aborted)
                    return;
            }
            const data = await read(listPath(filters, cursor, !!onAll), signal);
            if (signal.aborted)
                return;
            const page = feedOf(data, filters);
            // 다음 페이지를 읽는 사이 보유·관심 종목이 모두 사라질 수 있다.
            if (next && !page.total)
                clearList();
            const sectors = new Set(page.sectors);
            if (filters.sector)
                sectors.add(filters.sector);
            sector.replaceChildren(option('', '전체 업종'), ...Array.from(sectors, name => option(name)));
            sector.value = filters.sector;
            for (const stock of page.stocks)
                stocks.set(stock.symbol, stock);
            total.textContent = page.total.toLocaleString('ko-KR') + '건';
            page.items.forEach(append);
            cursor = page.nextCursor && page.nextCursor !== cursor ? page.nextCursor : undefined;
            status.textContent = seen.size ? '' : emptyMessage(page.warnings);
        }
        catch (error) {
            if (!signal.aborted)
                status.textContent = errorText(error);
        }
        finally {
            if (!signal.aborted)
                more.hidden = !!onAll || !cursor;
        }
    }
    void load(false);
    return () => { listing?.abort(); close(); root.replaceChildren(); };
}
