import { Fragment, useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast.js'
import { readJSON, writeJSON, removeKeys } from '../../utils/storage'
import { DRAFT_KEY } from './org-opportunities-data.js'
import { eventService } from '../../services/organization/eventService.js'
import { applicantService } from '../../services/organization/applicantService.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/org/sidebar.css'
import '../../styles/admin/admin.css'
import { ammanDateIso } from '../../utils/dateTime'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-create-event.css'

// نفس حدود التحقق بالسيرفر، حتى تظهر الرسالة قبل الإرسال
const MAX_CAPACITY = 100000
const MAX_TEAM_SIZE = 50
const COVER_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const COVER_MAX_BYTES = 5 * 1024 * 1024

const CATEGORIES = [
    { id: 'Competition', labelEn: 'Competition', labelAr: 'مسابقات', icon: 'emoji_events' },
    { id: 'Event',       labelEn: 'Event',       labelAr: 'فعالية',   icon: 'event' },
    { id: 'Workshop',    labelEn: 'Workshop',    labelAr: 'ورشة عمل', icon: 'build' },
    { id: 'Course',      labelEn: 'Course',      labelAr: 'دورة',     icon: 'school' },
]

// خيارات نوع المشاركة
const PARTICIPATION_OPTIONS = [
    {
        value: 'Solo Only',
        titleAr: 'مشاركة فردية فقط',
        titleEn: 'Solo Only',
        badge: 'Solo Only (للـفردي فقط)',
        badgeAr: 'للأفراد فقط',
        badgeEn: 'Individual Only',
        subAr: 'مشاركة فردية فقط، بدون الحاجة لتشكيل فرق',
        subEn: 'Individual participants only; no teams allowed',
        icon: 'person',
        code: 'solo',
    },
    {
        value: 'Team Only',
        titleAr: 'مشاركة فرق فقط',
        titleEn: 'Team Only',
        badge: 'Team Only (للـفريق فقط)',
        badgeAr: 'للفرق فقط',
        badgeEn: 'Teams Only',
        subAr: 'مشاركة جماعية كفريق، يتطلب تشكيل فريق للتسجيل',
        subEn: 'Team formation strictly required to participate',
        icon: 'groups',
        code: 'team',
    },
    {
        value: 'Both / Solo & Team',
        titleAr: 'للأفراد والفرق معاً',
        titleEn: 'Solo & Team',
        badge: 'Both / Solo & Team (لكلا الخيارين)',
        badgeAr: 'لكلا الخيارين',
        badgeEn: 'Flexible',
        subAr: 'متاح للأفراد وللفرق، حرية الاختيار للمشارك',
        subEn: 'Flexible: contenders can join as solo or in teams',
        icon: 'join_inner',
        code: 'both',
    },
]

// دالة لتنظيف وتحويل الأرقام العربية والمشرقية
function normalizeDigits(value) {
    if (value === null || value === undefined) return ''
    return String(value)
        .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
        .replace(/[^0-9]/g, '')
}

// آخر يوم مسموح لإغلاق التسجيل: اليوم السابق مباشرة لتاريخ بدء الفعالية
function dayBeforeIso(isoDate) {
    if (!isoDate) return undefined
    const d = new Date(`${isoDate}T00:00:00`)
    d.setDate(d.getDate() - 1)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Today as YYYY-MM-DD in Jordan time (what <input type="date"> is compared against).
function localTodayIso() {
    return ammanDateIso()
}

function getSafeTeamSize(val, fallback) {
    const cleaned = normalizeDigits(val)
    if (!cleaned) return fallback
    const n = parseInt(cleaned, 10)
    return isNaN(n) || n < 1 ? fallback : String(n)
}

// ---------- API <-> form mapping ----------
// Organization\EventController / StoreEventRequest / UpdateEventRequest field names.
const TYPE_TO_CATEGORY = { competition: 'Competition', event: 'Event', workshop: 'Workshop', course: 'Course' }
const PARTICIPATION_FROM_API = { solo: 'Solo Only', team: 'Team Only', both: 'Both / Solo & Team' }
const PARTICIPATION_TO_API = { 'Solo Only': 'solo', 'Team Only': 'team', 'Both / Solo & Team': 'both' }

// The API sends ISO date-times (UTC); the form works with plain YYYY-MM-DD days.
const isoDay = (iso) => (iso ? String(iso).slice(0, 10) : '')

// Status words the form understands (same ones the opportunities list shows).
function formStatus(e) {
    switch (e.status) {
        case 'draft': return 'draft'
        case 'pending_review': return 'pending'
        case 'rejected': return 'rejected'
        case 'published': return e.display_status === 'published' ? 'upcoming' : e.display_status
        default: return 'ended' // completed / cancelled: closed, view only
    }
}

// API event (GET /org/events/{slug}) -> the object the form reads.
function eventToForm(e, activeApplicants = 0) {
    return {
        id: e.slug,
        status: formStatus(e),
        rejectionReason: e.admin_notes || '',
        title: e.title || '',
        category: TYPE_TO_CATEGORY[e.type] || 'Event',
        location: e.location || '',
        startDate: isoDay(e.start_date),
        endDate: isoDay(e.end_date),
        registrationStartDate: isoDay(e.registration_start_date),
        registrationEndDate: isoDay(e.registration_deadline),
        capacity: e.capacity ?? '',
        description: e.description || '',
        requirements: e.requirements || '',
        prize: e.prize || '',
        participationType: PARTICIPATION_FROM_API[e.participation_type] || 'Both / Solo & Team',
        minTeamSize: e.min_team_size ?? '',
        maxTeamSize: e.max_team_size ?? '',
        coverName: e.cover_image ? decodeURIComponent(String(e.cover_image).split('/').pop()) : null,
        isRegistrationOpen: Boolean(e.is_registration_open),
        editPolicy: e.edit_policy || null,
        applicantsCount: activeApplicants,
    }
}

// Form values -> request body fields (without action / cover image).
function formToApi(data) {
    const comp = data.category === 'Competition'
    const participation = comp ? (PARTICIPATION_TO_API[data.participationType] || 'both') : null
    const teams = comp && participation !== 'solo'
    const int = (v) => {
        const n = parseInt(normalizeDigits(v), 10)
        return Number.isNaN(n) ? null : n
    }
    const text = (v) => (String(v ?? '').trim() === '' ? null : String(v).trim())
    const body = {
        title: text(data.title),
        type: String(data.category || 'Event').toLowerCase(),
        description: text(data.description),
        location: text(data.location),
        requirements: text(data.requirements),
        start_date: data.startDate || null,
        end_date: data.endDate || null,
        registration_start_date: data.registrationStartDate || null,
        registration_deadline: data.registrationEndDate || null,
        capacity: int(data.capacity),
    }
    if (comp) {
        body.participation_type = participation
        body.prize = text(data.prize)
        if (teams) {
            body.min_team_size = int(data.minTeamSize)
            body.max_team_size = int(data.maxTeamSize)
        }
    }
    return body
}

// Laravel 422 -> one readable line (first few field messages).
function apiErrorText(err, fallback) {
    const msgs = err?.errors ? Object.values(err.errors).flat().filter(Boolean) : []
    if (msgs.length) return msgs.slice(0, 3).join(' ')
    return err?.message || fallback
}

// Form field name -> API field name used by edit_policy.locked_fields.
const POLICY_FIELD = {
    title: 'title',
    category: 'type',
    startDate: 'start_date',
    participationType: 'participation_type',
    minTeamSize: 'min_team_size',
    maxTeamSize: 'max_team_size',
}

const INITIAL_EMPTY_FORM = {
    title: '',
    category: 'Competition',
    location: '',
    startDate: '',
    endDate: '',
    registrationStartDate: '',
    registrationEndDate: '',
    capacity: '',
    description: '',
    requirements: '',
    prize: '',
    participationType: 'Both / Solo & Team',
    minTeamSize: '',
    maxTeamSize: '',
}

// الحقول النصية التي لها نسخة عربية وأخرى إنجليزية
const LOCALIZED_TEXT_FIELDS = ['title', 'location', 'description', 'requirements', 'prize']

function pickTextFields(data) {
    return Object.fromEntries(LOCALIZED_TEXT_FIELDS.map(f => [f, data[f]]))
}

// Create (/org/create-event) or edit (/org/edit-opportunity/:slug, /org/edit-event/:slug).
// In edit mode the event is loaded from GET /org/events/{slug} before the form mounts.
export default function OrgCreateEvent() {
    const { id: paramId } = useParams()
    const [searchParams] = useSearchParams()
    const { language, isRtl } = useLanguage()
    const isAr = Boolean(isRtl || language?.startsWith('ar'))
    const editId = searchParams.get('edit') || searchParams.get('id') || paramId || null

    const [loaded, setLoaded] = useState({ id: null, event: null, error: null })

    useEffect(() => {
        if (!editId) return
        let cancelled = false
        ;(async () => {
            try {
                const res = await eventService.showEvent(editId)
                const e = res.data
                // Active applicants (pending + accepted) are shown on the page; only
                // needed once people registered (edit_policy.has_registrations).
                let active = 0
                if (e.edit_policy?.has_registrations) {
                    const list = await applicantService.listApplicants(editId).catch(() => null)
                    const c = list?.meta?.counts
                    active = c ? (c.pending || 0) + (c.confirmed || 0) : 0
                }
                if (!cancelled) setLoaded({ id: editId, event: eventToForm(e, active), error: null })
            } catch (err) {
                if (!cancelled) setLoaded({ id: editId, event: null, error: err?.message || 'Could not load this event.' })
            }
        })()
        return () => { cancelled = true }
    }, [editId])

    if (editId && (loaded.id !== editId || loaded.error)) {
        const failed = loaded.id === editId && loaded.error
        return (
            <>
                <AppPageHead title={isAr ? 'تعديل الفعالية | EVENTIFY' : 'Edit Event | EVENTIFY'} />
                <OrgMobileHeader />
                <div className="flex min-h-screen bg-bg text-on-surface">
                    <OrgSidebar />
                    <main className="flex-1 w-full px-4 md:px-12 pt-6 pb-24 lg:pb-8">
                        <div className="org-topbar">
                            <h1 className="org-topbar__title font-headline-lg text-headline-lg">{isAr ? 'تعديل الفعالية' : 'Edit Event'}</h1>
                        </div>
                        <div className="org-page-header">
                            <p className="profile-page-desc">
                                {failed ? loaded.error : (isAr ? 'جارِ تحميل الفعالية...' : 'Loading event...')}
                            </p>
                            {failed && (
                                <Link className="wizard-cancel-link hover:text-[#FF4D2E]" to="/org/opportunities">
                                    {isAr ? 'العودة للفعاليات' : 'Back to opportunities'}
                                </Link>
                            )}
                        </div>
                    </main>
                </div>
            </>
        )
    }

    return <OrgEventForm key={editId || 'new'} editId={editId} activeEditEvent={editId ? loaded.event : null} />
}

const hasStoredValue = v => v !== null && v !== undefined && v !== ''

function OrgEventForm({ editId, activeEditEvent }) {
    useOrgPageControls()
    const navigate = useNavigate()
    const { language, isRtl } = useLanguage()
    const isAr = Boolean(isRtl || language?.startsWith('ar'))

    const isEditMode = Boolean(activeEditEvent)
    const policy = activeEditEvent?.editPolicy || null

    // 2. مصفوفة حالات الفعالية (Status-based Rules) — from the API status + edit_policy
    const eventStatus = activeEditEvent?.status || null
    // منتهي / مغلق: قفل كامل للقراءة فقط (the API refuses any edit: edit_policy.can_edit = false)
    const isEnded = eventStatus === 'ended' || (isEditMode && policy?.can_edit === false)
    const isLive = eventStatus === 'live' // مباشر
    const isUpcoming = eventStatus === 'upcoming' // قادم
    const isPending = eventStatus === 'pending'   // معلق
    const isRejected = eventStatus === 'rejected' // مرفوض
    const isDraft = eventStatus === 'draft'       // مسودة محفوظة على الخادم
    // ضمن "قادم" فقط: هل التسجيل مغلق فعلياً (موعد الإغلاق مضى أو المقاعد اكتملت)؟
    // لسا ما بلش: موعد بدء التسجيل بعد اليوم (محسوب هون لأنه الـ API لسا ما بيعرف هالحقل)
    const isRegistrationNotOpenYet = isUpcoming && Boolean(activeEditEvent?.registrationStartDate)
        && activeEditEvent.registrationStartDate > localTodayIso()
    const isRegistrationClosed = isUpcoming && activeEditEvent && (!activeEditEvent.isRegistrationOpen || isRegistrationNotOpenYet)

    const applicantsCount = activeEditEvent ? (Number(activeEditEvent.applicantsCount) || 0) : 0
    // The capacity can never go below the number of accepted participants.
    const minCapacity = Number(policy?.min_capacity) || 0

    // Students already registered on a published event: title / type / start date
    // (and the competition rules) are locked; end date and deadline can only be extended.
    const hasApplicantLocks = isEditMode && Boolean(policy?.has_registrations)
    const isLiveWithApplicants = hasApplicantLocks && isLive
    const lockedFields = policy?.locked_fields || []
    // With registrations the opening date may move earlier, never later.
    const noDelayRegistrationStart = isEditMode && Boolean(activeEditEvent?.registrationStartDate)
        && (policy?.no_delay_fields || []).includes('registration_start_date')
    // Registration already opened and students registered: the API allows only
    // moving the date earlier, which changes nothing once it is open, so the field
    // is locked. With nobody registered the organization may still fix the date.
    const registrationAlreadyOpened = isEditMode && (isUpcoming || isLive)
        && Boolean(policy?.has_registrations)
        && Boolean(activeEditEvent?.registrationStartDate)
        && activeEditEvent.registrationStartDate <= localTodayIso()

    // دالة مساعدة لتحديد ما إذا كان حقل معين مقفلاً (disabled / readOnly)
    function isFieldLocked(fieldName) {
        if (isEnded) return true // إذا كانت منتهية، جميع الحقول معطلة ومخصصة للقراءة والتقارير فقط
        if (!isEditMode) return false // وضع الإنشاء: جميع الحقول قابلة للإدخال

        // الفعالية مباشرة: فترة التسجيل انتهت حكماً، فلا داعي لتعديل الكابستي أو موعد إغلاق التسجيل.
        // لكن الفعاليات القديمة (قبل ما يصير الحقل إجباري) ممكن ما يكون إلها قيمة محفوظة،
        // والخادم بيطلبها عند الحفظ، فبنخلّي الحقل الفاضي مفتوح لتعبئته مرة وحدة.
        if (isLive && fieldName === 'registrationEndDate') return hasStoredValue(activeEditEvent?.registrationEndDate)
        if (isLive && fieldName === 'capacity') return hasStoredValue(activeEditEvent?.capacity)
        if (isLive && fieldName === 'registrationStartDate') return hasStoredValue(activeEditEvent?.registrationStartDate)

        if (fieldName === 'registrationStartDate' && registrationAlreadyOpened) return true

        const apiField = POLICY_FIELD[fieldName]
        return Boolean(apiField && lockedFields.includes(apiField))
    }

    const [step, setStep] = useState(1)
    const [catOpen, setCatOpen] = useState(false)
    const [reviewData, setReviewData] = useState({})
    const [publishing, setPublishing] = useState(false)
    const [endDateError, setEndDateError] = useState('')
    const originalEndDate = (isEditMode && activeEditEvent?.endDate) ? activeEditEvent.endDate : ''
    // With registrations the API lets the registration deadline move later only
    const originalDeadline = (hasApplicantLocks && (policy?.extend_only_fields || []).includes('registration_deadline'))
        ? (activeEditEvent?.registrationEndDate || '')
        : ''

    // Form State الشامل: في التعديل تملأ البيانات القديمة، وفي الإنشاء تبدأ الحقول فارغة ونظيفة
    function getLocalizedEvent(ev) {
        if (!ev) return INITIAL_EMPTY_FORM
        const comp = ev.category === 'Competition'
        return {
            title: ev.title || '',
            category: ev.category || 'Competition',
            location: ev.location || '',
            startDate: ev.startDate || '',
            endDate: ev.endDate || '',
            // Kept as saved: wiping it made every edit send registration_start_date=null,
            // which the API rejects once students registered (it may not move later).
            registrationStartDate: ev.registrationStartDate || '',
            registrationEndDate: ev.registrationEndDate || '',
            capacity: ev.capacity ? String(ev.capacity) : '',
            description: ev.description || '',
            requirements: ev.requirements || '',
            prize: ev.prize || '',
            participationType: comp ? (ev.participationType || 'Both / Solo & Team') : '',
            minTeamSize: comp ? getSafeTeamSize(ev.minTeamSize, '') : '',
            maxTeamSize: comp ? getSafeTeamSize(ev.maxTeamSize, '') : '',
        }
    }

    const [formData, setFormData] = useState(() => {
        if (activeEditEvent) {
            return getLocalizedEvent(activeEditEvent)
        }
        const draft = readJSON(DRAFT_KEY, null)
        if (draft) return { ...INITIAL_EMPTY_FORM, ...pickTextFields(draft), category: draft.category || INITIAL_EMPTY_FORM.category, startDate: draft.startDate || '', endDate: draft.endDate || '', registrationStartDate: draft.registrationStartDate || '', registrationEndDate: draft.registrationEndDate || '', capacity: draft.capacity ? String(draft.capacity) : '', participationType: draft.participationType || INITIAL_EMPTY_FORM.participationType, minTeamSize: draft.minTeamSize ? String(draft.minTeamSize) : '', maxTeamSize: draft.maxTeamSize ? String(draft.maxTeamSize) : '' }
        return INITIAL_EMPTY_FORM
    })

    const [coverName, setCoverName] = useState(() => {
        if (activeEditEvent) return activeEditEvent.coverName || null
        // A file picked before a reload cannot be restored from the local draft.
        return null
    })

    // تعديلات النصوص غير المحفوظة لكل لغة، حتى لا تضيع عند تبديل اللغة أثناء التعديل
    const textEditsByLangRef = useRef({})
    // The chosen cover file (sent as multipart with the event).
    const coverFileRef = useRef(null)
    // What the event looked like when the form opened: an edit only sends the
    // fields that really changed (EventEditPolicy compares each sent field).
    const originalApiRef = useRef(activeEditEvent ? formToApi(getLocalizedEvent(activeEditEvent)) : null)
    const prevEditIdRef = useRef(editId)
    const prevIsArRef = useRef(isAr)
    const draftSaveTimerRef = useRef(null)
    useEffect(() => () => clearTimeout(draftSaveTimerRef.current), [])

    // حفظ المسودة بتأخير بسيط بدل كتابة متزامنة بكل ضغطة حرف
    function scheduleDraftSave(nextFormData) {
        clearTimeout(draftSaveTimerRef.current)
        draftSaveTimerRef.current = setTimeout(() => {
            writeJSON(DRAFT_KEY, getPreparedPayload(nextFormData))
        }, 400)
    }

    // مزامنة وتفريغ البيانات فورياً عند تغير الـ editId أو اللغة
    useEffect(() => {
        const sameEvent = prevEditIdRef.current === editId
        const langChanged = prevIsArRef.current !== isAr
        prevEditIdRef.current = editId
        prevIsArRef.current = isAr

        // ما تغيّر إشي فعلياً (نفس editId ونفس اللغة): إما أول mount — وبالوضعين formData/coverName
        // أصلاً اتعبّوا صح من useState (من المسودة أو من الفرصة المعدّلة) — أو تكرار الشغلة بدون سبب
        // حقيقي (React StrictMode بالتطوير بيشغّل كل useEffect مرتين). بالحالتين ما لازم نفرّغ الفورم
        // أو نمسح المسودة.
        if (sameEvent && !langChanged) return

        // تبديل اللغة فقط: نحتفظ بكل ما أدخله المنظم (the event text has one language)
        if (sameEvent && langChanged) return

        textEditsByLangRef.current = {}
        if (activeEditEvent) {
            setFormData(getLocalizedEvent(activeEditEvent))
            setCoverName(activeEditEvent.coverName || null)
        } else {
            // تفريغ النموذج تماماً عند الانتقال لصفحة إنشاء فعالية جديدة
            setFormData(INITIAL_EMPTY_FORM)
            setCoverName(null)
            setEndDateError('')
            removeKeys(DRAFT_KEY)
        }
        setStep(1)
    }, [editId, isAr])

    // إغلاق قائمة التصنيفات عند النقر خارجها
    useEffect(() => {
        if (!catOpen) return
        const handler = (e) => {
            const toggle = document.getElementById('org-category-toggle')
            const panel = document.getElementById('org-category-panel')
            if (!panel?.contains(e.target) && e.target !== toggle) {
                setCatOpen(false)
            }
        }
        document.addEventListener('click', handler)
        return () => document.removeEventListener('click', handler)
    }, [catOpen])

    const isComp = formData.category === 'Competition'

    // تجهيز كائن البيانات الموحد المتوافق مع الفلاتر
    function getPreparedPayload(currentData = formData) {
        const comp = currentData.category === 'Competition'
        const codeMap = {
            'Solo Only': 'solo',
            'Team Only': 'team',
            'Both / Solo & Team': 'both',
        }

        const selectedType = comp ? currentData.participationType : ''
        const code = comp ? (codeMap[selectedType] || 'both') : 'all'
        const hasTeam = comp && (selectedType === 'Team Only' || selectedType === 'Both / Solo & Team')
        const safeMin = hasTeam && currentData.minTeamSize ? (parseInt(normalizeDigits(currentData.minTeamSize), 10) || null) : null
        const safeMax = hasTeam && currentData.maxTeamSize ? (parseInt(normalizeDigits(currentData.maxTeamSize), 10) || null) : null
        const safeCapacity = currentData.capacity ? (parseInt(normalizeDigits(currentData.capacity), 10) || null) : null

        return {
            ...currentData,
            category: currentData.category,
            coverName,
            capacity: safeCapacity,
            participationType: selectedType,
            participationTypeCode: code,
            allowsSolo: comp ? selectedType !== 'Team Only' : true,
            allowsTeam: hasTeam,
            minTeamSize: safeMin,
            maxTeamSize: safeMax,
            teamSize: hasTeam && safeMin && safeMax
                ? `${safeMin}-${safeMax} members`
                : (comp && selectedType === 'Solo Only' ? 'Solo' : ''),
            updatedAt: new Date().toISOString(),
        }
    }

    function saveDraft() {
        if (isEditMode) return
        writeJSON(DRAFT_KEY, getPreparedPayload())
    }

    const handleInputChange = (field, value) => {
        if (isFieldLocked(field) || isEnded) return

        // فحص شرط تمديد تاريخ الانتهاء فقط في الفعاليات التي عليها متقدمون ومنع تقصيره
        if (field === 'endDate' && hasApplicantLocks && originalEndDate) {
            if (value && value < originalEndDate) {
                setEndDateError(
                    isAr
                        ? `لا يمكن تقصير تاريخ الانتهاء لفعالية عليها متقدمون عن الموعد الأصلي (${originalEndDate}). يُسمح بالتمديد فقط لضمان حقوق المشاركين.`
                        : `Cannot shorten end date below original (${originalEndDate}). Extending only to protect participants.`
                )
            } else {
                setEndDateError('')
            }
        }

        setFormData(prev => {
            const next = { ...prev, [field]: value }
            if (!isEditMode) scheduleDraftSave(next)
            return next
        })
    }

    const handleCategorySelect = (catId) => {
        if (isFieldLocked('category')) return
        setFormData(prev => {
            const isTargetComp = catId === 'Competition'
            const next = {
                ...prev,
                category: catId,
                prize: isTargetComp ? prev.prize : '',
                participationType: isTargetComp ? (prev.participationType || 'Both / Solo & Team') : '',
                minTeamSize: isTargetComp ? (prev.minTeamSize ? getSafeTeamSize(prev.minTeamSize, '') : '') : '',
                maxTeamSize: isTargetComp ? (prev.maxTeamSize ? getSafeTeamSize(prev.maxTeamSize, '') : '') : '',
            }
            if (!isEditMode) scheduleDraftSave(next)
            return next
        })
        setCatOpen(false)
    }

    const handleParticipationSelect = (optValue) => {
        if (isFieldLocked('participationType')) return
        setFormData(prev => {
            const isSoloOnly = optValue === 'Solo Only'
            const next = {
                ...prev,
                participationType: optValue,
                minTeamSize: isSoloOnly ? '' : (prev.minTeamSize ? getSafeTeamSize(prev.minTeamSize, '') : ''),
                maxTeamSize: isSoloOnly ? '' : (prev.maxTeamSize ? getSafeTeamSize(prev.maxTeamSize, '') : ''),
            }
            if (!isEditMode) scheduleDraftSave(next)
            return next
        })
    }

    function validateStep1() {
        if (isEnded) return true // الفعالية المنتهية تمر للمعاينة فقط

        if (!formData.title.trim()) {
            toast(isAr ? 'يرجى إدخال عنوان الفعالية' : 'Add an event title first', 'error')
            document.getElementById('ev-title')?.focus()
            return false
        }
        if (!formData.startDate) {
            toast(isAr ? 'يرجى تحديد تاريخ البدء' : 'Please select a start date', 'error')
            document.getElementById('ev-start')?.focus()
            return false
        }
        if (!formData.endDate) {
            toast(isAr ? 'يرجى تحديد تاريخ الانتهاء' : 'Please select an end date', 'error')
            document.getElementById('ev-end')?.focus()
            return false
        }
        if (formData.endDate < formData.startDate) {
            toast(isAr ? 'تاريخ الانتهاء لا يمكن أن يكون قبل تاريخ البدء' : 'End date cannot be before start date', 'error')
            return false
        }

        if (originalDeadline && formData.registrationEndDate && formData.registrationEndDate < originalDeadline) {
            toast(isAr
                ? `يوجد مسجّلون: لا يمكن تقديم موعد إغلاق التسجيل عن (${originalDeadline})، يُسمح بتمديده فقط.`
                : `Students already registered: the registration deadline cannot move before ${originalDeadline}, only later.`, 'error')
            document.getElementById('ev-registration-end')?.focus()
            return false
        }

        // موعد بدء التسجيل إجباري
        if (!isFieldLocked('registrationStartDate') && !formData.registrationStartDate) {
            toast(isAr ? 'يرجى تحديد موعد بدء التسجيل للفعالية' : 'Please select a registration opening date', 'error')
            document.getElementById('ev-registration-start')?.focus()
            return false
        }

        // التحقق من شرط تمديد تاريخ الانتهاء لفعالية مباشرة (تمديد فقط وليس تقصير)
        if (hasApplicantLocks && originalEndDate && formData.endDate < originalEndDate) {
            toast(
                isAr
                    ? `لا يمكن تقصير تاريخ الانتهاء عن الموعد الأصلي (${originalEndDate}). مسموح بالتمديد فقط لضمان حقوق المشاركين.`
                    : `Cannot shorten end date below original (${originalEndDate}). Extending only.`,
                'error'
            )
            setEndDateError(
                isAr
                    ? `لا يمكن تقصير تاريخ الانتهاء عن الموعد الأصلي (${originalEndDate}). يُسمح بالتمديد فقط لضمان حقوق المشاركين.`
                    : `Cannot shorten end date below original (${originalEndDate}). Extending only.`
            )
            document.getElementById('ev-end')?.focus()
            return false
        }

        if (formData.registrationEndDate && formData.registrationEndDate >= formData.startDate) {
            toast(
                isAr
                    ? 'تاريخ إغلاق التسجيل يجب أن يكون قبل تاريخ بدء الفعالية'
                    : 'Registration closing date must be before the event start date',
                'error'
            )
            document.getElementById('ev-registration-end')?.focus()
            return false
        }

        if (formData.registrationStartDate && formData.registrationEndDate && formData.registrationStartDate >= formData.registrationEndDate) {
            toast(
                isAr
                    ? 'موعد بدء التسجيل يجب أن يكون قبل تاريخ إغلاق التسجيل'
                    : 'Registration opening date must be before the registration closing date',
                'error'
            )
            document.getElementById('ev-registration-start')?.focus()
            return false
        }

        if (formData.registrationStartDate && formData.registrationStartDate >= formData.startDate) {
            toast(
                isAr
                    ? 'موعد بدء التسجيل يجب أن يكون قبل تاريخ بدء الفعالية'
                    : 'Registration opening date must be before the event start date',
                'error'
            )
            document.getElementById('ev-registration-start')?.focus()
            return false
        }

        // لا نُجبر الكابستي إذا كان الحقل مقفولاً (فعالية مباشرة، أو فعالية قديمة سابقة لوجود هذا الحقل)
        if (!isFieldLocked('capacity')) {
            const capacityNum = Number(normalizeDigits(formData.capacity))
            if (!formData.capacity || isNaN(capacityNum) || capacityNum < 1) {
                toast(isAr ? 'يرجى تحديد عدد المقاعد (الكابستي) للفعالية' : 'Please set the event capacity (number of seats)', 'error')
                document.getElementById('ev-capacity')?.focus()
                return false
            }
            if (capacityNum > MAX_CAPACITY) {
                toast(isAr ? `الحد الأقصى لعدد المقاعد هو ${MAX_CAPACITY.toLocaleString('en-US')}` : `Capacity cannot be more than ${MAX_CAPACITY.toLocaleString('en-US')} seats`, 'error')
                document.getElementById('ev-capacity')?.focus()
                return false
            }
            if (isEditMode && capacityNum < minCapacity) {
                toast(
                    isAr
                        ? `لا يمكن أن تكون الكابستي أقل من عدد المشاركين المقبولين حالياً (${minCapacity}).`
                        : `Capacity cannot be lower than the current number of accepted participants (${minCapacity}).`,
                    'error'
                )
                document.getElementById('ev-capacity')?.focus()
                return false
            }
        }

        if (!formData.description.trim()) {
            toast(isAr ? 'يرجى كتابة وصف تفصيلي للفعالية' : 'Add a description so participants know what to expect', 'error')
            document.getElementById('ev-desc')?.focus()
            return false
        }

        // التحقق الخاص بالمسابقات (عندما تكون الحقول قابلة للتعديل)
        if (isComp && !isFieldLocked('participationType')) {
            if (!formData.participationType) {
                toast(isAr ? 'يرجى اختيار نوع المشاركة للمسابقة' : 'Please choose a participation type', 'error')
                return false
            }

            if (formData.participationType === 'Team Only' || formData.participationType === 'Both / Solo & Team') {
                const min = Number(formData.minTeamSize)
                const max = Number(formData.maxTeamSize)

                if (!formData.minTeamSize || isNaN(min) || min < 2) {
                    toast(isAr ? 'الحد الأدنى لأعضاء الفريق يجب أن يكون عضوين على الأقل' : 'Minimum team size must be at least 2 members', 'error')
                    document.getElementById('ev-minTeamSize')?.focus()
                    return false
                }
                if (min > MAX_TEAM_SIZE) {
                    toast(isAr ? `الحد الأدنى لأعضاء الفريق لا يمكن أن يزيد عن ${MAX_TEAM_SIZE}` : `Minimum team size cannot be more than ${MAX_TEAM_SIZE}`, 'error')
                    document.getElementById('ev-minTeamSize')?.focus()
                    return false
                }
                if (!formData.maxTeamSize || isNaN(max) || max < 2) {
                    toast(isAr ? 'يرجى تحديد الحد الأقصى لأعضاء الفريق' : 'Please enter valid maximum team members', 'error')
                    document.getElementById('ev-maxTeamSize')?.focus()
                    return false
                }
                if (max > MAX_TEAM_SIZE) {
                    toast(isAr ? `الحد الأقصى لأعضاء الفريق لا يمكن أن يزيد عن ${MAX_TEAM_SIZE}` : `Maximum team size cannot be more than ${MAX_TEAM_SIZE}`, 'error')
                    document.getElementById('ev-maxTeamSize')?.focus()
                    return false
                }
                if (max < min) {
                    toast(isAr ? 'الحد الأقصى لأعضاء الفريق يجب أن يكون أكبر من أو يساوي الحد الأدنى' : 'Max team size cannot be smaller than min team size', 'error')
                    document.getElementById('ev-maxTeamSize')?.focus()
                    return false
                }
            }
        }

        return true
    }

    function goTo(target) {
        if (target === 2) {
            setReviewData(getPreparedPayload())
        }
        setStep(target)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    function handleNext() {
        if (step === 1 && !validateStep1()) return
        if (!isEditMode) saveDraft()
        goTo(step + 1)
    }

    // Request body: create sends every filled field; edit sends only what changed
    // (locked fields are never sent, so EventEditPolicy never sees them).
    function buildRequestBody(action) {
        const current = formToApi(formData)
        let body = current
        if (isEditMode) {
            const original = originalApiRef.current || {}
            body = {}
            Object.keys(current).forEach((key) => {
                if (JSON.stringify(current[key]) !== JSON.stringify(original[key] ?? null)) body[key] = current[key]
            })
            Object.entries(POLICY_FIELD).forEach(([formField, apiField]) => {
                if (isFieldLocked(formField)) delete body[apiField]
            })
        } else {
            Object.keys(body).forEach((key) => { if (body[key] === null) delete body[key] })
        }
        // Only a draft moves because of the pressed button (EventController::update).
        if (!isEditMode || isDraft) body.action = action
        if (coverFileRef.current) body.cover_image = coverFileRef.current
        return body
    }

    async function handlePublish(action = 'submit') {
        if (isEnded) {
            toast(isAr ? 'الفعالية منتهية ولا يمكن حفظ تعديلات عليها' : 'Ended events cannot be modified', 'error')
            return
        }
        // The server requires the location on submit and on published events (drafts may skip it)
        if (action !== 'draft' && !String(formData.location || '').trim()) {
            toast(isAr ? 'يرجى إدخال موقع الفعالية أو رابطها' : 'Please add the event location or link', 'error')
            goTo(1)
            setTimeout(() => document.getElementById('ev-location')?.focus(), 50)
            return
        }

        setPublishing(true)
        try {
            const body = buildRequestBody(action)
            if (isEditMode) await eventService.updateEvent(editId, body)
            else await eventService.createEvent(body)
        } catch (err) {
            setPublishing(false)
            const fallback = isEditMode
                ? (isAr ? 'تعذر حفظ التعديلات، حاول مرة أخرى' : 'Could not save your changes, please try again')
                : (isAr ? 'تعذر إرسال الفعالية، حاول مرة أخرى' : 'Could not submit the event, please try again')
            toast(apiErrorText(err, fallback), 'error')
            if (err?.status === 422) goTo(1)
            return
        }

        if (!isEditMode) {
            // الفعالية انحفظت على الخادم، فما عاد فيه مسودة محلية غير مكتملة تستاهل تتعرض.
            // لازم نلغي أي حفظ تلقائي مجدول كمان، وإلا ممكن يكتب المسودة من جديد بعد الحذف.
            clearTimeout(draftSaveTimerRef.current)
            removeKeys(DRAFT_KEY)
        }

        if (action === 'draft') {
            toast(isAr ? 'تم حفظ المسودة بنجاح' : 'Draft saved', 'success')
            setTimeout(() => navigate('/org/opportunities'), 1200)
            return
        }

        if (isRejected) {
            toast(
                isAr
                    ? 'تم حفظ التصحيحات وإعادة إرسال الفعالية للمراجعة، وحالتها الآن "معلق"'
                    : 'Fixes saved and the event was resubmitted for review. Its status is now "Pending"',
                'success'
            )
            setTimeout(() => navigate('/org/opportunities', { state: { resubmittedId: editId } }), 1200)
            return
        }

        if (isEditMode && !isDraft) {
            toast(
                isAr
                    ? 'تم حفظ وتحديث بيانات الفعالية بنجاح'
                    : 'Event details updated successfully',
                'success'
            )
            setTimeout(() => navigate('/org/opportunities'), 1200)
            return
        }

        toast(isAr ? 'تم إرسال الفعالية للمراجعة والاعتماد بنجاح' : 'Event submitted for approval', 'success')
        setTimeout(() => navigate('/org/opportunities'), 1400)
    }

    const currentCatMeta = CATEGORIES.find(c => c.id === formData.category) || CATEGORIES[0]

    return (
        <>
            <AppPageHead
                title={
                    isEditMode
                        ? (isAr ? `تعديل الفعالية: ${formData.title || 'إيفنتيفاي'} | EVENTIFY` : `Edit Event: ${formData.title || 'EVENTIFY'} | EVENTIFY`)
                        : (isAr ? 'إنشاء فعالية جديدة | EVENTIFY' : 'Create Event | EVENTIFY')
                }
            />
            <OrgMobileHeader />

            <div className="flex min-h-screen bg-bg text-on-surface">
                <OrgSidebar />

                <main className="flex-1 w-full px-4 md:px-12 pt-6 pb-24 lg:pb-8">
                    {/* Topbar */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title font-headline-lg text-headline-lg">
                            {isEditMode
                                ? (isAr ? 'تعديل الفعالية' : 'Edit Event')
                                : (isAr ? 'إنشاء فعالية جديدة' : 'Create Event')}
                        </h1>

                        <div className="org-topbar__right">
                            <OrgNotifMenu ar={isAr} accent />

                            <LangToggleBtn />

                            <button className="theme-toggle icon-btn" type="button" title={isAr ? 'تبديل المظهر' : 'Switch theme'} aria-label={isAr ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span>
                                <span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>

                            <OrgProfileMenu ar={isAr} accent />
                        </div>
                    </div>

                    {/* Page Header Breadcrumb */}
                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2 flex-wrap">
                            <Link className="text-on-surface-variant hover:text-[#FF4D2E] transition-colors" to="/org/dashboard">
                                {isAr ? 'لوحة التحكم' : 'Dashboard'}
                            </Link>
                            <span className="text-outline">/</span>
                            <Link className="text-on-surface-variant hover:text-[#FF4D2E] transition-colors" to="/org/opportunities">
                                {isAr ? 'فرصي وفعالياتي' : 'Opportunities'}
                            </Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-[#FF4D2E]">
                                {isEditMode
                                    ? (isAr ? 'تعديل الفعالية' : 'Edit Event')
                                    : (isAr ? 'إنشاء حدث' : 'Create Event')}
                            </span>

                            {/* Badge لحالة الفعالية في وضع التعديل */}
                            {isEditMode && eventStatus && (
                                <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ms-2 ${
                                    isLive ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' :
                                    isUpcoming ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30' :
                                    isEnded ? 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30' :
                                    isRejected ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30' :
                                    isDraft ? 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30' :
                                    'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                                }`}>
                                    {isLive ? (isAr ? 'مباشر' : 'Live') :
                                     isUpcoming ? (isAr ? 'قادم' : 'Upcoming') :
                                     isEnded ? (isAr ? 'منتهي' : 'Ended') :
                                     isRejected ? (isAr ? 'مرفوض' : 'Rejected') :
                                     isDraft ? (isAr ? 'مسودة' : 'Draft') :
                                     (isAr ? 'معلق' : 'Pending')}
                                </span>
                            )}

                            {/* شارة فرعية ضمن حالة "قادم": التسجيل مقفول — إما لسا ما بلش أو خلص */}
                            {isRegistrationClosed && (
                                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold ms-2 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                    {isRegistrationNotOpenYet
                                        ? (isAr ? `التسجيل يبدأ ${activeEditEvent?.registrationStartDate}` : `Registration opens ${activeEditEvent?.registrationStartDate}`)
                                        : (isAr ? 'انتهت فترة التسجيل' : 'Registration Closed')}
                                </span>
                            )}
                        </div>

                        <p className="profile-page-desc">
                            {isEnded ? (
                                policy?.reason || (isAr ? 'هذه الفعالية منتهية.' : 'This event has concluded.')
                            ) : isLiveWithApplicants ? (
                                isAr
                                    ? `فعالية مباشرة تضم (${applicantsCount}) متقدم.`
                                    : `Live event with (${applicantsCount}) applicants.`
                            ) : hasApplicantLocks ? (
                                isAr
                                    ? `فعالية قادمة تضم (${applicantsCount}) متقدم.`
                                    : `Upcoming event with (${applicantsCount}) applicants.`
                            ) : isUpcoming ? (
                                isAr
                                    ? 'فعالية في مرحلة "قادم" — جميع الحقول متاحة للتعديل بحرية دون أي قيود قبل انطلاق الفعالية.'
                                    : 'Upcoming event — All fields are freely editable prior to the official launch.'
                            ) : isPending ? (
                                isAr
                                    ? 'فعالية في مرحلة "معلق" — يمكنك تعديل كافة التفاصيل بحرية قبل الاعتماد النهائي.'
                                    : 'Pending event — You can freely edit all details before final approval.'
                            ) : isRejected ? (
                                isAr
                                    ? 'فعالية مرفوضة — صحّح ما طلبته الإدارة ثم احفظ لإعادة إرسالها للمراجعة.'
                                    : 'Rejected event — fix what the review team asked for, then save to resubmit it for review.'
                            ) : (
                                isAr
                                    ? 'يتم مراجعة الفعاليات المنشأة من قبل فريق EVENTIFY قبل اعتمادها ونشرها للمتسابقين.'
                                    : 'Submitted events are reviewed by our team before they go live for participants.'
                            )}
                        </p>
                    </div>

                    <div className="mx-auto w-full max-w-4xl">
                        {/* Stepper Progress Indicator */}
                        <div className="wizard-stepper" id="wizard-steps" role="tablist">
                            {[1, 2, 3].map((n, i) => {
                                const labels = isAr
                                    ? ['تفاصيل الفعالية', 'المراجعة والتدقيق', isEnded ? 'عرض البيانات' : isEditMode ? 'تأكيد الحفظ' : 'النشر']
                                    : ['Event Details', 'Review', isEnded ? 'View Summary' : isEditMode ? 'Confirm Update' : 'Publish']
                                return (
                                    <Fragment key={n}>
                                        {i > 0 && <span className="stepper-sep">•</span>}
                                        <span
                                            className={`wizard-chip transition-all duration-200 ${
                                                step === n
                                                    ? '!bg-[#FF4D2E] !border-[#FF4D2E] text-white shadow-sm shadow-[#FF4D2E]/25'
                                                    : step > n
                                                    ? 'completed border-outline-variant/60 text-on-surface'
                                                    : 'text-on-surface-variant opacity-70'
                                            }`}
                                        >
                                            <span className={`chip-num font-mono ${step === n ? 'bg-white/25 text-white' : ''}`}>
                                                {n}
                                            </span>{' '}
                                            {labels[i]}
                                        </span>
                                    </Fragment>
                                )
                            })}
                        </div>

                        {/* Wizard Form */}
                        <form
                            className="wizard-form-card border border-outline-variant/30 bg-[var(--surface)] rounded-2xl p-6 md:p-8 shadow-sm space-y-6"
                            id="event-wizard"
                            noValidate
                            onSubmit={e => e.preventDefault()}
                        >
                            {/* STEP 1: Event Details */}
                            <section className={step === 1 ? 'flex flex-col gap-6 fade-in' : 'hidden'}>
                                
                                {/* كرت تنبيه للفعاليات المرفوضة من الأدمن (Rejected with Reason) */}
                                {isRejected && (
                                    <div className="rounded-2xl border-2 border-red-500/40 bg-red-500/10 dark:bg-red-500/[0.08] p-4 md:p-5 flex items-start gap-3.5 shadow-sm animate-[fadeIn_0.25s_ease-out]">
                                        <div className="w-10 h-10 rounded-xl bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center flex-shrink-0">
                                            <span className="material-symbols-outlined text-[22px]">cancel</span>
                                        </div>
                                        <div className="space-y-1.5 flex-1 min-w-0">
                                            <h3 className="font-bold text-red-800 dark:text-red-300 text-sm md:text-base">
                                                {isAr ? 'تم رفض اعتماد الفعالية من إدارة المنصة' : 'Event Submission Rejected by Admins'}
                                            </h3>
                                            <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed font-semibold">
                                                <span className="font-bold">{isAr ? 'سبب الرفض: ' : 'Reason for rejection: '}</span>
                                                {isAr 
                                                    ? (activeEditEvent?.rejectionReasonAr || activeEditEvent?.rejectionReason || 'يرجى مراجعة وتعديل بيانات الفعالية وإرفاق التراخيص المطلوبة قبل إعادة الإرسال.')
                                                    : (activeEditEvent?.rejectionReason || activeEditEvent?.rejectionReasonAr || 'Please review the requirements and re-attach needed documents.')}
                                            </p>
                                            <p className="text-[11px] text-on-surface-variant">
                                                {isAr 
                                                    ? 'يمكنك تعديل أي بيانات ناقصة أو تصحيحها، ثم حفظ وتحديث الفعالية لإعادة إرسالها للاعتماد.'
                                                    : 'You can modify any missing fields or details, then save and update the event to resubmit.'}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* Event Title */}
                                <div className="form-group">
                                    <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                        <label className="form-label mb-0 flex items-center gap-1.5" htmlFor="ev-title">
                                            <span>{isAr ? 'عنوان الفعالية / الفرصة' : 'Opportunity Title'}</span>
                                            <span className="text-[#FF4D2E]">*</span>
                                        </label>

                                        {isFieldLocked('title') && (
                                            <span className="lock-badge">
                                                <span className="material-symbols-outlined">lock</span>
                                                {isAr ? 'مقفل' : 'Locked'}
                                            </span>
                                        )}
                                    </div>

                                    <div className="relative">
                                        <input
                                            className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 transition-all ${
                                                isFieldLocked('title')
                                                    ? 'select-none'
                                                    : ''
                                            }`}
                                            id="ev-title"
                                            name="title"
                                            type="text"
                                            disabled={isFieldLocked('title')}
                                            readOnly={isFieldLocked('title')}
                                            value={formData.title}
                                            onChange={e => handleInputChange('title', e.target.value)}
                                            placeholder={isAr ? 'مثال: هاكاثون الابتكار العالمي للذكاء الاصطناعي' : 'e.g. Global AI Innovation Challenge'}
                                            required
                                        />
                                    </div>
                                </div>

                                {/* Category & Location & Capacity */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {/* Category Selector */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0" htmlFor="ev-type">
                                                {isAr ? 'تصنيف الفعالية' : 'Category'} <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                            {isFieldLocked('category') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </div>

                                        <div className="org-cat-dropdown">
                                            <button
                                                type="button"
                                                className={`org-cat-btn transition-all ${
                                                    isFieldLocked('category')
                                                        ? '!bg-surface-container/60 !border-dashed cursor-not-allowed opacity-80'
                                                        : 'hover:border-[#FF4D2E] focus:border-[#FF4D2E]'
                                                }`}
                                                id="org-category-toggle"
                                                disabled={isFieldLocked('category')}
                                                aria-haspopup="listbox"
                                                aria-expanded={catOpen}
                                                onClick={(e) => {
                                                    if (isFieldLocked('category')) return
                                                    e.stopPropagation()
                                                    setCatOpen(o => !o)
                                                }}
                                            >
                                                <div className="btn-left flex items-center gap-2">
                                                    <span className="material-symbols-outlined text-[#FF4D2E] text-[18px]">
                                                        {currentCatMeta.icon}
                                                    </span>
                                                    <span id="org-category-selected-name" className="font-semibold text-sm">
                                                        {isAr ? currentCatMeta.labelAr : currentCatMeta.labelEn}
                                                    </span>
                                                </div>
                                                {!isFieldLocked('category') && (
                                                    <span className={`material-symbols-outlined chevron-icon transition-transform duration-200 ${catOpen ? 'rotate-180' : ''}`}>
                                                        expand_more
                                                    </span>
                                                )}
                                            </button>

                                            {!isFieldLocked('category') && (
                                                <div
                                                    className="org-cat-panel bg-[var(--surface)] border border-outline-variant/60 shadow-xl rounded-xl p-1 z-50"
                                                    id="org-category-panel"
                                                    hidden={!catOpen}
                                                    role="listbox"
                                                >
                                                    {CATEGORIES.map(cat => {
                                                        const active = formData.category === cat.id
                                                        return (
                                                            <button
                                                                key={cat.id}
                                                                type="button"
                                                                className={`org-cat-item rounded-lg transition-colors ${active ? '!text-[#FF4D2E] bg-[#FF4D2E]/10 font-bold' : 'hover:bg-surface-container'}`}
                                                                role="option"
                                                                aria-selected={active}
                                                                onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    handleCategorySelect(cat.id)
                                                                }}
                                                            >
                                                                <span className="flex items-center gap-2.5">
                                                                    <span className="material-symbols-outlined text-[18px]">
                                                                        {cat.icon}
                                                                    </span>
                                                                    <span>{isAr ? cat.labelAr : cat.labelEn}</span>
                                                                </span>
                                                                {active && (
                                                                    <span className="material-symbols-outlined text-[#FF4D2E] text-[18px]">check</span>
                                                                )}
                                                            </button>
                                                        )
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Location */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0" htmlFor="ev-location">
                                                {isAr ? 'الموقع أو رابط المنصة' : 'Location / Virtual URL'} <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                        </div>
                                        <input
                                            className="form-input h-12 focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20"
                                            id="ev-location"
                                            name="location"
                                            type="text"
                                            disabled={isEnded}
                                            readOnly={isEnded}
                                            value={formData.location}
                                            onChange={e => handleInputChange('location', e.target.value)}
                                            placeholder={isAr ? 'مثال: عن بعد / الرياض، المملكة العربية السعودية' : 'e.g. Remote, Riyadh, SA or Online'}
                                        />
                                    </div>

                                    {/* الكابستي (عدد المقاعد) */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0" htmlFor="ev-capacity">
                                                {isAr ? 'الكابستي (عدد المقاعد)' : 'Capacity (Seats)'} <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                            {isFieldLocked('capacity') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none left-3 rtl:left-auto rtl:right-3">
                                                event_seat
                                            </span>
                                            <input
                                                className={`form-input h-12 !pl-11 rtl:!pr-11 rtl:!pl-4 focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                    isFieldLocked('capacity') ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                                }`}
                                                id="ev-capacity"
                                                name="capacity"
                                                type="text"
                                                inputMode="numeric"
                                                disabled={isFieldLocked('capacity')}
                                                readOnly={isFieldLocked('capacity')}
                                                value={formData.capacity}
                                                onChange={e => handleInputChange('capacity', normalizeDigits(e.target.value))}
                                                placeholder={isAr ? 'مثال: 100' : 'e.g. 100'}
                                                required
                                            />
                                        </div>
                                        {hasApplicantLocks && !isFieldLocked('capacity') && (
                                            <p className="field-hint">
                                                <span className="material-symbols-outlined text-[14px] text-emerald-600 dark:text-emerald-400">info</span>
                                                {isAr
                                                    ? `لا يمكن أن تقل الكابستي عن عدد المشاركين المقبولين حالياً (${minCapacity}).`
                                                    : `Capacity cannot be lower than the current accepted participants (${minCapacity}).`}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Dates */}
                                <div className="flex flex-col gap-5">
                                <div className="date-group">
                                    <div className="date-group__head">
                                        <span className="material-symbols-outlined date-group__icon">event</span>
                                        <div>
                                            <p className="date-group__title">{isAr ? 'مواعيد الفعالية' : 'Event Schedule'}</p>
                                            <p className="date-group__desc">{isAr ? 'متى تبدأ الفعالية ومتى تنتهي' : 'When the event starts and ends'}</p>
                                        </div>
                                    </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* تاريخ البدء */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0 flex items-center gap-1.5" htmlFor="ev-start">
                                                <span>{isAr ? 'تاريخ البدء' : 'Start Date'}</span>
                                                <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                            {isFieldLocked('startDate') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </div>

                                        <div className="relative">
                                            <input
                                                className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                    isFieldLocked('startDate')
                                                        ? 'select-none'
                                                        : ''
                                                }`}
                                                id="ev-start"
                                                name="startDate"
                                                type="date"
                                                disabled={isFieldLocked('startDate')}
                                                readOnly={isFieldLocked('startDate')}
                                                value={formData.startDate}
                                                onChange={e => handleInputChange('startDate', e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>

                                    {/* تاريخ الانتهاء */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0 flex items-center gap-1.5" htmlFor="ev-end">
                                                <span>{isAr ? 'تاريخ الانتهاء' : 'End Date'}</span>
                                                <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                            {isEnded ? (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            ) : hasApplicantLocks ? (
                                                <span className="lock-badge is-extend">
                                                    <span className="material-symbols-outlined">update</span>
                                                    {isAr ? 'مسموح بالتمديد فقط' : 'Extending only'}
                                                </span>
                                            ) : null}
                                        </div>

                                        <input
                                            className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                endDateError ? '!border-red-500 !ring-1 !ring-red-500' : ''
                                            } ${isEnded ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''}`}
                                            id="ev-end"
                                            name="endDate"
                                            type="date"
                                            disabled={isEnded}
                                            readOnly={isEnded}
                                            min={hasApplicantLocks && originalEndDate ? originalEndDate : (formData.startDate || '')}
                                            value={formData.endDate}
                                            onChange={e => handleInputChange('endDate', e.target.value)}
                                            required
                                        />

                                        {endDateError ? (
                                            <p className="text-[11px] text-red-600 dark:text-red-400 font-bold flex items-center gap-1 mt-1">
                                                <span className="material-symbols-outlined text-[14px]">error</span>
                                                {endDateError}
                                            </p>
                                        ) : hasApplicantLocks && originalEndDate ? (
                                            <p className="field-hint">
                                                <span className="material-symbols-outlined text-[14px] text-emerald-600 dark:text-emerald-400">info</span>
                                                {isAr
                                                    ? `الموعد الأصلي: ${originalEndDate} — يمكنك تمديد الموعد النهائي لمنح المتسابقين وقتاً إضافياً، ويُمنع تقصيره.`
                                                    : `Original date: ${originalEndDate} — You can extend the deadline, shortening is not allowed.`}
                                            </p>
                                        ) : null}
                                    </div>
                                </div>
                                </div>

                                <div className="date-group">
                                    <div className="date-group__head">
                                        <span className="material-symbols-outlined date-group__icon">how_to_reg</span>
                                        <div>
                                            <p className="date-group__title">{isAr ? 'فترة التسجيل' : 'Registration Window'}</p>
                                            <p className="date-group__desc">{isAr ? 'متى يُفتح باب التسجيل للمشاركين ومتى يُغلق' : 'When participants can start and stop registering'}</p>
                                        </div>
                                    </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* موعد بدء التسجيل (إجباري) → registration_start_date. With students registered
                                        the API lets it move earlier only (edit_policy.no_delay_fields). */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0" htmlFor="ev-registration-start">
                                                {isAr ? 'موعد بدء التسجيل' : 'Registration Opening Date'} <span className="text-[#FF4D2E]">*</span>
                                            </label>
                                            {isFieldLocked('registrationStartDate') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </div>
                                        <input
                                            className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                isFieldLocked('registrationStartDate') ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                            }`}
                                            id="ev-registration-start"
                                            name="registrationStartDate"
                                            type="date"
                                            disabled={isFieldLocked('registrationStartDate')}
                                            readOnly={isFieldLocked('registrationStartDate')}
                                            max={[
                                                dayBeforeIso(formData.registrationEndDate) || dayBeforeIso(formData.startDate),
                                                noDelayRegistrationStart ? activeEditEvent.registrationStartDate : '',
                                            ].filter(Boolean).sort()[0] || undefined}
                                            value={formData.registrationStartDate}
                                            onChange={e => handleInputChange('registrationStartDate', e.target.value)}
                                        />
                                        {registrationAlreadyOpened && !isLive && (
                                            <p className="field-hint">
                                                <span className="material-symbols-outlined text-[14px]">info</span>
                                                {isAr
                                                    ? 'باب التسجيل مفتوح ويوجد مسجّلون، لذلك لا يمكن تغيير موعد بدئه.'
                                                    : 'Registration is open and students have registered, so its opening date can no longer change.'}
                                            </p>
                                        )}
                                        {!isFieldLocked('registrationStartDate') && (
                                            <p className="field-hint">
                                                <span className="material-symbols-outlined text-[14px]">info</span>
                                                {noDelayRegistrationStart
                                                    ? (isAr
                                                        ? 'يوجد مسجّلون: يمكن تقديم موعد بدء التسجيل فقط، لا تأخيره.'
                                                        : 'Students already registered: the opening date can only move earlier.')
                                                    : (isAr
                                                        ? 'إجباري — يحدد متى يفتح زر التسجيل رسمياً للطلاب قبل انطلاق الفعالية.'
                                                        : 'Required — Specifies the official date when registrations open for participants.')}
                                            </p>
                                        )}
                                    </div>

                                    {/* تاريخ إغلاق التسجيل */}
                                    <div className="form-group">
                                        <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                            <label className="form-label mb-0" htmlFor="ev-registration-end">
                                                {isAr ? 'تاريخ إغلاق التسجيل' : 'Registration Closing Date'}
                                            </label>
                                            {isFieldLocked('registrationEndDate') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </div>
                                        <input
                                            className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                isFieldLocked('registrationEndDate') ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                            }`}
                                            id="ev-registration-end"
                                            name="registrationEndDate"
                                            type="date"
                                            disabled={isFieldLocked('registrationEndDate')}
                                            readOnly={isFieldLocked('registrationEndDate')}
                                            min={[formData.registrationStartDate, originalDeadline].filter(Boolean).sort().pop() || undefined}
                                            max={dayBeforeIso(formData.startDate)}
                                            value={formData.registrationEndDate}
                                            onChange={e => handleInputChange('registrationEndDate', e.target.value)}
                                        />
                                        {!isFieldLocked('registrationEndDate') && (
                                            <p className="field-hint">
                                                <span className="material-symbols-outlined text-[14px]">info</span>
                                                {originalDeadline
                                                    ? (isAr
                                                        ? `يوجد مسجّلون: يمكن تمديد موعد الإغلاق فقط، لا تقديمه عن ${originalDeadline}.`
                                                        : `Students already registered: the deadline can only move later than ${originalDeadline}.`)
                                                    : (isAr
                                                        ? 'اختياري — يجب أن يكون قبل تاريخ بدء الفعالية، وإن لم تُحدَّد يُقفل التسجيل تلقائياً مع بداية الفعالية.'
                                                        : 'Optional — must be before the event start date; closes automatically at event start if left empty.')}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                </div>
                                </div>

                                {/* Description */}
                                <div className="form-group">
                                    <label className="form-label" htmlFor="ev-desc">
                                        {isAr ? 'الوصف ومخرجات الفعالية' : 'Description & Outcomes'} <span className="text-[#FF4D2E]">*</span>
                                    </label>
                                    <textarea
                                        className={`form-textarea focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                            isEnded ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                        }`}
                                        id="ev-desc"
                                        name="description"
                                        rows={4}
                                        disabled={isEnded}
                                        readOnly={isEnded}
                                        value={formData.description}
                                        onChange={e => handleInputChange('description', e.target.value)}
                                        placeholder={isAr ? 'صف أهداف الفعالية، الأجندة، والمشروع أو المهارات المتوقعة...' : 'Describe the challenge, agenda, and what participants will build or learn.'}
                                        required
                                    />
                                </div>

                                {/* Requirements */}
                                <div className="form-group">
                                    <label className="form-label" htmlFor="ev-cond">
                                        {isAr ? 'الشروط والمتطلبات' : 'Requirements / Conditions'}
                                    </label>
                                    <textarea
                                        className={`form-textarea focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                            isEnded ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                        }`}
                                        id="ev-cond"
                                        name="requirements"
                                        rows={3}
                                        disabled={isEnded}
                                        readOnly={isEnded}
                                        value={formData.requirements}
                                        onChange={e => handleInputChange('requirements', e.target.value)}
                                        placeholder={isAr ? 'المهارات المطلوبة، الأجهزة والبرمجيات، شروط التأهل...' : 'Eligibility, required skills, tools, hardware...'}
                                    />
                                </div>

                                {/* ========================================================
                                    قسم المسابقات الخاص (COMPETITION ONLY SECTION)
                                   ======================================================== */}
                                {isComp && (
                                    <div className="flex flex-col gap-6">
                                        {/* حقل الجائزة */}
                                        <div className="form-group">
                                            <label className="form-label" htmlFor="ev-prize">
                                                {isAr ? 'الجوائز والمكافآت' : 'Prize / Scholarship'}
                                            </label>
                                            <input
                                                className={`form-input focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                    isEnded ? '!bg-surface-container/60 cursor-not-allowed opacity-80' : ''
                                                }`}
                                                id="ev-prize"
                                                name="prize"
                                                type="text"
                                                disabled={isEnded}
                                                readOnly={isEnded}
                                                value={formData.prize}
                                                onChange={e => handleInputChange('prize', e.target.value)}
                                                placeholder={isAr ? 'مثال: 50,000 ريال جوائز نقدية + فرص احتضان' : 'e.g. $10,000 Prize Pool + Mentorship'}
                                            />
                                        </div>

                                        {/* كرت إعدادات نوع المشاركة */}
                                        <div className="form-panel p-5 md:p-6 space-y-6 transition-all duration-300">
                                            <div className="date-group__head justify-between">
                                                <div className="flex items-center gap-[10px]">
                                                    <span className="material-symbols-outlined date-group__icon">how_to_reg</span>
                                                    <div>
                                                        <p className="date-group__title">{isAr ? 'إعدادات المشاركة' : 'Participation Settings'}</p>
                                                        <p className="date-group__desc">{isAr ? 'حدد كيفية تسجيل المتنافسين (فردي / فريق / كلاهما)' : 'Configure how competitors register for this challenge'}</p>
                                                    </div>
                                                </div>
                                                {isFieldLocked('participationType') && (
                                                    <span className="lock-badge">
                                                        <span className="material-symbols-outlined">lock</span>
                                                        {isAr ? 'مقفل' : 'Locked'}
                                                    </span>
                                                )}
                                            </div>

                                            {/* اختيار نوع المشاركة */}
                                            <div className="form-group space-y-2">
                                                <label className="form-label">
                                                    {isAr ? 'نوع المشاركة' : 'Participation Type'} <span className="text-[#FF4D2E]">*</span>
                                                </label>

                                                {/* بطاقات الخيارات الثلاثة */}
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                                                    {PARTICIPATION_OPTIONS.map((opt) => {
                                                        const isSelected = formData.participationType === opt.value
                                                        const locked = isFieldLocked('participationType')

                                                        return (
                                                            <button
                                                                key={opt.value}
                                                                type="button"
                                                                disabled={locked}
                                                                onClick={() => handleParticipationSelect(opt.value)}
                                                                className={`relative flex flex-col p-4 rounded-xl border text-start transition-all duration-200 ${
                                                                    locked
                                                                        ? isSelected
                                                                            ? 'border-amber-500/60 bg-amber-500/10 shadow-sm cursor-not-allowed opacity-90'
                                                                            : 'border-outline-variant/40 bg-surface-container/40 opacity-40 cursor-not-allowed'
                                                                        : isSelected
                                                                        ? 'border-[#FF4D2E] bg-[#FF4D2E]/10 dark:bg-[#FF4D2E]/15 shadow-sm ring-2 ring-[#FF4D2E]/30 cursor-pointer'
                                                                        : 'border-outline-variant/60 bg-[var(--surface)] hover:border-[#FF4D2E]/50 hover:bg-surface-container cursor-pointer'
                                                                }`}
                                                            >
                                                                <div className="flex items-center justify-between w-full mb-2">
                                                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                                                                        isSelected
                                                                            ? (locked ? 'bg-amber-500 text-white' : 'bg-[#FF4D2E] text-white shadow-sm shadow-[#FF4D2E]/30')
                                                                            : 'bg-surface-container-high text-on-surface-variant'
                                                                    }`}>
                                                                        <span className="material-symbols-outlined text-[20px]">{opt.icon}</span>
                                                                    </div>

                                                                    <span className={`material-symbols-outlined text-[22px] transition-colors ${
                                                                        isSelected
                                                                            ? (locked ? 'text-amber-600 dark:text-amber-400' : 'text-[#FF4D2E]')
                                                                            : 'text-outline/40'
                                                                    }`}>
                                                                        {locked && isSelected ? 'lock' : isSelected ? 'check_circle' : 'radio_button_unchecked'}
                                                                    </span>
                                                                </div>

                                                                <span className="font-bold text-sm text-on-surface">
                                                                    {isAr ? opt.titleAr : opt.titleEn}
                                                                </span>
                                                                <span className="text-[11px] font-semibold text-[#FF4D2E] mt-0.5">
                                                                    {isAr ? opt.badgeAr : opt.badgeEn}
                                                                </span>
                                                                <span className="text-[11px] text-on-surface-variant mt-1.5 leading-snug">
                                                                    {isAr ? opt.subAr : opt.subEn}
                                                                </span>
                                                            </button>
                                                        )
                                                    })}
                                                </div>
                                            </div>

                                            {/* حقول حجم الفريق */}
                                            {(formData.participationType === 'Team Only' || formData.participationType === 'Both / Solo & Team') && (
                                                <div className="rounded-xl border border-outline-variant/50 bg-[var(--surface)] p-4 md:p-5 space-y-4 animate-[fadeIn_0.25s_ease-out]">
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <p className="date-group__title">{isAr ? 'حجم الفريق' : 'Team Size'}</p>
                                                            <p className="date-group__desc">
                                                                {isAr
                                                                    ? 'الحد الأدنى والأقصى لأعضاء كل فريق مسجل'
                                                                    : 'Minimum and maximum members per registered team'}
                                                            </p>
                                                        </div>

                                                        {isFieldLocked('minTeamSize') && (
                                                            <span className="lock-badge">
                                                                <span className="material-symbols-outlined">lock</span>
                                                                {isAr ? 'مقفل' : 'Locked'}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                        {/* الحد الأدنى لأعضاء الفريق */}
                                                        <div className="form-group">
                                                            <label className="form-label" htmlFor="ev-minTeamSize">
                                                                {isAr ? 'الحد الأدنى لأعضاء الفريق' : 'Minimum Team Members'} <span className="text-[#FF4D2E]">*</span>
                                                            </label>
                                                            <div className="relative">
                                                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none left-3 rtl:left-auto rtl:right-3">
                                                                    group
                                                                </span>
                                                                <input
                                                                    className={`form-input !pl-11 rtl:!pr-11 rtl:!pl-4 focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                                        isFieldLocked('minTeamSize')
                                                                            ? 'select-none'
                                                                            : ''
                                                                    }`}
                                                                    id="ev-minTeamSize"
                                                                    name="minTeamSize"
                                                                    type="text"
                                                                    inputMode="numeric"
                                                                    disabled={isFieldLocked('minTeamSize')}
                                                                    readOnly={isFieldLocked('minTeamSize')}
                                                                    value={formData.minTeamSize}
                                                                    onChange={e => {
                                                                        const cleaned = normalizeDigits(e.target.value)
                                                                        handleInputChange('minTeamSize', cleaned)
                                                                    }}
                                                                    placeholder={isAr ? 'على الأقل عضوين (مثال: 2)' : 'Min. 2 members (e.g. 2)'}
                                                                    required
                                                                />
                                                            </div>
                                                        </div>

                                                        {/* الحد الأقصى لأعضاء الفريق */}
                                                        <div className="form-group">
                                                            <label className="form-label" htmlFor="ev-maxTeamSize">
                                                                {isAr ? 'الحد الأقصى لأعضاء الفريق' : 'Maximum Team Members'} <span className="text-[#FF4D2E]">*</span>
                                                            </label>
                                                            <div className="relative">
                                                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none left-3 rtl:left-auto rtl:right-3">
                                                                    person_add
                                                                </span>
                                                                <input
                                                                    className={`form-input !pl-11 rtl:!pr-11 rtl:!pl-4 focus:!border-[#FF4D2E] focus:!ring-2 focus:!ring-[#FF4D2E]/20 ${
                                                                        isFieldLocked('maxTeamSize')
                                                                            ? 'select-none'
                                                                            : ''
                                                                    }`}
                                                                    id="ev-maxTeamSize"
                                                                    name="maxTeamSize"
                                                                    type="text"
                                                                    inputMode="numeric"
                                                                    disabled={isFieldLocked('maxTeamSize')}
                                                                    readOnly={isFieldLocked('maxTeamSize')}
                                                                    value={formData.maxTeamSize}
                                                                    onChange={e => {
                                                                        const cleaned = normalizeDigits(e.target.value)
                                                                        handleInputChange('maxTeamSize', cleaned)
                                                                    }}
                                                                    placeholder={isAr ? 'مثال: 4 أو 5' : 'e.g. 4 or 5'}
                                                                    required
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {formData.participationType === 'Both / Solo & Team' && !hasApplicantLocks && (
                                                        <p className="field-hint">
                                                            <span className="material-symbols-outlined">info</span>
                                                            {isAr
                                                                ? 'التسجيل الفردي متاح تلقائياً، وهذا النطاق يحدد حجم الفرق فقط.'
                                                                : 'Solo participation is allowed automatically; this range applies to teams only.'}
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            {/* تنبيه عند اختيار Solo Only */}
                                            {formData.participationType === 'Solo Only' && (
                                                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/15 p-4 flex items-start gap-3 animate-[fadeIn_0.25s_ease-out]">
                                                    <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-[20px] flex-shrink-0 mt-0.5">
                                                        person
                                                    </span>
                                                    <div className="text-xs text-on-surface-variant space-y-1 leading-relaxed">
                                                        <span className="font-bold text-on-surface block">
                                                            {isAr ? 'تم تحديد المسابقة كفردية فقط (Solo Only)' : 'Solo Only Mode Selected'}
                                                        </span>
                                                        <p>
                                                            {isAr
                                                                ? 'حقول حجم الفريق محجوبة تلقائياً لأن التسجيل فردي حصرياً ولا يتطلب تشكيل فرق.'
                                                                : 'Team size fields are hidden because this challenge is designated solely for individual contenders.'}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Cover Image Upload */}
                                <div className="form-group">
                                    <div className="flex items-center justify-between mb-1 min-h-[28px]">
                                        <label className="form-label mb-0" htmlFor="ev-cover">
                                            {isAr ? 'صورة الغلاف' : 'Cover Image'}
                                        </label>
                                        {isEnded ? (
                                            <span className="lock-badge">
                                                <span className="material-symbols-outlined text-[12px]">lock</span>
                                                {isAr ? 'مقفل' : 'Locked'}
                                            </span>
                                        ) : null}
                                    </div>
                                    <label className={`upload-dropzone ${isEnded ? 'cursor-not-allowed opacity-80' : 'hover:border-[#FF4D2E]'}`} htmlFor="ev-cover">
                                        <span className="upload-dropzone__icon !text-[#FF4D2E] !bg-[#FF4D2E]/10">
                                            <span className="material-symbols-outlined">{isEnded ? 'image' : 'upload'}</span>
                                        </span>
                                        <p className="upload-dropzone__label" id="ev-cover-label">
                                            {coverName ?? (isAr ? 'اسحب الصورة هنا أو اضغط للاختيار' : 'Drag and drop, or click to upload cover image')}
                                        </p>
                                        <span className="upload-dropzone__hint">{isAr ? 'PNG أو JPG أو WEBP (بحد أقصى 5 ميجابايت)' : 'PNG, JPG or WEBP (max. 5MB)'}</span>
                                    </label>
                                    <input
                                        accept="image/png,image/jpeg,image/webp"
                                        className="sr-only"
                                        id="ev-cover"
                                        name="cover"
                                        type="file"
                                        disabled={isEnded}
                                        onChange={e => {
                                            if (isEnded) return
                                            const file = e.target.files?.[0]
                                            // ملف غير مقبول: نرفضه ونبقي الصورة السابقة كما هي
                                            if (file && (!COVER_TYPES.includes(file.type) || file.size > COVER_MAX_BYTES)) {
                                                e.target.value = ''
                                                toast(
                                                    !COVER_TYPES.includes(file.type)
                                                        ? (isAr ? 'الصيغ المسموحة لصورة الغلاف: PNG أو JPG أو WEBP' : 'Cover image must be PNG, JPG or WEBP')
                                                        : (isAr ? 'حجم صورة الغلاف يجب ألا يتجاوز 5 ميجابايت' : 'Cover image must be 5MB or smaller'),
                                                    'error'
                                                )
                                                return
                                            }
                                            if (!file) return
                                            const name = file?.name ?? null
                                            coverFileRef.current = file || null
                                            setCoverName(name)
                                            if (name) {
                                                handleInputChange('coverName', name)
                                            }
                                        }}
                                    />
                                </div>
                            </section>

                            {/* STEP 2: Review Event Details */}
                            <section className={step === 2 ? 'flex flex-col gap-5 fade-in' : 'hidden'}>
                                <div>
                                    <h3 className="font-headline-lg text-title-lg text-on-surface mb-1">
                                        {isEnded
                                            ? (isAr ? 'ملخص ومراجعة بيانات الفعالية المنتهية' : 'Ended Event Summary')
                                            : isEditMode
                                            ? (isAr ? 'مراجعة التعديلات قبل الحفظ النهائي' : 'Review changes before saving')
                                            : (isAr ? 'مراجعة وتأكيد بيانات الفعالية' : 'Review your event details')}
                                    </h3>
                                    <p className="text-sm text-on-surface-variant">
                                        {isEnded
                                            ? (isAr ? 'عرض تفاصيل الفعالية المسجلة في النظام.' : 'Viewing event record details for reporting.')
                                            : (isAr ? 'تأكد من صحة التعديلات قبل اعتماد التحديثات رسمياً.' : 'Check the details below before saving.')}
                                    </p>
                                </div>

                                <dl className="grid grid-cols-1 md:grid-cols-2 gap-4" id="wizard-review">
                                    {/* Event Title */}
                                    <div className="review-card">
                                        <dt className="review-label flex items-center justify-between">
                                            <span>{isAr ? 'عنوان الفعالية' : 'Event Title'}</span>
                                            {isFieldLocked('title') && (
                                                <span className="lock-badge">
                                                    <span className="material-symbols-outlined text-[12px]">lock</span>
                                                    {isAr ? 'مقفل' : 'Locked'}
                                                </span>
                                            )}
                                        </dt>
                                        <dd className="review-value font-bold text-base text-on-surface">
                                            {reviewData.title || (isAr ? 'غير محدد' : 'Not provided')}
                                        </dd>
                                    </div>

                                    {/* Category */}
                                    <div className="review-card">
                                        <dt className="review-label">{isAr ? 'التصنيف' : 'Category'}</dt>
                                        <dd className="review-value flex items-center gap-1.5 font-semibold text-[#FF4D2E]">
                                            <span className="material-symbols-outlined text-[18px]">
                                                {currentCatMeta.icon}
                                            </span>
                                            {isAr ? currentCatMeta.labelAr : currentCatMeta.labelEn}
                                        </dd>
                                    </div>

                                    {/* Location */}
                                    <div className="review-card">
                                        <dt className="review-label">{isAr ? 'الموقع' : 'Location'}</dt>
                                        <dd className="review-value">
                                            {reviewData.location || (isAr ? 'عن بعد / غير محدد' : 'Remote / Not provided')}
                                        </dd>
                                    </div>

                                    {/* Schedule */}
                                    <div className="review-card">
                                        <dt className="review-label">{isAr ? 'مواعيد الفعالية' : 'Event Schedule'}</dt>
                                        <dd className="review-value">
                                            <span dir="ltr">{reviewData.startDate} → {reviewData.endDate}</span>
                                        </dd>
                                    </div>

                                    {/* Registration window */}
                                    <div className="review-card">
                                        <dt className="review-label">{isAr ? 'فترة التسجيل' : 'Registration Window'}</dt>
                                        <dd className="review-value">
                                            {reviewData.registrationEndDate ? (
                                                <span dir="ltr">{reviewData.registrationStartDate || '—'} → {reviewData.registrationEndDate}</span>
                                            ) : (
                                                <>
                                                    <span dir="ltr">{reviewData.registrationStartDate || '—'}</span>
                                                    {isAr ? ' ← حتى بدء الفعالية' : ' → until event start'}
                                                </>
                                            )}
                                        </dd>
                                    </div>

                                    {/* Capacity */}
                                    <div className="review-card">
                                        <dt className="review-label">{isAr ? 'الكابستي (عدد المقاعد)' : 'Capacity (Seats)'}</dt>
                                        <dd className="review-value font-bold">
                                            {reviewData.capacity || (isAr ? 'غير محدد' : 'Not provided')}
                                        </dd>
                                    </div>

                                    {/* Competition-specific details in Review */}
                                    {isComp && (
                                        <>
                                            <div className="review-card">
                                                <dt className="review-label flex items-center justify-between">
                                                    <span>{isAr ? 'نوع المشاركة' : 'Participation Type'}</span>
                                                    {isFieldLocked('participationType') && (
                                                        <span className="lock-badge">
                                                            <span className="material-symbols-outlined text-[12px]">lock</span>
                                                            {isAr ? 'مقفل' : 'Locked'}
                                                        </span>
                                                    )}
                                                </dt>
                                                <dd className="review-value">
                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FF4D2E] text-white">
                                                        <span className="material-symbols-outlined text-[15px]">
                                                            {reviewData.participationType === 'Solo Only' ? 'person' : reviewData.participationType === 'Team Only' ? 'groups' : 'join_inner'}
                                                        </span>
                                                        {isAr 
                                                            ? (reviewData.participationType === 'Solo Only' ? 'مشاركة فردية فقط' : reviewData.participationType === 'Team Only' ? 'مشاركة فرق فقط' : 'للأفراد والفرق معاً')
                                                            : (reviewData.participationType || 'Both / Solo & Team')}
                                                    </span>
                                                </dd>
                                            </div>

                                            {reviewData.participationType !== 'Solo Only' ? (
                                                <div className="review-card">
                                                    <dt className="review-label flex items-center justify-between">
                                                        <span>{isAr ? 'سعة الفريق' : 'Team Size Boundaries'}</span>
                                                        {isFieldLocked('minTeamSize') && (
                                                            <span className="lock-badge">
                                                                <span className="material-symbols-outlined text-[12px]">lock</span>
                                                                {isAr ? 'مقفل' : 'Locked'}
                                                            </span>
                                                        )}
                                                    </dt>
                                                    <dd className="review-value font-semibold">
                                                        {isAr
                                                            ? `من ${reviewData.minTeamSize || 2} إلى ${reviewData.maxTeamSize || 4} أعضاء`
                                                            : `${reviewData.minTeamSize || 2} - ${reviewData.maxTeamSize || 4} members`}
                                                        {reviewData.participationType === 'Both / Solo & Team' && (
                                                            <span className="block text-[11px] text-on-surface-variant font-normal mt-0.5">
                                                                {isAr ? '(مع إتاحة المشاركة الفردية تلقائياً للمتسابقين)' : '(Solo participation is also allowed)'}
                                                            </span>
                                                        )}
                                                    </dd>
                                                </div>
                                            ) : (
                                                <div className="review-card">
                                                    <dt className="review-label">{isAr ? 'حجم الفريق' : 'Team Size'}</dt>
                                                    <dd className="review-value">
                                                        {isAr ? 'مشاركة فردية (بدون فرق)' : 'Individual only (No teams)'}
                                                    </dd>
                                                </div>
                                            )}

                                            <div className="review-card col-span-1 md:col-span-2">
                                                <dt className="review-label">{isAr ? 'الجوائز والمكافآت' : 'Prize / Scholarship'}</dt>
                                                <dd className="review-value">
                                                    {reviewData.prize || (isAr ? 'لا توجد جوائز محددة' : 'Not specified')}
                                                </dd>
                                            </div>
                                        </>
                                    )}

                                    {/* Description */}
                                    <div className="review-card col-span-1 md:col-span-2">
                                        <dt className="review-label">{isAr ? 'الوصف ومخرجات الفعالية' : 'Description & Outcomes'}</dt>
                                        <dd className="review-value whitespace-pre-line text-xs leading-relaxed">
                                            {reviewData.description}
                                        </dd>
                                    </div>

                                    {/* Requirements */}
                                    {reviewData.requirements && (
                                        <div className="review-card col-span-1 md:col-span-2">
                                            <dt className="review-label">{isAr ? 'المتطلبات والشروط' : 'Requirements'}</dt>
                                            <dd className="review-value whitespace-pre-line text-xs leading-relaxed">
                                                {reviewData.requirements}
                                            </dd>
                                        </div>
                                    )}
                                </dl>
                            </section>

                            {/* STEP 3: Publish / Save Confirmation */}
                            <section className={step === 3 ? 'flex flex-col items-center gap-3 py-6 text-center fade-in' : 'hidden'}>
                                <div className="publish-success-card">
                                    <div className="publish-icon animate-[bounce_0.6s_ease-out]">
                                        <span className="material-symbols-outlined text-[36px]">
                                            {isEnded ? 'task_alt' : isEditMode ? 'published_with_changes' : 'task_alt'}
                                        </span>
                                    </div>
                                    <h3 className="font-headline-lg text-title-lg text-on-surface">
                                        {isEnded
                                            ? (isAr ? 'الفعالية منتهية' : 'Event Concluded')
                                            : isRejected
                                            ? (isAr ? 'جاهز لإعادة الإرسال للمراجعة' : 'Ready to Resubmit for Review')
                                            : isEditMode
                                            ? (isAr ? 'جاهز لحفظ التعديلات' : 'Ready to Save Updates')
                                            : (isAr ? 'جاهز للإرسال والمراجعة' : 'Ready to Submit for Approval')}
                                    </h3>
                                    <p className="text-sm text-on-surface-variant max-w-md mx-auto leading-relaxed">
                                        {isEnded
                                            ? (isAr
                                                ? 'هذه الفعالية مكتملة في سجلات النظام، ويمكنك إصدار الشهادات والاطلاع على الإحصائيات الشاملة.'
                                                : 'This event has concluded. You can issue certificates and view participant metrics.')
                                            : isRejected
                                            ? (isAr
                                                ? 'ستُحفظ التصحيحات وتعود الفعالية لفريق EVENTIFY لمراجعتها من جديد، وتصبح حالتها "معلق" حتى يصدر القرار.'
                                                : 'Your fixes will be saved and the event goes back to the EVENTIFY review team. Its status will be "Pending" until they decide.')
                                            : isPending
                                            ? (isAr
                                                ? 'ستُحفظ التعديلات وتبقى الفعالية بانتظار اعتماد فريق EVENTIFY، ولن تظهر للمشاركين قبل الاعتماد.'
                                                : 'Your changes will be saved. The event stays pending EVENTIFY approval and is not visible to participants yet.')
                                            : isEditMode
                                            ? (isAr
                                                ? 'سيتم تحديث تفاصيل الفعالية وتطبيق التغييرات مباشرة للمنظمة والمشاركين.'
                                                : 'Your changes will be saved and applied directly to the event.')
                                            : (isAr
                                                ? 'سيتم إرسال الفعالية وإعدادات المشاركة المحددة إلى مسؤولي منصة EVENTIFY لمراجعتها واعتماد ظهورها لجميع المشاركين.'
                                                : 'Publishing sends the event to the EVENTIFY review team. You will receive a notification once it is approved and live for participants.')}
                                    </p>
                                </div>
                            </section>

                            {/* Action Bar */}
                            <div className="wizard-actions flex items-center justify-between pt-6 border-t border-outline-variant/30 flex-wrap gap-3">
                                <Link className="wizard-cancel-link hover:text-[#FF4D2E]" to="/org/opportunities">
                                    {isAr ? 'إلغاء والعودة' : 'Cancel'}
                                </Link>

                                <div className="flex items-center gap-3">
                                    {step > 1 && (
                                        <button
                                            className="btn-secondary px-5 py-2.5 rounded-xl border border-outline-variant/60 font-semibold text-sm hover:bg-surface-container"
                                            id="wizard-back"
                                            type="button"
                                            onClick={() => goTo(step - 1)}
                                        >
                                            {isAr ? 'السابق' : 'Back'}
                                        </button>
                                    )}

                                    {(!isEditMode || isDraft) && !isEnded && (
                                        <button
                                            className="btn-secondary px-5 py-2.5 rounded-xl border border-outline-variant/60 font-semibold text-sm hover:bg-surface-container"
                                            id="wizard-draft"
                                            type="button"
                                            disabled={publishing}
                                            onClick={() => {
                                                if (!formData.title.trim() || !formData.description.trim()) {
                                                    toast(isAr ? 'المسودة تحتاج عنواناً ووصفاً على الأقل' : 'A draft needs at least a title and a description', 'error')
                                                    return
                                                }
                                                handlePublish('draft')
                                            }}
                                        >
                                            {isAr ? 'حفظ كمسودة' : 'Save Draft'}
                                        </button>
                                    )}

                                    {step < 3 && (
                                        <button
                                            className="btn-primary !bg-[#FF4D2E] hover:!bg-[#e23b1c] text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-[#FF4D2E]/25 transition-all min-w-[120px]"
                                            id="wizard-next"
                                            type="button"
                                            onClick={handleNext}
                                        >
                                            {step === 2
                                                ? (isEnded ? (isAr ? 'متابعة إلى الملخص' : 'Continue to summary') : isEditMode ? (isAr ? 'متابعة وتأكيد الحفظ' : 'Continue to save') : (isAr ? 'متابعة إلى النشر' : 'Continue to publish'))
                                                : (isAr ? 'التالي' : 'Next')}
                                        </button>
                                    )}

                                    {step === 3 && (
                                        isEnded ? (
                                            <button
                                                className="btn-secondary opacity-60 cursor-not-allowed px-6 py-2.5 rounded-xl font-bold text-sm"
                                                type="button"
                                                disabled
                                            >
                                                {isAr ? 'الفعالية منتهية (عرض فقط)' : 'Ended (View Only)'}
                                            </button>
                                        ) : (
                                            <button
                                                className="btn-primary !bg-[#FF4D2E] hover:!bg-[#e23b1c] text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-[#FF4D2E]/25 transition-all min-w-[140px] disabled:opacity-50"
                                                id="wizard-publish"
                                                type="button"
                                                disabled={publishing}
                                                onClick={() => handlePublish('submit')}
                                            >
                                                {publishing
                                                    ? (isAr ? 'جارِ الحفظ...' : 'Saving...')
                                                    : (isRejected
                                                        ? (isAr ? 'حفظ وإعادة الإرسال للمراجعة' : 'Save & Resubmit for Review')
                                                        : isEditMode && !isDraft
                                                        ? (isAr ? 'حفظ وتحديث الفعالية' : 'Save & Update Event')
                                                        : (isAr ? 'إرسال للاعتماد' : 'Submit for Review'))}
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                </main>
            </div>
        </>
    )
}
