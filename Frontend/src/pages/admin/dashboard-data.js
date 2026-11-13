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

    const ENDPOINTS = {
        overview: '/api/admin/overview',
        registrations: '/api/admin/registrations',
        activity: '/api/admin/activity'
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
            return months.slice(0, Math.min(now.getMonth() + 1, 12));
        }
        if (spec.unit === 'week') {
            return Array.from({ length: spec.buckets }, (_, i) => `W${i + 1}`);
        }

        const start = range === 'custom' && customFrom ? new Date(customFrom) : new Date(now - (spec.buckets - 1) * 86400000);
        const end = range === 'custom' && customTo ? new Date(customTo) : now;
        const days = Math.max(1, Math.min(60, Math.round((end - start) / 86400000) + 1));
        return Array.from({ length: days }, (_, i) => {
            const d = new Date(start.getTime() + i * 86400000);
            return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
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
        // Approved events that are neither live nor ended yet: so
        // live + upcoming + pending + ended + rejected adds up to total exactly.
        const upcoming = approved - active - completed;
        return { active, upcoming, completed, approved, pending, rejected, total: approved + pending + rejected };
    }

    function kpis(range) {
        const s = SCALE[range] ?? 0.5;
        const cs = CHANGE_SCALE[range] ?? 1;
        const round = n => Math.round(n);
        const chg = base => Math.round(base * cs * 10) / 10;
        const comp = competitionStatusBreakdown(range);
        const ev = eventsBreakdown(range);

        return {
            competitions: [
                { key: 'comp-total', label: 'Total Competitions', value: comp.total, hint: 'Published on EVENTIFY', change: chg(+12.4), icon: 'trophy' },
                { key: 'comp-active', label: 'Active Competitions', value: comp.active, hint: 'Accepting submissions', change: chg(+6.1), icon: 'bolt' },
                { key: 'comp-upcoming', label: 'Upcoming Competitions', value: comp.upcoming, hint: 'Scheduled to open', change: chg(+3.8), icon: 'event_upcoming' },
                { key: 'comp-done', label: 'Completed Competitions', value: comp.completed, hint: 'Results published', change: chg(-2.3), icon: 'task_alt' }
            ],
            events: [
                { key: 'ev-total', label: 'Total Events', value: ev.total, hint: 'All time on the platform', change: chg(+9.7), icon: 'calendar_month' },
                { key: 'ev-upcoming', label: 'Upcoming Events', value: ev.upcoming, hint: 'Next 30 days', change: chg(+14.2), icon: 'schedule' },
                { key: 'ev-active', label: 'Active Events', value: ev.active, hint: 'Running right now', change: chg(+1.9), icon: 'play_circle' },
                { key: 'ev-done', label: 'Completed Events', value: ev.completed, hint: 'Ended events', change: chg(-4.6), icon: 'task_alt' }
            ],
            registrations: [
                { key: 'rg-total', label: 'Total Registrations', value: round(24310 * s + 2640), hint: 'Across competitions and events', change: chg(+11.2), icon: 'how_to_reg' },
                { key: 'rg-pending', label: 'Pending Registrations', value: round(892 * s + 74), hint: 'Waiting on organizer review', change: chg(-7.8), icon: 'hourglass_top' },
                { key: 'rg-approved', label: 'Approved Registrations', value: round(21460 * s + 2310), hint: 'Confirmed seats', change: chg(+13.6), icon: 'verified' }
            ],
            organizations: [
                { key: 'org-total', label: 'Total Organizations', value: round(420 * s + 58), hint: 'Registered on the platform', change: chg(+7.4), icon: 'apartment' },
                { key: 'org-active', label: 'Active Organizations', value: round(286 * s + 40), hint: 'Published something this period', change: chg(+5.1), icon: 'domain_verification' },
                { key: 'org-pending', label: 'Pending Verification', value: round(24 * s + 4), hint: 'Awaiting document review', change: chg(-3.2), icon: 'pending_actions' },
                { key: 'org-suspended', label: 'Suspended Organizations', value: round(6 * s + 1), hint: 'Access restricted', change: chg(-1.0), icon: 'block' }
            ],
            users: [
                { key: 'usr-total', label: 'Total Users', value: round(19840 * s + 2260), hint: 'Participants, organizations and admins', change: chg(+9.1), icon: 'groups' },
                { key: 'usr-new', label: 'New Users', value: round(1340 * s + 102), hint: 'Joined in this period', change: chg(+18.7), icon: 'person_add' },
                { key: 'usr-active', label: 'Active Users', value: round(10120 * s + 1180), hint: 'Registered for an event or competition this period', change: chg(+4.6), icon: 'trending_up' },
                { key: 'usr-idle', label: 'Idle Users', value: round(2680 * s + 310), hint: 'Account created, never participated', change: chg(-2.1), icon: 'person_off' }
            ],
            participationRate: {
                key: 'part-rate',
                label: 'Participation Rate',
                value: Math.round(((round(21460 * s + 2310) / round(24310 * s + 2640)) * 100) * 10) / 10,
                hint: 'Accepted vs. total registrations',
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
                return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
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
        return [
            // Counts match what is actually visible on each management page
            { icon: 'apartment', count: 2, label: 'Organizations pending verification', description: 'New organizations waiting on document review.', href: '/admin/verify-organizations' },
            { icon: 'event_upcoming', count: 4, label: 'Events pending approval', description: 'Submitted events waiting for admin sign-off.', href: '/admin/events' },
            { icon: 'flag', count: 5, label: 'Reports requiring review', description: 'Generated reports flagged for a closer look.', href: '/admin/reports' },
            { icon: 'person_off', count: 3, label: 'Flagged users', description: 'Accounts reported by other users or organizations.', href: '/admin/users' }
        ];
    }

    function eventsOverview(range) {
        const ev = eventsBreakdown(range);
        return { total: ev.total, approved: ev.approved, pending: ev.pending, rejected: ev.rejected, active: ev.active, upcoming: ev.upcoming, completed: ev.completed };
    }

    function registrationOverview(range) {
        const s = SCALE[range] ?? 0.5;
        const accepted = Math.round(21460 * s + 2310);
        const pending = Math.round(892 * s + 74);
        const rejected = Math.round(612 * s + 58);
        const cancelled = Math.round(146 * s + 20);
        return { total: accepted + pending + rejected + cancelled, pending, accepted, rejected, cancelled };
    }

    function conversionFunnel(range) {
        const s = SCALE[range] ?? 0.5;
        return [
            { stage: 'Event Views', value: Math.round(15400 * s + 1800) },
            { stage: 'Registrations', value: Math.round(5800 * s + 640) },
            { stage: 'Applications', value: Math.round(4200 * s + 470) },
            { stage: 'Accepted', value: Math.round(3100 * s + 340) },
            { stage: 'Participated', value: Math.round(2450 * s + 260) }
        ];
    }

    // Participants is derived so the breakdown always sums to the Total Users KPI,
    // instead of a fixed number that could exceed the total at smaller ranges.
    function roleDistribution(totalUsers, totalOrganizations) {
        const PLATFORM_ADMINS = 1;
        const participants = Math.max(0, totalUsers - totalOrganizations - PLATFORM_ADMINS);
        return [
            { label: 'Participants', value: participants, tone: 'active' },
            { label: 'Organizations', value: totalOrganizations, tone: 'upcoming' },
            { label: 'Platform Admins', value: PLATFORM_ADMINS, tone: 'completed' }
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

    function aiMatching(range) {
        const s = SCALE[range] ?? 0.5;
        const requests = Math.round(1240 * s + 140);
        const successfulMatches = Math.round(920 * s + 96);
        return {
            requests,
            successfulMatches,
            matchRate: Math.round((successfulMatches / requests) * 1000) / 10,
            topCategory: 'Event'
        };
    }

    function buildInsights(overview) {
        const topCategory = overview.categories.reduce((a, b) => (b.value > a.value ? b : a), overview.categories[0]);
        const list = [];
        list.push(`Registrations increased by ${overview.kpis.registrations[0].change}% this period.`);
        list.push(`${topCategory.label} events have the highest participation, with ${topCategory.value} competitions.`);
        list.push(`${overview.pendingActions[1].count} events are waiting for approval.`);
        list.push(`Organization activity is up ${overview.kpis.organizations[1].change}% compared with the previous period.`);
        list.push(`AI matching success rate is ${overview.aiMatching.matchRate}%, matching most often in ${overview.aiMatching.topCategory}.`);
        return list;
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

    // Rescales a shape so its values add up to `target` exactly.
    function scaleToSum(shape, target) {
        const sum = shape.reduce((a, b) => a + b, 0) || 1;
        const out = shape.map(v => Math.round((v * target) / sum));
        out[out.length - 1] += target - out.reduce((a, b) => a + b, 0);
        out[out.length - 1] = Math.max(0, out[out.length - 1]);
        return out;
    }

    // Trend behind the "Users Overview" list, built from the same Users KPIs
    // so the chart and the list above it always agree:
    //   newUsers   -> users who joined in each bucket; adds up to "New Users"
    //   totalUsers -> running total; its last point equals "Total Users"
    //   idleUsers  -> running idle count; its last point equals "Idle Users"
    function usersSeries(range, from, to, users) {
        const labels = labelsFor(range, from, to);
        const [totalKpi, newKpi, activeKpi, idleKpi] = users.map(u => u.value);

        const newUsers = scaleToSum(seriesFor(41, labels.length, 120, 4, 60), newKpi);
        // About a fifth of new sign-ups never register for anything.
        const newIdle = newUsers.map(v => Math.round(v * 0.22));

        // Active users: users who registered for an event/competition in each bucket.
        // Scaled so the last cumulative point is close to the activeKpi total.
        const activeUsers = scaleToSum(seriesFor(57, labels.length, 80, 3, 45), activeKpi);

        let total = totalKpi - newKpi;
        let idle = Math.max(0, idleKpi - newIdle.reduce((a, b) => a + b, 0));
        return {
            labels,
            newUsers,
            activeUsers,
            totalUsers: newUsers.map(v => (total += v)),
            idleUsers: newIdle.map(v => (idle += v))
        };
    }

    // Splits the Total Competitions KPI across categories using fixed shares,
    // so the "By category" doughnut always adds up to the same number shown
    // as "Total Competitions" elsewhere on the page, at every range filter.
    function categories(totalCompetitions) {
        // Must match the categories listed on /admin/categories; shares below
        // come from the original 112/96/84/56 (out of 348) split.
        const shares = [
            { label: 'Event', share: 112 / 348 },
            { label: 'Workshop', share: 96 / 348 },
            { label: 'Competition', share: 84 / 348 },
            { label: 'Course', share: 56 / 348 }
        ];
        let allocated = 0;
        return shares.map((item, i) => {
            if (i === shares.length - 1) return { label: item.label, value: Math.max(0, totalCompetitions - allocated) };
            const value = Math.round(item.share * totalCompetitions);
            allocated += value;
            return { label: item.label, value };
        });
    }

    function registrationStats(range, from, to) {
        const labels = labelsFor(range, from, to).slice(-8);
        const n = labels.length;
        return {
            labels,
            approved: seriesFor(53, n, 320, 6, 90),
            pending: seriesFor(61, n, 74, 1.2, 34),
            rejected: seriesFor(71, n, 26, 0.4, 14),
            cancelled: seriesFor(81, n, 7, 0.2, 5)
        };
    }

    // The small "Competitions status" widget next to Quick actions — reuses
    // the exact same breakdown as the Competitions KPIs, so its numbers
    // (and their sum) always agree with "Total Competitions".
    function statusOverview(range) {
        const comp = competitionStatusBreakdown(range);
        // Status keys are the organization dashboard's (live/upcoming/pending/ended/cancelled).
        return [
            { status: 'live', value: comp.active },
            { status: 'upcoming', value: comp.upcoming },
            { status: 'ended', value: comp.completed },
            { status: 'pending', value: comp.pendingReview },
            { status: 'cancelled', value: comp.cancelled }
        ];
    }

    function topCompetitions() {
        // Categories aligned with /admin/categories
        return [
            { name: 'AI Innovation Challenge', category: 'Hackathon', participants: 1240, capacity: 1400, status: 'live' },
            { name: 'Regional Programming Challenge', category: 'Competition', participants: 980, capacity: 1200, status: 'live' },
            { name: 'Startup Founders Bootcamp', category: 'Workshop', participants: 760, capacity: 900, status: 'upcoming' },
            { name: 'Cyber Sentinel CTF', category: 'Hackathon', participants: 612, capacity: 800, status: 'live' },
            { name: 'Product Design Sprint', category: 'Competition', participants: 438, capacity: 500, status: 'ended' }
        ];
    }

    // Dates below are offsets from "now" (not fixed calendar dates), so an
    // "upcoming" event never silently drifts into the past as real time passes.
    function upcomingEvents() {
        const DAY = 86400000;
        const inDays = days => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
        return [
            { name: 'EVENTIFY Demo Day — Spring Cohort', date: inDays(2), time: '10:00', location: 'Zain Innovation Campus, Amman', registered: 318, capacity: 400, status: 'upcoming' },
            { name: 'AI Innovation Challenge — Kickoff', date: inDays(5), time: '18:30', location: 'Online', registered: 1240, capacity: 1400, status: 'upcoming' },
            { name: 'Design Systems Workshop', date: inDays(10), time: '13:00', location: 'DesignHub, Amman', registered: 86, capacity: 120, status: 'upcoming' },
            { name: 'Programming Challenge — Finals', date: inDays(17), time: '09:00', location: 'University of Jordan', registered: 214, capacity: 240, status: 'pending' }
        ];
    }

    function recentRegistrations() {
        const MIN = 60000;
        const anchor = Date.now() - 15 * MIN;
        const ago = minutes => new Date(anchor - minutes * MIN).toISOString();
        return [
            { id: 'REG-40912', participant: 'Alex Rivera', email: 'alex.rivera@example.com', target: 'AI Innovation Challenge', type: 'Competition', date: ago(0), status: 'pending' },
            { id: 'REG-40911', participant: 'Nadia Farouk', email: 'nadia.f@example.com', target: 'EVENTIFY Demo Day', type: 'Event', date: ago(31), status: 'approved' },
            { id: 'REG-40908', participant: 'Marcus Lee', email: 'marcus.lee@example.com', target: 'Product Design Sprint', type: 'Competition', date: ago(847), status: 'approved' },
            { id: 'REG-40903', participant: 'Elena Rodriguez', email: 'elena.r@example.com', target: 'Design Systems Workshop', type: 'Event', date: ago(1010), status: 'pending' },
            { id: 'REG-40897', participant: 'Kevin Park', email: 'kevin.park@example.com', target: 'Cyber Sentinel CTF', type: 'Competition', date: ago(1274), status: 'rejected' },
            { id: 'REG-40894', participant: 'Rana Hijazi', email: 'rana.h@example.com', target: 'Startup Founders Competition', type: 'Competition', date: ago(2218), status: 'approved' }
        ];
    }

    function recentActivity() {
        const MIN = 60000;
        const anchor = Date.now() - 10 * MIN;
        const ago = minutes => new Date(anchor - minutes * MIN).toISOString();
        return [
            { actor: 'Platform Admin', action: 'created a new competition', target: 'Regional Programming Challenge', at: ago(0), tone: 'create' },
            { actor: 'Admin Reviewer', action: 'published an event', target: 'EVENTIFY Demo Day — Spring Cohort', at: ago(34), tone: 'publish' },
            { actor: 'Alex Rivera', action: 'registered for', target: 'AI Innovation Challenge', at: ago(79), tone: 'register' },
            { actor: 'Platform Admin', action: 'updated competition details', target: 'Cyber Sentinel CTF', at: ago(891), tone: 'update' },
            { actor: 'Admin Reviewer', action: 'published results for', target: 'Product Design Sprint', at: ago(1109), tone: 'results' },
            { actor: 'Platform Admin', action: 'cancelled an event', target: 'Hardware Hack Night', at: ago(2705), tone: 'cancel' }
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
        const overview = {
            range,
            kpis: kpis(range),
            competitions: competitionSeries(range, from, to),
            categories: categories(competitionStatusBreakdown(range).total),
            events: eventsOverview(range),
            registrationsChart: registrationStats(range, from, to),
            registrationOverview: registrationOverview(range),
            statusOverview: statusOverview(range),
            topCompetitions: topCompetitions(),
            upcomingEvents: upcomingEvents(),
            recentRegistrations: recentRegistrations(),
            recentActivity: recentActivity(),
            pendingActions: pendingActions(),
            funnel: conversionFunnel(range),
            topOrganizations: topOrganizations(),
            aiMatching: aiMatching(range)
        };
        overview.participants = usersSeries(range, from, to, overview.kpis.users);
        overview.roleDistribution = roleDistribution(overview.kpis.users[0].value, overview.kpis.organizations[0].value);
        overview.insights = buildInsights(overview);
        return overview;
    }

    window.EventifyAdminAPI = {
        RANGES,
        // Flip to a real endpoint by setting USE_MOCK = false above.
        async getOverview(range = 'month', from, to) {
            if (!USE_MOCK) return request(ENDPOINTS.overview, { range, from, to });
            await new Promise(resolve => setTimeout(resolve, 320)); // stand in for network latency
            return mockOverview(range, from, to);
        },
        async updateRegistration(id, status) {
            if (!USE_MOCK) return request(`${ENDPOINTS.registrations}/${id}`, { status });
            await new Promise(resolve => setTimeout(resolve, 180));
            return { id, status };
        },
        async deleteRegistration(id) {
            if (!USE_MOCK) return request(`${ENDPOINTS.registrations}/${id}`, { _method: 'DELETE' });
            await new Promise(resolve => setTimeout(resolve, 180));
            return { id, deleted: true };
        },
        async getPlatformGrowth(period = '30d') {
            if (!USE_MOCK) return request('/api/admin/platform-growth', { period });
            await new Promise(resolve => setTimeout(resolve, 200));
            return platformGrowth(period);
        }
    };
})();