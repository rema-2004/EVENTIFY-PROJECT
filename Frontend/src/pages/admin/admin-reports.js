/* Admin Reports page — rendering, filtering, sorting, pagination, CRUD.
   القائمة والأرقام من الباك (adminReportsService)؛ البحث والفلتر والترتيب والصفحات بالباك.
   المعاينة والتنزيل من snapshot التقرير (الأرقام زي ما انحسبت وقت الإنشاء). */
// Chart with the app's language plugin registered (loaded only by chart pages)
import Chart from '../../i18n/chartLocalization'
import { downloadReport } from '../../utils/reportDownload'
import { toast } from '../../utils/toast'
import { adminReportsService } from '../../services/admin/adminReportsService.js'
import { apiErrorMessage } from '../app/studentApi.js'
import { TYPE_KEYS, PERIOD_KEYS, typeLabel, periodLabel, dayOf, toReportRow, buildPreview } from './admin-reports-data.js'

export function initAdminReports(isAr) {
    const eventController = new AbortController();
    const listen = (target, type, handler) => target?.addEventListener(type, handler, { signal: eventController.signal });
    const PAGE_SIZE = 8;
    let disposed = false;

    // الصفحة الحالية من الباك
    let reports = [];
    let lastPage = 1;
    let requestSeq = 0;
    let charts = {};
    const state = { query: '', type: 'all', sortKey: 'date', sortDir: 'desc', page: 1 };

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    const tbody = $('#reports-tbody');
    const emptyState = $('#reports-empty');
    const tableWrap = $('#reports-table-wrap');
    const skeleton = $('#reports-skeleton');
    const pagination = $('#pagination');
    if (!tbody) return () => {};

    const tr = (en, ar) => (isAr ? ar : en);
    // أسماء التقارير بيكتبها الأدمن، فبتنهرب قبل innerHTML
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* --- utilities --------------------------------------------------------- */
    function showToast(message, tone) {
        toast(message, tone || 'success');
    }

    function isDark() { return document.documentElement.classList.contains('dark'); }
    function ink(opacity) { return isDark() ? `rgba(245,244,241,${opacity})` : `rgba(14,17,22,${opacity})`; }

    // التقرير الكامل (مع snapshot) — بنخزّنه عشان المعاينة والتنزيل ما يطلبوه مرتين
    const detailCache = new Map();
    async function loadDetail(id) {
        if (detailCache.has(id)) return detailCache.get(id);
        const res = await adminReportsService.show(id);
        detailCache.set(id, res?.data);
        return res?.data;
    }

    function exportReport(detail, format) {
        const content = buildPreview(detail.snapshot, isAr);
        downloadReport({
            name: detail.name,
            format: format || (detail.format === 'excel' ? 'Excel' : 'PDF'),
            meta: [typeLabel(detail.type, isAr), periodLabel(detail.period, isAr), tr('Created ', 'أُنشئ ') + dayOf(detail.generated_at)].join(' - '),
            summary: content.summary,
            headers: content.table ? content.table.headers : [],
            rows: content.table ? content.table.rows : []
        });
    }

    async function downloadById(id, format) {
        try {
            const detail = await loadDetail(id);
            if (disposed || !detail) return;
            exportReport(detail, format);
            showToast(tr('Report ready for download', 'التقرير جاهز للتنزيل'));
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        }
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

    // meta.summary: على كل التقارير (ما بتتأثر بالفلاتر)
    function updateStatistics(summary) {
        if (!summary) return;
        const total = summary.total_reports ?? 0;
        const thisMonth = summary.reports_this_month ?? 0;
        animateStat('#stat-total', total);
        animateStat('#stat-month', thisMonth);
        const pct = Math.round(summary.reports_this_month_percent ?? 0);
        const pctEl = $('#stat-month-pct');
        if (pctEl) pctEl.textContent = `${pct}%`;
        const circleEl = $('#stat-month-circle');
        if (circleEl) circleEl.setAttribute('stroke-dasharray', `${pct}, 100`);
        // شريط الكرت الأول: نسبة تقارير هالشهر من الكل
        const bar = $('#stat-total-bar');
        if (bar) bar.style.width = `${pct}%`;
    }

    /* --- load from the backend --------------------------------------------- */
    async function loadReports({ quiet = true } = {}) {
        const mySeq = ++requestSeq;
        if (!quiet) { tableWrap.hidden = true; emptyState.hidden = true; skeleton.hidden = false; skeleton.style.display = ''; }
        tbody.setAttribute('aria-busy', 'true');
        tableWrap.style.opacity = '0.5';
        try {
            const params = { page: state.page, per_page: PAGE_SIZE, sort: state.sortKey, direction: state.sortDir };
            if (state.query) params.search = state.query;
            if (state.type !== 'all') params.type = TYPE_KEYS[state.type];
            const res = await adminReportsService.list(params);
            if (disposed || mySeq !== requestSeq) return false;
            reports = (res?.data || []).map(r => toReportRow(r, isAr));
            lastPage = res?.meta?.last_page || 1;
            // لو آخر تقرير بالصفحة انحذف، ارجع صفحة لورا
            if (reports.length === 0 && state.page > 1 && state.page > lastPage) {
                state.page = lastPage;
                return loadReports();
            }
            updateStatistics(res?.meta?.summary);
            renderReports();
            return true;
        } catch (error) {
            if (disposed || mySeq !== requestSeq) return false;
            reports = [];
            lastPage = 1;
            renderReports(apiErrorMessage(error, isAr));
            return false;
        } finally {
            if (!disposed && mySeq === requestSeq) {
                skeleton.hidden = true;
                skeleton.style.display = 'none';
                tbody.removeAttribute('aria-busy');
                tableWrap.style.opacity = '';
            }
        }
    }

    /* --- render ---------------------------------------------------------- */
    function renderReports(errorMessage) {
        const emptyTitle = emptyState.querySelector('h3');
        const emptyText = emptyState.querySelector('p');
        const emptyBtn = $('#empty-create-btn');
        if (!emptyState.dataset.title) {
            emptyState.dataset.title = emptyTitle.textContent;
            emptyState.dataset.text = emptyText.textContent;
            emptyState.dataset.btn = emptyBtn.textContent;
        }
        emptyTitle.textContent = errorMessage ? tr('Could not load reports', 'تعذّر تحميل التقارير') : emptyState.dataset.title;
        emptyText.textContent = errorMessage || emptyState.dataset.text;
        emptyBtn.textContent = errorMessage ? tr('Retry', 'إعادة المحاولة') : emptyState.dataset.btn;
        emptyState.dataset.error = errorMessage ? '1' : '';

        emptyState.hidden = reports.length !== 0;
        tableWrap.hidden = reports.length === 0;

        tbody.innerHTML = reports.map((r, i) => `
            <tr data-id="${esc(r.id)}" class="row-animated" style="--stagger-idx:${i}">
                <td class="font-medium text-on-surface" dir="auto">${esc(r.name)}</td>
                <td>${esc(r.typeText)}</td>
                <td>${esc(r.period)}</td>
                <td>${esc(r.createdBy)}</td>
                <td class="mono">${esc(r.date)}</td>
                <td>${esc(r.format)}</td>
                <td>
                    <div class="row-actions" style="position:relative">
                        <button type="button" data-action="view" aria-label="${esc(tr('View', 'عرض'))} ${esc(r.name)}"><span class="material-symbols-outlined" style="font-size:18px">visibility</span></button>
                        <button type="button" data-action="download" aria-label="${esc(tr('Download', 'تنزيل'))} ${esc(r.name)}"><span class="material-symbols-outlined" style="font-size:18px">download</span></button>
                        <button type="button" data-action="delete" aria-label="${esc(tr('Delete', 'حذف'))} ${esc(r.name)}"><span class="material-symbols-outlined" style="font-size:18px">delete</span></button>
                        <button type="button" data-action="rename" title="${esc(tr('Rename', 'إعادة تسمية'))}" aria-label="${esc(tr('Rename', 'إعادة تسمية'))} ${esc(r.name)}"><span class="material-symbols-outlined" style="font-size:18px">edit</span></button>
                    </div>
                </td>
            </tr>`).join('');

        renderPagination(Math.max(1, lastPage));
    }

    function renderPagination(totalPages) {
        if (totalPages <= 1 || reports.length === 0) { pagination.innerHTML = ''; return; }
        let html = `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>${tr('Prev', 'السابق')}</button>`;
        for (let p = 1; p <= totalPages; p++) {
            html += `<button type="button" data-page="${p}" aria-current="${p === state.page}">${p}</button>`;
        }
        html += `<button type="button" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''}>${tr('Next', 'التالي')}</button>`;
        pagination.innerHTML = html;
    }

    /* --- search / filter / sort / paginate -------------------------------- */
    let searchTimer = null;
    function searchReports(query) {
        clearTimeout(searchTimer);
        const value = query.trim();
        searchTimer = setTimeout(() => { state.query = value; state.page = 1; loadReports(); }, 350);
    }

    function filterReports() {
        state.type = $('#filter-type').value;
        state.page = 1;
        loadReports();
    }

    function sortReports(column) {
        if (state.sortKey === column) {
            state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            state.sortKey = column;
            state.sortDir = 'asc';
        }
        $$('.dash-table th[data-sort]').forEach(th => {
            if (th.dataset.sort === column) th.dataset.dir = state.sortDir;
            else th.removeAttribute('data-dir');
        });
        state.page = 1;
        loadReports();
    }

    function paginateReports(page) {
        state.page = page;
        loadReports();
    }

    /* --- CRUD -------------------------------------------------------------- */
    function findReport(id) { return reports.find(r => String(r.id) === String(id)); }

    function resetFiltersForNewReport() {
        clearTimeout(searchTimer);
        state.query = '';
        state.type = 'all';
        state.sortKey = 'date';
        state.sortDir = 'desc';
        state.page = 1;
        $('#report-search').value = '';
        $('#filter-type').value = 'all';
        $$('.dash-table th[data-sort]').forEach(th => {
            if (th.dataset.sort === 'date') th.dataset.dir = 'desc';
            else th.removeAttribute('data-dir');
        });
    }

    let pendingDeleteId = null;
    async function deleteReport(id) {
        const btn = $('#btn-delete-confirm');
        btn.disabled = true;
        try {
            await adminReportsService.remove(id);
            if (disposed) return;
            detailCache.delete(id);
            deleteDialog.close();
            showToast(tr('Report deleted', 'تم حذف التقرير'));
            loadReports();
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        } finally {
            btn.disabled = false;
        }
    }

    async function renameReport(id, newName) {
        const name = newName.trim();
        const report = findReport(id);
        if (!report || !name || name === report.name) return;
        if (name.length > 150) {
            showToast(tr('The name must be 150 characters or fewer.', 'الاسم لازم يكون 150 حرف أو أقل.'), 'error');
            return;
        }
        try {
            await adminReportsService.rename(id, name);
            if (disposed) return;
            detailCache.delete(id);
            showToast(tr('Report renamed', 'تمت إعادة تسمية التقرير'));
            loadReports();
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        }
    }

    /* --- create report modal ------------------------------------------------ */
    const createDialog = $('#create-report-dialog');
    const nameInput = $('#new-report-name');
    const typeSelect = $('#new-report-type');
    const customRange = $('#custom-date-range');
    const createSubmit = $('#create-report-form button[type="submit"]');

    function openCreateReportModal(prefillType) {
        $('#create-report-form').reset();
        if (customRange) {
            customRange.hidden = true;
            customRange.style.display = 'none';
        }
        if (prefillType) {
            typeSelect.value = prefillType;
            nameInput.value = prefillType + ' Report';
        }
        createDialog.showModal();
        nameInput.focus();
    }

    listen($('#period-select'), 'change', (e) => {
        const isCustom = e.target.value === 'custom';
        if (customRange) {
            customRange.hidden = !isCustom;
            customRange.style.display = isCustom ? 'grid' : 'none';
        }
    });

    listen($('#btn-create-cancel'), 'click', () => createDialog.close());
    listen(createDialog, 'click', (e) => { if (e.target === createDialog) createDialog.close(); });

    let creating = false;
    listen($('#create-report-form'), 'submit', async (e) => {
        e.preventDefault();
        if (creating) return;
        const periodValue = $('#period-select').value;
        const name = nameInput.value.trim() || (typeSelect.options[typeSelect.selectedIndex].text);
        const data = {
            name: name.slice(0, 150),
            type: TYPE_KEYS[typeSelect.value],
            period_type: PERIOD_KEYS[periodValue],
            format: ($('input[name="format"]:checked')?.value || 'PDF') === 'Excel' ? 'excel' : 'pdf',
        };
        if (periodValue === 'custom') {
            const start = $('#custom-start')?.value;
            const end = $('#custom-end')?.value;
            if (!start || !end) {
                showToast(tr('Choose a start and an end date.', 'اختر تاريخ البداية والنهاية.'), 'error');
                return;
            }
            // الباك بيطلب النهاية بعد البداية (مش بنفس اليوم)
            if (end <= start) {
                showToast(tr('The end date must be after the start date.', 'تاريخ النهاية لازم يكون بعد تاريخ البداية.'), 'error');
                return;
            }
            data.start_date = start;
            data.end_date = end;
        }

        creating = true;
        if (createSubmit) createSubmit.disabled = true;
        try {
            const res = await adminReportsService.create(data);
            if (disposed) return;
            const detail = res?.data;
            if (detail) detailCache.set(detail.id, detail);
            createDialog.close();
            showToast(tr('Report created successfully', 'تم إنشاء التقرير بنجاح'));
            resetFiltersForNewReport();
            loadReports();
            if (detail) openReportPreview(detail);
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        } finally {
            creating = false;
            if (createSubmit) createSubmit.disabled = false;
        }
    });

    /* --- delete confirm modal ------------------------------------------------ */
    const deleteDialog = $('#delete-report-dialog');

    function confirmDelete(id) {
        pendingDeleteId = id;
        const report = findReport(id);
        $('#delete-report-name').textContent = report ? report.name : '';
        deleteDialog.showModal();
    }

    listen($('#btn-delete-cancel'), 'click', () => deleteDialog.close());
    listen(deleteDialog, 'click', (e) => { if (e.target === deleteDialog) deleteDialog.close(); });
    listen($('#btn-delete-confirm'), 'click', () => {
        if (pendingDeleteId) deleteReport(pendingDeleteId);
    });

    /* --- preview modal ------------------------------------------------------- */
    const previewDialog = $('#report-preview-dialog');
    let activePreviewReport = null;

    async function openPreviewById(id) {
        try {
            const detail = await loadDetail(id);
            if (!disposed && detail) openReportPreview(detail);
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        }
    }

    function openReportPreview(detail) {
        activePreviewReport = detail;
        const content = buildPreview(detail.snapshot, isAr);

        $('#preview-name').textContent = detail.name;
        $('#preview-meta').textContent = `${typeLabel(detail.type, isAr)} · ${periodLabel(detail.period, isAr)} · ${tr('Created', 'أُنشئ')} ${dayOf(detail.generated_at)} · ${detail.created_by?.name || ''}`;

        $('#preview-summary').innerHTML = content.summary.map(s => `
            <div class="stat-card">
                <p class="stat-card__label">${esc(s.label)}</p>
                <p class="stat-card__value">${esc(s.value)}</p>
            </div>`).join('');

        const tableScroll = $('#preview-table-head')?.closest('.table-scroll');
        const note = $('#preview-table-note');
        if (content.table && content.table.rows.length) {
            if (tableScroll) tableScroll.hidden = false;
            const theadRow = content.table.headers.map(h => `<th>${esc(h)}</th>`).join('');
            $('#preview-table-head').innerHTML = `<tr>${theadRow}</tr>`;
            $('#preview-table-body').innerHTML = content.table.rows.map(row => `<tr>${row.map(c => `<td dir="auto">${esc(c)}</td>`).join('')}</tr>`).join('');
        } else {
            if (tableScroll) tableScroll.hidden = true;
            if ($('#preview-table-head')) $('#preview-table-head').innerHTML = '';
            if ($('#preview-table-body')) $('#preview-table-body').innerHTML = '';
        }
        if (note) {
            const empty = !(content.table && content.table.rows.length);
            note.textContent = empty ? tr('No rows in this period.', 'لا توجد بيانات بهذه الفترة.') : (content.table.note || '');
            note.hidden = !note.textContent;
        }

        renderPreviewChart(content.chart);
        previewDialog.showModal();
    }

    function renderPreviewChart(chart) {
        if (charts.preview) { charts.preview.destroy(); charts.preview = null; }
        const ctx = $('#preview-chart');
        if (!ctx) return;
        // ما في بيانات للرسم (مثلاً ولا منظمة نشرت فعاليات) → بنخفي الرسم
        const hasData = chart.labels.length > 0 && chart.datasets.some(d => d.data.some(v => v > 0));
        const shell = ctx.closest('.chart-shell');
        if (shell) shell.hidden = !hasData;
        if (!hasData) return;
        const isDoughnut = chart.type === 'doughnut';
        charts.preview = new Chart(ctx, {
            type: chart.type,
            data: {
                labels: chart.labels,
                datasets: chart.datasets.map((d) => Object.assign({
                    borderColor: '#FF4D2E',
                    backgroundColor: isDoughnut ? ['#FF4D2E', '#0E1116', '#1D4ED8', '#1E7A4F'] : 'rgba(255,77,46,0.15)',
                    fill: !isDoughnut,
                    tension: 0.35
                }, d))
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: isDoughnut, labels: { color: ink(0.7) } } },
                scales: isDoughnut ? {} : {
                    x: { ticks: { color: ink(0.55) }, grid: { display: false } },
                    y: { ticks: { color: ink(0.55), precision: 0 }, grid: { color: ink(0.06) }, beginAtZero: true }
                }
            }
        });
    }

    listen($('#btn-preview-close'), 'click', () => previewDialog.close());
    listen(previewDialog, 'click', (e) => { if (e.target === previewDialog) previewDialog.close(); });

    [['#btn-download-excel', 'Excel'], ['#btn-download-pdf', 'PDF']].forEach(([selector, format]) => {
        listen($(selector), 'click', () => {
            if (!activePreviewReport) return;
            exportReport(activePreviewReport, format);
            showToast(tr('Report file is ready', 'ملف التقرير جاهز'));
        });
    });

    /* --- table row actions (event delegation) -------------------------------- */
    listen(tbody, 'click', (e) => {
        const actionBtn = e.target.closest('[data-action]');
        if (!actionBtn) return;
        const row = actionBtn.closest('tr[data-id]');
        const id = Number(row.dataset.id);
        const report = findReport(id);
        if (!report) return;
        const action = actionBtn.dataset.action;

        if (action === 'view') openPreviewById(id);
        else if (action === 'download') downloadById(id);
        else if (action === 'delete') confirmDelete(id);
        else if (action === 'rename') {
            const name = window.prompt(tr('New report name:', 'اسم التقرير الجديد:'), report.name);
            if (name !== null) renameReport(id, name);
        }
    });

    /* --- header wiring ------------------------------------------------------- */
    listen($('#report-search'), 'input', (e) => searchReports(e.target.value));
    listen($('#btn-apply-filters'), 'click', filterReports);
    listen($('#btn-create-report'), 'click', () => openCreateReportModal());
    $$('.btn-quick-create').forEach(btn => listen(btn, 'click', () => openCreateReportModal(btn.dataset.type)));

    $$('.dash-table th[data-sort]').forEach(th => listen(th, 'click', () => sortReports(th.dataset.sort)));

    listen(pagination, 'click', (e) => {
        const btn = e.target.closest('button[data-page]');
        if (!btn || btn.disabled) return;
        paginateReports(Number(btn.dataset.page));
    });

    listen($('#btn-refresh'), 'click', async () => {
        detailCache.clear();
        const ok = await loadReports({ quiet: false });
        if (ok) showToast(tr('Reports refreshed', 'تم تحديث التقارير'));
    });

    listen($('#empty-create-btn'), 'click', () => (emptyState.dataset.error ? loadReports({ quiet: false }) : openCreateReportModal()));

    /* --- init ------------------------------------------------------------ */
    // A language toggle runs this init again on the same page: the search box,
    // type select and sorted header still show the admin's choice, so the new
    // state starts from them instead of listing everything under a filter.
    state.query = ($('#report-search')?.value || '').trim();
    state.type = $('#filter-type')?.value || 'all';
    const sortedTh = $('.dash-table th[data-sort][data-dir]') || $('th[data-sort][data-dir]');
    if (sortedTh) { state.sortKey = sortedTh.dataset.sort; state.sortDir = sortedTh.dataset.dir === 'asc' ? 'asc' : 'desc'; }
    loadReports({ quiet: false });
    return () => {
        disposed = true;
        clearTimeout(searchTimer);
        eventController.abort();
        Object.values(charts).forEach(chart => chart?.destroy());
    };
}
