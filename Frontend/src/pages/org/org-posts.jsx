import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import { toast } from '../../utils/toast.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import { loadOrgOpportunities } from './org-events-api.js'
import { orgInitials } from '../../components/org/orgFormat.js'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'

// Our Organization's initial posts (Bilingual)
const SEED_OWN_POSTS = [
    {
        id: 'post-1',
        type: 'opportunity',
        typeLabel: { en: 'New Competition', ar: 'مسابقة جديدة' },
        badgeColor: 'bg-primary/10 text-primary border-primary/20',
        title: {
            en: 'Registration for the Global AI Innovation Challenge is officially open!',
            ar: 'بدء التسجيل رسمياً في تحدي الابتكار العالمي للذكاء الاصطناعي 2026!'
        },
        body: {
            en: 'We invite teams of 2-4 members to compete for over $10,000 in prizes with hands-on mentorship from industry experts. Apply before deadline.',
            ar: 'ندعو الفرق من 2 إلى 4 أعضاء للمنافسة على جوائز تتجاوز 10,000 دولار مع جلسات توجيه وإرشاد من كبار الخبراء. سارعوا بالتقديم قبل اكتمال المقاعد.'
        },
        linkedEvent: { en: 'Global AI Innovation Challenge 2026', ar: 'تحدي الابتكار العالمي بالذكاء الاصطناعي 2026' },
        meta: { en: '2 hours ago • Published', ar: 'منذ ساعتين • منشور رسمياً' },
        image: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80',
    },
    {
        id: 'post-2',
        type: 'reminder',
        typeLabel: { en: 'Deadline Reminder', ar: 'تذكير بالموعد النهائي' },
        badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        title: {
            en: 'Final reminder: Team submissions close this Friday',
            ar: 'التنبيه الأخير: إغلاق تسليم مشاركات الفرق مساء الجمعة'
        },
        body: {
            en: 'Make sure your team roster is fully completed and submitted for review before Friday 11:59 PM.',
            ar: 'يرجى التأكد من اكتمال تشكيلة الفريق وإرسال ملفات المشاركة للمراجعة قبل موعد الإغلاق في منتصف ليل الجمعة.'
        },
        linkedEvent: { en: 'Global AI Innovation Challenge 2026', ar: 'تحدي الابتكار العالمي بالذكاء الاصطناعي 2026' },
        meta: { en: '1 day ago • Published', ar: 'منذ يوم • منشور' },
        image: null,
    },
    {
        id: 'post-3',
        type: 'results',
        typeLabel: { en: 'Results & Wrap-up', ar: 'إعلان نتائج وتكريم' },
        badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        title: {
            en: 'Certificates of completion released for all DevOps Masterclass attendees',
            ar: 'إصدار شهادات الإتمام المعتمدة لجميع حضور معسكر الـ DevOps'
        },
        body: {
            en: 'All participating students can now download their verified certificates directly from their dashboard.',
            ar: 'أصبح بإمكان جميع الطلبة المشاركين تحميل شهاداتهم المعتمدة مباشرة من لوحة التحكم في صفحة فعالياتي.'
        },
        linkedEvent: null,
        meta: { en: '6 days ago • Completed', ar: 'منذ 6 أيام • مكتمل' },
        image: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80',
    }
]

