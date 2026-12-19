/* =========================================================
   Dashboard data layer.

   Every number the dashboard renders comes from here and nowhere else.
   Live data: GET /api/v1/admin/dashboard?period=…&range=… (one response for
   the overview and the analytics tabs). toOverview() turns it into the
   shape the rendering code already uses, so dashboard.js stays the same.
   ========================================================= */

import { adminDashboardService } from '../../services/admin/adminDashboardService.js';

(function () {
    const isAr = () => (document.documentElement.lang || '').startsWith('ar');

    // The page's range select → the backend's period names
    const PERIOD_OF_RANGE = {
        today: 'today',
        week: 'this_week',
        month: 'this_month',
        quarter: 'last_3_months',
        year: 'this_year'
    };

    const RANGES = {
        today: { label: 'Today', days: 1, buckets: 12, unit: 'hour' },
        week: { label: 'This Week', days: 7, buckets: 7, unit: 'day' },
        month: { label: 'This Month', days: 30, buckets: 30, unit: 'day' },
        quarter: { label: 'Last 3 Months', days: 90, buckets: 12, unit: 'week' },
        year: { label: 'This Year', days: 365, buckets: 12, unit: 'month' },
        custom: { label: 'Custom Range', days: 30, buckets: 30, unit: 'day' }
    };

    /* --- public surface -------------------------------------------------- */
    // One response answers the cards, the analytics and the growth chart, so
    // a load (overview, then growth with the same filters) asks only once.
    let last = { key: null, data: null };
    async function fetchDashboard(range, growthRange) {
        const params = { period: PERIOD_OF_RANGE[range] || 'this_month', range: growthRange };
        const key = `${params.period}|${params.range}`;
        if (last.key === key && last.data) {
            const cached = last.data;
            last = { key: null, data: null }; // used once: Refresh must ask again
            return cached;
        }
        const json = await adminDashboardService.get(params);
        const data = json?.data || {};
        last = { key, data };
        return data;
    }

    const TYPE_LABELS = {
        event: ['Event', 'فعالية'],
        workshop: ['Workshop', 'ورشة عمل'],
        competition: ['Competition', 'مسابقة'],
        course: ['Course', 'دورة']
    };
    const typeLabel = type => {
        const pair = TYPE_LABELS[type];
        return pair ? pair[isAr() ? 1 : 0] : (type || '');
    };

    const FUNNEL_LABELS = {
        views: ['Event Views', 'مشاهدات الفعالية'],
        registrations: ['Registrations', 'التسجيلات'],
        accepted: ['Accepted', 'المقبولون'],
        participated: ['Participated', 'المشاركون']
    };

    // A card with no previous period to compare with comes back as
    // change: null; the card then shows no trend instead of an invented %.
    function card(source, key, en, ar, hintEn, hintAr, iconName) {
        return {
            key,
            label: isAr() ? ar : en,
            value: Number(source?.value) || 0,
            hint: isAr() ? hintAr : hintEn,
            change: source?.change ?? null,
            icon: iconName
        };
    }

    // The backend response → the shape dashboard.js renders
    function toOverview(range, data) {
        const cards = data.overview?.cards || {};
        const a = data.analytics || {};
        const users = a.users_overview || {};
        const chart = users.chart || {};
        const overTime = a.events_over_time || {};
        const plain = (value, en, ar, iconName) => ({ value: Number(value) || 0, label: isAr() ? ar : en, icon: iconName, change: null });

        return {
            range,
            kpis: {
                users: [
                    card(cards.total_users, 'usr-total', 'Total Users', 'إجمالي المستخدمين', 'Participants and organizations', 'مشاركون ومؤسسات', 'groups'),
                    plain(users.new, 'New Users', 'مستخدمون جدد', 'person_add'),
                    plain(users.active, 'Active Users', 'مستخدمون نشطون', 'trending_up')
                ],
                organizations: [
                    card(cards.total_organizations, 'org-total', 'Total Organizations', 'إجمالي المؤسسات', 'Registered on the platform', 'مسجلة على المنصة', 'apartment')
                ],
                events: [
                    card(cards.total_participants, 'ev-total', 'Total Participants', 'إجمالي المشاركين', 'Registered on the platform', 'مسجلون على المنصة', 'person')
                ],
                registrations: [
                    card(cards.total_registrations, 'rg-total', 'Total Registrations', 'إجمالي التسجيلات', 'Across competitions and events', 'عبر المسابقات والفعاليات', 'how_to_reg')
                ]
            },
            competitions: {
                labels: overTime.labels || [],
                created: overTime.created || [],
                active: overTime.active || [],
                completed: overTime.completed || []
            },
            participants: {
                labels: chart.labels || [],
                totalParticipants: chart.total_participants || [],
                newParticipants: chart.new_participants || []
            },
            categories: (a.by_type?.items || []).map(item => ({ label: typeLabel(item.type), value: Number(item.count) || 0 })),
            topCompetitions: (a.top_events || []).map(ev => ({
                name: ev.title,
                category: typeLabel(ev.type),
                participants: Number(ev.accepted_count) || 0,
                capacity: ev.capacity,
                fillRate: ev.fill_rate,
                status: ev.status
            })),
            pendingActions: [],
            funnel: (a.funnel || []).map(step => {
                const pair = FUNNEL_LABELS[step.key];
                return { stage: pair ? pair[isAr() ? 1 : 0] : step.key, value: Number(step.count) || 0, rate: step.rate ?? null };
            }),
            topOrganizations: (a.top_organizations || []).map(org => ({
                name: org.name,
                events: Number(org.events_count) || 0,
                registrations: Number(org.registrations_count) || 0,
                participants: Number(org.participants_count) || 0,
                status: org.status
            }))
        };
    }

    function toGrowth(data) {
        const g = data.overview?.growth || {};
        return {
            labels: g.labels || [],
            users: g.users || [],
            organizations: g.organizations || [],
            events: g.events || [],
            registrations: g.registrations || []
        };
    }

    // The growth chart's own buttons (7D/30D/3M/1Y) are kept with the overview
    // range, so one request answers both and a range change keeps the chart.
    let growthRange = '30d';
    let currentRange = 'month';

    window.EventifyAdminAPI = {
        RANGES,
        async getOverview(range = 'month') {
            currentRange = range;
            return toOverview(range, await fetchDashboard(range, growthRange));
        },
        async getPlatformGrowth(period = '30d') {
            growthRange = period;
            return toGrowth(await fetchDashboard(currentRange, period));
        }
    };
})();
