/* Admin Audit Log page — rendering, filtering, sorting, pagination, export (mock only). */
import { toast } from '../../utils/toast'
export function initAdminAuditLog() {
    const eventController = new AbortController();
    const listen = (target, type, handler) => target?.addEventListener(type, handler, { signal: eventController.signal });
    const store = window.AdminAuditLogData;
    if (!store) return;

    const logs = store.logs;
    const state = {
        query: '', user: 'all', type: 'all', role: 'all', status: 'all', location: 'all',
        range: 'all', customStart: '', customEnd: '',
        sortKey: 'timestamp', sortDir: 'desc', page: 1, pageSize: 20
    };

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    const tbody = $('#audit-tbody');
    const emptyState = $('#audit-empty');
    const tableWrap = $('#audit-table-wrap');
    const skeleton = $('#audit-skeleton');
    const pagination = $('#audit-pagination');

    const STATUS_BADGE = { Success: 'badge--approved', Failed: 'badge--rejected', Warning: 'badge--pending' };

    /* --- utilities --------------------------------------------------------- */
    function showToast(message, tone) {
        toast(message, tone || 'success');
    }

    function triggerDownload(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function initials(name) {
        return name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
    }

    function parseTs(ts) { return new Date(ts.replace(' ', 'T')); }

    function formatDateTime(ts) {
        const d = parseTs(ts);
        const day = String(d.getDate()).padStart(2, '0');
        const month = d.toLocaleString('en-US', { month: 'short' });
        const year = d.getFullYear();
        let hours = d.getHours();
        const minutes = String(d.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return `${day} ${month} ${year} — ${hours}:${minutes} ${ampm}`;
    }

    function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

    function formatDateTimeWithSeconds(ts) {
        const d = parseTs(ts);
        const day = String(d.getDate()).padStart(2, '0');
        const month = d.toLocaleString('en-US', { month: 'short' });
        const year = d.getFullYear();
        let hours = d.getHours();
        const minutes = String(d.getMinutes()).padStart(2, '0');
        const seconds = String(d.getSeconds()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return `${day} ${month} ${year} — ${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
    }

    const NOW = parseTs(logs[0].timestamp);

    /* --- filter dropdown population ----------------------------------------- */
    function populateFilters() {
        $('#audit-filter-type').innerHTML = '<option value="all">All — Activity Type</option>' + store.TYPES.map(t => `<option value="${t}">${t}</option>`).join('');
        $('#audit-filter-role').innerHTML = '<option value="all">All — Role</option>' + store.ROLES.map(r => `<option value="${r}">${r}</option>`).join('');
        $('#audit-filter-status').innerHTML = '<option value="all">All — Status</option>' + store.STATUSES.map(s => `<option value="${s}">${s}</option>`).join('');
        $('#audit-filter-location').innerHTML = '<option value="all">All — Location</option>' + store.LOCATIONS.map(l => `<option value="${l}">${l}</option>`).join('');
    }

    /* --- statistics ---------------------------------------------------------- */
    function animateStat(id, targetVal) {
        const el = $(id);
        if (!el) return;
        const startVal = parseInt(el.textContent, 10) || 0;
        if (startVal === targetVal) { el.textContent = targetVal; return; }
        let startTime = null;
        const duration = 650;
        const step = (ts) => {
            if (!startTime) startTime = ts;
            const progress = Math.min((ts - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            el.textContent = Math.round(startVal + (targetVal - startVal) * ease);
            if (progress < 1) requestAnimationFrame(step);
            else el.textContent = targetVal;
        };
        requestAnimationFrame(step);
    }

    function updateStatistics() {
        animateStat('#audit-stat-total', logs.length);
        animateStat('#audit-stat-today', logs.filter(l => sameDay(parseTs(l.timestamp), NOW)).length);
        animateStat('#audit-stat-sensitive', logs.filter(l => l.sensitive).length);
        animateStat('#audit-stat-failed', logs.filter(l => l.status === 'Failed').length);
    }

    /* --- search / filter / sort -------------------------------------------- */
    function searchAuditLogs(list) {
        if (!state.query) return list;
        const q = state.query;
        return list.filter(l =>
            l.user.toLowerCase().includes(q) ||
            l.action.toLowerCase().includes(q) ||
            l.type.toLowerCase().includes(q) ||
            l.target.toLowerCase().includes(q) ||
            l.location.toLowerCase().includes(q)
        );
    }

    function inDateRange(l) {
        const ts = parseTs(l.timestamp);
        if (state.range === 'all') return true;
        if (state.range === 'today') return sameDay(ts, NOW);
        if (state.range === 'yesterday') {
            const y = new Date(NOW); y.setDate(y.getDate() - 1);
            return sameDay(ts, y);
        }
        if (state.range === '7d') return ts >= new Date(NOW.getTime() - 7 * 24 * 3600 * 1000);
        if (state.range === '30d') return ts >= new Date(NOW.getTime() - 30 * 24 * 3600 * 1000);
        if (state.range === 'custom') {
            if (state.customStart && ts < new Date(state.customStart + 'T00:00:00')) return false;
            if (state.customEnd && ts > new Date(state.customEnd + 'T23:59:59')) return false;
            return true;
        }
        return true;
    }

    function filterAuditLogs(list) {
        return list.filter(l => {
            if (state.user !== 'all' && l.user !== state.user) return false;
            if (state.type !== 'all' && l.type !== state.type) return false;
            if (state.role !== 'all' && l.role !== state.role) return false;
            if (state.status !== 'all' && l.status !== state.status) return false;
            if (state.location !== 'all' && l.location !== state.location) return false;
            if (!inDateRange(l)) return false;
            return true;
        });
    }

    function sortAuditLogs(list) {
        const dir = state.sortDir === 'asc' ? 1 : -1;
        const key = state.sortKey;
        return list.slice().sort((a, b) => {
            const av = a[key], bv = b[key];
            if (av < bv) return -1 * dir;
            if (av > bv) return 1 * dir;
            return 0;
        });
    }

    function visibleLogs() {
        let list = logs.slice();
        list = searchAuditLogs(list);
        list = filterAuditLogs(list);
        list = sortAuditLogs(list);
        return list;
    }

    /* --- render -------------------------------------------------------------- */
    function renderAuditLogs() {
        const list = visibleLogs();
        const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
        state.page = Math.min(state.page, totalPages);
        const start = (state.page - 1) * state.pageSize;
        const pageItems = list.slice(start, start + state.pageSize);

        emptyState.hidden = list.length !== 0;
        tableWrap.hidden = list.length === 0;

        tbody.innerHTML = pageItems.map((l, i) => `
            <tr data-id="${l.id}" class="row-animated" style="--stagger-idx:${i}">
                <td class="mono audit-cell-nowrap">${formatDateTime(l.timestamp)}</td>
                <td>
                    <div class="audit-user-cell">
                        <span class="audit-avatar">${initials(l.user)}</span>
                        <div class="audit-cell-truncate">
                            <p class="font-medium text-on-surface audit-cell-truncate">${l.user}</p>
                            <p class="text-label-sm text-on-surface-variant">${l.role}</p>
                        </div>
                    </div>
                </td>
                <td class="audit-cell-truncate" title="${l.action}">${l.action}</td>
                <td class="audit-cell-nowrap">${l.type}</td>
                <td class="audit-cell-truncate" title="${l.target}">${l.target}</td>
                <td class="audit-cell-nowrap">${l.location}</td>
                <td>
                    <div class="audit-status-cell">
                        <span class="badge ${STATUS_BADGE[l.status] || ''}">${l.status}</span>
                        ${l.sensitive ? '<span class="sensitive-chip"><span class="material-symbols-outlined">gpp_maybe</span>Sensitive</span>' : ''}
                    </div>
                </td>
                <td style="text-align:right">
                    <button type="button" class="btn-secondary" data-action="view" style="padding:6px 12px">View</button>
                </td>
            </tr>`).join('');

        renderPagination(totalPages, list.length);
        updateStatistics();
    }

    function renderPagination(totalPages) {
        if (totalPages <= 1) { pagination.innerHTML = ''; return; }
        let html = `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>Prev</button>`;
        for (let p = 1; p <= totalPages; p++) {
            html += `<button type="button" data-page="${p}" aria-current="${p === state.page}">${p}</button>`;
        }
        html += `<button type="button" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''}>Next</button>`;
        pagination.innerHTML = html;
    }

    /* --- details modal --------------------------------------------------------- */
    const detailsDialog = $('#audit-details-dialog');

    function findLog(id) { return logs.find(l => l.id === id); }

    function openActivityDetails(id) {
        const l = findLog(id);
        if (!l) return;

        $('#audit-detail-id').textContent = l.id;
        $('#audit-detail-time').textContent = formatDateTimeWithSeconds(l.timestamp);
        $('#audit-detail-user').innerHTML = `<span class="audit-avatar">${initials(l.user)}</span><div><p class="font-medium text-on-surface">${l.user}</p><p class="text-label-sm text-on-surface-variant">${l.role}</p></div>`;
        $('#audit-detail-action').textContent = l.action;
        $('#audit-detail-target').textContent = l.target;
        $('#audit-detail-location').textContent = l.location;
        $('#audit-detail-status').innerHTML = `<span class="badge ${STATUS_BADGE[l.status] || ''}">${l.status}</span>` + (l.sensitive ? ' <span class="sensitive-chip" style="margin-left:6px"><span class="material-symbols-outlined">gpp_maybe</span>Sensitive</span>' : '');
        $('#audit-detail-ip').textContent = l.ip;
        if ($('#audit-detail-session')) $('#audit-detail-session').textContent = l.sessionId;
        $('#audit-detail-device').textContent = `${l.device} · ${l.browser}`;
        if ($('#audit-detail-os')) $('#audit-detail-os').textContent = l.os;

        // Keyed by the exact `action` string the backend writes (AuditLog::record
        // call sites across the API) — every value here must match one of those
        // literally, or the row silently falls back to the generic explanation below.
        const explanationMap = {
            'Login': `Authentication event: The user initiated a session authentication request from ${l.ip} using ${l.browser} on ${l.os}. Outcome: ${l.status}. Audit assessment: ${l.status === 'Success' ? 'Standard user access granted.' : 'Authentication failure recorded; monitored for brute-force or credential abuse.'}`,
            'Logout': `Session termination: The authenticated session ${l.sessionId} was cleanly invalidated and closed. Audit assessment: Clean session closure; access tokens revoked.`,
            'Registered Account': `Account creation: A new participant account was registered for ${l.user}. Audit assessment: Standard onboarding event.`,
            'Registered Organization': `Account creation: A new organization account was registered (${l.user}). Audit assessment: Pending verification before the organization can publish events.`,
            'Reset Password': `Credential recovery: The password for ${l.user} was reset. Audit assessment: All prior sessions were revoked; monitored for account-takeover patterns.`,
            'Changed Password': `Credential change: ${l.user} changed their account password. Audit assessment: Routine self-service security action.`,
            'Changed Email': `Profile change: The email address on file for ${l.user} was updated. Audit assessment: Verify the new address was confirmed before granting further access.`,
            'Requested Email Change': `Profile change requested: ${l.user} requested a new email address pending confirmation. Audit assessment: No access changes take effect until the new address is verified.`,
            'Updated Profile': `Profile modification: ${l.user} updated their personal profile information. Audit assessment: Low-risk self-service action.`,
            'Updated Organization Profile': `Profile modification: ${l.user} updated the organization's public profile. Audit assessment: Low-risk self-service action.`,
            'Submitted Organization Verification': `Compliance submission: ${l.user} submitted registration documents for verification. Audit assessment: Awaiting administrative review before the organization is marked verified.`,
            'Downloaded Organization License': `Document access: ${l.user} downloaded a license/registration document for ${l.target}. Audit assessment: Document access tracked for compliance.`,
            'Uploaded Organization License': `Document submission: ${l.user} uploaded a license/registration document. Audit assessment: Document queued for administrative verification.`,
            'Approved Organization': `Administrative approval: Platform administrator ${l.user} approved organizational credentials and verification for ${l.target}. Audit assessment: High-trust decision; organization authorized to publish official events.`,
            'Rejected Organization': `Application decision: Administrator ${l.user} rejected the verification submission for ${l.target}. Audit assessment: Organization remains unverified; documentation or eligibility issue recorded.`,
            'Created Event': `Resource generation: Organization user ${l.user} published or drafted a new event entity (${l.target}). Audit assessment: New content submitted to the platform catalog awaiting registration/lifecycle tracking.`,
            'Updated Event': `Content modification: Event parameters, schedule, or descriptions for ${l.target} were modified by ${l.user}. Audit assessment: Verified edit by authorized entity; integrity checks passed.`,
            'Deleted Event': `Resource removal (Sensitive): Event ${l.target} was removed by ${l.user}. Audit assessment: Event cancelled and unlisted from all public views and participant dashboards.`,
            'Approved Event': `Content moderation: Administrator ${l.user} approved event ${l.target} for publication. Audit assessment: Event now visible to students and open for registration per its own settings.`,
            'Rejected Event': `Content moderation: Administrator ${l.user} rejected event ${l.target}. Audit assessment: Event remains unpublished; organization notified with the stated reason.`,
            'Registered for Event': `Participant registration: ${l.user} registered for ${l.target}. Audit assessment: Regular participation lifecycle record.`,
            'Cancelled Registration': `Participant action: ${l.user} cancelled their registration for ${l.target}. Audit assessment: Seat released back to the event's capacity.`,
            'Approved Applicant': `Applicant decision: ${l.user} approved an application for ${l.target}. Audit assessment: Participant seat confirmed.`,
            'Rejected Applicant': `Applicant decision: ${l.user} rejected an application for ${l.target}. Audit assessment: Participant notified; seat remains available.`,
            'Submitted Team': `Team registration: ${l.user} submitted a team for ${l.target}. Audit assessment: Pending organizer review.`,
            'Approved Team': `Team decision: ${l.user} approved a team registration for ${l.target}. Audit assessment: All listed members confirmed for participation.`,
            'Rejected Team': `Team decision: ${l.user} rejected a team registration for ${l.target}. Audit assessment: Team notified; seats remain available.`,
            'Activated User': `Account status change: Administrator ${l.user} reactivated the account for ${l.target}. Audit assessment: Full platform access restored.`,
            'Suspended User': `Account restriction (Sensitive): Administrator ${l.user} suspended the account for ${l.target}. Audit assessment: Access revoked pending review; all active sessions were terminated.`,
            'Banned User': `Account restriction (Sensitive): Administrator ${l.user} permanently banned the account for ${l.target}. Audit assessment: Access permanently revoked; all active sessions were terminated.`,
            'Deleted User': `Data deletion / Account removal (Sensitive): Administrator ${l.user} executed an account purge on ${l.target}. Audit assessment: High-risk privileged operation; user records flagged for retention policy compliance.`,
            'Exported Audit Log': `Data extraction (Sensitive): ${l.user} exported the audit log. Audit assessment: Export tracked for compliance and leak-prevention review.`,
        };
        const fullExplanation = explanationMap[l.action] || `${l.details} Action executed on target "${l.target}" by user "${l.user}" (${l.role}) from IP ${l.ip} with status: ${l.status}.`;
        $('#audit-detail-notes').textContent = fullExplanation;

        const timeline = store.buildTimeline(l);
        $('#audit-detail-timeline').innerHTML = timeline.map(step => `
            <div class="timeline-step">
                <p class="timeline-step__time">${step.time}</p>
                <p class="timeline-step__text">${step.text}</p>
            </div>`).join('');

        detailsDialog.showModal();
    }

    function closeActivityDetails() { detailsDialog.close(); }

    listen($('#btn-details-close'), 'click', closeActivityDetails);
    listen(detailsDialog, 'click', (e) => { if (e.target === detailsDialog) closeActivityDetails(); });

    listen(tbody, 'click', (e) => {
        const btn = e.target.closest('[data-action="view"]');
        if (!btn) return;
        const row = btn.closest('tr[data-id]');
        openActivityDetails(row.dataset.id);
    });

    /* --- export -------------------------------------------------------------- */
    function exportAuditLogs(format) {
        const list = visibleLogs();
        if (format === 'csv') {
            const headers = ['Date & Time', 'User', 'Role', 'Activity', 'Type', 'Target', 'Location', 'Status'];
            const rows = list.map(l => [l.timestamp, l.user, l.role, l.action, l.type, l.target, l.location, l.status]);
            const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
            triggerDownload('audit_log.csv', csv, 'text/csv');
            showToast('Audit log file has been prepared for download');
        } else {
            showToast('Audit log file has been prepared for download');
        }
    }

    /* --- reset / loading ------------------------------------------------------- */
    function resetFilters() {
        state.query = ''; state.user = 'all'; state.type = 'all'; state.role = 'all';
        state.status = 'all'; state.location = 'all'; state.range = 'all';
        state.customStart = ''; state.customEnd = '';
        state.page = 1;

        $('#audit-search').value = '';
        $('#audit-filter-type').value = 'all';
        $('#audit-filter-role').value = 'all';
        $('#audit-filter-status').value = 'all';
        $('#audit-filter-location').value = 'all';
        $('#audit-filter-range').value = 'all';
        $('#audit-custom-range').hidden = true;

        renderAuditLogs();
        showToast('Filters have been reset');
    }

    function showLoading() {
        tableWrap.hidden = true;
        emptyState.hidden = true;
        skeleton.hidden = false;
        setTimeout(() => {
            skeleton.hidden = true;
            renderAuditLogs();
            showToast('Audit log refreshed');
        }, 600);
    }

    /* --- wiring ---------------------------------------------------------------- */
    listen($('#audit-search'), 'input', (e) => { state.query = e.target.value.trim().toLowerCase(); state.page = 1; renderAuditLogs(); });
    listen($('#audit-filter-type'), 'change', (e) => { state.type = e.target.value; state.page = 1; renderAuditLogs(); });
    listen($('#audit-filter-role'), 'change', (e) => { state.role = e.target.value; state.page = 1; renderAuditLogs(); });
    listen($('#audit-filter-status'), 'change', (e) => { state.status = e.target.value; state.page = 1; renderAuditLogs(); });
    listen($('#audit-filter-location'), 'change', (e) => { state.location = e.target.value; state.page = 1; renderAuditLogs(); });
    listen($('#audit-filter-range'), 'change', (e) => {
        state.range = e.target.value;
        $('#audit-custom-range').hidden = state.range !== 'custom';
        state.page = 1;
        renderAuditLogs();
    });
    listen($('#audit-range-start'), 'change', (e) => { state.customStart = e.target.value; state.page = 1; renderAuditLogs(); });
    listen($('#audit-range-end'), 'change', (e) => { state.customEnd = e.target.value; state.page = 1; renderAuditLogs(); });

    $$('.dash-table th[data-sort]').forEach(th => listen(th, 'click', () => {
        const column = th.dataset.sort;
        if (state.sortKey === column) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = column; state.sortDir = 'asc'; }
        $$('.dash-table th[data-sort]').forEach(t => {
            if (t.dataset.sort === column) t.dataset.dir = state.sortDir;
            else t.removeAttribute('data-dir');
        });
        renderAuditLogs();
    }));

    listen(pagination, 'click', (e) => {
        const btn = e.target.closest('button[data-page]');
        if (!btn || btn.disabled) return;
        state.page = Number(btn.dataset.page);
        renderAuditLogs();
    });

    listen($('#audit-rows-per-page'), 'change', (e) => { state.pageSize = Number(e.target.value); state.page = 1; renderAuditLogs(); });

    listen($('#btn-reset-filters'), 'click', resetFilters);
    listen($('#empty-reset-btn'), 'click', resetFilters);
    listen($('#btn-refresh'), 'click', showLoading);

    const exportMenu = $('#export-menu');
    listen($('#btn-export'), 'click', (e) => { e.stopPropagation(); exportMenu.hidden = !exportMenu.hidden; });
    listen(exportMenu, 'click', (e) => {
        const btn = e.target.closest('[data-format]');
        if (!btn) return;
        exportAuditLogs(btn.dataset.format);
        exportMenu.hidden = true;
    });
    listen(document, 'click', (e) => { if (!e.target.closest('.row-menu')) exportMenu.hidden = true; });

    /* --- init ------------------------------------------------------------ */
    populateFilters();
    renderAuditLogs();
    return () => eventController.abort();
}