// Posts from partner organizations (Bilingual)
const PARTNER_POSTS = [
    {
        id: 'partner-1',
        org: { en: 'GreenFuture Initiative', ar: 'مبادرة مستقبل أخضر' },
        orgType: { en: 'Sustainability NGO', ar: 'مؤسسة بيئية غير ربحية' },
        verified: true,
        typeLabel: { en: 'Community Challenge', ar: 'تحدي مجتمعي' },
        badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        title: {
            en: 'National Student Green Energy & Tree Planting Challenge',
            ar: 'التحدي الطلابي الوطني للطاقة المتجددة وتشجير الجامعات'
        },
        body: {
            en: 'Join our universities network this Friday to plant 300 trees and compete for the most innovative green campus project.',
            ar: 'انضموا لشبكة الجامعات الشريكة هذا الأسبوع للمنافسة على أفضل مشروع مستدام وتوزيع جوائز للفرق الأكثر نشاطاً.'
        },
        meta: { en: '3 hours ago • Public Announcement', ar: 'منذ 3 ساعات • إعلان عام' },
        linkedEvent: { en: 'Green Campus Hackathon', ar: 'هاكاثون الحرم الجامعي الأخضر' },
        image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 'partner-2',
        org: { en: 'City Tech Hub', ar: 'مركز المدينة التكنولوجي' },
        orgType: { en: 'Startup Incubator', ar: 'حاضنة أعمال وشركات ناشئة' },
        verified: true,
        typeLabel: { en: 'Bootcamp & Incubation', ar: 'معسكر تدريب واحتضان' },
        badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
        title: {
            en: 'Startup Bootcamp 2026 registration is now open',
            ar: 'بدء استقبال طلبات معسكر رواد الأعمال 2026'
        },
        body: {
            en: 'Students can now register for our 4-week pre-seed incubator program with direct access to venture capitalists and angel mentors.',
            ar: 'متاح الآن للطلبة وأصحاب الأفكار الريادية التسجيل في معسكر بناء النماذج الأولية مع فرصة الحصول على تمويل مبدئي.'
        },
        meta: { en: 'Yesterday • Registration Open', ar: 'أمس • التسجيل متاح' },
        linkedEvent: { en: 'Startup Sprint 2026', ar: 'تحدي الشركات الناشئة 2026' },
        image: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 'partner-3',
        org: { en: 'Creative Minds Design Studio', ar: 'استوديو العقول المبدعة' },
        orgType: { en: 'Design Agency', ar: 'استوديو تصميم وابتكار' },
        verified: true,
        typeLabel: { en: 'Results Announcement', ar: 'إعلان نتائج' },
        badgeColor: 'bg-primary/10 text-primary border-primary/20',
        title: {
            en: 'UI/UX Design Sprint 2026 winners announced',
            ar: 'إعلان الفائزين في تحدي تصميم تجربة المستخدم 2026'
        },
        body: {
            en: 'Congratulations to Team PixelCraft for winning 1st place in the mobile interface redesign category!',
            ar: 'نبارك لفريق PixelCraft حصوله على المركز الأول في فئة إعادة تصميم واجهات وتجربة تطبيقات الهاتف الذكي.'
        },
        meta: { en: '3 days ago • Finished', ar: 'منذ 3 أيام • منتهية' },
        linkedEvent: null,
        image: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 'partner-4',
        org: { en: 'CyberShield Academy', ar: 'أكاديمية الدرع السيبراني' },
        orgType: { en: 'Security Training Center', ar: 'مركز تدريب أمن سيبراني' },
        verified: true,
        typeLabel: { en: 'Workshop Alert', ar: 'ورشة تدريبية' },
        badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        title: {
            en: 'Free preparatory hands-on lab before National CTF',
            ar: 'ورشة عمل تطبيقية مجانية قبل انطلاق مسابقة الـ CTF الوطنية'
        },
        body: {
            en: 'A 2-hour technical prep session covering reverse engineering and web exploits for registered students.',
            ar: 'جلسة تدريب مكثفة لمدة ساعتين تشرح محاور الهندسة العكسية واكتشاف الثغرات للطلبة المسجلين بالمسابقة.'
        },
        meta: { en: '5 days ago • Technical Lab', ar: 'منذ 5 أيام • تدريب تقني' },
        linkedEvent: { en: 'National Cybersecurity CTF 2026', ar: 'مسابقة الأمن السيبراني الوطنية 2026' },
        image: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=80'
    }
]

