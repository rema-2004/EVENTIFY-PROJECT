// Chart with the app's language plugin registered (loaded only by chart pages)
import Chart from '../../i18n/chartLocalization'
import { translateDisplayLabel } from '../../i18n/labelTranslator'
import './org-dashboard-data.js'
import { toast } from '../../utils/toast.js'
import { fetchAllOrgEvents, opportunityStatus } from './org-events-api.js'
import { formatMetaCategory } from './org-opportunities-data.js'
import { ammanDateIso } from '../../utils/dateTime.js'

(function () {
    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
    // Server text (event titles, applicant names) goes into innerHTML: escape it.
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const emptyBlock = (text) => `<p class="rank-row__meta" style="padding:16px 0;text-align:center">${text}</p>`;

    const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    let charts = {};
    let currentRange = '30d';
    let rangeRequest = 0;
    let state = null;
    // Raw /org/events rows (capacity, seats, registration deadline, draft / rejected status):
    // the dashboard endpoint does not carry these, so they come from the events list.
    // null = not loaded yet, false = could not be loaded.
    let events = null;

    function isDark() { return document.documentElement.classList.contains('dark'); }
    function ink(opacity) { return isDark() ? `rgba(245,244,241,${opacity})` : `rgba(14,17,22,${opacity})`; }

    function getTooltipOptions() {
        const dark = isDark();
        return {
            backgroundColor: dark ? '#1c1f24' : '#ffffff',
            titleColor: dark ? '#f5f4f1' : '#0e1116',
            bodyColor: dark ? '#a8a49c' : '#4a5058',
            borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(14,17,22,0.12)',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            boxPadding: 4,
            usePointStyle: true,
            titleFont: { family: 'Inter', size: 12, weight: '600' },
            bodyFont: { family: 'Inter', size: 12, weight: '500' }
        };
    }

    function animateValue(el, targetText) {
        const num = parseFloat(String(targetText).replace(/[^0-9.-]/g, ''));
        if (isNaN(num)) {
            el.textContent = targetText;
            return;
        }
        const prefix = String(targetText).startsWith('$') ? '$' : '';
        const suffix = String(targetText).endsWith('%') ? '%' : String(targetText).endsWith('k') ? 'k' : '';
        const startTime = performance.now();
        const duration = 1100;
        function tick(now) {
            const progress = Math.min((now - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            const current = String(targetText).includes('.') ? (num * ease).toFixed(1) : Math.round(num * ease);
            el.textContent = `${prefix}${Number(current).toLocaleString('en-US')}${suffix}`;
            if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    }

    const isAr = () => (document.documentElement.lang || '').startsWith('ar');

    function statCard(k, idx) {
        const up = k.trend >= 0;
        const flat = !k.trend;
        const value = k.suffix ? `${k.trend > 0 ? '+' : ''}${k.trend}` : `${up ? '+' : ''}${k.trend}%`;
        // A card without a trend (acceptance rate) shows a plain hint line instead
        const bottom = k.noTrend
            ? `<span class="stat-card__hint">${esc(k.hint)}</span>`
            : `<span class="stat-card__hint">${k.trendLabel}</span>
                ${flat
                    ? '<span class="trend trend--flat"><span class="material-symbols-outlined" aria-hidden="true">trending_flat</span><bdi>0%</bdi></span>'
                    : `<span class="trend ${up ? 'trend--up' : 'trend--down'}">
                    <span class="material-symbols-outlined" aria-hidden="true">${up ? 'trending_up' : 'trending_down'}</span><bdi>${value}</bdi>
                </span>`}`;
        return `
        <article class="stat-card row-animated" style="--stagger-idx: ${idx}">
            <div class="stat-card__top">
                <span class="stat-card__label">${k.label}</span>
                <span class="stat-card__icon"><span class="material-symbols-outlined" aria-hidden="true">${k.icon}</span></span>
            </div>
            <p class="stat-card__value" data-target="${k.value}">${k.value}</p>
            <div class="stat-card__top">
                ${bottom}
            </div>
        </article>`;
    }

    // Ratings don't exist on the platform, so the server's "Average Rating" card
    // (always "—") is replaced by the acceptance rate: accepted ÷ all applicants,
    // the same definition as the report center.
    function acceptanceCard(status) {
        const approved = status?.approved || 0;
        const total = approved + (status?.pending || 0) + (status?.rejected || 0);
        const rate = total ? Math.round((approved / total) * 1000) / 10 : 0;
        return {
            icon: 'task_alt',
            label: isAr() ? 'نسبة القبول' : 'Acceptance Rate',
            value: `${rate}%`,
            noTrend: true,
            hint: total
                ? (isAr() ? `${approved} مقبول من ${arCount(total, 'متقدم واحد', 'متقدمَين', 'متقدمين', 'متقدماً')}` : `${approved} accepted of ${total} applicants`)
                : (isAr() ? 'لا يوجد متقدمون بعد' : 'No applicants yet'),
        };
    }

    function renderStats(kpis, status) {
        const grid = $('#org-stat-grid');
        if (grid) {
            const cards = kpis
                .filter((k) => k.icon !== 'star' && k.label !== 'Average Rating')
                .concat(acceptanceCard(status));
            grid.innerHTML = cards.map((k, idx) => statCard(k, idx)).join('');
            grid.querySelectorAll('.stat-card__value').forEach((el) => {
                const target = el.getAttribute('data-target');
                if (target) animateValue(el, target);
            });
        }
    }

    /* ---------- seats & "needs attention" (from /org/events) ---------- */

    // Seats taken out of capacity (seats_left already counts seats reserved for approved teams)
    function seatsOf(e) {
        const capacity = Number(e?.capacity) || 0;
        if (!capacity) return null;
        const left = e.seats_left ?? (e.approved_count != null ? capacity - e.approved_count : null);
        if (left == null) return null;
        const taken = Math.min(capacity, Math.max(0, capacity - left));
        return { capacity, taken, left: Math.max(0, capacity - taken) };
    }

    const DAY = 864e5;
    // Whole days from today (in Jordan time, not the device's) to the date part of `iso`.
    function daysUntil(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
        const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ammanDateIso());
        if (!m || !t) return null;
        return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(+t[1], +t[2] - 1, +t[3])) / DAY);
    }

    const nameHtml = (n) => `<bdi>${esc(n)}</bdi>`;
    // An event without a slug cannot be opened by URL: send the user to the events list instead
    const editHref = (e) => (e?.slug ? `/org/edit-event/${encodeURIComponent(e.slug)}` : '/org/opportunities');

    // Arabic count wording: 1 طلب واحد, 2 طلبان, 3-10 طلبات, 11+ طلب
    function arCount(n, one, two, few, many) {
        if (n === 1) return one;
        if (n === 2) return two;
        return `${n} ${n >= 3 && n <= 10 ? few : many}`;
    }
    // "47 من 50" in Arabic (a slash flips order inside RTL text), "47 / 50" in English
    const seatsText = (s) => (isAr() ? `${s.taken} من ${s.capacity}` : `${s.taken} / ${s.capacity}`);

    // Things the organization should act on, most urgent first
    function attentionItems() {
        const ar = isAr();
        const items = [];
        const pending = state?.applicationStatus?.pending || 0;
        if (pending) {
            const withPending = (state.myEvents || []).filter((e) => e.pending > 0);
            // myEvents holds the latest 10 events only: link to one event when it has every pending application
            const single = withPending.length === 1 && withPending[0].pending === pending;
            const href = single ? `/org/applicants?event=${encodeURIComponent(withPending[0].id)}` : '/org/applicants';
            items.push({
                icon: 'pending_actions', tone: 'warn', href,
                text: ar ? `${arCount(pending, 'طلب واحد', 'طلبان', 'طلبات', 'طلباً')} بانتظار مراجعتك` : `${pending} application${pending === 1 ? '' : 's'} waiting for your review`,
                meta: single
                    ? nameHtml(withPending[0].name)
                    : withPending.length > 1
                        ? (ar ? `في ${arCount(withPending.length, 'فعالية واحدة', 'فعاليتين', 'فعاليات', 'فعالية')}` : `Across ${withPending.length} events`)
                        : '',
                action: ar ? 'راجعها' : 'Review',
            });
        }
        if (!Array.isArray(events)) return items;
        const open = events.filter((e) => ['live', 'upcoming'].includes(opportunityStatus(e)));
        open.forEach((e) => {
            const s = seatsOf(e);
            if (!s) return;
            if (s.left === 0) {
                items.push({
                    icon: 'group_off', tone: 'danger', href: editHref(e),
                    text: ar ? 'اكتمل العدد' : 'Event is full',
                    meta: `${nameHtml(e.title)} · ${seatsText(s)}`,
                    action: ar ? 'زيادة السعة' : 'Raise capacity',
                });
            } else if (s.left <= Math.max(2, Math.ceil(s.capacity * 0.1))) {
                items.push({
                    icon: 'event_seat', tone: 'warn', href: editHref(e),
                    text: ar ? `قاربت تكتمل — بقي ${arCount(s.left, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً')}` : `Almost full — ${s.left} seat${s.left === 1 ? '' : 's'} left`,
                    meta: `${nameHtml(e.title)} · ${seatsText(s)}`,
                    action: ar ? 'إدارة' : 'Manage',
                });
            }
        });
        open.filter((e) => e.is_registration_open).forEach((e) => {
            const d = daysUntil(e.registration_deadline);
            if (d == null || d < 0 || d > 3) return;
            items.push({
                icon: 'timer', tone: 'warn', href: editHref(e),
                text: d === 0
                    ? (ar ? 'التسجيل يُغلق اليوم' : 'Registration closes today')
                    : (ar ? `التسجيل يُغلق خلال ${d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + ' أيام'}` : `Registration closes in ${d} day${d === 1 ? '' : 's'}`),
                meta: nameHtml(e.title),
                action: ar ? 'تمديد' : 'Extend',
            });
        });
        events.filter((e) => opportunityStatus(e) === 'rejected').forEach((e) => {
            items.push({
                icon: 'cancel', tone: 'danger', href: editHref(e),
                text: ar ? 'رُفضت من الإدارة — عدّلها وأعد إرسالها' : 'Rejected by admin — fix and resubmit',
                meta: nameHtml(e.title),
                action: ar ? 'تعديل' : 'Edit',
            });
        });
        const drafts = events.filter((e) => opportunityStatus(e) === 'draft');
        if (drafts.length) {
            items.push({
                icon: 'edit_note', tone: 'muted',
                href: drafts.length === 1 ? editHref(drafts[0]) : '/org/opportunities',
                text: ar
                    ? `${arCount(drafts.length, 'مسودة واحدة', 'مسودتان', 'مسودات', 'مسودة')} لم تُرسل للاعتماد`
                    : `${drafts.length} draft${drafts.length === 1 ? '' : 's'} not submitted for review`,
                meta: drafts.length === 1 ? nameHtml(drafts[0].title) : '',
                action: ar ? (drafts.length === 1 ? 'إكمال' : 'عرض') : (drafts.length === 1 ? 'Finish' : 'View'),
            });
        }
        return items;
    }

    function renderAttention() {
        const target = $('#org-attention');
        if (!target || !state) return;
        const ar = isAr();
        const items = attentionItems();
        const count = $('#org-attention-count');
        if (count) {
            count.textContent = items.length ? String(items.length) : '';
            count.hidden = !items.length;
        }
        if (!items.length) {
            target.innerHTML = `<div class="attention-empty">
                    <span class="material-symbols-outlined" aria-hidden="true">task_alt</span>
                    <p>${events === null
                        ? (ar ? 'جارٍ التحقق من فعالياتك…' : 'Checking your events…')
                        : (ar ? 'لا يوجد ما يحتاج انتباهك حالياً.' : 'Nothing needs your attention right now.')}</p>
                </div>`;
            return;
        }
        target.innerHTML = items.map((it, idx) => `
            <a class="attention-row attention-row--${it.tone} row-animated" style="--stagger-idx: ${idx}" href="${it.href}" data-spa>
                <span class="attention-row__icon material-symbols-outlined" aria-hidden="true">${it.icon}</span>
                <span class="attention-row__body">
                    <span class="attention-row__text">${it.text}</span>
                    ${it.meta ? `<span class="attention-row__meta">${it.meta}</span>` : ''}
                </span>
                <span class="attention-row__action">${it.action}</span>
            </a>`).join('');
    }

    async function loadEvents(isActive) {
        try {
            const list = await fetchAllOrgEvents();
            if (!isActive()) return;
            events = list;
        } catch {
            if (!isActive()) return;
            events = false;
        }
        renderAttention();
        renderCategoryDemand(categoryDemandFromEvents());
    }

    // Applicants per category, computed from the organization's own events
    // (already fetched for "needs attention") — not from the dashboard
    // endpoint, so this works without any backend change. The 4 fixed
    // categories (same set as the backend's Events by Category chart) are
    // always shown even at 0, not just the types the org happens to have
    // events in.
    const CATEGORY_TYPES = ['event', 'workshop', 'competition', 'course'];

    function categoryDemandFromEvents() {
        if (!Array.isArray(events)) return [];
        const ar = isAr();
        const byType = Object.fromEntries(CATEGORY_TYPES.map((t) => [t, 0]));
        events.forEach((e) => {
            const type = String(e.type || '').toLowerCase();
            if (!(type in byType)) return;
            byType[type] += e.applicants?.total ?? 0;
        });
        return CATEGORY_TYPES.map((type) => ({ name: formatMetaCategory(type, ar), applicants: byType[type] }));
    }

    // Applicants per category (not just event count — see Events by Category for that)
    function renderCategoryDemand(list) {
        const target = $('#org-category-demand');
        if (!target) return;
        const ar = isAr();
        if (events === null) { target.innerHTML = emptyBlock(ar ? 'جارٍ تحميل لوحة التحكم…' : 'Loading dashboard…'); return; }
        if (!Array.isArray(events) || !events.length) { target.innerHTML = emptyBlock(ar ? 'لا توجد فعاليات بعد.' : 'No events yet.'); return; }
        const sorted = [...list].sort((a, b) => (b.applicants || 0) - (a.applicants || 0));
        const max = Math.max(1, ...sorted.map((c) => c.applicants || 0));
        target.innerHTML = sorted.map((c, idx) => {
            const name = c.name;
            const pct = Math.round(((c.applicants || 0) / max) * 100);
            return `
            <div class="rank-row row-animated" style="--stagger-idx: ${idx}">
                <span class="rank-row__index">${idx + 1}</span>
                <div>
                    <div class="rank-row__name">${esc(name)}</div>
                    <div class="meter"><span style="width:${pct}%"></span></div>
                </div>
                <span class="rank-row__value">${c.applicants ?? 0}</span>
            </div>`;
        }).join('');
    }

    /* ---------- charts ---------- */

    function destroy(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

    // The 3-month chart arrives as W1…W13 (13 weeks, W13 = the week ending today).
    // Show the first day of each week instead, so the axis reads like the other ranges.
    // The weeks are cut the way the server cuts them: from the end of today in UTC.
    // If the server ever sends real dates, they are shown as they are.
    function weekStartLabels(labels) {
        const list = labels || [];
        if (!list.length || !list.every((l) => /^W\d+$/.test(String(l)))) return list;
        const ar = isAr();
        const now = new Date();
        const endOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY;
        return list.map((_, i) => {
            const start = new Date(endOfToday - (list.length - i) * 7 * DAY);
            const month = start.getUTCMonth();
            return ar ? `${start.getUTCDate()} ${MONTHS_AR[month]}` : `${MONTHS_SHORT[month]} ${start.getUTCDate()}`;
        });
    }

    function monthYearLabels(labels) {
        if (currentRange === '3m') return weekStartLabels(labels);
        if (currentRange !== '6m' && currentRange !== '1y') return labels;
        const ar = isAr();
        return (labels || []).map((l) => String(l).replace(/^([A-Z][a-z]{2,3}) (\d{2})$/, (_, m, y) => {
            const idx = MONTHS_SHORT.indexOf(m);
            const month = ar && idx !== -1 ? MONTHS_AR[idx] : m;
            return `${month} 20${y}`;
        }));
    }

    function renderApplicantsChart(series) {
        destroy('applicants');
        const ctx = $('#org-chart-applicants');
        if (!ctx) return;
        const grid = ink(0.06);
        const ar = isAr();
        charts.applicants = new Chart(ctx, {
            type: 'line',
            data: {
                labels: monthYearLabels(series.labels),
                datasets: [
                    { label: ar ? 'الإجمالي' : 'Total', data: series.total, borderColor: '#FF4D2E', backgroundColor: 'rgba(255,77,46,.10)', fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, pointHoverBackgroundColor: '#FF4D2E' },
                    { label: ar ? 'مقبول' : 'Approved', data: series.approved, borderColor: '#1E7A4F', backgroundColor: 'transparent', tension: .35, pointRadius: 0, pointHoverRadius: 4, pointHoverBackgroundColor: '#1E7A4F' },
                    { label: ar ? 'بالانتظار' : 'Pending', data: series.pending, borderColor: '#8A5A00', backgroundColor: 'transparent', borderDash: [4, 4], tension: .35, pointRadius: 0, pointHoverRadius: 4, pointHoverBackgroundColor: '#8A5A00' }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 10, boxHeight: 10, borderRadius: 2, useBorderRadius: true, font: { family: 'Inter', size: 11 }, color: ink(0.7) }
                    },
                    tooltip: getTooltipOptions()
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: ink(0.55), font: { family: 'Inter', size: 11 } } },
                    y: { grid: { color: grid }, ticks: { color: ink(0.55), font: { family: 'Inter', size: 11 } }, beginAtZero: true }
                }
            }
        });
    }

    function renderEventPerformanceChart(events) {
        destroy('performance');
        const ctx = $('#org-chart-performance');
        if (!ctx) return;
        // Ranked by applicants (this chart replaces the old "Top Performing Events" list)
        events = [...events].sort((a, b) => ((b.approved || 0) + (b.pending || 0)) - ((a.approved || 0) + (a.pending || 0)));
        const ar = isAr();
        charts.performance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: events.map((e) => e.name),
                datasets: [
                    { label: ar ? 'مقبول' : 'Approved', data: events.map((e) => e.approved), backgroundColor: '#1E7A4F', borderRadius: 4 },
                    { label: ar ? 'بالانتظار' : 'Pending', data: events.map((e) => e.pending), backgroundColor: '#FFC876', borderRadius: 4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 10, boxHeight: 10, borderRadius: 2, useBorderRadius: true, font: { family: 'Inter', size: 11 }, color: ink(0.7) }
                    },
                    tooltip: getTooltipOptions()
                },
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        ticks: {
                            color: ink(0.55),
                            font: { family: 'Inter', size: 10 },
                            autoSkip: false,
                            maxRotation: 18,
                            minRotation: 0,
                            callback: function (val) {
                                const label = this.getLabelForValue(val);
                                const text = label.length > 18 ? label.substring(0, 16) + '…' : label;
                                // English titles (e.g. "[Demo] …") keep their left-to-right order, with the "…" at the end
                                return /[؀-ۿ]/.test(text) ? text : String.fromCharCode(0x202A) + text + String.fromCharCode(0x202C);
                            }
                        }
                    },
                    y: { stacked: true, grid: { color: ink(0.06) }, ticks: { color: ink(0.55), font: { family: 'Inter', size: 11 } }, beginAtZero: true }
                }
            }
        });
    }

    function centerTextPlugin(text, sub) {
        return {
            id: 'centerText',
            afterDraw(chart) {
                const { ctx, chartArea } = chart;
                if (!chartArea) return;
                const x = (chartArea.left + chartArea.right) / 2;
                const y = (chartArea.top + chartArea.bottom) / 2;
                ctx.save();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = ink(0.9);
                ctx.font = "700 24px 'JetBrains Mono', monospace";
                ctx.fillText(text, x, y - 8);
                ctx.fillStyle = ink(0.55);
                ctx.font = "600 11px 'Inter', sans-serif";
                ctx.fillText(translateDisplayLabel(sub), x, y + 14);
                ctx.restore();
            }
        };
    }

    function renderStatusChart(status) {
        destroy('status');
        const ctx = $('#org-chart-status');
        if (!ctx) return;
        const total = status.approved + status.pending + status.rejected;
        const ar = isAr();
        const totalLabel = $('#org-status-total');
        if (totalLabel) totalLabel.textContent = ar
            ? (total ? `${arCount(total, 'طلب واحد', 'طلبان', 'طلبات', 'طلباً')} إجمالاً` : 'لا توجد طلبات بعد')
            : `${total} applications total`;
        charts.status = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ar ? ['مقبول', 'قيد المراجعة', 'مرفوض'] : ['Approved', 'Pending Review', 'Rejected'],
                datasets: [{
                    data: [status.approved, status.pending, status.rejected],
                    backgroundColor: ['#1E7A4F', '#FFC876', '#B3261E'],
                    borderWidth: 0,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '72%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 10, boxHeight: 10, borderRadius: 2, useBorderRadius: true, font: { family: 'Inter', size: 11 }, color: ink(0.7) }
                    },
                    tooltip: getTooltipOptions()
                }
            },
            plugins: [centerTextPlugin(String(total), 'applications')]
        });
    }

    function renderCategoriesChart(categories) {
        destroy('categories');
        const ctx = $('#org-chart-categories');
        if (!ctx) return;
        const ar = isAr();
        const total = categories.reduce((s, c) => s + c.count, 0);
        const totalLabel = $('#org-categories-total');
        if (totalLabel) totalLabel.textContent = ar
            ? (total
                ? `${arCount(total, 'فعالية واحدة', 'فعاليتان', 'فعاليات', 'فعالية')} ضمن ${arCount(categories.length, 'فئة واحدة', 'فئتين', 'فئات', 'فئة')}`
                : 'لا توجد فعاليات بعد')
            : `${total} events across ${categories.length} categories`;
        const palette = ['#FF4D2E', '#2A4FBE', '#1E7A4F', '#8A5A00'];
        charts.categories = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: categories.map((c) => formatMetaCategory(c.name, ar)),
                datasets: [{
                    data: categories.map((c) => c.count),
                    backgroundColor: palette,
                    borderWidth: 0,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '64%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 10, boxHeight: 10, borderRadius: 2, useBorderRadius: true, font: { family: 'Inter', size: 10 }, color: ink(0.7) }
                    },
                    tooltip: {
                        ...getTooltipOptions(),
                        callbacks: {
                            label: (ctx) => {
                                const pct = total ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0';
                                return isAr() ? ` ${ctx.label}: ${ctx.parsed} فعالية (${pct}%)` : ` ${ctx.label}: ${ctx.parsed} events (${pct}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    /* ---------- load & wire up ---------- */

    function showLoading() {
        const text = isAr() ? 'جارٍ تحميل لوحة التحكم…' : 'Loading dashboard…';
        const grid = $('#org-stat-grid');
        if (grid && !grid.children.length) grid.innerHTML = emptyBlock(text);
        ['#org-attention', '#org-category-demand'].forEach((sel) => {
            const el = $(sel);
            if (el && !el.children.length) el.innerHTML = emptyBlock(text);
        });
    }

    function showError(message) {
        const text = esc(message);
        const grid = $('#org-stat-grid');
        if (grid) grid.innerHTML = emptyBlock(text);
        ['#org-attention', '#org-category-demand'].forEach((sel) => {
            const el = $(sel);
            if (el) el.innerHTML = emptyBlock(text);
        });
    }

    async function load(range, isActive = () => true) {
        currentRange = range;
        const request = ++rangeRequest;
        showLoading();
        let overview;
        try {
            overview = await window.OrgDashboardAPI.getOverview(range);
        } catch (err) {
            if (!isActive()) return;
            const message = err?.message || (isAr() ? 'تعذّر تحميل لوحة التحكم.' : 'Could not load the dashboard.');
            showError(message);
            toast(message, 'error');
            return;
        }
        if (!isActive()) return;
        // The user picked another range while this loaded: keep that chart
        const keepChart = request !== rangeRequest && state;
        state = keepChart ? { ...overview, applicantsSeries: state.applicantsSeries } : overview;
        renderStats(state.kpis, state.applicationStatus);
        if (!keepChart) renderApplicantsChart(state.applicantsSeries);
        renderEventPerformanceChart(state.eventPerformance);
        renderStatusChart(state.applicationStatus);
        renderCategoriesChart(state.categories);
        renderCategoryDemand(categoryDemandFromEvents());
        renderAttention();
    }

    function wireRangeFilter() {
        const group = $('#org-applicants-range');
        if (!group) return () => { };
        const handleClick = (e) => {
            const btn = e.target.closest('button[data-range]');
            if (!btn) return;
            $$('button', group).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
            currentRange = btn.dataset.range;
            // Quick clicks: only the reply to the latest click may draw the chart
            const request = ++rangeRequest;
            window.OrgDashboardAPI.getOverview(currentRange).then((s) => {
                if (request !== rangeRequest) return;
                state = s;
                renderApplicantsChart(s.applicantsSeries);
            }).catch((err) => { if (request === rangeRequest) toast(err?.message || (isAr() ? 'تعذّر تحميل الرسم البياني.' : 'Could not load the chart.'), 'error'); });
        };
        group.addEventListener('click', handleClick);
        return () => group.removeEventListener('click', handleClick);
    }

    function wireMobileNav() {
        const hamburger = document.getElementById('org-hamburger');
        const overlay = document.getElementById('org-mobile-overlay');
        const drawer = document.getElementById('org-mobile-drawer');
        const closeBtn = document.getElementById('org-nav-close');

        function openDrawer() {
            if (!drawer || !overlay) return;
            drawer.classList.add('open');
            overlay.classList.add('open');
            document.body.style.overflow = 'hidden';
            if (hamburger) hamburger.setAttribute('aria-expanded', 'true');
        }

        function closeDrawer() {
            if (!drawer || !overlay) return;
            drawer.classList.remove('open');
            overlay.classList.remove('open');
            document.body.style.overflow = '';
            if (hamburger) hamburger.setAttribute('aria-expanded', 'false');
        }

        if (hamburger) hamburger.addEventListener('click', openDrawer);
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
        if (overlay) overlay.addEventListener('click', closeDrawer);

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                closeDrawer();
                $$('.org-dropdown__panel').forEach((p) => {
                    p.setAttribute('hidden', '');
                    const t = document.getElementById(p.id.replace('-panel', '-toggle'));
                    if (t) t.setAttribute('aria-expanded', 'false');
                });
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            hamburger?.removeEventListener('click', openDrawer);
            closeBtn?.removeEventListener('click', closeDrawer);
            overlay?.removeEventListener('click', closeDrawer);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }

    function wireThemeRerender() {
        const observer = new MutationObserver(() => {
            if (!state) return;
            renderApplicantsChart(state.applicantsSeries);
            renderEventPerformanceChart(state.eventPerformance);
            renderStatusChart(state.applicationStatus);
            renderCategoriesChart(state.categories);
            });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return observer;
    }

    // The acceptance-rate card is written by this script, so rebuild the cards when the language changes
    function wireLanguageRerender() {
        const observer = new MutationObserver(() => {
            if (!state) return;
            renderStats(state.kpis, state.applicationStatus);
            renderAttention();
            renderCategoryDemand(categoryDemandFromEvents());
            renderApplicantsChart(state.applicantsSeries);
            renderEventPerformanceChart(state.eventPerformance);
            renderStatusChart(state.applicationStatus);
            renderCategoriesChart(state.categories);
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        return observer;
    }

    function wireSpaLinks() {
        const handleClick = (e) => {
            const link = e.target.closest('a[data-spa]');
            if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            if (typeof window.orgDashboardNavigate !== 'function') return;
            e.preventDefault();
            window.orgDashboardNavigate(link.getAttribute('href'));
        };
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }

    window.initOrgDashboard = function initOrgDashboard() {
        let active = true;
        const cleanups = [wireRangeFilter(), wireMobileNav(), wireSpaLinks()];
        const themeObserver = wireThemeRerender();
        const langObserver = wireLanguageRerender();
        load('30d', () => active);
        loadEvents(() => active);

        return () => {
            active = false;
            cleanups.forEach((cleanup) => cleanup());
            themeObserver.disconnect();
            langObserver.disconnect();
            Object.keys(charts).forEach(destroy);
            state = null;
            events = null;
        };
    };
})();