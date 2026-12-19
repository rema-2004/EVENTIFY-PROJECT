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

// الترجمة العربية للقيم الثابتة اللي بيبعتها الباك (القيمة الإنجليزية بتضل هي اللي بتنبعت بالفلتر)
export const AR_LABELS = {
    // الأنواع
    'Login': 'تسجيل دخول', 'Logout': 'تسجيل خروج', 'Create': 'إنشاء', 'Update': 'تعديل', 'Delete': 'حذف',
    'Approve': 'موافقة', 'Reject': 'رفض', 'Verification': 'توثيق', 'Permission Change': 'تغيير صلاحيات', 'Export': 'تصدير',
    // الأدوار
    'Platform Admin': 'مشرف المنصة', 'Organization': 'منظمة', 'Participant': 'مشارك',
    // المواقع
    'Dashboard': 'لوحة التحكم', 'Users Management': 'إدارة المستخدمين', 'Organizations': 'المنظمات', 'Events': 'الفعاليات',
    'Reports': 'التقارير', 'Settings': 'الإعدادات', 'Security': 'الأمان',
};

// أسماء العمليات (action) زي ما بيكتبها الباك بـ AuditLog::record
export const ACTION_AR = {
    'Login': 'تسجيل دخول', 'Logout': 'تسجيل خروج',
    'Registered Account': 'إنشاء حساب مشارك', 'Registered Organization': 'إنشاء حساب منظمة',
    'Reset Password': 'إعادة تعيين كلمة المرور', 'Changed Password': 'تغيير كلمة المرور',
    'Changed Email': 'تغيير البريد الإلكتروني', 'Requested Email Change': 'طلب تغيير البريد الإلكتروني',
    'Updated Profile': 'تعديل الملف الشخصي', 'Updated Organization Profile': 'تعديل ملف المنظمة',
    'Requested Account Deletion': 'طلب حذف الحساب', 'Cancelled Account Deletion': 'إلغاء طلب حذف الحساب',
    'Permanently Deleted Account': 'حذف الحساب نهائياً',
    'Submitted Organization Verification': 'إرسال طلب توثيق', 'Uploaded Organization License': 'رفع رخصة المنظمة',
    'Downloaded Organization License': 'تنزيل رخصة المنظمة',
    'Approved Organization': 'قبول منظمة', 'Rejected Organization': 'رفض منظمة',
    'Created Event': 'إنشاء فعالية', 'Updated Event': 'تعديل فعالية', 'Deleted Event': 'حذف فعالية',
    'Approved Event': 'قبول فعالية', 'Rejected Event': 'رفض فعالية',
    'Registered for Event': 'تسجيل بفعالية', 'Cancelled Registration': 'انسحاب من فعالية',
    'Approved Applicant': 'قبول متقدّم', 'Rejected Applicant': 'رفض متقدّم',
    'Submitted Team': 'تسجيل فريق', 'Approved Team': 'قبول فريق', 'Rejected Team': 'رفض فريق',
    'Activated User': 'إعادة تفعيل حساب', 'Suspended User': 'تعليق حساب', 'Banned User': 'حظر حساب', 'Deleted User': 'حذف حساب',
    'Generated Report': 'إنشاء تقرير', 'Renamed Report': 'إعادة تسمية تقرير', 'Deleted Report': 'حذف تقرير',
    'Exported Audit Log': 'تصدير سجل العمليات',
};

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
        // الباك ما بيسجّل رقم الجلسة
        sessionId: '—',
    };
}