const ANNOUNCEMENT_TYPES = [
    { id: 'announcement', label: { en: '📢 General Announcement', ar: '📢 إعلان عام' }, badgeColor: 'bg-primary/10 text-primary border-primary/20' },
    { id: 'opportunity', label: { en: '🏆 New Event / Competition', ar: '🏆 مسابقة / فعالية جديدة' }, badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20' },
    { id: 'reminder', label: { en: '⏰ Deadline Reminder', ar: '⏰ تذكير بالموعد النهائي' }, badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' },
    { id: 'results', label: { en: '🎖️ Results & Awards', ar: '🎖️ إعلان نتائج وتكريم' }, badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' },
]

// "No linked event" + the organization's real events (GET /org/events), loaded in the page
const NO_EVENT_OPTION = { id: '', label: { en: 'No linked event (General update)', ar: 'بدون ربط (إعلان عام)' } }

function getLinkedEventLabel(ev, isAr, options = []) {
    if (!ev) return null
    if (typeof ev === 'object' && (ev.ar || ev.en)) return isAr ? (ev.ar || ev.en) : (ev.en || ev.ar)
    const match = options.find(o => o.id === ev || o.label.en === ev || o.label.ar === ev)
    if (match && match.id) return isAr ? match.label.ar : match.label.en
    return ev
}

const postText = (v, ar) => (v && typeof v === 'object' ? (ar ? (v.ar || v.en) : (v.en || v.ar)) : v) || ''

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

// "Link to event" picker: a search box above a scrollable list, so an organization with
// many events can find one by typing instead of scrolling a long native dropdown.
function EventPicker({ options, value, onChange, isAr, loading }) {
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const rootRef = useRef(null)
    const text = (o) => (isAr ? o.label.ar : o.label.en)
    const selected = options.find(o => o.id === value) || options[0]
    const q = query.trim().toLowerCase()
    const shown = q ? options.filter(o => o.id && text(o).toLowerCase().includes(q)) : options

    useEffect(() => {
        if (!open) return
        const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false) }
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
    }, [open])

    const pick = (id) => { onChange(id); setOpen(false); setQuery('') }

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs text-on-surface outline-none focus:border-primary"
            >
                <span className="truncate">{text(selected)}</span>
                <span className="material-symbols-outlined text-base text-on-surface-variant shrink-0">{open ? 'expand_less' : 'expand_more'}</span>
            </button>
            {open && (
                <div className="absolute z-30 mt-1 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest shadow-lg overflow-hidden">
                    <div className="p-2 border-b border-outline-variant/40">
                        <input
                            type="search"
                            autoFocus
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder={isAr ? 'ابحث عن فعالية...' : 'Search events...'}
                            aria-label={isAr ? 'ابحث عن فعالية' : 'Search events'}
                            dir="auto"
                            className="w-full px-3 py-2 rounded-lg border border-outline-variant/60 bg-surface-container-low text-xs text-on-surface outline-none focus:border-primary"
                        />
                    </div>
                    <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                        {loading && (
                            <li className="px-3.5 py-2 text-xs text-on-surface-variant flex items-center gap-2">
                                <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                {isAr ? 'جارٍ تحميل الفعاليات...' : 'Loading events...'}
                            </li>
                        )}
                        {shown.length === 0 && loading ? null : shown.length === 0 ? (
                            <li className="px-3.5 py-3 text-xs text-on-surface-variant text-center">{isAr ? 'لا توجد فعاليات مطابقة' : 'No matching events'}</li>
                        ) : shown.map(opt => (
                            <li key={opt.id || 'none'} role="option" aria-selected={opt.id === value}>
                                <button
                                    type="button"
                                    onClick={() => pick(opt.id)}
                                    className={`w-full text-start px-3.5 py-2 text-xs hover:bg-surface-container-low ${opt.id === value ? 'font-bold text-primary' : 'text-on-surface'}`}
                                >
                                    {text(opt)}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}

export default function OrgPosts() {
    useOrgPageControls()
    const { account } = useAuth()
    const { language, isRtl } = useLanguage()
    const isAr = Boolean(isRtl || language?.startsWith('ar'))

    const orgDisplayName = account?.name || (isAr ? 'منظمتك' : 'Your organization')

    // Active View Tab: 'own' (Our Posts) or 'partners' (Explore Partner Posts)
    const [activeTab, setActiveTab] = useState('own')

    const [ownPosts, setOwnPosts] = useState(SEED_OWN_POSTS)
    const [postType, setPostType] = useState('announcement')
    const [title, setTitle] = useState('')
    const [body, setBody] = useState('')
    const [linkedEvent, setLinkedEvent] = useState('')
    const [imageName, setImageName] = useState(null)
    const [imageDataUrl, setImageDataUrl] = useState(null)
    const [editingId, setEditingId] = useState(null)
    const [deleteTarget, setDeleteTarget] = useState(null)

    // Partner search filter
    const [partnerSearch, setPartnerSearch] = useState('')

    const fileInputRef = useRef(null)
    const titleInputRef = useRef(null)

    // The organization's own events, for "Link to event"
    const [orgEvents, setOrgEvents] = useState([])
    const [eventsLoading, setEventsLoading] = useState(true)
    useEffect(() => {
        let cancelled = false
        loadOrgOpportunities({ withApplicants: false })
            .then(list => { if (!cancelled) setOrgEvents(list) })
            .catch(() => { if (!cancelled) setOrgEvents([]) })
            .finally(() => { if (!cancelled) setEventsLoading(false) })
        return () => { cancelled = true }
    }, [])
    const eventOptions = [
        NO_EVENT_OPTION,
        // An event without a slug (id '') cannot be linked, and its '' id would clash with "no event".
        ...orgEvents.filter(o => o.id).map(o => ({ id: o.id, label: { en: o.name, ar: o.name } })),
    ]

    function handleImageChange(e) {
        const file = e.target.files?.[0]
        if (!file) return
        if (!IMAGE_TYPES.includes(file.type)) {
            e.target.value = ''
            toast(isAr ? 'الصيغ المسموحة: PNG أو JPG أو WEBP' : 'Allowed formats: PNG, JPG or WEBP', 'error')
            return
        }
        if (file.size > 2 * 1024 * 1024) {
            e.target.value = ''
            toast(isAr ? 'يرجى اختيار صورة بحجم أقل من 2 ميغابايت' : 'Choose an image smaller than 2 MB', 'error')
            return
        }
        setImageName(file.name)
        const reader = new FileReader()
        reader.onload = () => setImageDataUrl(String(reader.result || ''))
        reader.readAsDataURL(file)
    }

    function handlePublish(e) {
        e.preventDefault()
        const trimmedTitle = title.trim()
        const trimmedBody = body.trim()

        if (!trimmedTitle) {
            toast(isAr ? 'يرجى كتابة عنوان الإعلان' : 'Please enter an announcement title', 'error')
            titleInputRef.current?.focus()
            return
        }
        if (!trimmedBody) {
            toast(isAr ? 'يرجى كتابة نص الإعلان' : 'Please write the announcement content', 'error')
            return
        }

        const selectedTypeObj = ANNOUNCEMENT_TYPES.find(t => t.id === postType) || ANNOUNCEMENT_TYPES[0]
        const matchedOpt = eventOptions.find(o => o.id === linkedEvent)
        const eventObj = matchedOpt && matchedOpt.id ? { en: matchedOpt.label.en, ar: matchedOpt.label.ar } : null

        if (editingId) {
            setOwnPosts(prev => prev.map(p => p.id === editingId ? {
                ...p,
                type: postType,
                typeLabel: {
                    en: selectedTypeObj.label.en.replace(/^.*? /, ''),
                    ar: selectedTypeObj.label.ar.replace(/^.*? /, '')
                },
                badgeColor: selectedTypeObj.badgeColor,
                // المنظمة تكتب نص واحد: نحدّث النسختين حتى ما تضل النسخة الثانية بالنص القديم
                title: { en: trimmedTitle, ar: trimmedTitle },
                body: { en: trimmedBody, ar: trimmedBody },
                linkedEvent: eventObj,
                image: imageDataUrl || null,
                meta: { en: 'Just updated • Published', ar: 'تم التحديث للتو • منشور' }
            } : p))
            setEditingId(null)
            toast(isAr ? 'تم تحديث الإعلان بنجاح' : 'Announcement updated successfully', 'success')
        } else {
            const newPost = {
                id: `post-${Date.now()}`,
                type: postType,
                typeLabel: {
                    en: selectedTypeObj.label.en.replace(/^.*? /, ''),
                    ar: selectedTypeObj.label.ar.replace(/^.*? /, '')
                },
                badgeColor: selectedTypeObj.badgeColor,
                title: { en: trimmedTitle, ar: trimmedTitle },
                body: { en: trimmedBody, ar: trimmedBody },
                linkedEvent: eventObj,
                meta: { en: 'Just now • Published', ar: 'نُشر للتو • معتمد' },
                image: imageDataUrl || null,
            }
            setOwnPosts(prev => [newPost, ...prev])
            toast(isAr ? 'تم نشر الإعلان بنجاح للطلاب والشركاء!' : 'Announcement published for students and partners!', 'success')
        }

        resetForm()
    }

    function resetForm() {
        setEditingId(null)
        setTitle('')
        setBody('')
        setLinkedEvent('')
        setImageName(null)
        setImageDataUrl(null)
        setPostType('announcement')
        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    function removeImage() {
        setImageName(null)
        setImageDataUrl(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    function handleEdit(post) {
        setActiveTab('own')
        setEditingId(post.id)
        setTitle(typeof post.title === 'object' ? (isAr ? post.title.ar : post.title.en) : post.title)
        setBody(typeof post.body === 'object' ? (isAr ? post.body.ar : post.body.en) : post.body)
        
        let currentLinkedId = ''
        if (post.linkedEvent) {
            const found = eventOptions.find(o => 
                o.id === post.linkedEvent || 
                (typeof post.linkedEvent === 'object' && (o.label.en === post.linkedEvent.en || o.label.ar === post.linkedEvent.ar)) ||
                o.label.en === post.linkedEvent || o.label.ar === post.linkedEvent
            )
            if (found) currentLinkedId = found.id
        }
        setLinkedEvent(currentLinkedId)
        setPostType(post.type || 'announcement')
        // الصورة الحالية تظهر بالفورم حتى يقدر يغيّرها أو يشيلها
        setImageDataUrl(post.image || null)
        setImageName(post.image ? (isAr ? 'الصورة الحالية' : 'Current image') : null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        titleInputRef.current?.focus()
        window.scrollTo({ top: 0, behavior: 'smooth' })
        toast(isAr ? 'وضع التعديل — قم بتعديل الحقول ثم اضغط تحديث' : 'Editing announcement — update fields and click Update')
    }

    function handleDelete(id) {
        setOwnPosts(prev => prev.filter(p => p.id !== id))
        setDeleteTarget(null)
        if (editingId === id) resetForm()
        toast(isAr ? 'تم حذف الإعلان' : 'Announcement deleted', 'success')
    }

    const filteredPartnerPosts = PARTNER_POSTS.filter(p => {
        const q = partnerSearch.toLowerCase().trim()
        if (!q) return true
        const orgNameStr = (typeof p.org === 'object' ? (isAr ? p.org.ar : p.org.en) : p.org).toLowerCase()
        const titleStr = (typeof p.title === 'object' ? (isAr ? p.title.ar : p.title.en) : p.title).toLowerCase()
        const bodyStr = (typeof p.body === 'object' ? (isAr ? p.body.ar : p.body.en) : p.body).toLowerCase()
        return orgNameStr.includes(q) || titleStr.includes(q) || bodyStr.includes(q)
    })

    return (
        <>
            <AppPageHead title={isAr ? 'الأخبار والإعلانات | EVENTIFY' : 'Announcements & News | EVENTIFY'} />
            <OrgMobileHeader />
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title={isAr ? 'حذف الإعلان؟' : 'Delete this announcement?'}
                message={deleteTarget
                    ? (isAr
                        ? `سيتم حذف «${postText(deleteTarget.title, true)}» ولن يظهر للطلاب بعد الآن.`
                        : `"${postText(deleteTarget.title, false)}" will be removed and students won't see it anymore.`)
                    : ''}
                onConfirm={() => handleDelete(deleteTarget.id)}
                onCancel={() => setDeleteTarget(null)}
            />
            <div className="flex min-h-screen" dir={isAr ? 'rtl' : 'ltr'}>
                <OrgSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-12 max-w-7xl mx-auto">
                    {/* Topbar */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{isAr ? 'الأخبار والإعلانات الرسمية' : 'Official Announcements & News'}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={isAr ? 'تبديل المظهر' : 'Switch theme'} aria-label={isAr ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>

                    {/* Breadcrumbs */}
                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2">
                            <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/org/dashboard">
                                {isAr ? 'لوحة التحكم' : 'Dashboard'}
                            </Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-on-surface">{isAr ? 'المنشورات والإعلانات' : 'Announcements'}</span>
                        </div>
                        <p className="profile-page-desc">
                            {isAr
                                ? 'انشر التحديثات والإعلانات الرسمية لطلبة الجامعات، واستطلع إعلانات ومسابقات المنظمات الشريكة.'
                                : 'Publish official announcements for students, and explore what partner organizations are organizing.'}
                        </p>
                    </div>

                    {/* Primary Navigation Tabs */}
                    <div className="flex items-center gap-3 my-6 border-b border-outline-variant/40 pb-3">
                        <button
                            type="button"
                            onClick={() => setActiveTab('own')}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition-all ${
                                activeTab === 'own'
                                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.02]'
                                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                            }`}
                        >
                            <span className="material-symbols-outlined text-lg">edit_note</span>
                            <span>{isAr ? `إعلانات منظمتنا (${ownPosts.length})` : `Our Announcements (${ownPosts.length})`}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('partners')}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition-all ${
                                activeTab === 'partners'
                                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.02]'
                                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                            }`}
                        >
                            <span className="material-symbols-outlined text-lg">public</span>
                            <span>{isAr ? `إعلانات المنظمات الأخرى (${PARTNER_POSTS.length})` : `Partner Organizations Feed (${PARTNER_POSTS.length})`}</span>
                        </button>
                    </div>

                    {/* TAB 1: OUR ANNOUNCEMENTS */}
                    {activeTab === 'own' && (
                        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-8 items-start">
                            {/* Announcements List */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-base font-bold text-on-surface">
                                        {isAr ? `المنشورات المعتمدة من: ${orgDisplayName}` : `Published by ${orgDisplayName}`}
                                    </h3>
                                    <span className="text-xs text-on-surface-variant bg-surface-container-low px-3 py-1 rounded-full border border-outline-variant/40">
                                        {isAr ? `${ownPosts.length} إعلانات نشطة` : `${ownPosts.length} active updates`}
                                    </span>
                                </div>

                                {ownPosts.length === 0 ? (
                                    <div className="p-10 text-center rounded-3xl border border-dashed border-outline-variant bg-surface-container-lowest space-y-2">
                                        <span className="material-symbols-outlined text-4xl text-outline">post_add</span>
                                        <p className="text-sm font-bold text-on-surface">{isAr ? 'لم تنشر منظمتك أي إعلان بعد' : 'No announcements published yet'}</p>
                                        <p className="text-xs text-on-surface-variant">
                                            {isAr ? 'استخدم نموذج النشر على اليسار لإنشاء أول إعلان رسمي.' : 'Use the composer on the right to post your first announcement.'}
                                        </p>
                                    </div>
                                ) : (
                                    ownPosts.map((post) => {
                                        const titleText = typeof post.title === 'object' ? (isAr ? post.title.ar : post.title.en) : post.title
                                        const bodyText = typeof post.body === 'object' ? (isAr ? post.body.ar : post.body.en) : post.body
                                        const metaText = typeof post.meta === 'object' ? (isAr ? post.meta.ar : post.meta.en) : post.meta
                                        const typeLabelText = typeof post.typeLabel === 'object' ? (isAr ? post.typeLabel.ar : post.typeLabel.en) : post.typeLabel
                                        const linkedEventText = getLinkedEventLabel(post.linkedEvent, isAr)

                                        return (
                                            <article
                                                key={post.id}
                                                className="bg-surface-container-lowest rounded-3xl border border-outline-variant/40 p-6 shadow-sm hover:border-outline-variant transition-all space-y-3"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary font-bold flex items-center justify-center text-sm" translate="no">
                                                            {orgInitials(orgDisplayName)}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-bold text-sm text-on-surface">{orgDisplayName}</span>
                                                                <span className="material-symbols-outlined text-primary text-base" style={{ fontVariationSettings: '"FILL" 1' }}>verified</span>
                                                            </div>
                                                            <span className="text-xs text-on-surface-variant">{metaText}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${post.badgeColor}`}>
                                                            {typeLabelText}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleEdit(post)}
                                                            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors"
                                                            title={isAr ? 'تعديل الإعلان' : 'Edit announcement'}
                                                            aria-label={isAr ? 'تعديل الإعلان' : 'Edit announcement'}
                                                        >
                                                            <span className="material-symbols-outlined text-base">edit</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(post)}
                                                            className="p-1.5 rounded-lg text-error hover:bg-error/10 transition-colors"
                                                            title={isAr ? 'حذف الإعلان' : 'Delete announcement'}
                                                            aria-label={isAr ? 'حذف الإعلان' : 'Delete announcement'}
                                                        >
                                                            <span className="material-symbols-outlined text-base">delete</span>
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="space-y-1">
                                                    <h4 className="font-bold text-base text-on-surface leading-snug">{titleText}</h4>
                                                    <p className="text-sm text-on-surface-variant leading-relaxed">{bodyText}</p>
                                                </div>

                                                {linkedEventText && (
                                                    <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center gap-2 text-xs text-on-surface">
                                                        <span className="material-symbols-outlined text-primary text-base">link</span>
                                                        <span><strong>{isAr ? 'الفرصة المرتبطة:' : 'Linked event:'}</strong> {linkedEventText}</span>
                                                    </div>
                                                )}

                                                {post.image && (
                                                    <img src={post.image} alt="" className="rounded-2xl max-h-64 w-full object-cover border border-outline-variant/40" />
                                                )}
                                            </article>
                                        )
                                    })
                                )}
                            </div>

                            {/* Announcement Composer */}
                            <div className="sticky top-6 bg-surface-container-lowest rounded-3xl border border-outline-variant/40 p-6 shadow-sm space-y-4">
                                <div className="flex items-center gap-3 pb-3 border-b border-outline-variant/40">
                                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                        <span className="material-symbols-outlined text-lg">campaign</span>
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-base text-on-surface">
                                            {editingId ? (isAr ? 'تعديل الإعلان' : 'Edit Announcement') : (isAr ? 'نشر إعلان رسمي جديد' : 'Publish New Announcement')}
                                        </h3>
                                        <p className="text-xs text-on-surface-variant">
                                            {isAr ? 'يظهر الإعلان مباشرة لجميع الطلاب والجهات الشريكة.' : 'Visible to all students and partner organizations.'}
                                        </p>
                                    </div>
                                </div>

                                <form onSubmit={handlePublish} className="space-y-3.5">
                                    {/* Type selector */}
                                    <div>
                                        <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                                            {isAr ? 'نوع الإعلان' : 'Announcement Type'}
                                        </label>
                                        <select
                                            value={postType}
                                            onChange={e => setPostType(e.target.value)}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs font-medium text-on-surface outline-none focus:border-primary"
                                        >
                                            {ANNOUNCEMENT_TYPES.map(t => (
                                                <option key={t.id} value={t.id}>{isAr ? t.label.ar : t.label.en}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Title input */}
                                    <div>
                                        <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                                            {isAr ? 'عنوان الإعلان البارز' : 'Headline / Title'}
                                        </label>
                                        <input
                                            ref={titleInputRef}
                                            type="text"
                                            value={title}
                                            onChange={e => setTitle(e.target.value)}
                                            placeholder={isAr ? 'مثال: تمديد موعد التسجيل في الهاكاثون حتى الجمعة' : 'e.g. Registration deadline extended until Friday'}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs text-on-surface outline-none focus:border-primary"
                                        />
                                    </div>

                                    {/* Body textarea */}
                                    <div>
                                        <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                                            {isAr ? 'تفاصيل ونص الإعلان' : 'Details & Content'}
                                        </label>
                                        <textarea
                                            rows={4}
                                            value={body}
                                            onChange={e => setBody(e.target.value)}
                                            placeholder={isAr ? 'اكتب تفاصيل التحديث بوضوح للمشاركين…' : 'Write the full update clearly for students…'}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-xs text-on-surface outline-none focus:border-primary resize-none"
                                        />
                                    </div>

                                    {/* Optional Link to Event */}
                                    <div>
                                        <label className="block text-xs font-bold text-on-surface-variant mb-1.5">
                                            {isAr ? 'ربط بفعالية (اختياري)' : 'Link to Event (Optional)'}
                                        </label>
                                        <EventPicker options={eventOptions} value={linkedEvent} onChange={setLinkedEvent} isAr={isAr} loading={eventsLoading} />
                                    </div>

                                    {/* Optional Image */}
                                    <div>
                                        <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageChange} aria-label={isAr ? "صورة الإعلان" : "Announcement image"} />
                                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-dashed border-outline-variant/80 bg-surface-container-low">
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                                            >
                                                <span className="material-symbols-outlined text-base">add_photo_alternate</span>
                                                <span>{imageName ? (isAr ? 'تغيير الصورة' : 'Change Image') : (isAr ? 'إرفاق بوستر / صورة' : 'Attach Poster/Image')}</span>
                                            </button>
                                            {imageName && (
                                                <span className="flex items-center gap-1 min-w-0">
                                                    <span className="text-[11px] text-on-surface-variant truncate max-w-[140px]">{imageName}</span>
                                                    <button
                                                        type="button"
                                                        onClick={removeImage}
                                                        className="p-0.5 rounded text-on-surface-variant hover:text-error"
                                                        title={isAr ? 'إزالة الصورة' : 'Remove image'}
                                                        aria-label={isAr ? 'إزالة الصورة' : 'Remove image'}
                                                    >
                                                        <span className="material-symbols-outlined text-base" aria-hidden="true">close</span>
                                                    </button>
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center gap-2 pt-2">
                                        <button
                                            type="submit"
                                            className="flex-1 py-3 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 active:scale-95 transition-all shadow-md shadow-primary/20"
                                        >
                                            {editingId ? (isAr ? 'تحديث الإعلان' : 'Update Announcement') : (isAr ? 'نشر الإعلان الآن' : 'Publish Announcement')}
                                        </button>
                                        {editingId && (
                                            <button
                                                type="button"
                                                onClick={resetForm}
                                                className="px-4 py-3 rounded-xl border border-outline-variant text-xs font-semibold hover:bg-surface-container-high transition-colors"
                                            >
                                                {isAr ? 'إلغاء' : 'Cancel'}
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* TAB 2: PARTNER ORGANIZATIONS FEED */}
                    {activeTab === 'partners' && (
                        <div className="space-y-6">
                            {/* Partner Feed Header & Search */}
                            <div className="bg-surface-container-lowest rounded-3xl p-6 border border-outline-variant/40 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div>
                                    <h3 className="font-bold text-base text-on-surface">
                                        {isAr ? 'إعلانات وأخبار المنظمات الشريكة' : 'Announcements from Partner Organizations'}
                                    </h3>
                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                        {isAr
                                            ? 'استعرض ما تنشره الجامعات والشركات وحاضنات الأعمال الأخرى على المنصة.'
                                            : 'Explore what other verified universities, incubators, and companies are hosting.'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low w-full sm:w-64">
                                    <span className="material-symbols-outlined text-sm text-on-surface-variant">search</span>
                                    <input
                                        type="text"
                                        value={partnerSearch}
                                        onChange={e => setPartnerSearch(e.target.value)}
                                        placeholder={isAr ? 'ابحث في إعلانات الشركاء…' : 'Search partner updates…'}
                                        className="bg-transparent border-0 outline-none text-xs w-full"
                                    />
                                </div>
                            </div>

                            {/* Feed Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {filteredPartnerPosts.map(p => {
                                    const partnerOrg = typeof p.org === 'object' ? (isAr ? p.org.ar : p.org.en) : p.org
                                    const partnerOrgType = typeof p.orgType === 'object' ? (isAr ? p.orgType.ar : p.orgType.en) : p.orgType
                                    const partnerTitle = typeof p.title === 'object' ? (isAr ? p.title.ar : p.title.en) : p.title
                                    const partnerBody = typeof p.body === 'object' ? (isAr ? p.body.ar : p.body.en) : p.body
                                    const partnerMeta = typeof p.meta === 'object' ? (isAr ? p.meta.ar : p.meta.en) : p.meta
                                    const partnerTypeLabel = typeof p.typeLabel === 'object' ? (isAr ? p.typeLabel.ar : p.typeLabel.en) : p.typeLabel
                                    const partnerLinkedEvent = getLinkedEventLabel(p.linkedEvent, isAr)

                                    return (
                                        <article
                                            key={p.id}
                                            className="bg-surface-container-lowest rounded-3xl border border-outline-variant/40 p-6 shadow-sm hover:border-outline-variant hover:shadow-md transition-all space-y-3"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-secondary/15 to-secondary/5 border border-secondary/20 text-secondary font-bold flex items-center justify-center text-sm" translate="no">
                                                        {orgInitials(partnerOrg)}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-bold text-sm text-on-surface">{partnerOrg}</span>
                                                            <span className="material-symbols-outlined text-primary text-base" style={{ fontVariationSettings: '"FILL" 1' }}>verified</span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                                                            <span>{partnerOrgType}</span>
                                                            <span>•</span>
                                                            <span>{partnerMeta}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${p.badgeColor}`}>
                                                    {partnerTypeLabel}
                                                </span>
                                            </div>

                                            <div className="space-y-1">
                                                <h4 className="font-bold text-sm sm:text-base text-on-surface leading-snug">{partnerTitle}</h4>
                                                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">{partnerBody}</p>
                                            </div>

                                            {p.image && (
                                                <div className="overflow-hidden rounded-2xl border border-outline-variant/30 max-h-56 bg-surface-container-low shadow-inner">
                                                    <img src={p.image} alt="" className="w-full h-full max-h-56 object-cover" loading="lazy" />
                                                </div>
                                            )}

                                            {partnerLinkedEvent && (
                                                <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center gap-2 text-xs text-on-surface">
                                                    <span className="material-symbols-outlined text-primary text-base">link</span>
                                                    <span><strong>{isAr ? 'الفعالية المرتبطة:' : 'Associated event:'}</strong> {partnerLinkedEvent}</span>
                                                </div>
                                            )}
                                        </article>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </>
    )
}
