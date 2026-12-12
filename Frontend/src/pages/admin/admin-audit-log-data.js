/* Admin Audit Log — filter values, row adapter and detail helpers.
   Rows come from GET /admin/audit-logs (AuditLogResource); toAuditRow()
   turns one into the shape admin-audit-log.js renders. */

// API value -> label shown in the filters and the table.
export const TYPES = {
    login: 'Login',
    logout: 'Logout',
    create: 'Create',
    update: 'Update',
    delete: 'Delete',
    approve: 'Approve',
    reject: 'Reject',
    verification: 'Verification',
    permission_change: 'Permission Change',
    export: 'Export',
};
export const STATUSES = { success: 'Success', failed: 'Failed', warning: 'Warning' };
// Role and location values are already labels in the API.
export const ROLES = ['Platform Admin', 'Organization', 'Participant'];
export const LOCATIONS = ['Dashboard', 'Users Management', 'Organizations', 'Events', 'Reports', 'Settings', 'Security'];

const pad = (n, len = 2) => String(n).padStart(len, '0');

const ammanParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Amman', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// ISO -> 'YYYY-MM-DD HH:mm:ss' in Jordan time (the format the page formats from).
function localStamp(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = Object.fromEntries(ammanParts.formatToParts(d).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

// Rough device / browser / OS from the stored User-Agent string.
function parseUserAgent(ua) {
    if (!ua) return { device: '—', browser: '—', os: '—' };
    const os = /Windows NT 10/.test(ua) ? 'Windows 10/11'
        : /Windows/.test(ua) ? 'Windows'
            : /iPhone|iPad/.test(ua) ? 'iOS'
                : /Mac OS X/.test(ua) ? 'macOS'
                    : /Android/.test(ua) ? 'Android'
                        : /Linux/.test(ua) ? 'Linux' : 'Other';
    const browser = /Edg\//.test(ua) ? 'Edge'
        : /OPR\//.test(ua) ? 'Opera'
            : /Firefox\//.test(ua) ? 'Firefox'
                : /Chrome\//.test(ua) ? 'Chrome'
                    : /Safari\//.test(ua) ? 'Safari'
                        : /curl|PostmanRuntime|Guzzle|python|Symfony/i.test(ua) ? 'API client' : 'Other';
    const device = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobile|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop';
    return { device, browser, os };
}

export function toAuditRow(log) {
    const ua = parseUserAgent(log.user_agent);
    return {
        id: 'ACT-' + pad(log.id, 8),
        timestamp: localStamp(log.timestamp),
        user: log.actor?.name || 'Unknown',
        role: log.actor?.role || '—',
        action: log.action || '',
        type: TYPES[log.type] || log.type || '',
        target: log.target?.label || (log.target?.type ? `${log.target.type} #${log.target.id}` : '—'),
        location: log.location || '—',
        status: STATUSES[log.status] || log.status || '',
        sensitive: Boolean(log.is_sensitive),
        ip: log.ip_address || '—',
        device: ua.device,
        browser: ua.browser,
        os: ua.os,
        userAgent: log.user_agent || '',
        details: log.details || '',
    };
}

// Steps shown under "Activity Timeline" in the details dialog. Only the
// last step's time is recorded; the earlier steps are illustrative.
export function buildTimeline(log) {
    const base = new Date(log.timestamp.replace(' ', 'T'));
    function stepTime(offsetSec) {
        const t = new Date(base.getTime() + offsetSec * 1000);
        return t.toTimeString().slice(0, 8);
    }

    const isAr = (typeof document !== 'undefined' && (document.documentElement.lang || '').startsWith('ar'));
    const failed = log.status === 'Failed';
    const map = isAr ? {
        'Login': [
            { offset: -6, text: 'فتح المستخدم صفحة تسجيل الدخول.' },
            { offset: -2, text: 'تم إرسال بيانات الاعتماد.' },
            { offset: 0, text: failed ? 'فشل تسجيل الدخول — بيانات اعتماد غير صحيحة.' : 'تم تسجيل الدخول بنجاح.' }
        ],
        'Logout': [
            { offset: -1, text: 'تم طلب تسجيل الخروج.' },
            { offset: 0, text: 'انتهت الجلسة.' }
        ],
        'Create': [
            { offset: -8, text: `فتح ${log.user} نموذج الإنشاء.` },
            { offset: -3, text: 'تم تعبئة التفاصيل وإرسالها.' },
            { offset: 0, text: failed ? 'فشل الإنشاء.' : `تم إنشاء ${log.target} بنجاح.` }
        ],
        'Update': [
            { offset: -6, text: `فتح ${log.user} ${log.target}.` },
            { offset: -2, text: 'تم إجراء التغييرات.' },
            { offset: 0, text: failed ? 'فشل حفظ التحديث.' : 'تم حفظ التغييرات بنجاح.' }
        ],
        'Delete': [
            { offset: -5, text: `فتح ${log.user} ${log.target}.` },
            { offset: -2, text: 'تم بدء إجراء الحذف.' },
            { offset: 0, text: failed ? 'فشل إجراء الحذف.' : `تم حذف ${log.target} بنجاح.` }
        ],
        'Approve': [
            { offset: -6, text: `فتح ${log.user} قائمة المراجعة.` },
            { offset: -2, text: `تمت مراجعة ${log.target}.` },
            { offset: 0, text: 'تمت الموافقة.' }
        ],
        'Reject': [
            { offset: -6, text: `فتح ${log.user} قائمة المراجعة.` },
            { offset: -2, text: `تمت مراجعة ${log.target}.` },
            { offset: 0, text: 'تم الرفض.' }
        ],
        'Verification': [
            { offset: -10, text: 'تم طلب مستندات التحقق.' },
            { offset: -4, text: 'تمت مراجعة المستندات.' },
            { offset: 0, text: failed ? 'تعذّر إتمام عملية التحقق.' : 'تم التحقق من الجهة.' }
        ],
        'Permission Change': [
            { offset: -5, text: `فتح ${log.user} إعدادات المستخدم.` },
            { offset: -2, text: 'تم تعديل الدور والصلاحيات.' },
            { offset: 0, text: 'تم حفظ التغييرات.' }
        ],
        'Export': [
            { offset: -3, text: 'تم اختيار خيارات التصدير.' },
            { offset: -1, text: 'تم إنشاء الملف.' },
            { offset: 0, text: 'الملف جاهز للتحميل.' }
        ]
    } : {
        'Login': [
            { offset: -6, text: 'User opened the login page.' },
            { offset: -2, text: 'Credentials submitted.' },
            { offset: 0, text: failed ? 'Login failed — invalid credentials.' : 'Login successful.' }
        ],
        'Logout': [
            { offset: -1, text: 'Sign-out requested.' },
            { offset: 0, text: 'Session ended.' }
        ],
        'Create': [
            { offset: -8, text: `${log.user} opened the creation form.` },
            { offset: -3, text: 'Details filled and submitted.' },
            { offset: 0, text: failed ? 'Creation failed.' : `${log.target} created successfully.` }
        ],
        'Update': [
            { offset: -6, text: `${log.user} opened ${log.target}.` },
            { offset: -2, text: 'Changes were made.' },
            { offset: 0, text: failed ? 'Update failed to save.' : 'Changes saved successfully.' }
        ],
        'Delete': [
            { offset: -5, text: `${log.user} opened ${log.target}.` },
            { offset: -2, text: 'Delete action initiated.' },
            { offset: 0, text: failed ? 'Delete action failed.' : `${log.target} deleted successfully.` }
        ],
        'Approve': [
            { offset: -6, text: `${log.user} opened the review queue.` },
            { offset: -2, text: `${log.target} reviewed.` },
            { offset: 0, text: 'Approved.' }
        ],
        'Reject': [
            { offset: -6, text: `${log.user} opened the review queue.` },
            { offset: -2, text: `${log.target} reviewed.` },
            { offset: 0, text: 'Rejected.' }
        ],
        'Verification': [
            { offset: -10, text: 'Verification documents requested.' },
            { offset: -4, text: 'Documents reviewed.' },
            { offset: 0, text: failed ? 'Verification could not be completed.' : 'Organization verified.' }
        ],
        'Permission Change': [
            { offset: -5, text: `${log.user} opened user settings.` },
            { offset: -2, text: 'Role and permissions modified.' },
            { offset: 0, text: 'Changes saved.' }
        ],
        'Export': [
            { offset: -3, text: 'Export options selected.' },
            { offset: -1, text: 'File generated.' },
            { offset: 0, text: 'File ready for download.' }
        ]
    };

    const steps = map[log.type] || [{ offset: 0, text: log.details }];
    return steps.map(s => ({ time: stepTime(s.offset), text: s.text }));
}

// Mock rows (this page is "(mock only)" for now — admin-audit-log.js has no
// real fetch yet; see its header comment). Already in the display shape
// (same fields as toAuditRow's output), real action strings matching the
// backend's AuditLog::record() call sites so the detail dialog's
// explanationMap actually lines them up.
const MOCK_ROWS = [
    { id: 'ACT-00000031', timestamp: '2026-12-01 09:14:02', user: 'Admin Sara', role: 'Platform Admin', action: 'Login', type: 'Login', target: '—', location: 'Dashboard', status: 'Success', sensitive: false, ip: '41.108.12.4', device: 'Desktop', browser: 'Chrome', os: 'Windows 10/11', sessionId: 'SESS-000931', details: '' },
    { id: 'ACT-00000030', timestamp: '2026-12-01 08:52:40', user: 'Unknown', role: '—', action: 'Login', type: 'Login', target: '—', location: 'Dashboard', status: 'Failed', sensitive: true, ip: '185.220.101.7', device: 'Desktop', browser: 'Firefox', os: 'Linux', sessionId: '—', details: 'Invalid credentials, 3rd attempt in 5 minutes.' },
    { id: 'ACT-00000029', timestamp: '2026-11-30 17:40:11', user: 'Admin Sara', role: 'Platform Admin', action: 'Suspended User', type: 'Update', target: 'Khaled Nasser', location: 'Users Management', status: 'Success', sensitive: true, ip: '41.108.12.4', device: 'Desktop', browser: 'Chrome', os: 'Windows 10/11', sessionId: 'SESS-000918', details: 'Reported for spam applications.' },
    { id: 'ACT-00000028', timestamp: '2026-11-30 16:05:55', user: 'Admin Omar', role: 'Platform Admin', action: 'Approved Organization', type: 'Approve', target: 'Tech For All', location: 'Organizations', status: 'Success', sensitive: false, ip: '41.108.9.2', device: 'Desktop', browser: 'Edge', os: 'Windows 10/11', sessionId: 'SESS-000902', details: '' },
    { id: 'ACT-00000027', timestamp: '2026-11-30 14:22:08', user: 'Tech For All', role: 'Organization', type: 'Create', action: 'Created Event', target: 'AI Innovation Challenge', location: 'Events', status: 'Success', sensitive: false, ip: '94.200.33.18', device: 'Desktop', browser: 'Chrome', os: 'macOS', sessionId: 'SESS-000888', details: '' },
    { id: 'ACT-00000026', timestamp: '2026-11-29 20:17:49', user: 'Admin Sara', role: 'Platform Admin', action: 'Rejected Event', type: 'Reject', target: 'Crypto Trading Bootcamp', location: 'Events', status: 'Success', sensitive: false, ip: '41.108.12.4', device: 'Desktop', browser: 'Chrome', os: 'Windows 10/11', sessionId: 'SESS-000871', details: 'Content violates platform guidelines.' },
    { id: 'ACT-00000025', timestamp: '2026-11-29 11:03:37', user: 'Lara Haddad', role: 'Participant', action: 'Registered for Event', type: 'Create', target: 'Frontend Wizards', location: 'Events', status: 'Success', sensitive: false, ip: '77.42.18.90', device: 'Mobile', browser: 'Safari', os: 'iOS', sessionId: 'SESS-000850', details: '' },
    { id: 'ACT-00000024', timestamp: '2026-11-28 19:46:21', user: 'Tech For All', role: 'Organization', action: 'Approved Applicant', type: 'Approve', target: 'Lara Haddad', location: 'Events', status: 'Success', sensitive: false, ip: '94.200.33.18', device: 'Desktop', browser: 'Chrome', os: 'macOS', sessionId: 'SESS-000832', details: '' },
    { id: 'ACT-00000023', timestamp: '2026-11-28 13:12:05', user: 'Admin Omar', role: 'Platform Admin', action: 'Deleted User', type: 'Delete', target: 'spam_account_41', location: 'Users Management', status: 'Success', sensitive: true, ip: '41.108.9.2', device: 'Desktop', browser: 'Edge', os: 'Windows 10/11', sessionId: 'SESS-000810', details: 'Confirmed bot account.' },
    { id: 'ACT-00000022', timestamp: '2026-11-27 22:58:14', user: 'Zain Robotics', role: 'Organization', action: 'Submitted Organization Verification', type: 'Verification', target: 'Zain Robotics', location: 'Organizations', status: 'Success', sensitive: false, ip: '5.44.120.6', device: 'Desktop', browser: 'Chrome', os: 'Windows', sessionId: 'SESS-000790', details: '' },
    { id: 'ACT-00000021', timestamp: '2026-11-27 15:30:02', user: 'Admin Sara', role: 'Platform Admin', action: 'Rejected Organization', type: 'Reject', target: 'Zain Robotics', location: 'Organizations', status: 'Success', sensitive: false, ip: '41.108.12.4', device: 'Desktop', browser: 'Chrome', os: 'Windows 10/11', sessionId: 'SESS-000774', details: 'Missing commercial registration document.' },
    { id: 'ACT-00000020', timestamp: '2026-11-26 10:09:48', user: 'Omar Fares', role: 'Participant', action: 'Changed Password', type: 'Update', target: '—', location: 'Settings', status: 'Success', sensitive: false, ip: '88.99.14.21', device: 'Mobile', browser: 'Chrome', os: 'Android', sessionId: 'SESS-000745', details: '' },
    { id: 'ACT-00000019', timestamp: '2026-11-25 18:44:33', user: 'Admin Omar', role: 'Platform Admin', action: 'Exported Audit Log', type: 'Export', target: '—', location: 'Security', status: 'Success', sensitive: true, ip: '41.108.9.2', device: 'Desktop', browser: 'Edge', os: 'Windows 10/11', sessionId: 'SESS-000703', details: 'CSV export, 10,000 row limit.' },
    { id: 'ACT-00000018', timestamp: '2026-11-25 09:27:16', user: 'Reem Qassem', role: 'Participant', action: 'Submitted Team', type: 'Create', target: 'Startup Challenge', location: 'Events', status: 'Success', sensitive: false, ip: '62.201.5.9', device: 'Desktop', browser: 'Firefox', os: 'Windows', sessionId: 'SESS-000680', details: '' },
    { id: 'ACT-00000017', timestamp: '2026-11-24 16:12:59', user: 'Code XR', role: 'Organization', action: 'Approved Team', type: 'Approve', target: 'Reem Qassem\'s team', location: 'Events', status: 'Success', sensitive: false, ip: '103.21.5.14', device: 'Desktop', browser: 'Chrome', os: 'macOS', sessionId: 'SESS-000662', details: '' },
    { id: 'ACT-00000016', timestamp: '2026-11-23 12:00:00', user: 'Admin Sara', role: 'Platform Admin', action: 'Banned User', type: 'Update', target: 'fake_org_scam', location: 'Users Management', status: 'Success', sensitive: true, ip: '41.108.12.4', device: 'Desktop', browser: 'Chrome', os: 'Windows 10/11', sessionId: 'SESS-000640', details: 'Repeated policy violations after a prior suspension.' },
    { id: 'ACT-00000015', timestamp: '2026-11-22 08:05:27', user: 'Hadi Younes', role: 'Participant', action: 'Logout', type: 'Logout', target: '—', location: 'Dashboard', status: 'Success', sensitive: false, ip: '91.74.3.60', device: 'Mobile', browser: 'Safari', os: 'iOS', sessionId: 'SESS-000611', details: '' },
    { id: 'ACT-00000014', timestamp: '2026-11-20 20:33:41', user: 'Admin Omar', role: 'Platform Admin', action: 'Downloaded Organization License', type: 'Export', target: 'Tech For All', location: 'Organizations', status: 'Warning', sensitive: true, ip: '41.108.9.2', device: 'Desktop', browser: 'Edge', os: 'Windows 10/11', sessionId: 'SESS-000580', details: 'Document re-downloaded after a failed virus scan retry.' },
];

window.AdminAuditLogData = {
    TYPES: Object.values(TYPES),
    STATUSES: Object.values(STATUSES),
    ROLES,
    LOCATIONS,
    logs: MOCK_ROWS,
    buildTimeline,
};
