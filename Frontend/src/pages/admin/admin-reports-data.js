/* Admin Reports page — mock data layer.
   `reports` backs the table (search/filter/sort/paginate/CRUD).
   buildPreview(type, period) backs the preview modal (summary + chart + table)
   for both freshly-created reports and re-opened ones.
   Swap this file for a real API later — every function keeps its return shape. */
(function () {
    const TYPES = ['Users', 'Events', 'Registration', 'Organizations', 'Platform Performance'];
    const STATUSES = ['Completed', 'In Progress', 'Failed', 'Scheduled'];
    const FORMATS = ['PDF', 'Excel'];
    const CREATORS = ['Platform Admin', 'Admin Reviewer'];

    function seeded(seed) {
        let v = seed;
        return () => { v = (v * 9301 + 49297) % 233280; return v / 233280; };
    }

    function pad(n) { return String(n).padStart(2, '0'); }

    function makeReports() {
        const rand = seeded(42);
        const titles = {
            Users: ['Monthly Users Report', 'New Signups Overview', 'User Demographics Report', 'Active Users Snapshot'],
            Events: ['Events Performance Report', 'Competitions Summary', 'Upcoming Events Report', 'Events by Category'],
            Registration: ['Registrations Overview', 'Weekly Registration Report', 'Registration Funnel Report'],
            Organizations: ['Organizations Activity Report', 'Verified Organizations Report', 'Top Organizations Report'],
            'Platform Performance': ['Platform Performance Report', 'System Health & Latency Report', 'Uptime & Resource Audit']
        };

        const rows = [];
        let id = 1;
        TYPES.forEach((type) => {
            titles[type].forEach((title, i) => {
                const day = 1 + Math.floor(rand() * 27);
                const status = STATUSES[Math.floor(rand() * STATUSES.length)];
                const format = FORMATS[Math.floor(rand() * FORMATS.length)];
                const creator = CREATORS[Math.floor(rand() * CREATORS.length)];
                const month = i % 2 === 0 ? 'Sep' : 'Aug';
                rows.push({
                    id: 'RPT-' + String(id++).padStart(3, '0'),
                    name: title,
                    type,
                    period: month === 'Sep' ? 'Sep 2026' : 'Aug 2026',
                    createdBy: creator,
                    date: `2026-${month === 'Sep' ? '09' : '08'}-${pad(day)}`,
                    format,
                    status
                });
            });
        });
        // a few more to comfortably exercise pagination
        for (let i = 0; i < 6; i++) {
            const type = TYPES[Math.floor(rand() * TYPES.length)];
            rows.push({
                id: 'RPT-' + String(id++).padStart(3, '0'),
                name: type + ' Report — ' + (i + 1),
                type,
                period: 'Jul 2026',
                createdBy: CREATORS[Math.floor(rand() * CREATORS.length)],
                date: '2026-07-' + pad(2 + i * 3),
                format: FORMATS[Math.floor(rand() * FORMATS.length)],
                status: STATUSES[Math.floor(rand() * STATUSES.length)]
            });
        }
        return rows;
    }

    const reports = makeReports();

    /* --- per-type preview content ---------------------------------------- */
    function buildPreview(type) {
        switch (type) {
            case 'Users':
                return {
                    summary: [
                        { label: 'Total Users', value: '8,420' },
                        { label: 'New This Period', value: '412' },
                        { label: 'Active Users', value: '5,180' },
                        { label: 'Suspended Accounts', value: '46' }
                    ],
                    chart: {
                        type: 'line',
                        labels: ['W1', 'W2', 'W3', 'W4'],
                        datasets: [{ label: 'New users', data: [86, 104, 98, 124] }]
                    },
                    table: {
                        headers: ['User', 'Role', 'Status', 'Joined'],
                        rows: [
                            ['Lara Haddad', 'Participant', 'Active', '2026-09-28'],
                            ['Omar Fares', 'Participant', 'Active', '2026-09-25'],
                            ['Reem Qassem', 'Participant', 'Active', '2026-09-22'],
                            ['Hadi Younes', 'Participant', 'Suspended', '2026-09-20'],
                            ['Zain Robotics', 'Organization', 'Active', '2026-09-18']
                        ]
                    }
                };
            case 'Events':
                return {
                    summary: [
                        { label: 'Total Events', value: '248' },
                        { label: 'Active Events', value: '182' },
                        { label: 'Registrations', value: '3,420' },
                        { label: 'Acceptance Rate', value: '61%' }
                    ],
                    chart: {
                        type: 'doughnut',
                        // Same categories as /admin/dashboard's "By category" chart, scaled
                        // (same 112:96:84:56 ratio) so the slices add up to Total Events (248).
                        labels: ['Event', 'Workshop', 'Competition', 'Course'],
                        datasets: [{ data: [80, 68, 60, 40] }]
                    },
                    table: {
                        headers: ['Event', 'Field', 'Applicants'],
                        rows: [
                            ['AI Innovation Challenge', 'Artificial Intelligence', 1240],
                            ['Regional Programming Challenge', 'Programming', 980],
                            ['Product Design Sprint', 'Design', 438]
                        ]
                    }
                };
            case 'Registration':
                return {
                    summary: [
                        { label: 'Total Registrations', value: '24,310' },
                        { label: 'Accepted', value: '21,460' },
                        { label: 'Pending', value: '892' },
                        { label: 'Rejected', value: '1,958' }
                    ],
                    chart: {
                        type: 'bar',
                        labels: ['Accepted', 'Pending', 'Rejected'],
                        datasets: [{ label: 'Registrations', data: [21460, 892, 1958] }]
                    },
                    table: {
                        headers: ['Target', 'Type', 'Application Status', 'Date'],
                        rows: [
                            ['AI Innovation Challenge', 'Competition', 'Pending', '2026-09-04'],
                            ['EVENTIFY Demo Day', 'Event', 'Accepted', '2026-09-04'],
                            ['Cyber Sentinel CTF', 'Competition', 'Rejected', '2026-09-03']
                        ]
                    }
                };
            case 'Organizations':
                return {
                    summary: [
                        { label: 'Total Organizations', value: '312' },
                        { label: 'Verified', value: '259' },
                        { label: 'Opportunities Published', value: '1,742' },
                        { label: 'Pending Verification', value: '31' }
                    ],
                    chart: {
                        type: 'bar',
                        labels: ['TechGenius Labs', 'DevCommunity Hub', 'Creative Minds Studio'],
                        datasets: [{ label: 'Opportunities published', data: [5, 3, 1] }]
                    },
                    table: {
                        headers: ['Organization', 'Type', 'Verified', 'Events'],
                        rows: [
                            ['TechGenius Labs', 'Company', 'Yes', 12],
                            ['DevCommunity Hub', 'Company', 'Yes', 8],
                            ['DesignHub Amman', 'Student Club', '', 0]
                        ]
                    }
                };
            default: // Platform Performance
                return {
                    summary: [
                        { label: 'Uptime (Availability)', value: '99.95%' },
                        { label: 'Avg Latency (Response)', value: '212ms' },
                        { label: 'Active Concurrent Sessions', value: '1,340' },
                        { label: 'System Error Rate', value: '0.08%' }
                    ],
                    chart: {
                        type: 'line',
                        labels: ['00:00', '06:00', '12:00', '18:00'],
                        datasets: [{ label: 'Avg response (ms)', data: [198, 205, 232, 212] }]
                    },
                    table: {
                        headers: ['Service Component', 'Health Status', 'Uptime SLA'],
                        rows: [
                            ['Core REST API Gateway', 'Healthy (Operational)', '99.98%']
                        ]
                    }
                };
        }
    }

    window.AdminReportsPage = { reports, buildPreview, TYPES, STATUSES, FORMATS, period: 'Sep 2026' };
})();