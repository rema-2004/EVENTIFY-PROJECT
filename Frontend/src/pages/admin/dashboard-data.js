/* =========================================================
   Dashboard data layer.

   Every number the dashboard renders comes from here and nowhere else.
   To go live, set USE_MOCK = false and point ENDPOINTS at the real API:
   each method keeps its shape, so no rendering code has to change.

       GET /api/admin/overview?range=30d   -> getOverview(range)

   The mock builds a deterministic dataset per range (same seed = same
   numbers on every reload) so the UI can be reviewed like real data.
   ========================================================= */

(function () {
    const USE_MOCK = true;
    const isAr = () => (document.documentElement.lang || '').startsWith('ar');

    const ENDPOINTS = {
        overview: '/api/admin/overview'
    };

    const RANGES = {
        today: { label: 'Today', days: 1, buckets: 12, unit: 'hour' },
        week: { label: 'This Week', days: 7, buckets: 7, unit: 'day' },
        month: { label: 'This Month', days: 30, buckets: 30, unit: 'day' },
        quarter: { label: 'Last 3 Months', days: 90, buckets: 12, unit: 'week' },
        year: { label: 'This Year', days: 365, buckets: 12, unit: 'month' },
        custom: { label: 'Custom Range', days: 30, buckets: 30, unit: 'day' }
    };

    /* --- deterministic pseudo-random so the demo never jitters ---------- */
    function seeded(seed) {
        let value = seed;
        return () => {
            value = (value * 1664525 + 1013904223) % 4294967296;
            return value / 4294967296;
        };
    }

    function seriesFor(seed, buckets, base, drift, noise) {
        const rand = seeded(seed);
        const out = [];
        let current = base;
        for (let i = 0; i < buckets; i++) {
            current += drift + (rand() - 0.45) * noise;
            out.push(Math.max(0, Math.round(current)));
        }
        return out;
    }

    function labelsFor(range, customFrom, customTo) {
        const spec = RANGES[range] || RANGES.month;
        const now = new Date();

        if (spec.unit === 'hour') {
            return Array.from({ length: spec.buckets }, (_, i) => `${String(i * 2).padStart(2, '0')}:00`);
        }
        if (spec.unit === 'month') {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const ammanMonth = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Amman', month: 'numeric' }).format(now));
            return months.slice(0, Math.min(ammanMonth, 12));
        }
        if (spec.unit === 'week') {
            return Array.from({ length: spec.buckets }, (_, i) => `W${i + 1}`);
        }

        const start = range === 'custom' && customFrom ? new Date(customFrom) : new Date(now - (spec.buckets - 1) * 86400000);
        const end = range === 'custom' && customTo ? new Date(customTo) : now;
        const days = Math.max(1, Math.min(60, Math.round((end - start) / 86400000) + 1));
        return Array.from({ length: days }, (_, i) => {
            const d = new Date(start.getTime() + i * 86400000);
            return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Amman', day: '2-digit', month: 'short' });
        });
    }

    /* --- scale: a wider range means bigger totals ----------------------- */
    const SCALE = { today: 0.02, week: 0.14, month: 0.5, quarter: 0.78, year: 1, custom: 0.5 };

    // A shorter range swings more (one good/bad day moves the % a lot); a longer
    // range smooths out, so the same base change% is scaled per range instead of
    // staying fixed no matter which filter is selected.
    const CHANGE_SCALE = { today: 2.4, week: 1.6, month: 1, quarter: 0.7, year: 0.45, custom: 1 };

    // Single source of truth for competition status counts: used by the
    // competitions KPIs, the "By category" chart total and the competitions
    // status widget, so the three can never disagree with each other.
    function competitionStatusBreakdown(range) {
        const s = SCALE[range] ?? 0.5;
        const active = Math.round(97 * s + 14);
        const upcoming = Math.round(58 * s + 9);
        const completed = Math.round(214 * s + 27);
        const pendingReview = Math.round(34 * s + 5);
        const cancelled = Math.round(11 * s + 2);
        return { active, upcoming, completed, pendingReview, cancelled, total: active + upcoming + completed + pendingReview + cancelled };
    }

    // Same idea for events: the "Total Events" KPI is derived from this
    // breakdown instead of its own separate formula, so it always equals
    // approved + pending + rejected exactly.
    function eventsBreakdown(range) {
        const s = SCALE[range] ?? 0.5;
        const active = Math.round(41 * s + 6);
        const completed = Math.round(447 * s + 51);
        const approved = Math.round(560 * s + 68);
        const pending = Math.round(38 * s + 6);
        const rejected = Math.round(14 * s + 2);
        return { active, completed, approved, pending, rejected, total: approved + pending + rejected };
    }

    function kpis(range) {
        const s = SCALE[range] ?? 0.5;
        const cs = CHANGE_SCALE[range] ?? 1;
        const round = n => Math.round(n);
        const chg = base => Math.round(base * cs * 10) / 10;
        const comp = competitionStatusBreakdown(range);
        const ev = eventsBreakdown(range);

        const ar = isAr();
        return {
            competitions: [
                { key: 'comp-total', label: ar ? 'إجمالي المسابقات' : 'Total Competitions', value: comp.total, hint: ar ? 'منشورة على EVENTIFY' : 'Published on EVENTIFY', change: chg(+12.4), icon: 'trophy' },
                { key: 'comp-active', label: ar ? 'المسابقات النشطة' : 'Active Competitions', value: comp.active, hint: ar ? 'تستقبل المشاركات' : 'Accepting submissions', change: chg(+6.1), icon: 'bolt' },
                { key: 'comp-upcoming', label: ar ? 'المسابقات القادمة' : 'Upcoming Competitions', value: comp.upcoming, hint: ar ? 'مجدولة للافتتاح' : 'Scheduled to open', change: chg(+3.8), icon: 'event_upcoming' },
                { key: 'comp-done', label: ar ? 'المسابقات المكتملة' : 'Completed Competitions', value: comp.completed, hint: ar ? 'تم نشر النتائج' : 'Results published', change: chg(-2.3), icon: 'task_alt' }
            ],
            events: [
                { key: 'ev-total', label: ar ? 'إجمالي المشاركين' : 'Total Participants', value: round(18240 * s + 2160), hint: ar ? 'مسجلون على المنصة' : 'Registered on the platform', change: chg(+10.4), icon: 'person' },
                { key: 'ev-upcoming', label: ar ? 'الفعاليات القادمة' : 'Upcoming Events', value: round(83 * s + 11), hint: ar ? 'خلال 30 يومًا القادمة' : 'Next 30 days', change: chg(+14.2), icon: 'schedule' },
                { key: 'ev-active', label: ar ? 'الفعاليات النشطة' : 'Active Events', value: ev.active, hint: ar ? 'جارية الآن' : 'Running right now', change: chg(+1.9), icon: 'play_circle' },
                { key: 'ev-done', label: ar ? 'الفعاليات المكتملة' : 'Completed Events', value: ev.completed, hint: ar ? 'مغلقة ومؤرشفة' : 'Closed and archived', change: chg(-4.6), icon: 'inventory_2' }
            ],
            registrations: [
                { key: 'rg-total', label: ar ? 'إجمالي التسجيلات' : 'Total Registrations', value: round(24310 * s + 2640), hint: ar ? 'عبر المسابقات والفعاليات' : 'Across competitions and events', change: chg(+11.2), icon: 'how_to_reg' },
                { key: 'rg-pending', label: ar ? 'تسجيلات قيد الانتظار' : 'Pending Registrations', value: round(892 * s + 74), hint: ar ? 'بانتظار مراجعة المنظم' : 'Waiting on organizer review', change: chg(-7.8), icon: 'hourglass_top' },
                { key: 'rg-approved', label: ar ? 'تسجيلات مقبولة' : 'Approved Registrations', value: round(21460 * s + 2310), hint: ar ? 'مقاعد مؤكدة' : 'Confirmed seats', change: chg(+13.6), icon: 'verified' }
            ],
            organizations: [
                { key: 'org-total', label: ar ? 'إجمالي المؤسسات' : 'Total Organizations', value: round(420 * s + 58), hint: ar ? 'مسجلة على المنصة' : 'Registered on the platform', change: chg(+7.4), icon: 'apartment' },
                { key: 'org-active', label: ar ? 'المؤسسات النشطة' : 'Active Organizations', value: round(286 * s + 40), hint: ar ? 'نشرت شيئًا خلال هذه الفترة' : 'Published something this period', change: chg(+5.1), icon: 'domain_verification' },
                { key: 'org-pending', label: ar ? 'بانتظار التحقق' : 'Pending Verification', value: round(24 * s + 4), hint: ar ? 'بانتظار مراجعة المستندات' : 'Awaiting document review', change: chg(-3.2), icon: 'pending_actions' },
                { key: 'org-suspended', label: ar ? 'المؤسسات الموقوفة' : 'Suspended Organizations', value: round(6 * s + 1), hint: ar ? 'الوصول مقيّد' : 'Access restricted', change: chg(-1.0), icon: 'block' }
            ],
            users: [
                { key: 'usr-total', label: ar ? 'إجمالي المستخدمين' : 'Total Users', value: round(19840 * s + 2260), hint: ar ? 'مشاركون ومؤسسات' : 'Participants and organizations', change: chg(+9.1), icon: 'groups' },
                { key: 'usr-new', label: ar ? 'مستخدمون جدد' : 'New Users', value: round(1340 * s + 102), hint: ar ? 'انضموا خلال هذه الفترة' : 'Joined in this period', change: chg(+18.7), icon: 'person_add' },
                { key: 'usr-active', label: ar ? 'مستخدمون نشطون' : 'Active Users', value: round(10120 * s + 1180), hint: ar ? 'سجّلوا في فعالية أو مسابقة خلال هذه الفترة' : 'Registered for an event or competition this period', change: chg(+4.6), icon: 'trending_up' },
                { key: 'usr-idle', label: ar ? 'مستخدمون غير نشطين' : 'Idle Users', value: round(2680 * s + 310), hint: ar ? 'تم إنشاء الحساب دون أي مشاركة' : 'Account created, never participated', change: chg(-2.1), icon: 'person_off' }
            ],
            participationRate: {
                key: 'part-rate',
                label: ar ? 'نسبة المشاركة' : 'Participation Rate',
                value: Math.round(((round(21460 * s + 2310) / round(24310 * s + 2640)) * 100) * 10) / 10,
                hint: ar ? 'المقبولون مقابل إجمالي التسجيلات' : 'Accepted vs. total registrations',
                change: chg(+2.4),
                icon: 'percent'
            }
        };
    }

    const GROWTH_PERIODS = {
        '7d': { label: '7 Days', buckets: 7, unit: 'day' },
        '30d': { label: '30 Days', buckets: 30, unit: 'day' },
        '3m': { label: '3 Months', buckets: 12, unit: 'week' },
        '1y': { label: '1 Year', buckets: 12, unit: 'month' }
    };

    function platformGrowth(period) {
        const spec = GROWTH_PERIODS[period] || GROWTH_PERIODS['30d'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        let labels;
        if (spec.unit === 'month') {
            labels = months.slice(0, spec.buckets);
        } else if (spec.unit === 'week') {
            labels = Array.from({ length: spec.buckets }, (_, i) => `W${i + 1}`);
        } else {
            // Use real calendar dates going back N days from today
            const now = new Date();
            labels = Array.from({ length: spec.buckets }, (_, i) => {
                const d = new Date(now.getTime() - (spec.buckets - 1 - i) * 86400000);
                return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Amman', day: '2-digit', month: 'short' });
            });
        }
        const n = labels.length;
        return {
            labels,
            users: seriesFor(101, n, 180, 6, 40),
            organizations: seriesFor(111, n, 6, 0.3, 3),
            events: seriesFor(121, n, 9, 0.4, 4),
            registrations: seriesFor(131, n, 260, 9, 70)
        };
    }

    function pendingActions() {
        const ar = isAr();
        return [
            // Counts match what is actually visible on each management page
            { icon: 'apartment', count: 2, label: ar ? 'مؤسسات بانتظار التحقق' : 'Organizations pending verification', description: ar ? 'مؤسسات جديدة بانتظار مراجعة المستندات.' : 'New organizations waiting on document review.', href: '/admin/verify-organizations' },
            { icon: 'event_upcoming', count: 4, label: ar ? 'فعاليات بانتظار الموافقة' : 'Events pending approval', description: ar ? 'فعاليات مقدَّمة بانتظار موافقة المدير.' : 'Submitted events waiting for admin sign-off.', href: '/admin/events' }
        ];
    }

    function conversionFunnel(range) {
        const s = SCALE[range] ?? 0.5;
        const ar = isAr();
        return [
            { stage: ar ? 'مشاهدات الفعالية' : 'Event Views', value: Math.round(15400 * s + 1800) },
            { stage: ar ? 'التسجيلات' : 'Registrations', value: Math.round(5800 * s + 640) },
            { stage: ar ? 'المقبولون' : 'Accepted', value: Math.round(3100 * s + 340) },
            { stage: ar ? 'المشاركون' : 'Participated', value: Math.round(2450 * s + 260) }
        ];
    }

    function topOrganizations() {
        // Names match those visible on /admin/verify-organizations and /admin/events
        return [
            { name: 'TechGenius Labs', events: 12, registrations: 430, participants: 280, status: 'active' },
            { name: 'DesignHub Amman', events: 9, registrations: 320, participants: 210, status: 'active' },
            { name: 'University of Technology', events: 7, registrations: 190, participants: 130, status: 'active' },
            { name: 'Cloud Native Academy', events: 6, registrations: 168, participants: 104, status: 'pending' },
            { name: 'Zain Innovation Campus', events: 4, registrations: 96, participants: 61, status: 'pending' }
        ];
    }

    function competitionSeries(range, from, to) {
        const labels = labelsFor(range, from, to);
        const n = labels.length;
        return {
            labels,
            created: seriesFor(7, n, 12, 0.6, 9),
            active: seriesFor(21, n, 28, 0.9, 11),
            completed: seriesFor(33, n, 8, 0.7, 6)
        };
    }

    function participantSeries(range, from, to) {
        const labels = labelsFor(range, from, to);
        const n = labels.length;
        const newP = seriesFor(41, n, 120, 4, 60);
        let running = 12480;
        const total = newP.map(v => (running += v));
        return {
            labels,
            newParticipants: newP,
            totalParticipants: total,
            registrations: newP.map((v, i) => Math.round(v * 1.6 + (i % 4) * 12))
        };
    }

    // Splits the Total Competitions KPI across categories using fixed shares,
    // so the "By category" doughnut always adds up to the same number shown
    // as "Total Competitions" elsewhere on the page, at every range filter.
    function categories(totalCompetitions) {
        // Must match the categories listed on /admin/categories; shares below
        // come from the original 112/96/84/56 (out of 348) split.
        const ar = isAr();
        const shares = [
            { label: ar ? 'فعالية' : 'Event', share: 112 / 348 },
            { label: ar ? 'ورشة عمل' : 'Workshop', share: 96 / 348 },
            { label: ar ? 'مسابقة' : 'Competition', share: 84 / 348 },
            { label: ar ? 'دورة' : 'Course', share: 56 / 348 }
        ];
        let allocated = 0;
        return shares.map((item, i) => {
            if (i === shares.length - 1) return { label: item.label, value: Math.max(0, totalCompetitions - allocated) };
            const value = Math.round(item.share * totalCompetitions);
            allocated += value;
            return { label: item.label, value };
        });
    }

    function topCompetitions() {
        // Categories aligned with /admin/categories
        const ar = isAr();
        const hackathon = ar ? 'هاكاثون' : 'Hackathon';
        const competition = ar ? 'مسابقة' : 'Competition';
        const workshop = ar ? 'ورشة عمل' : 'Workshop';
        return [
            { name: 'AI Innovation Challenge', category: hackathon, participants: 1240, capacity: 1400, status: 'completed' },
            { name: 'Regional Programming Challenge', category: competition, participants: 980, capacity: 1200, status: 'completed' },
            { name: 'Startup Founders Bootcamp', category: workshop, participants: 760, capacity: 900, status: 'completed' },
            { name: 'Cyber Sentinel CTF', category: hackathon, participants: 612, capacity: 800, status: 'completed' },
            { name: 'Product Design Sprint', category: competition, participants: 438, capacity: 500, status: 'completed' }
        ];
    }

    /* --- public surface -------------------------------------------------- */
    async function request(path, params) {
        const url = new URL(path, location.origin);
        Object.entries(params || {}).forEach(([k, v]) => v && url.searchParams.set(k, v));
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        return response.json();
    }

    function mockOverview(range, from, to) {
        return {
            range,
            kpis: kpis(range),
            competitions: competitionSeries(range, from, to),
            participants: participantSeries(range, from, to),
            categories: categories(competitionStatusBreakdown(range).total),
            topCompetitions: topCompetitions(),
            pendingActions: pendingActions(),
            funnel: conversionFunnel(range),
            topOrganizations: topOrganizations()
        };
    }

    window.EventifyAdminAPI = {
        RANGES,
        // Flip to a real endpoint by setting USE_MOCK = false above.
        async getOverview(range = 'month', from, to) {
            if (!USE_MOCK) return request(ENDPOINTS.overview, { range, from, to });
            await new Promise(resolve => setTimeout(resolve, 320)); // stand in for network latency
            return mockOverview(range, from, to);
        },
        async getPlatformGrowth(period = '30d') {
            if (!USE_MOCK) return request('/api/admin/platform-growth', { period });
            await new Promise(resolve => setTimeout(resolve, 200));
            return platformGrowth(period);
        }
    };
})();