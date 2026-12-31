/* Admin Audit Log page — rendering, filtering, sorting, pagination.
   الصفوف والأرقام من الباك (adminAuditLogService)؛ الفلترة والترتيب والصفحات بتصير بالباك. */
import { toast } from '../../utils/toast'
import { adminAuditLogService } from '../../services/admin/adminAuditLogService.js'
import { apiErrorMessage } from '../app/studentApi.js'
import { TYPES, STATUSES, ROLES, LOCATIONS, AR_LABELS, ACTION_AR, toAuditRow } from './admin-audit-log-data.js'

export function initAdminAuditLog(isAr) {
    const eventController = new AbortController();
    const listen = (target, type, handler) => target?.addEventListener(type, handler, { signal: eventController.signal });
    let disposed = false;

    // الصفحة الحالية من الباك
    let logs = [];
    let lastPage = 1;
    let requestSeq = 0;
    const state = {
        query: '', type: 'all', role: 'all', status: 'all', location: 'all',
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
    if (!tbody) return () => {};

    const STATUS_BADGE = { Success: 'badge--approved', Failed: 'badge--rejected', Warning: 'badge--pending' };
    const STATUS_AR = { Success: 'نجحت', Failed: 'فشلت', Warning: 'تحذير' };
    const statusText = s => (isAr ? (STATUS_AR[s] || s) : s);
    const labelText = v => (isAr ? (AR_LABELS[v] || v) : v);
    const actionText = a => (isAr ? (ACTION_AR[a] || a) : a);

    // label بالواجهة → القيمة اللي بيفهمها الباك
    const TYPE_KEY = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v, k]));
    const STATUS_KEY = Object.fromEntries(Object.entries(STATUSES).map(([k, v]) => [v, k]));
    const SORT_KEY = { timestamp: 'date', user: 'actor', action: 'action', type: 'type', status: 'status' };

    // أسماء المنظمات والفعاليات بيكتبها المستخدمين، فلازم تنهرب قبل innerHTML
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* --- utilities --------------------------------------------------------- */
    function showToast(message, tone) {
        toast(message, tone || 'success');
    }

    function initials(name) {
        return String(name || '?').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
    }

    function parseTs(ts) { return new Date(ts.replace(' ', 'T')); }

    function formatDateTime(ts) {
        if (!ts) return '—';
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

    function formatDateTimeWithSeconds(ts) {
        if (!ts) return '—';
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

    // اليوم بتوقيت عمّان (YYYY-MM-DD)، لأنه الباك بيفهم from/to بتوقيت عمّان
    const ammanDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit' });
    function ammanDate(daysAgo) {
        return ammanDay.format(new Date(Date.now() - daysAgo * 24 * 3600 * 1000));
    }

    function rangeParams() {
        if (state.range === 'today') return { from: ammanDate(0), to: ammanDate(0) };
        if (state.range === 'yesterday') return { from: ammanDate(1), to: ammanDate(1) };
        // Today counts as one of the days: 7 days = today and the 6 before it
        if (state.range === '7d') return { from: ammanDate(6) };
        if (state.range === '30d') return { from: ammanDate(29) };
        if (state.range === 'custom') {
            const out = {};
            if (state.customStart) out.from = state.customStart;
            if (state.customEnd) out.to = state.customEnd;
            return out;
        }
        return {};
    }

    /* --- filter dropdown population ----------------------------------------- */
    const option = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;
    function populateFilters() {
        $('#audit-filter-type').innerHTML = option('all', isAr ? 'الكل — نوع النشاط' : 'All — Activity Type') + Object.values(TYPES).map(t => option(t, labelText(t))).join('');
        $('#audit-filter-role').innerHTML = option('all', isAr ? 'الكل — الدور' : 'All — Role') + ROLES.map(r => option(r, labelText(r))).join('');
        $('#audit-filter-status').innerHTML = option('all', isAr ? 'الكل — الحالة' : 'All — Status') + Object.values(STATUSES).map(s => option(s, statusText(s))).join('');
        $('#audit-filter-location').innerHTML = option('all', isAr ? 'الكل — الموقع' : 'All — Location') + LOCATIONS.map(l => option(l, labelText(l))).join('');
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

    // الأرقام الأربعة على كل السجل (ما بتتأثر بالفلاتر)
    async function updateStatistics() {
        try {
            const res = await adminAuditLogService.summary();
            if (disposed) return;
            const s = res?.data || {};
            animateStat('#audit-stat-total', s.total ?? 0);
            animateStat('#audit-stat-today', s.today ?? 0);
            animateStat('#audit-stat-sensitive', s.sensitive ?? 0);
            animateStat('#audit-stat-failed', s.failed ?? 0);
        } catch {
            // الأرقام بتضل زي ما هي؛ القائمة بتبيّن الخطأ
        }
    }

    /* --- load from the backend --------------------------------------------- */
    function listParams() {
        const params = {
            page: state.page,
            per_page: state.pageSize,
            sort: SORT_KEY[state.sortKey] || 'date',
            direction: state.sortDir,
            ...rangeParams(),
        };
        if (state.query) params.search = state.query;
        if (state.type !== 'all') params.type = TYPE_KEY[state.type];
        if (state.role !== 'all') params.role = state.role;
        if (state.status !== 'all') params.status = STATUS_KEY[state.status];
        if (state.location !== 'all') params.location = state.location;
        return params;
    }

    // quiet: بدون الهيكل الرمادي (للتنقل بين الصفحات والترتيب)
    async function loadAuditLogs({ quiet = true } = {}) {
        const mySeq = ++requestSeq;
        if (!quiet) { tableWrap.hidden = true; emptyState.hidden = true; skeleton.hidden = false; skeleton.style.display = ''; }
        tbody.setAttribute('aria-busy', 'true');
        tableWrap.style.opacity = '0.5';
        try {
            const res = await adminAuditLogService.list(listParams());
            if (disposed || mySeq !== requestSeq) return false;
            logs = (res?.data || []).map(toAuditRow);
            lastPage = res?.meta?.last_page || 1;
            state.page = res?.meta?.current_page || state.page;
            renderAuditLogs();
            return true;
        } catch (error) {
            if (disposed || mySeq !== requestSeq) return false;
            logs = [];
            lastPage = 1;
            renderAuditLogs(apiErrorMessage(error, isAr));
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

    /* --- render -------------------------------------------------------------- */
    function renderAuditLogs(errorMessage) {
        const emptyTitle = emptyState.querySelector('h3');
        const emptyText = emptyState.querySelector('p');
        if (!emptyState.dataset.title) { emptyState.dataset.title = emptyTitle.textContent; emptyState.dataset.text = emptyText.textContent; }
        emptyTitle.textContent = errorMessage ? (isAr ? 'تعذّر تحميل سجل العمليات' : 'Could not load the audit log') : emptyState.dataset.title;
        emptyText.textContent = errorMessage || emptyState.dataset.text;
        $('#empty-reset-btn').textContent = errorMessage ? (isAr ? 'إعادة المحاولة' : 'Retry') : (isAr ? 'مسح الفلاتر' : 'Clear Filters');
        emptyState.dataset.error = errorMessage ? '1' : '';

        emptyState.hidden = logs.length !== 0;
        tableWrap.hidden = logs.length === 0;

        tbody.innerHTML = logs.map((l, i) => `
            <tr data-id="${esc(l.id)}" class="row-animated" style="--stagger-idx:${i}">
                <td class="mono audit-cell-nowrap">${esc(formatDateTime(l.timestamp))}</td>
                <td>
                    <div class="audit-user-cell">
                        <span class="audit-avatar">${esc(initials(l.user))}</span>
                        <div class="audit-cell-truncate">
                            <p class="font-medium text-on-surface audit-cell-truncate">${esc(l.user)}</p>
                            <p class="text-label-sm text-on-surface-variant">${esc(labelText(l.role))}</p>
                        </div>
                    </div>
                </td>
                <td class="audit-cell-truncate" title="${esc(actionText(l.action))}">${esc(actionText(l.action))}</td>
                <td class="audit-cell-nowrap">${esc(labelText(l.type))}</td>
                <td class="audit-cell-nowrap">${esc(labelText(l.location))}</td>
                <td>
                    <div class="audit-status-cell">
                        <span class="badge ${STATUS_BADGE[l.status] || ''}">${esc(statusText(l.status))}</span>
                        ${l.sensitive ? `<span class="sensitive-chip"><span class="material-symbols-outlined">gpp_maybe</span>${isAr ? 'حساس' : 'Sensitive'}</span>` : ''}
                    </div>
                </td>
                <td style="text-align:right">
                    <button type="button" class="btn-secondary" data-action="view" style="padding:6px 12px">${isAr ? 'عرض' : 'View'}</button>
                </td>
            </tr>`).join('');

        renderPagination(Math.max(1, lastPage));
    }

    // بحد أقصى 7 أزرار أرقام، عشان السجل ممكن يكون مئات الصفحات
    function pageWindow(totalPages) {
        const size = 7;
        let start = Math.max(1, state.page - Math.floor(size / 2));
        const end = Math.min(totalPages, start + size - 1);
        start = Math.max(1, end - size + 1);
        return Array.from({ length: end - start + 1 }, (_, i) => start + i);
    }

    function renderPagination(totalPages) {
        if (totalPages <= 1 || logs.length === 0) { pagination.innerHTML = ''; return; }
        let html = `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>${isAr ? 'السابق' : 'Prev'}</button>`;
        for (const p of pageWindow(totalPages)) {
            html += `<button type="button" data-page="${p}" aria-current="${p === state.page}">${p}</button>`;
        }
        html += `<button type="button" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''}>${isAr ? 'التالي' : 'Next'}</button>`;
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
        $('#audit-detail-user').innerHTML = `<span class="audit-avatar">${esc(initials(l.user))}</span><div><p class="font-medium text-on-surface">${esc(l.user)}</p><p class="text-label-sm text-on-surface-variant">${esc(labelText(l.role))}</p></div>`;
        $('#audit-detail-action').textContent = actionText(l.action);
        $('#audit-detail-location').textContent = labelText(l.location);
        $('#audit-detail-status').innerHTML = `<span class="badge ${STATUS_BADGE[l.status] || ''}">${esc(statusText(l.status))}</span>` + (l.sensitive ? ` <span class="sensitive-chip" style="margin-inline-start:6px"><span class="material-symbols-outlined">gpp_maybe</span>${isAr ? 'حساس' : 'Sensitive'}</span>` : '');
        $('#audit-detail-ip').textContent = l.ip;
        if ($('#audit-detail-session')) $('#audit-detail-session').textContent = l.sessionId;
        $('#audit-detail-device').textContent = `${l.device} · ${l.browser}`;
        if ($('#audit-detail-os')) $('#audit-detail-os').textContent = l.os;

        // Keyed by the exact `action` string the backend writes (AuditLog::record
        // call sites across the API) — every value here must match one of those
        // literally, or the row silently falls back to the generic explanation below.
        const explanationMap = isAr ? {
            'Login': `حدث مصادقة: بدأ المستخدم طلب مصادقة جلسة من ${l.ip} باستخدام ${l.browser} على ${l.os}. النتيجة: ${statusText(l.status)}. تقييم التدقيق: ${l.status === 'Success' ? 'تم منح وصول مستخدم عادي.' : 'تم تسجيل فشل في المصادقة؛ يُراقب لاحتمال هجمات القوة الغاشمة أو إساءة استخدام بيانات الاعتماد.'}`,
            'Logout': `إنهاء جلسة: تم إنهاء الجلسة الموثّقة ${l.sessionId} وإغلاقها بشكل سليم. تقييم التدقيق: إغلاق جلسة نظيف؛ تم إبطال رموز الوصول.`,
            'Registered Account': `إنشاء حساب: تم تسجيل حساب مشارك جديد باسم ${l.user}. تقييم التدقيق: حدث انضمام اعتيادي.`,
            'Registered Organization': `إنشاء حساب: تم تسجيل حساب جهة جديدة (${l.user}). تقييم التدقيق: بانتظار التحقق قبل أن يتسنى للجهة نشر الفعاليات.`,
            'Reset Password': `استعادة بيانات الاعتماد: تمت إعادة تعيين كلمة مرور ${l.user}. تقييم التدقيق: تم إبطال جميع الجلسات السابقة؛ يُراقب لاحتمال الاستحواذ على الحساب.`,
            'Changed Password': `تغيير بيانات الاعتماد: قام ${l.user} بتغيير كلمة مرور حسابه. تقييم التدقيق: إجراء أمني اعتيادي ذاتي الخدمة.`,
            'Changed Email': `تغيير في الملف الشخصي: تم تحديث البريد الإلكتروني المسجّل لـ ${l.user}. تقييم التدقيق: تحقق من تأكيد العنوان الجديد قبل منح أي وصول إضافي.`,
            'Requested Email Change': `طلب تغيير في الملف الشخصي: طلب ${l.user} بريدًا إلكترونيًا جديدًا بانتظار التأكيد. تقييم التدقيق: لا يسري أي تغيير في الصلاحيات حتى يتم التحقق من العنوان الجديد.`,
            'Updated Profile': `تعديل الملف الشخصي: قام ${l.user} بتحديث معلومات ملفه الشخصي. تقييم التدقيق: إجراء ذاتي الخدمة منخفض المخاطر.`,
            'Updated Organization Profile': `تعديل الملف الشخصي: قام ${l.user} بتحديث الملف التعريفي العام للجهة. تقييم التدقيق: إجراء ذاتي الخدمة منخفض المخاطر.`,
            'Submitted Organization Verification': `تقديم امتثال: قدّم ${l.user} مستندات التسجيل للتحقق. تقييم التدقيق: بانتظار المراجعة الإدارية قبل اعتماد الجهة كموثّقة.`,
            'Downloaded Organization License': `الوصول إلى مستند: قام ${l.user} بتنزيل مستند ترخيص/تسجيل لـ ${l.target}. تقييم التدقيق: يتم تتبع الوصول إلى المستند لأغراض الامتثال.`,
            'Uploaded Organization License': `تقديم مستند: قام ${l.user} برفع مستند ترخيص/تسجيل. تقييم التدقيق: المستند في قائمة الانتظار للتحقق الإداري.`,
            'Approved Organization': `موافقة إدارية: وافق مدير المنصة ${l.user} على اعتمادات الجهة وتحققها الخاص بـ ${l.target}. تقييم التدقيق: قرار عالي الثقة؛ تم تخويل الجهة بنشر فعاليات رسمية.`,
            'Rejected Organization': `قرار على الطلب: رفض المدير ${l.user} طلب التحقق الخاص بـ ${l.target}. تقييم التدقيق: تبقى الجهة غير موثّقة؛ تم تسجيل مشكلة في المستندات أو الأهلية.`,
            'Created Event': `إنشاء مورد: قام مستخدم الجهة ${l.user} بنشر أو إعداد مسودة فعالية جديدة (${l.target}). تقييم التدقيق: محتوى جديد مُقدَّم إلى كتالوج المنصة بانتظار تتبع التسجيل/دورة الحياة.`,
            'Updated Event': `تعديل محتوى: تم تعديل معلمات أو جدول أو وصف الفعالية ${l.target} بواسطة ${l.user}. تقييم التدقيق: تعديل موثّق من جهة مخوّلة؛ اجتازت فحوصات السلامة.`,
            'Deleted Event': `إزالة مورد (حساس): تمت إزالة الفعالية ${l.target} بواسطة ${l.user}. تقييم التدقيق: تم إلغاء الفعالية وإزالتها من جميع العروض العامة ولوحات تحكم المشاركين.`,
            'Approved Event': `إشراف على المحتوى: وافق المدير ${l.user} على نشر الفعالية ${l.target}. تقييم التدقيق: الفعالية الآن مرئية للطلاب ومفتوحة للتسجيل وفق إعداداتها الخاصة.`,
            'Rejected Event': `إشراف على المحتوى: رفض المدير ${l.user} الفعالية ${l.target}. تقييم التدقيق: تبقى الفعالية غير منشورة؛ تم إبلاغ الجهة بالسبب المذكور.`,
            'Registered for Event': `تسجيل مشارك: سجّل ${l.user} في ${l.target}. تقييم التدقيق: سجل اعتيادي لدورة حياة المشاركة.`,
            'Cancelled Registration': `إجراء من المشارك: ألغى ${l.user} تسجيله في ${l.target}. تقييم التدقيق: تم تحرير المقعد وإعادته إلى سعة الفعالية.`,
            'Approved Applicant': `قرار على المتقدم: وافق ${l.user} على طلب التحق لـ ${l.target}. تقييم التدقيق: تم تأكيد مقعد المشارك.`,
            'Rejected Applicant': `قرار على المتقدم: رفض ${l.user} طلب التحاق لـ ${l.target}. تقييم التدقيق: تم إبلاغ المشارك؛ المقعد لا يزال متاحًا.`,
            'Submitted Team': `تسجيل فريق: قدّم ${l.user} فريقًا لـ ${l.target}. تقييم التدقيق: بانتظار مراجعة المنظّم.`,
            'Approved Team': `قرار على الفريق: وافق ${l.user} على تسجيل فريق لـ ${l.target}. تقييم التدقيق: تم تأكيد جميع الأعضاء المدرجين للمشاركة.`,
            'Rejected Team': `قرار على الفريق: رفض ${l.user} تسجيل فريق لـ ${l.target}. تقييم التدقيق: تم إبلاغ الفريق؛ المقاعد لا تزال متاحة.`,
            'Activated User': `تغيير حالة الحساب: أعاد المدير ${l.user} تفعيل حساب ${l.target}. تقييم التدقيق: تمت استعادة الوصول الكامل إلى المنصة.`,
            'Suspended User': `تقييد الحساب (حساس): علّق المدير ${l.user} حساب ${l.target}. تقييم التدقيق: تم إلغاء الوصول بانتظار المراجعة؛ تم إنهاء جميع الجلسات النشطة.`,
            'Banned User': `تقييد الحساب (حساس): حظر المدير ${l.user} حساب ${l.target} بشكل دائم. تقييم التدقيق: تم إلغاء الوصول نهائيًا؛ تم إنهاء جميع الجلسات النشطة.`,
            'Deleted User': `حذف بيانات / إزالة حساب (حساس): نفّذ المدير ${l.user} عملية حذف حساب على ${l.target}. تقييم التدقيق: عملية حساسة عالية المخاطر؛ تم تمييز سجلات المستخدم للامتثال لسياسة الاحتفاظ بالبيانات.`,
            'Exported Audit Log': `استخراج بيانات (حساس): قام ${l.user} بتصدير سجل التدقيق. تقييم التدقيق: يتم تتبع التصدير لأغراض الامتثال ومنع التسريب.`,
            'Requested Account Deletion': `طلب حذف حساب: طلب ${l.user} حذف حسابه. تقييم التدقيق: يبقى الحساب 14 يوماً قبل الحذف النهائي، ويمكن لصاحبه إلغاء الطلب خلالها.`,
            'Cancelled Account Deletion': `إلغاء طلب الحذف: ألغى ${l.user} طلب حذف حسابه. تقييم التدقيق: بقي الحساب فعّالاً كما كان.`,
            'Permanently Deleted Account': `حذف نهائي (حساس): انتهت مهلة الـ14 يوماً وحذف النظام البيانات الشخصية لحساب ${l.target}. تقييم التدقيق: لا يمكن استرجاع الحساب.`,
            'Generated Report': `إنشاء تقرير: أنشأ ${l.user} تقريراً جديداً (${l.target}). تقييم التدقيق: أرقام التقرير محفوظة كما كانت لحظة إنشائه.`,
            'Renamed Report': `تعديل تقرير: غيّر ${l.user} اسم التقرير ${l.target}. تقييم التدقيق: تغيير في الاسم فقط، والأرقام لم تتغير.`,
            'Deleted Report': `حذف تقرير: حذف ${l.user} التقرير ${l.target}. تقييم التدقيق: لم يعد التقرير متاحاً لأي مدير.`,
        } : {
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
            'Requested Account Deletion': `Account deletion requested: ${l.user} asked to delete their account. Audit assessment: The account is kept for 14 days before final deletion, and its owner can cancel the request meanwhile.`,
            'Cancelled Account Deletion': `Deletion request cancelled: ${l.user} cancelled the request to delete their account. Audit assessment: The account stays active as before.`,
            'Permanently Deleted Account': `Permanent deletion (Sensitive): The 14-day period passed and the system removed the personal data of ${l.target}. Audit assessment: The account cannot be restored.`,
            'Generated Report': `Report generated: ${l.user} generated a new report (${l.target}). Audit assessment: The report keeps its numbers as they were when it was created.`,
            'Renamed Report': `Report edited: ${l.user} renamed the report ${l.target}. Audit assessment: Name change only; the numbers did not change.`,
            'Deleted Report': `Report deleted: ${l.user} deleted the report ${l.target}. Audit assessment: The report is no longer available to any admin.`,
        };
        const fullExplanation = explanationMap[l.action] || (isAr
            ? `${actionText(l.action)}: تم تنفيذ الإجراء على "${l.target}" بواسطة "${l.user}" (${labelText(l.role)}) من عنوان IP ${l.ip} بالحالة: ${statusText(l.status)}.`
            : `${l.details} Action executed on target "${l.target}" by user "${l.user}" (${l.role}) from IP ${l.ip} with status: ${l.status}.`);
        $('#audit-detail-notes').textContent = fullExplanation;

        // الباك بيسجّل لحظة العملية بس، فبنعرض خطوة وحدة حقيقية (بدون خطوات مؤلّفة)
        const outcome = l.status === 'Failed' ? (isAr ? 'فشلت العملية' : 'The operation failed')
            : l.status === 'Warning' ? (isAr ? 'تمت مع تحذير' : 'Completed with a warning')
                : (isAr ? 'تمت بنجاح' : 'Completed successfully');
        const stepText = `${actionText(l.action)} — ${outcome}${l.details ? `: ${l.details}` : '.'}`;
        $('#audit-detail-timeline').innerHTML = `
            <div class="timeline-step">
                <p class="timeline-step__time">${esc(l.timestamp ? l.timestamp.slice(11) : '—')}</p>
                <p class="timeline-step__text" dir="auto">${esc(stepText)}</p>
            </div>`;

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

    /* --- reset / refresh ------------------------------------------------------- */
    function resetFilters() {
        state.query = ''; state.type = 'all'; state.role = 'all';
        state.status = 'all'; state.location = 'all'; state.range = 'all';
        state.customStart = ''; state.customEnd = '';
        state.page = 1;

        $('#audit-search').value = '';
        $('#audit-filter-type').value = 'all';
        $('#audit-filter-role').value = 'all';
        $('#audit-filter-status').value = 'all';
        $('#audit-filter-location').value = 'all';
        $('#audit-filter-range').value = 'all';
        $('#audit-range-start').value = '';
        $('#audit-range-end').value = '';
        $('#audit-custom-range').hidden = true;

        loadAuditLogs();
        showToast(isAr ? 'تمت إعادة تعيين الفلاتر' : 'Filters have been reset');
    }

    // تصدير CSV بنفس الفلاتر الحالية (الباك بيسجّل التصدير كعملية حساسة)
    let exporting = false;
    async function exportCsv() {
        if (exporting) return;
        exporting = true;
        const btn = $('#btn-export');
        if (btn) btn.disabled = true;
        try {
            const { page: _page, per_page: _per_page, sort: _sort, direction: _direction, ...filters } = listParams();
            const blob = await adminAuditLogService.exportCsv(filters);
            if (disposed) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `audit-log-${ammanDate(0)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast(isAr ? 'تم تصدير سجل العمليات' : 'Audit log exported');
            // التصدير نفسه بينضاف للسجل
            updateStatistics();
            loadAuditLogs();
        } catch (error) {
            if (!disposed) showToast(apiErrorMessage(error, isAr), 'error');
        } finally {
            exporting = false;
            if (btn) btn.disabled = false;
        }
    }

    async function refresh() {
        updateStatistics();
        const ok = await loadAuditLogs({ quiet: false });
        if (ok) showToast(isAr ? 'تم تحديث سجل التدقيق' : 'Audit log refreshed');
    }

    /* --- wiring ---------------------------------------------------------------- */
    const applyFilter = (key) => (e) => { state[key] = e.target.value; state.page = 1; loadAuditLogs(); };

    // البحث بيروح للباك بعد ما الأدمن يوقف كتابة شوي
    let searchTimer = null;
    listen($('#audit-search'), 'input', (e) => {
        clearTimeout(searchTimer);
        const value = e.target.value.trim();
        searchTimer = setTimeout(() => { state.query = value.slice(0, 100); state.page = 1; loadAuditLogs(); }, 350);
    });
    listen($('#audit-filter-type'), 'change', applyFilter('type'));
    listen($('#audit-filter-role'), 'change', applyFilter('role'));
    listen($('#audit-filter-status'), 'change', applyFilter('status'));
    listen($('#audit-filter-location'), 'change', applyFilter('location'));
    listen($('#audit-filter-range'), 'change', (e) => {
        state.range = e.target.value;
        $('#audit-custom-range').hidden = state.range !== 'custom';
        state.page = 1;
        loadAuditLogs();
    });
    // النطاق المخصص: لو النهاية قبل البداية الباك بيرفض، فبنبدّلهم
    const customChange = (key) => (e) => {
        state[key] = e.target.value;
        if (state.customStart && state.customEnd && state.customEnd < state.customStart) {
            [state.customStart, state.customEnd] = [state.customEnd, state.customStart];
            $('#audit-range-start').value = state.customStart;
            $('#audit-range-end').value = state.customEnd;
        }
        state.page = 1;
        loadAuditLogs();
    };
    listen($('#audit-range-start'), 'change', customChange('customStart'));
    listen($('#audit-range-end'), 'change', customChange('customEnd'));

    $$('.dash-table th[data-sort]').forEach(th => listen(th, 'click', () => {
        const column = th.dataset.sort;
        if (state.sortKey === column) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = column; state.sortDir = 'asc'; }
        $$('.dash-table th[data-sort]').forEach(t => {
            if (t.dataset.sort === column) t.dataset.dir = state.sortDir;
            else t.removeAttribute('data-dir');
        });
        state.page = 1;
        loadAuditLogs();
    }));

    listen(pagination, 'click', (e) => {
        const btn = e.target.closest('button[data-page]');
        if (!btn || btn.disabled) return;
        state.page = Number(btn.dataset.page);
        loadAuditLogs();
    });

    listen($('#audit-rows-per-page'), 'change', (e) => { state.pageSize = Number(e.target.value); state.page = 1; loadAuditLogs(); });

    listen($('#btn-reset-filters'), 'click', resetFilters);
    listen($('#empty-reset-btn'), 'click', () => (emptyState.dataset.error ? refresh() : resetFilters()));
    listen($('#btn-refresh'), 'click', refresh);
    listen($('#btn-export'), 'click', exportCsv);

    /* --- init ------------------------------------------------------------ */
    // A language toggle runs this init again on the same page, so the
    // controls still hold what the admin picked: carry it into the new state
    // instead of showing filters that no longer apply to the table.
    const kept = {
        type: $('#audit-filter-type')?.value, role: $('#audit-filter-role')?.value,
        status: $('#audit-filter-status')?.value, location: $('#audit-filter-location')?.value,
    };
    const sortedTh = $('.dash-table th[data-sort][data-dir]');
    populateFilters();
    Object.entries(kept).forEach(([key, value]) => {
        const select = $(`#audit-filter-${key}`);
        if (!value || value === 'all' || !select?.querySelector(`option[value="${CSS.escape(value)}"]`)) return;
        select.value = value;
        state[key] = value;
    });
    state.query = ($('#audit-search')?.value || '').trim().slice(0, 100);
    state.range = $('#audit-filter-range')?.value || 'all';
    state.customStart = $('#audit-range-start')?.value || '';
    state.customEnd = $('#audit-range-end')?.value || '';
    if ($('#audit-custom-range')) $('#audit-custom-range').hidden = state.range !== 'custom';
    if (sortedTh) { state.sortKey = sortedTh.dataset.sort; state.sortDir = sortedTh.dataset.dir === 'asc' ? 'asc' : 'desc'; }
    state.pageSize = Number($('#audit-rows-per-page')?.value) || 20;
    updateStatistics();
    loadAuditLogs({ quiet: false });
    return () => { disposed = true; clearTimeout(searchTimer); eventController.abort(); };
}
