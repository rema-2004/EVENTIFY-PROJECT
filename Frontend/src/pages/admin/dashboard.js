/* EVENTIFY admin dashboard — rendering, charts and interactions.
   Data comes only from window.EventifyAdminAPI, so swapping the mock layer for
   real endpoints changes nothing in this file. */

// Chart with the app's language plugin registered (loaded only by chart pages)
import Chart from '../../i18n/chartLocalization'
import './dashboard-data.js'

(function () {
    const getApi = () => window.EventifyAdminAPI;
    const $ = sel => document.querySelector(sel);
    const isAr = () => (document.documentElement.lang || '').startsWith('ar');
    const STATUS_LABELS_AR = { active: 'نشط', pending: 'قيد الانتظار', completed: 'مكتمل', cancelled: 'ملغى', suspended: 'موقوف', published: 'منشور', approved: 'موثّقة', rejected: 'مرفوضة' };
    // Statuses the API sends that share a colour with an existing badge
    const BADGE_TONE = { published: 'active' };
    const statusLabel = status => isAr() ? (STATUS_LABELS_AR[status] || status) : status;

    const charts = {};
    let state = { range: 'month', from: null, to: null, data: null, growthPeriod: '30d' };
    let isActive = false;
    let themeObserver = null;
    let langObserver = null;
    let listenerController = null;

    /* ---- helpers -------------------------------------------------------- */
    const num = n => n.toLocaleString('en-US');
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const icon = name => `<span class="material-symbols-outlined" aria-hidden="true">${name}</span>`;

    function themeColors() {
        const dark = document.documentElement.classList.contains('dark');
        return {
            accent: '#FF4D2E',
            ink: dark ? '#F5F4F1' : '#0E1116',
            muted: dark ? '#A8A49C' : '#4A5058',
            grid: dark ? 'rgba(255,255,255,.08)' : 'rgba(14,17,22,.08)',
            surface: dark ? '#16181C' : '#FFFFFF',
            series: dark
                ? ['#FF4D2E', '#F5F4F1', '#7CA6FF', '#6DDBA4', '#F0B45F', '#C9A6FF', '#8C8880', '#FF9C92']
                : ['#FF4D2E', '#0E1116', '#1D4ED8', '#1E7A4F', '#D97706', '#7C3AED', '#8C8880', '#B3261E']
        };
    }

    /* ---- skeletons ------------------------------------------------------ */
    function showLoading() {
        $('#stat-blocks').innerHTML = `<div class="stat-grid stat-grid--4">${Array.from({ length: 4 }, () => `
            <div class="stat-card stat-card--primary">
                <div class="skeleton skeleton-line" style="width:45%"></div>
                <div class="skeleton" style="height:36px;width:60%"></div>
                <div class="skeleton skeleton-line"></div>
            </div>`).join('')}</div>`;

        ['#top-competitions', '#pending-actions', '#funnel', '#users-overview'].forEach(sel => {
            const el = $(sel);
            if (el) el.innerHTML = Array.from({ length: 4 }, () =>
                '<div class="skeleton skeleton-line" style="height:38px;margin-bottom:12px"></div>').join('');
        });
        ['#top-organizations'].forEach(sel => {
            const el = $(sel);
            if (el) el.innerHTML = Array.from({ length: 5 }, () =>
                `<tr><td colspan="5"><div class="skeleton skeleton-line" style="height:20px"></div></td></tr>`).join('');
        });
    }

    function showError(message) {
        $('#dash-error').hidden = false;
        $('#dash-error-message').textContent = message;
    }

    /* ---- stat cards ----------------------------------------------------- */
    function statCard(item, isPrimary = false) {
        // change is null when there is no previous period to compare with
        const hasChange = item.change !== null && item.change !== undefined;
        const up = item.change >= 0;
        return `
            <article class="stat-card ${isPrimary ? 'stat-card--primary' : ''}">
                <div class="stat-card__top">
                    <span class="stat-card__label">${esc(item.label)}</span>
                    <span class="stat-card__icon">${icon(item.icon)}</span>
                </div>
                <p class="stat-card__value">${num(item.value)}</p>
                <div class="stat-card__top">
                    <span class="stat-card__hint">${esc(item.hint)}</span>
                    ${hasChange ? `<span class="trend trend--${up ? 'up' : 'down'}" title="${isAr() ? 'مقارنة بالفترة السابقة' : 'Compared with the previous period'}">
                        ${icon(up ? 'trending_up' : 'trending_down')}${up ? '+' : ''}${item.change}%
                    </span>` : ''}
                </div>
            </article>`;
    }

    function animateDashboardCounters() {
        document.querySelectorAll('#stat-blocks .stat-card__value').forEach(el => {
            const raw = el.textContent.trim();
            const numVal = parseInt(raw.replace(/[^\d]/g, ''), 10);
            if (isNaN(numVal) || numVal === 0) return;

            let startTime = null;
            const duration = 750;
            const step = (ts) => {
                if (!startTime) startTime = ts;
                const progress = Math.min((ts - startTime) / duration, 1);
                const ease = 1 - Math.pow(1 - progress, 3);
                el.textContent = Math.round(numVal * ease).toLocaleString('en-US');
                if (progress < 1) {
                    requestAnimationFrame(step);
                } else {
                    el.textContent = num(numVal);
                }
            };
            requestAnimationFrame(step);
        });
    }

    function renderStats(kpis) {
        // The core four primary platform KPIs.
        const picks = [
            kpis.users[0], kpis.organizations[0],
            kpis.events[0], kpis.registrations[0]
        ];
        $('#stat-blocks').innerHTML = `<div class="stat-grid stat-grid--4">${picks.map((item, i) => {
            const card = statCard(item, true); // All top level KPIs are primary
            return card.replace('<article class="stat-card', `<article class="stat-card adm-enter" style="animation-delay:${0.1 + (i * 0.05)}s"`);
        }).join('')}</div>`;

        animateDashboardCounters();
    }

    /* ---- charts --------------------------------------------------------- */
    function baseOptions(colors, extra = {}) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: colors.muted, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', font: { size: 12, family: 'Inter' }, padding: 20 }
                },
                tooltip: {
                    backgroundColor: colors.surface,
                    titleColor: colors.ink,
                    bodyColor: colors.muted,
                    borderColor: colors.grid,
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: true,
                    boxPadding: 4,
                    usePointStyle: true,
                    titleFont: { family: 'Inter', size: 13, weight: 'bold' },
                    bodyFont: { family: 'JetBrains Mono', size: 12 },
                    caretSize: 6,
                    bodySpacing: 6,
                    titleSpacing: 8
                }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: colors.muted, font: { size: 11, family: 'Inter' }, maxRotation: 0, autoSkipPadding: 16 }, border: { display: false } },
                y: {
                    beginAtZero: true, grid: { color: colors.grid, tickLength: 0, borderDash: [4, 4] },
                    ticks: {
                        color: colors.muted, font: { size: 11, family: 'JetBrains Mono' }, precision: 0, padding: 10,
                        callback: value => value >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k` : value
                    },
                    border: { display: false }
                }
            },
            ...extra
        };
    }

    /* ---- axis labels ---------------------------------------------------- */
    // The API sends "Dec 1" (days, left to the chart's own Arabic dates),
    // "Fri" (7-day chart), "W3" (weeks) and "Jan 26" (months + 2-digit
    // year). "Jan 26" reads as the 26th of January, so month labels get the
    // full year; weekdays and weeks get their Arabic names here.
    const MONTHS_AR = { Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو', Jul: 'يوليو', Aug: 'أغسطس', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر' };
    const DAYS_AR = { Sun: 'الأحد', Mon: 'الإثنين', Tue: 'الثلاثاء', Wed: 'الأربعاء', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت' };
    function axisLabels(labels, monthly) {
        const ar = isAr();
        return (labels || []).map(label => {
            const text = String(label);
            const month = monthly && text.match(/^([A-Z][a-z]{2}) (\d{2})$/);
            if (month) return ar && MONTHS_AR[month[1]] ? `${MONTHS_AR[month[1]]} 20${month[2]}` : `${month[1]} 20${month[2]}`;
            if (!ar) return text;
            if (DAYS_AR[text]) return DAYS_AR[text];
            const week = text.match(/^W(\d+)$/);
            if (week) return `الأسبوع ${week[1]}`;
            return text;
        });
    }
    // "This year" is daily for its first 31 days, weekly up to 120, then monthly.
    // Daily labels ("Jan 15") and monthly ones ("Jan 26") look alike, but
    // monthly labels never repeat a month while daily ones always do.
    const isMonthlyLabels = (labels) => {
        if (state.range !== 'year' || !Array.isArray(labels) || labels.length < 2) return false;
        const months = labels.map(l => String(l).match(/^([A-Z][a-z]{2}) \d{2}$/));
        return months.every(Boolean) && new Set(months.map(m => m[1])).size === months.length;
    };

    function draw(key, canvasId, config) {
        if (charts[key]) charts[key].destroy();
        // A line with one point (e.g. "Today") has nothing to join: show the point
        if (config.type === 'line' && (config.data.labels || []).length === 1) {
            config.data.datasets.forEach(dataset => { dataset.pointRadius = 4; });
        }
        const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        config.options = config.options || {};
        if (!reduced) {
            const isRound = config.type === 'doughnut' || config.type === 'pie';
            config.options.animation = {
                duration: 950,
                easing: 'easeOutQuart',
                ...(isRound ? { animateRotate: true, animateScale: true } : {}),
                ...(typeof config.options.animation === 'object' ? config.options.animation : {}),
            };
        }
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;
        charts[key] = new Chart(canvas, config);
    }

    function fill(ctx, hex) {
        const gradient = ctx.createLinearGradient(0, 0, 0, 280);
        gradient.addColorStop(0, `${hex}44`);
        gradient.addColorStop(1, `${hex}00`);
        return gradient;
    }

    function renderCharts(data) {
        const c = themeColors();

        /* competitions over time */
        const compCanvas = document.getElementById('chart-competitions');
        const compCtx = compCanvas.getContext('2d');
        draw('competitions', 'chart-competitions', {
            type: 'line',
            data: {
                labels: axisLabels(data.competitions.labels, isMonthlyLabels(data.competitions.labels)),
                datasets: [
                    { label: isAr() ? 'تم الإنشاء' : 'Created', data: data.competitions.created, borderColor: c.series[0], backgroundColor: fill(compCtx, c.series[0]), fill: true, tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                    { label: isAr() ? 'نشطة' : 'Active', data: data.competitions.active, borderColor: c.series[1], backgroundColor: 'transparent', tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                    { label: isAr() ? 'مكتملة' : 'Completed', data: data.competitions.completed, borderColor: c.series[2], backgroundColor: 'transparent', borderDash: [5, 4], tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 }
                ]
            },
            options: baseOptions(c)
        });

        /* categories */
        const totalCats = data.categories.reduce((sum, item) => sum + item.value, 0);
        draw('categories', 'chart-categories', {
            type: 'doughnut',
            data: {
                labels: data.categories.map(item => item.label),
                datasets: [{
                    data: data.categories.map(item => item.value),
                    backgroundColor: c.series,
                    borderColor: c.surface,
                    borderWidth: 2,
                    hoverOffset: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: { position: 'right', labels: { color: c.muted, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', font: { size: 12, family: 'Inter' } } },
                    tooltip: {
                        backgroundColor: c.ink, titleColor: c.surface, bodyColor: c.surface, padding: 12, cornerRadius: 8,
                        callbacks: {
                            label: ctx => {
                                const pct = ((ctx.parsed / totalCats) * 100).toFixed(1);
                                return isAr()
                                    ? ` ${ctx.label}: ${num(ctx.parsed)} (${pct}%)`
                                    : ` ${ctx.label}: ${num(ctx.parsed)} events (${pct}%)`;
                            }
                        }
                    }
                }
            },
            plugins: [{
                // the total belongs in the hole, where the eye already is
                id: 'doughnutTotal',
                afterDraw(chart) {
                    const { ctx, chartArea } = chart;
                    const x = (chartArea.left + chartArea.right) / 2;
                    const y = (chartArea.top + chartArea.bottom) / 2;
                    ctx.save();
                    ctx.textAlign = 'center';
                    ctx.fillStyle = c.ink;
                    ctx.font = '700 24px "JetBrains Mono", monospace';
                    ctx.fillText(num(totalCats), x, y + 2);
                    ctx.fillStyle = c.muted;
                    ctx.font = '600 11px Inter, sans-serif';
                    ctx.fillText(isAr() ? 'إجمالي الفعاليات' : 'total events', x, y + 20);
                    ctx.restore();
                }
            }]
        });
    }

    function renderPlatformGrowth(growth) {
        const c = themeColors();
        const canvas = document.getElementById('chart-platform-growth');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        draw('platformGrowth', 'chart-platform-growth', {
            type: 'line',
            data: {
                labels: axisLabels(growth.labels, state.growthPeriod === '1y'),
                datasets: [
                    { label: isAr() ? 'المستخدمون' : 'Users', data: growth.users, borderColor: c.series[0], backgroundColor: fill(ctx, c.series[0]), fill: true, tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                    { label: isAr() ? 'التسجيلات' : 'Registrations', data: growth.registrations, borderColor: c.series[1], backgroundColor: 'transparent', tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                    { label: isAr() ? 'المؤسسات' : 'Organizations', data: growth.organizations, borderColor: c.series[2], backgroundColor: 'transparent', borderDash: [5, 4], tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                    { label: isAr() ? 'الفعاليات' : 'Events', data: growth.events, borderColor: c.series[3], backgroundColor: 'transparent', borderDash: [2, 3], tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 }
                ]
            },
            options: baseOptions(c)
        });
    }

    function renderFunnel(stages) {
        // Bars are sized against the largest stage (views can be 0 while
        // registrations are not); the step rate comes from the API when it
        // sends one, and is left out when the previous stage is 0.
        const max = Math.max(0, ...stages.map(s => s.value));
        const el = $('#funnel');
        if (!el) return;
        el.innerHTML = `<div class="funnel-pipeline">` + stages.map((s, i) => {
            const pct = max ? Math.round((s.value / max) * 100) : 0;
            const prev = i > 0 ? stages[i - 1].value : 0;
            const conv = s.rate !== undefined ? s.rate : (prev ? Math.round((s.value / prev) * 100) : null);
            return `
            <div class="funnel-step">
                <div class="funnel-step__info">
                    <p class="funnel-step__name"><span class="funnel-step__index">${String(i + 1).padStart(2, '0')}</span> ${esc(s.stage)}</p>
                    <p class="funnel-step__value">${num(s.value)}</p>
                </div>
                <div class="funnel-step__bar">
                    <div class="meter meter--lg"><span style="width:${pct}%"></span></div>
                </div>
                ${i > 0 && conv !== null ? `<p class="funnel-step__conv">${icon('subdirectory_arrow_right')} ${conv}% ${isAr() ? 'من السابقة' : 'of previous'}</p>` : `<p class="funnel-step__conv" style="opacity:0; user-select:none;">-</p>`}
            </div>`;
        }).join('') + `</div>`;
    }

    function renderUsersOverview(kpisUsers, participants) {
        const rows = [
            { label: isAr() ? 'إجمالي المستخدمين' : 'Total Users', value: kpisUsers[0].value, tone: 'active' },
            { label: isAr() ? 'مستخدمون جدد' : 'New Users', value: kpisUsers[1].value, tone: 'upcoming' },
            { label: isAr() ? 'مستخدمون نشطون' : 'Active Users', value: kpisUsers[2].value, tone: 'completed' }
        ];
        renderStatusOverviewInto('#users-overview', rows);

        const c = themeColors();
        const canvas = document.getElementById('chart-users-growth');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            draw('usersGrowth', 'chart-users-growth', {
                type: 'line',
                data: {
                    labels: axisLabels(participants.labels, isMonthlyLabels(participants.labels)),
                    datasets: [
                        { label: isAr() ? 'إجمالي المشاركين' : 'Total participants', data: participants.totalParticipants, borderColor: c.series[0], backgroundColor: fill(ctx, c.series[0]), fill: true, tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 },
                        { label: isAr() ? 'مشاركون جدد' : 'New participants', data: participants.newParticipants, borderColor: c.series[2], backgroundColor: 'transparent', tension: 0.4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: c.surface, pointBorderWidth: 2 }
                    ]
                },
                options: baseOptions(c)
            });
        }
    }

    const emptyText = (ar, en) => `<p class="rank-row__meta" style="padding:12px 0">${isAr() ? ar : en}</p>`;

    function renderOrganizations(rows) {
        const body = $('#top-organizations');
        if (!body) return;
        if (!rows.length) {
            body.innerHTML = `<tr><td colspan="5">${emptyText('لا توجد مؤسسات بنشاط بعد.', 'No organization activity yet.')}</td></tr>`;
            return;
        }
        body.innerHTML = rows.map((row, i) => `
            <tr class="row-animated" style="--stagger-idx:${i}">
                <td style="font-weight:600">${esc(row.name)}</td>
                <td class="mono">${num(row.events)}</td>
                <td class="mono">${num(row.registrations)}</td>
                <td class="mono">${num(row.participants)}</td>
                <td><span class="badge badge--${BADGE_TONE[row.status] || row.status}">${statusLabel(row.status)}</span></td>
            </tr>`).join('');
    }

    function renderPendingActions(rows) {
        const el = $('#pending-actions');
        if (!el) return;
        el.innerHTML = rows.map((row, i) => `
            <article class="pending-action-card row-animated" style="--stagger-idx:${i}">
                <div class="pending-action-card__top">
                    <span class="pending-action-card__icon">${icon(row.icon)}</span>
                </div>
                <div class="pending-action-card__body">
                    <p class="pending-action-card__label">${esc(row.label)}</p>
                    <p class="pending-action-card__desc">${esc(row.description)}</p>
                </div>
                <div class="pending-action-card__foot">
                    <a class="pending-action-card__link" href="${row.href}">${isAr() ? 'مراجعة' : 'Review'} ${icon('arrow_forward')}</a>
                </div>
            </article>`).join('');
    }

    /* ---- lists ---------------------------------------------------------- */
    function renderStatusOverviewInto(sel, rows) {
        const el = $(sel);
        if (!el) return;
        el.innerHTML = rows.map(row => `
            <div class="status-row">
                <span class="status-row__left"><span class="status-row__dot dot--${row.tone}"></span>${esc(row.label)}</span>
                <span class="status-row__value">${num(row.value)}</span>
            </div>`).join('');
    }

    function renderTopCompetitions(rows) {
        if (!rows.length) {
            $('#top-competitions').innerHTML = emptyText('لا توجد فعاليات منشورة بعد.', 'No published events yet.');
            return;
        }
        $('#top-competitions').innerHTML = rows.map((row, i) => {
            // fillRate comes from the API; no capacity means no fill bar
            const pct = row.fillRate !== undefined && row.fillRate !== null
                ? Math.round(row.fillRate)
                : (row.capacity ? Math.round((row.participants / row.capacity) * 100) : 0);
            return `
            <div class="rank-row row-animated" style="--stagger-idx:${i}">
                <span class="rank-row__index">${String(i + 1).padStart(2, '0')}</span>
                <div>
                    <p class="rank-row__name">${esc(row.name)}</p>
                    <p class="rank-row__meta">${esc(row.category)} &middot; <span class="badge badge--${BADGE_TONE[row.status] || row.status}">${statusLabel(row.status)}</span></p>
                    <div class="meter"><span style="width:${pct}%"></span></div>
                </div>
                <div>
                    <p class="rank-row__value">${num(row.participants)}</p>
                    <p class="rank-row__meta" style="text-align:right">${pct}% ${isAr() ? 'ممتلئ' : 'filled'}</p>
                </div>
            </div>`;
        }).join('');
    }

    /* ---- load ----------------------------------------------------------- */
    // A newer load (or growth request) makes an older response stale: only
    // the latest one may draw, so a quick period change can't be overwritten.
    let loadSeq = 0;
    let growthSeq = 0;

    async function load() {
        if (!isActive) return;
        const seq = ++loadSeq;
        $('#dash-error').hidden = true;
        showLoading();
        try {
            const apiService = getApi() || window.EventifyAdminAPI;
            if (!apiService) throw new Error('Admin API data service not found');
            const data = await apiService.getOverview(state.range, state.from, state.to);
            if (!isActive || seq !== loadSeq) return;
            state.data = data;
            renderStats(data.kpis);
            renderCharts(data);
            renderTopCompetitions(data.topCompetitions);
            renderPendingActions(data.pendingActions);
            renderFunnel(data.funnel);
            renderUsersOverview(data.kpis.users, data.participants);
            renderOrganizations(data.topOrganizations);
            await loadPlatformGrowth(state.growthPeriod);
            if (seq !== loadSeq) return;
            $('#dash-updated').textContent = `${isAr() ? 'آخر تحديث' : 'Updated'} ${new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Amman', hour: '2-digit', minute: '2-digit' })}`;
        } catch (error) {
            if (seq !== loadSeq) return;
            showError(error.message || (isAr() ? 'تعذّر تحميل بيانات لوحة التحكم.' : 'The dashboard data could not be loaded.'));
        }
    }

    // Never throws: a failed growth request shows the dashboard error box
    // (with its Retry button) instead of an unhandled rejection.
    async function loadPlatformGrowth(period) {
        const apiService = getApi() || window.EventifyAdminAPI;
        if (!apiService) return;
        const seq = ++growthSeq;
        try {
            const growth = await apiService.getPlatformGrowth(period);
            if (!isActive || seq !== growthSeq) return;
            renderPlatformGrowth(growth);
        } catch (error) {
            if (!isActive || seq !== growthSeq) return;
            showError(error.message || (isAr() ? 'تعذّر تحميل نمو المنصة.' : 'The platform growth could not be loaded.'));
        }
    }

    /* ---- wiring --------------------------------------------------------- */
    function wire(signal) {
        // global range filter
        $('#range-select')?.addEventListener('change', event => {
            state.range = event.target.value;
            load();
        }, { signal });

        $('#dash-retry')?.addEventListener('click', load, { signal });
        $('#btn-dash-refresh')?.addEventListener('click', load, { signal });

        // dashboard tabs: Overview / Analytics / Daily Management
        const tabGroup = $('#dashboard-tabs');
        if (tabGroup) {
            tabGroup.addEventListener('click', event => {
                const button = event.target.closest('button[data-tab]');
                if (!button) return;
                const tab = button.dataset.tab;
                Array.from(tabGroup.querySelectorAll('button')).forEach(b => b.setAttribute('aria-pressed', String(b === button)));
                document.querySelectorAll('[data-tab-panel]').forEach(panel => {
                    panel.hidden = panel.dataset.tabPanel !== tab;
                });
                // Charts in the panel being revealed were drawn while hidden
                // (0 width). A resize fixes the line charts but leaves the
                // doughnut tiny, so the revealed panel's charts are redrawn.
                requestAnimationFrame(() => {
                    if (!state.data) return;
                    if (tab === 'analytics') {
                        renderCharts(state.data);
                        renderUsersOverview(state.data.kpis.users, state.data.participants);
                        animateDashboardCounters();
                        requestAnimationFrame(() => {
                            ['competitions', 'categories', 'usersGrowth'].forEach(key => {
                                if (charts[key]) {
                                    charts[key].resize();
                                    charts[key].reset();
                                    charts[key].update();
                                }
                            });
                        });
                    } else if (charts.platformGrowth) {
                        charts.platformGrowth.resize();
                        charts.platformGrowth.reset();
                        charts.platformGrowth.update();
                    }
                });
            }, { signal });
        }

        const growthGroup = $('#platform-growth-range');
        if (growthGroup) {
            growthGroup.addEventListener('click', event => {
                const button = event.target.closest('button[data-range]');
                if (!button) return;
                Array.from(growthGroup.querySelectorAll('button')).forEach(b => b.setAttribute('aria-pressed', String(b === button)));
                state.growthPeriod = button.dataset.range;
                loadPlatformGrowth(state.growthPeriod);
            }, { signal });
        }

        // charts follow the theme
        themeObserver = new MutationObserver(() => {
            if (!state.data) return;
            renderCharts(state.data);
            renderUsersOverview(state.data.kpis.users, state.data.participants);
            loadPlatformGrowth(state.growthPeriod);
        });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }

    // Everything here is written as HTML strings by this script, so re-render
    // it when the language toggles instead of waiting for the next data load.
    function wireLanguageRerender() {
        // The card titles, funnel steps and type names are translated when the
        // data is shaped, so a language toggle loads it again in the new language.
        langObserver = new MutationObserver(() => {
            if (!state.data) return;
            load();
        });
        langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }

    window.initAdminDashboard = function initAdminDashboard() {
        isActive = true;
        listenerController = new AbortController();
        wire(listenerController.signal);
        wireLanguageRerender();
        load();
        return () => {
            isActive = false;
            listenerController.abort();
            themeObserver?.disconnect();
            langObserver?.disconnect();
            Object.keys(charts).forEach(key => {
                charts[key]?.destroy();
                delete charts[key];
            });
            state.data = null;
        };
    };
})();