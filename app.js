/* =========================================================================
   Sigma Desk — app
   데이터: assets/data.js (tools/build_data.py 가 생성)
   수식: vendor/katex (로컬 벤더링, 실패 시 평문 폴백)
   저장: localStorage (즐겨찾기·최근 본·모드 설정) — 서버 전송 없음
   ========================================================================= */
(function () {
    'use strict';

    var DATA = window.SIGMA_DATA;
    if (!DATA || !Array.isArray(DATA.items)) {
        return;
    }

    var STAGES = DATA.meta.stages;
    var STAGE_LABEL = {};
    var STAGE_BY_ID = {};
    STAGES.forEach(function (s) {
        STAGE_LABEL[s.id] = s.label;
        STAGE_BY_ID[s.id] = s;
    });
    var TOPICS = DATA.meta.topics;
    var TOPIC_LABEL = DATA.topicLabels || {};
    var ITEMS = DATA.items;
    var BY_ID = {};
    ITEMS.forEach(function (item) { BY_ID[item.id] = item; });

    var LS_FAV = 'sigma-desk:favorites:v1';
    var LS_RECENT = 'sigma-desk:recent:v1';
    var LS_PREFS = 'sigma-desk:prefs:v1';

    var state = {
        stage: 'all',
        topic: 'all',
        q: '',
        hideFormula: false,
        hideExplan: false,
        favOnly: false,
        topicsExpanded: false
    };

    function readJSON(key, fallback) {
        try {
            var raw = window.localStorage.getItem(key);
            if (!raw) { return fallback; }
            var value = JSON.parse(raw);
            return value == null ? fallback : value;
        } catch (err) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            /* 저장 공간이 없거나 사생활 보호 모드여도 앱은 계속 동작한다. */
        }
    }

    var favorites = new Set((readJSON(LS_FAV, []) || []).filter(function (id) { return BY_ID[id]; }));
    var recent = (readJSON(LS_RECENT, []) || []).filter(function (id) { return BY_ID[id]; });
    var prefs = readJSON(LS_PREFS, {}) || {};
    state.hideFormula = !!prefs.hideFormula;
    state.hideExplan = !!prefs.hideExplan;

    /* ------------------------------------------------------------ 검색 색인 */

    var INDEX = ITEMS.map(function (item) {
        var stage = STAGE_LABEL[item.stage] || '';
        var topic = TOPIC_LABEL[item.topic] || '';
        var base = [
            item.title, item.titleEn, item.formula, item.summary, item.example,
            item.whenToUse, topic, stage,
            (item.keywords || []).join(' '),
            /* ∫ · π · ∑ 같은 기호로도 찾을 수 있도록 수식을 평문 기호로도 색인한다. */
            texToPlain(item.formula), texToPlain(item.summary), texToPlain(item.example)
        ].join(' ');
        var lower = base.toLowerCase();
        return {
            id: item.id,
            lower: lower,
            compact: lower.replace(/[\s\\{}()[\],.]+/g, '')
        };
    });
    var INDEX_BY_ID = {};
    INDEX.forEach(function (row) { INDEX_BY_ID[row.id] = row; });

    function normalizeQuery(raw) {
        return String(raw || '').trim().toLowerCase();
    }

    function matchesQuery(item, queryRaw) {
        if (!queryRaw) { return true; }
        var row = INDEX_BY_ID[item.id];
        if (!row) { return false; }
        if (row.lower.indexOf(queryRaw) !== -1) { return true; }
        var compact = queryRaw.replace(/[\s\\{}()[\],.]+/g, '');
        return compact.length > 0 && row.compact.indexOf(compact) !== -1;
    }

    function currentItems() {
        var q = normalizeQuery(state.q);
        return ITEMS.filter(function (item) {
            if (state.stage !== 'all' && item.stage !== state.stage) { return false; }
            if (state.topic !== 'all' && item.topic !== state.topic) { return false; }
            if (state.favOnly && !favorites.has(item.id)) { return false; }
            return matchesQuery(item, q);
        });
    }

    /* --------------------------------------------------------------- 유틸 */

    function esc(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /** 본문의 $...$ 를 인라인 수식 span으로 바꾼다. */
    function richText(text) {
        var parts = String(text == null ? '' : text).split('$');
        var out = '';
        for (var i = 0; i < parts.length; i += 1) {
            if (i % 2 === 0) {
                out += esc(parts[i]);
            } else {
                out += '<span class="imath" data-tex="' + esc(parts[i]) + '"></span>';
            }
        }
        return out;
    }

    /** KaTeX를 못 쓸 때 보여 줄 읽을 수 있는 평문. */
    function texToPlain(tex) {
        var s = String(tex || '');
        s = s.replace(/\\begin\{[a-z]*\}/g, '').replace(/\\end\{[a-z]*\}/g, ' ');
        s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
        s = s.replace(/\\dfrac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
        s = s.replace(/\\sqrt\[(\d+)\]\{([^{}]*)\}/g, 'root($2,$1)');
        s = s.replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
        s = s.replace(/\\text\{([^{}]*)\}/g, '$1');
        s = s.replace(/\\math(rm|it|bf)\{([^{}]*)\}/g, '$2');
        s = s.replace(/\\operatorname\{([^{}]*)\}/g, '$1');
        s = s.replace(/\\(cdot|times)/g, '×');
        s = s.replace(/\\div/g, '÷');
        s = s.replace(/\\pm/g, '±');
        s = s.replace(/\\mp/g, '∓');
        s = s.replace(/\\le(q)?/g, '≤');
        s = s.replace(/\\ge(q)?/g, '≥');
        s = s.replace(/\\ne(q)?/g, '≠');
        s = s.replace(/\\approx/g, '≈');
        s = s.replace(/\\infty/g, '∞');
        s = s.replace(/\\sum/g, 'Σ');
        s = s.replace(/\\prod/g, 'Π');
        s = s.replace(/\\int/g, '∫');
        s = s.replace(/\\oint/g, '∮');
        s = s.replace(/\\partial/g, '∂');
        s = s.replace(/\\nabla/g, '∇');
        s = s.replace(/\\pi/g, 'π');
        s = s.replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β').replace(/\\gamma/g, 'γ');
        s = s.replace(/\\delta/g, 'δ').replace(/\\Delta/g, 'Δ').replace(/\\theta/g, 'θ');
        s = s.replace(/\\lambda/g, 'λ').replace(/\\mu/g, 'μ').replace(/\\sigma/g, 'σ');
        s = s.replace(/\\Sigma/g, 'Σ').replace(/\\omega/g, 'ω').replace(/\\rho/g, 'ρ');
        s = s.replace(/\\xi/g, 'ξ').replace(/\\varphi|\\phi/g, 'φ').replace(/\\varepsilon/g, 'ε');
        s = s.replace(/\\left|\\right/g, '');
        s = s.replace(/\\\\/g, ' ');
        s = s.replace(/[{}]/g, '');
        s = s.replace(/\\[a-zA-Z]+/g, '');
        return s.replace(/\s+/g, ' ').trim();
    }

    function renderMathInto(el, tex, display) {
        if (!el) { return; }
        if (window.katex && typeof window.katex.render === 'function') {
            try {
                window.katex.render(tex, el, {
                    displayMode: !!display,
                    throwOnError: false,
                    strict: false,
                    trust: false
                });
                return;
            } catch (err) {
                /* 아래 평문 폴백으로 내려간다. */
            }
        }
        el.textContent = texToPlain(tex);
        el.classList.add('formula-plain');
        var shell = el.closest('.formula-shell, .detail-formula');
        if (shell) { shell.classList.add('no-katex'); }
    }

    function hydrateMath(root) {
        var nodes = root.querySelectorAll('[data-tex]');
        for (var i = 0; i < nodes.length; i += 1) {
            var node = nodes[i];
            if (node.dataset.rendered === '1') { continue; }
            node.dataset.rendered = '1';
            renderMathInto(node, node.getAttribute('data-tex'), node.getAttribute('data-display') === '1');
        }
    }

    /** 수식 크기를 카드 폭에 맞춰 줄인다(최소 11px). */
    function shrinkToFit(math) {
        math.style.fontSize = '';
        var base = parseFloat(window.getComputedStyle(math).fontSize) || 17;
        var floor = Math.max(11, base * 0.66);
        var size = base;
        var guard = 0;
        while (math.scrollWidth > math.clientWidth + 1 && size > floor && guard < 6) {
            var ratio = math.clientWidth / math.scrollWidth;
            size = Math.max(size * Math.min(ratio, 0.95), floor);
            math.style.fontSize = size.toFixed(2) + 'px';
            guard += 1;
        }
    }

    /** \qquad 로 나뉜 여러 등식을 두 줄 이상으로 접어 담는다(넘칠 때만). */
    function wrapWideFormula(math) {
        if (math.dataset.wrapped === '1' || !math.clientWidth) { return false; }
        var tex = math.getAttribute('data-tex') || '';
        if (tex.indexOf('\\qquad') === -1) { return false; }
        var parts = tex.split('\\qquad').map(function (part) { return part.trim(); })
            .filter(function (part) { return part.length > 0; });
        if (parts.length < 2) { return false; }
        math.dataset.wrapped = '1';
        renderMathInto(math, '\\begin{gathered}' + parts.join(' \\\\ ') + '\\end{gathered}', true);
        return true;
    }

    function fitFormulas(root) {
        root.querySelectorAll('.formula-shell .math, .detail-formula .math').forEach(function (math) {
            if (math.classList.contains('formula-plain') || !math.clientWidth) { return; }
            math.classList.remove('has-overflow');
            shrinkToFit(math);
            if (math.scrollWidth > math.clientWidth + 2 && wrapWideFormula(math)) {
                shrinkToFit(math);
            }
            if (math.scrollWidth > math.clientWidth + 2) {
                math.classList.add('has-overflow');
            }
        });
    }

    /* --------------------------------------------------------------- DOM */

    var el = {
        search: document.getElementById('searchInput'),
        searchClear: document.getElementById('searchClear'),
        stageTabs: document.getElementById('stageTabs'),
        topicRow: document.getElementById('topicRow'),
        grid: document.getElementById('grid'),
        resultMeta: document.getElementById('resultMeta'),
        resetBtn: document.getElementById('resetBtn'),
        emptyState: document.getElementById('emptyState'),
        emptyReset: document.getElementById('emptyReset'),
        maskToggle: document.getElementById('maskToggle'),
        explanToggle: document.getElementById('explanToggle'),
        favToggle: document.getElementById('favOnlyToggle'),
        recentBlock: document.getElementById('recentBlock'),
        recentList: document.getElementById('recentList'),
        detailDialog: document.getElementById('detailDialog'),
        detailBody: document.getElementById('detailBody'),
        detailCrumbs: document.getElementById('detailCrumbs'),
        detailClose: document.getElementById('detailClose'),
        guideBtn: document.getElementById('guideBtn'),
        guideDialog: document.getElementById('guideDialog'),
        glossaryBtn: document.getElementById('glossaryBtn'),
        glossaryDialog: document.getElementById('glossaryDialog')
    };

    /* ---------------------------------------------------------- 정적 렌더 */

    function paintCounts() {
        document.querySelectorAll('[data-count]').forEach(function (node) {
            var key = node.getAttribute('data-count');
            node.textContent = key === 'all' ? DATA.total : (DATA.counts[key] || 0);
        });
        var set = function (id, value) {
            var node = document.getElementById(id);
            if (node) { node.textContent = value; }
        };
        set('statTotal', DATA.total);
        set('statEle', DATA.counts.elementary);
        set('statMid', DATA.counts.middle);
        set('statHigh', DATA.counts.high);
        set('statUni', DATA.counts.university);
    }

    var TOPIC_PREVIEW = 8;

    function paintTopicRow() {
        var scope = state.stage === 'all' ? TOPICS : TOPICS.filter(function (t) {
            return t.stage === state.stage;
        });
        var collapsed = !state.topicsExpanded && scope.length > TOPIC_PREVIEW + 3;
        var visible = collapsed ? scope.slice(0, TOPIC_PREVIEW) : scope;
        var html = '';
        if (state.stage !== 'all') {
            html += '<button type="button" class="topic-chip' + (state.topic === 'all' ? ' is-active' : '') +
                '" data-topic="all">전체 단원</button>';
        }
        visible.forEach(function (topic) {
            var count = ITEMS.filter(function (item) {
                return item.topic === topic.id && (state.stage === 'all' || item.stage === state.stage);
            }).length;
            html += '<button type="button" class="topic-chip' + (state.topic === topic.id ? ' is-active' : '') +
                '" data-topic="' + esc(topic.id) + '">' +
                '<span class="chip-stage-dot" style="--chip-accent: var(--' +
                esc(STAGE_BY_ID[topic.stage] ? STAGE_BY_ID[topic.stage].accent : 'ink-3') + ')"></span>' +
                esc(topic.label) + '<span class="chip-count">' + count + '</span></button>';
        });
        if (collapsed) {
            html += '<button type="button" class="topic-more" data-topics-toggle="expand">단원 더 보기 +' +
                (scope.length - TOPIC_PREVIEW) + '</button>';
        } else if (state.topicsExpanded && scope.length > TOPIC_PREVIEW + 3) {
            html += '<button type="button" class="topic-more" data-topics-toggle="collapse">접기</button>';
        }
        el.topicRow.innerHTML = html;
    }

    function paintToggles() {
        el.maskToggle.setAttribute('aria-pressed', state.hideFormula ? 'true' : 'false');
        el.explanToggle.setAttribute('aria-pressed', state.hideExplan ? 'true' : 'false');
        el.favToggle.setAttribute('aria-pressed', state.favOnly ? 'true' : 'false');
    }

    function paintRecent() {
        if (!recent.length) {
            el.recentBlock.hidden = true;
            el.recentList.innerHTML = '';
            return;
        }
        el.recentBlock.hidden = false;
        el.recentList.innerHTML = recent.slice(0, 8).map(function (id) {
            var item = BY_ID[id];
            var accent = STAGE_BY_ID[item.stage] ? STAGE_BY_ID[item.stage].accent : 'ink-3';
            return '<button type="button" class="recent-pill" data-open="' + esc(id) + '">' +
                '<span class="dot" style="--pill-accent: var(--' + esc(accent) + ')"></span>' +
                esc(item.title) + '</button>';
        }).join('');
    }

    /* ------------------------------------------------------------ 카드 렌더 */

    function cardHTML(item) {
        var stage = STAGE_BY_ID[item.stage];
        var topicLabel = TOPIC_LABEL[item.topic] || '';
        var isFav = favorites.has(item.id);
        var summaryHidden = state.hideExplan;
        var html = '';
        html += '<article class="card" data-id="' + esc(item.id) + '" data-stage="' + esc(item.stage) + '"' +
            ' tabindex="0" role="button" aria-label="' + esc(item.title + ' — ' + topicLabel + ', 상세 보기') + '">';
        html += '<div class="card-top">';
        html += '<span class="stage-badge">' + esc(stage ? stage.label : item.stage) + '</span>';
        html += '<span class="topic-label">' + esc(topicLabel) + '</span>';
        html += '<button type="button" class="fav-btn" data-fav="' + esc(item.id) + '" aria-pressed="' +
            (isFav ? 'true' : 'false') + '" aria-label="' + esc(item.title) + ' 즐겨찾기">' +
            (isFav ? '★' : '☆') + '</button>';
        html += '</div>';
        html += '<h2 class="card-title">' + esc(item.title) +
            '<span class="card-en">' + esc(item.titleEn) + '</span></h2>';
        html += '<div class="formula-shell' + (state.hideFormula ? ' is-masked' : '') + '">';
        html += '<div class="math" data-tex="' + esc(item.formula) + '" data-display="1"></div>';
        if (state.hideFormula) {
            html += '<button type="button" class="mask-cover" data-reveal="' + esc(item.id) + '">' +
                '<span class="eye" aria-hidden="true">◉</span>탭해서 공식 보기</button>';
        }
        html += '</div>';
        if (summaryHidden) {
            html += '<p class="card-summary is-hidden">해설이 가려져 있습니다 · 카드를 열어 확인하세요</p>';
        } else {
            html += '<p class="card-summary">' + richText(item.summary) + '</p>';
        }
        html += '<div class="card-foot">';
        html += '<span class="rel-count">연관 ' + (item.relatedIds || []).length + '</span>';
        html += '<span class="open-hint">자세히 →</span>';
        html += '</div>';
        html += '</article>';
        return html;
    }

    function render() {
        var items = currentItems();
        el.grid.innerHTML = items.map(cardHTML).join('');
        hydrateMath(el.grid);
        fitFormulas(el.grid);

        var active = state.stage !== 'all' || state.topic !== 'all' || state.favOnly ||
            normalizeQuery(state.q).length > 0;
        el.resetBtn.hidden = !active;
        el.emptyState.hidden = items.length !== 0;
        el.grid.hidden = items.length === 0;

        var parts = [];
        if (items.length === DATA.total) {
            parts.push('전체 <strong>' + DATA.total + '</strong>개 공식');
        } else {
            parts.push('<strong>' + items.length + '</strong>개 / 전체 ' + DATA.total + '개');
        }
        if (state.stage !== 'all') { parts.push(STAGE_LABEL[state.stage]); }
        if (state.topic !== 'all') {
            parts.push(TOPIC_LABEL[state.topic] || '');
        }
        if (normalizeQuery(state.q)) { parts.push('“‘' + esc(state.q.trim()) + '” 검색'); }
        el.resultMeta.innerHTML = parts.filter(Boolean).join(' · ');
    }

    function renderAll() {
        paintToggles();
        paintTopicRow();
        paintRecent();
        render();
    }

    /* ------------------------------------------------------------ 상세 보기 */

    var currentDetailId = null;

    function detailHTML(item) {
        var stage = STAGE_BY_ID[item.stage];
        var accent = stage ? stage.accent : 'ink-3';
        var isFav = favorites.has(item.id);
        var html = '';
        html += '<h2 id="detailTitle">' + esc(item.title) + '</h2>';
        html += '<p class="detail-en">' + esc(item.titleEn) + '</p>';
        html += '<div class="detail-formula' + (state.hideFormula ? ' is-masked' : '') + '">' +
            '<div class="math" data-tex="' + esc(item.formula) + '" data-display="1"></div></div>';
        html += '<div class="detail-actions">';
        html += '<button type="button" class="pill-btn" data-detail-fav="' + esc(item.id) + '" aria-pressed="' +
            (isFav ? 'true' : 'false') + '">' + (isFav ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기') + '</button>';
        if (state.hideFormula) {
            html += '<button type="button" class="pill-btn" data-detail-reveal="formula">공식 보기</button>';
        }
        if (state.hideExplan) {
            html += '<button type="button" class="pill-btn" data-detail-reveal="explan">해설 보기</button>';
        }
        html += '</div>';

        html += '<div class="detail-explan"' + (state.hideExplan ? ' hidden' : '') + '>';
        html += '<section class="detail-section"><h3>핵심 원리</h3><p>' + richText(item.summary) + '</p></section>';
        html += '<section class="detail-section"><h3>기호</h3><table class="var-table"><tbody>';
        (item.variables || []).forEach(function (v) {
            html += '<tr><th>' + richText(v.sym) + '</th><td>' + richText(v.mean) + '</td></tr>';
        });
        html += '</tbody></table></section>';
        html += '<section class="detail-section"><h3>예시</h3><div class="example-box">' +
            richText(item.example) + '</div></section>';
        html += '<section class="detail-section"><h3>언제 쓰나</h3><p>' + richText(item.whenToUse) + '</p></section>';
        var related = (item.relatedIds || []).map(function (id) { return BY_ID[id]; }).filter(Boolean);
        if (related.length) {
            html += '<section class="detail-section"><h3>연관 공식</h3><div class="related-list">';
            related.forEach(function (rel) {
                var relAccent = STAGE_BY_ID[rel.stage] ? STAGE_BY_ID[rel.stage].accent : 'ink-3';
                html += '<button type="button" class="related-chip" data-open="' + esc(rel.id) + '">' +
                    '<span class="dot" style="--rel-accent: var(--' + esc(relAccent) + ')"></span>' +
                    esc(rel.title) + '</button>';
            });
            html += '</div></section>';
        }
        html += '</div>';

        if (state.hideExplan) {
            html += '<div class="explan-gate" data-gate="explan">' +
                '<p>해설이 가려져 있습니다. 먼저 스스로 설명해 본 뒤 펼쳐 보세요.</p>' +
                '<button type="button" data-detail-reveal="explan">해설 펼치기</button></div>';
        }
        return html;
    }

    function paintCrumbs(item) {
        var stage = STAGE_BY_ID[item.stage];
        var accent = stage ? stage.accent : 'ink-3';
        el.detailCrumbs.innerHTML =
            '<span class="stage-pill" style="--accent-soft: var(--' + esc(accent) + '-soft); --accent: var(--' +
            esc(accent) + ')">' + esc(stage ? stage.labelFull : item.stage) + '</span>' +
            '<span class="sep">/</span><span>' + esc(TOPIC_LABEL[item.topic] || '') + '</span>';
    }

    function openDetail(id, options) {
        var item = BY_ID[id];
        if (!item) { return; }
        currentDetailId = id;
        paintCrumbs(item);
        el.detailBody.innerHTML = detailHTML(item);
        hydrateMath(el.detailBody);
        fitFormulas(el.detailBody);
        el.detailBody.scrollTop = 0;

        recent = [id].concat(recent.filter(function (x) { return x !== id; })).slice(0, 8);
        writeJSON(LS_RECENT, recent);
        paintRecent();

        if (el.detailDialog.open) {
            if (options && options.focusBack) { el.detailBody.focus(); }
        } else {
            el.detailDialog.showModal();
        }
    }

    function toggleFavorite(id) {
        if (favorites.has(id)) {
            favorites.delete(id);
        } else {
            favorites.add(id);
        }
        writeJSON(LS_FAV, Array.from(favorites));
        paintToggles();
        if (state.favOnly) {
            render();
        } else {
            document.querySelectorAll('[data-fav="' + id + '"]').forEach(function (btn) {
                var isFav = favorites.has(id);
                btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
                btn.textContent = isFav ? '★' : '☆';
            });
        }
        if (currentDetailId === id && el.detailDialog.open) {
            var detailFav = el.detailBody.querySelector('[data-detail-fav="' + id + '"]');
            if (detailFav) {
                var fav = favorites.has(id);
                detailFav.setAttribute('aria-pressed', fav ? 'true' : 'false');
                detailFav.textContent = fav ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기';
            }
        }
    }

    /* --------------------------------------------------------------- 이벤트 */

    var searchTimer = null;

    el.search.addEventListener('input', function () {
        var value = el.search.value;
        el.searchClear.hidden = value.length === 0;
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(function () {
            state.q = value;
            render();
        }, 110);
    });

    el.search.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            el.search.value = '';
            el.searchClear.hidden = true;
            state.q = '';
            render();
        }
    });

    el.searchClear.addEventListener('click', function () {
        el.search.value = '';
        el.searchClear.hidden = true;
        state.q = '';
        render();
        el.search.focus();
    });

    el.stageTabs.addEventListener('click', function (event) {
        var tab = event.target.closest('[data-stage]');
        if (!tab) { return; }
        var stage = tab.getAttribute('data-stage');
        if (stage === state.stage) { return; }
        state.stage = stage;
        state.topic = 'all';
        state.topicsExpanded = false;
        el.stageTabs.querySelectorAll('.stage-tab').forEach(function (node) {
            var active = node.getAttribute('data-stage') === stage;
            node.classList.toggle('is-active', active);
            node.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderAll();
    });

    el.topicRow.addEventListener('click', function (event) {
        var toggle = event.target.closest('[data-topics-toggle]');
        if (toggle) {
            state.topicsExpanded = toggle.getAttribute('data-topics-toggle') === 'expand';
            paintTopicRow();
            return;
        }
        var chip = event.target.closest('[data-topic]');
        if (!chip) { return; }
        state.topic = chip.getAttribute('data-topic');
        paintTopicRow();
        render();
    });

    el.maskToggle.addEventListener('click', function () {
        state.hideFormula = !state.hideFormula;
        prefs.hideFormula = state.hideFormula;
        writeJSON(LS_PREFS, prefs);
        paintToggles();
        render();
    });

    el.explanToggle.addEventListener('click', function () {
        state.hideExplan = !state.hideExplan;
        prefs.hideExplan = state.hideExplan;
        writeJSON(LS_PREFS, prefs);
        paintToggles();
        render();
        if (el.detailDialog.open && currentDetailId) {
            openDetail(currentDetailId, { focusBack: true });
        }
    });

    el.favToggle.addEventListener('click', function () {
        state.favOnly = !state.favOnly;
        paintToggles();
        render();
    });

    function resetFilters() {
        state.stage = 'all';
        state.topic = 'all';
        state.q = '';
        state.favOnly = false;
        el.search.value = '';
        el.searchClear.hidden = true;
        el.stageTabs.querySelectorAll('.stage-tab').forEach(function (node) {
            var active = node.getAttribute('data-stage') === 'all';
            node.classList.toggle('is-active', active);
            node.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        paintToggles();
        renderAll();
    }

    el.resetBtn.addEventListener('click', resetFilters);
    el.emptyReset.addEventListener('click', resetFilters);

    el.grid.addEventListener('click', function (event) {
        var favBtn = event.target.closest('[data-fav]');
        if (favBtn) {
            event.stopPropagation();
            toggleFavorite(favBtn.getAttribute('data-fav'));
            return;
        }
        var reveal = event.target.closest('[data-reveal]');
        if (reveal) {
            event.stopPropagation();
            var shell = reveal.closest('.formula-shell');
            if (shell) {
                shell.classList.remove('is-masked');
                var cover = shell.querySelector('.mask-cover');
                if (cover) { cover.remove(); }
            }
            return;
        }
        var card = event.target.closest('.card');
        if (card) {
            openDetail(card.getAttribute('data-id'));
        }
    });

    el.grid.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') { return; }
        var card = event.target.closest('.card');
        if (!card || event.target !== card) { return; }
        event.preventDefault();
        openDetail(card.getAttribute('data-id'));
    });

    el.recentList.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-open]');
        if (btn) { openDetail(btn.getAttribute('data-open')); }
    });

    el.detailBody.addEventListener('click', function (event) {
        var fav = event.target.closest('[data-detail-fav]');
        if (fav) {
            toggleFavorite(fav.getAttribute('data-detail-fav'));
            return;
        }
        var reveal = event.target.closest('[data-detail-reveal]');
        if (reveal) {
            var kind = reveal.getAttribute('data-detail-reveal');
            var box = el.detailBody.querySelector('.detail-formula');
            if (kind === 'formula' && box) {
                box.classList.remove('is-masked');
            }
            if (kind === 'explan') {
                var explan = el.detailBody.querySelector('.detail-explan');
                if (explan) { explan.hidden = false; }
                var gate = el.detailBody.querySelector('[data-gate="explan"]');
                if (gate) { gate.remove(); }
                var btn = el.detailBody.querySelector('[data-detail-reveal="explan"]');
                if (btn) { btn.remove(); }
            }
            return;
        }
        var openBtn = event.target.closest('[data-open]');
        if (openBtn) {
            openDetail(openBtn.getAttribute('data-open'));
        }
    });

    el.detailClose.addEventListener('click', function () {
        el.detailDialog.close();
    });

    el.detailDialog.addEventListener('click', function (event) {
        if (event.target === el.detailDialog) {
            el.detailDialog.close();
        }
    });

    el.guideBtn.addEventListener('click', function () { el.guideDialog.showModal(); });
    el.glossaryBtn.addEventListener('click', function () { el.glossaryDialog.showModal(); });

    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var dialog = btn.closest('dialog');
            if (dialog) { dialog.close(); }
        });
    });

    [el.guideDialog, el.glossaryDialog].forEach(function (dialog) {
        dialog.addEventListener('click', function (event) {
            if (event.target === dialog) { dialog.close(); }
        });
    });

    document.addEventListener('keydown', function (event) {
        if (event.key !== '/') { return; }
        var tag = (event.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || event.target.isContentEditable) { return; }
        event.preventDefault();
        el.search.focus();
        el.search.select();
    });

    /* ------------------------------------------------------ 서비스 워커 */

    if ('serviceWorker' in navigator &&
        (window.location.protocol === 'https:' ||
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1')) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('./sw.js').catch(function () { /* 오프라인이 아니면 무시 */ });
        });
    }

    /* ------------------------------------------------------------- 시작 */

    el.searchClear.hidden = true;
    paintCounts();
    renderAll();
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { fitFormulas(el.grid); });
    }
})();
