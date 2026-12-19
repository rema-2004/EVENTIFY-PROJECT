import AppPageHead from '../../components/app/AppPageHead'
import AppFooter from '../../components/app/AppFooter'
import AppSidebar from '../../components/app/AppSidebar'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import { useLanguage } from '../../hooks/useLanguage'
import { useState, useRef, useEffect, useCallback } from 'react'
import AnimatedCounter from '../../components/shared/AnimatedCounter'
import { MAJORS, CITIES } from '../../utils/studentOptions'
import { autoAbout, isAutoAbout } from '../../utils/autoAbout'
import { useAuth } from '../../hooks/useAuth'
import { profileService } from '../../services/user/profileService.js'
import { courseService } from '../../services/user/courseService.js'
import { challengeService } from '../../services/user/challengeService.js'
import { eventService } from '../../services/user/eventService.js'
import { fetchAllPages, formatDate, initialsAvatar, apiErrorMessage } from './studentApi.js'
import { toast as showGlobalToast } from '../../utils/toast.js'

const DEFAULT_COVER = 'https://lh3.googleusercontent.com/aida-public/AB6AXuBeHOaLhImSXpSf94lw-SYxPYBwlc5gBXk7btOOFAhqx_oZFBSKtgn_P2pIGvFfCBhoMLxLxt6nkAaVv6TstLXm2DSDLS1AOT6QH_IRGTfXo2OtjjsArXHvWKur1GZZ2eDK6qHuSbQcfxMGo0fzNj2QnZzFWPIyhuDuCUdRosBAChWJFtM6RTcO8__ey71pVTFe5E9QEaseLBt6QNApMCSG2FDAAUMEE4xtjtfwbTwTctscv_cpXmi6Kt9_szB4pNw3Yn5KbAGVUlRw'
// Shared look for the edit dialog: every button gets a hover lift and a visible press.
const PRESS = 'transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 active:brightness-90'
const INPUT = 'w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-on-surface outline-none transition-shadow focus:border-primary focus:ring-2 focus:ring-primary/20'
const LABEL = 'flex flex-col gap-1 font-label-md text-label-md text-on-surface'
const LEGEND = 'flex items-center gap-2 px-2 font-label-md text-label-md font-semibold text-on-surface'
const EMPTY_PW = { current_password: '', password: '', password_confirmation: '' }
const EMPTY_EMAIL = { email: '', current_password: '' }
// Days between asking to delete the account and the final deletion (signing in cancels it).
const DELETE_GRACE_DAYS = 14
const DELETE_REASONS = [
    { key: 'not_using', ar: 'ما عدت أستخدم المنصة', en: 'I no longer use the platform' },
    { key: 'other_account', ar: 'عندي حساب آخر', en: 'I have another account' },
    { key: 'privacy', ar: 'مخاوف تتعلق بالخصوصية', en: 'Privacy concerns' },
    { key: 'other', ar: 'سبب آخر', en: 'Other reason' },
]
const EMPTY_COURSE = { id: null, title: '', provider: '', completed_at: '', image: null, preview: '', hasFile: false, fileType: '', fileName: '', removeFile: false }
const CERT_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const CERT_FILE_MAX_BYTES = 2 * 1024 * 1024
const isPdfFile = (f) => (f instanceof File ? f.type === 'application/pdf' : /\.pdf(\?|$)/i.test(String(f || '')))
// Today in the student's own time zone (toISOString is UTC: in Jordan it is still
// yesterday until 03:00, which blocked picking today's date).
const todayISO = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const BG_LIST = [
    { key: 'default', light: '#FAFAF8', dark: '#0b0c0e', ar: 'افتراضي', en: 'Default' },
    { key: 'sky', light: '#7ab0ee', dark: '#1b3a78', ar: 'أزرق', en: 'Blue' },
    { key: 'mint', light: '#86cc7e', dark: '#17502c', ar: 'أخضر', en: 'Green' },
    { key: 'lavender', light: '#bd95ea', dark: '#4a2a8a', ar: 'بنفسجي', en: 'Purple' },
    { key: 'rose', light: '#f4a3bf', dark: '#7a2a55', ar: 'وردي', en: 'Rose' },
]

export default function Profile() {
    const navigate = useNavigate()
    const location = useLocation()
    const { isDark, bg, setBg } = useTheme()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { account, refresh, logout } = useAuth()

    const [editOpen, setEditOpen] = useState(false)
    const [draft, setDraft] = useState(null)
    const [editError, setEditError] = useState('')
    const [savingProfile, setSavingProfile] = useState(false)

    const [certModal, setCertModal] = useState(null)
    // The open certificate's file: private, so it is fetched with the token
    // (GET /my/courses/{id}/certificate) and shown from a local blob URL.
    const [certFile, setCertFile] = useState({ status: 'idle', url: '' })
    useEffect(() => {
        const course = certModal?.course
        if (!course?.has_certificate) {
            setCertFile({ status: 'idle', url: '' })
            return undefined
        }
        let alive = true
        let url = ''
        setCertFile({ status: 'loading', url: '' })
        courseService.downloadCertificate(course.id)
            .then((blob) => {
                if (!alive) return
                url = URL.createObjectURL(blob)
                setCertFile({ status: 'ok', url })
            })
            .catch(() => { if (alive) setCertFile({ status: 'error', url: '' }) })
        return () => {
            alive = false
            if (url) URL.revokeObjectURL(url)
        }
    }, [certModal])
    const [toast, setToast] = useState(null)

    // Change password (PATCH /password): the server checks the current password
    // and signs out every other device; this session's token stays valid.
    const [pwOpen, setPwOpen] = useState(false)
    const [pw, setPw] = useState(EMPTY_PW)
    const [pwErrors, setPwErrors] = useState({})
    const [pwBusy, setPwBusy] = useState(false)

    // Courses (shown as certifications) and challenge submissions (shown as featured projects).
    const [courses, setCourses] = useState([])
    const [submissions, setSubmissions] = useState([])
    // 'loading' until the first load settles, then 'ok' or 'error'; so an empty list is
    // never shown as "nothing added yet" while it loads or after it failed.
    const [listsState, setListsState] = useState('loading')
    const loadLists = useCallback(() => {
        // Each list still sets itself on success even if the other one fails.
        Promise.all([
            fetchAllPages(courseService.list).then(({ items }) => setCourses(items)),
            fetchAllPages(challengeService.list).then(({ items }) => setSubmissions(items)),
        ]).then(() => setListsState('ok'), () => setListsState('error'))
    }, [])
    const listsNotice = listsState === 'ok' ? null : (
        <div className="py-8 text-center font-body-md text-body-md text-on-surface-variant md:col-span-2" role={listsState === 'error' ? 'alert' : 'status'}>
            {listsState === 'loading'
                ? (ar ? 'جارٍ التحميل...' : 'Loading...')
                : (
                    <>
                        {ar ? 'تعذّر تحميل البيانات.' : 'Could not load this section.'}{' '}
                        <button type="button" className="font-semibold text-primary hover:underline" onClick={loadLists}>
                            {ar ? 'إعادة المحاولة' : 'Try again'}
                        </button>
                    </>
                )}
        </div>
    )
    useEffect(() => { loadLists() }, [loadLists])

    // Events, workshops and courses the student was accepted into (competitions have their own card).
    const [eventsJoined, setEventsJoined] = useState(0)
    useEffect(() => {
        fetchAllPages(eventService.myRegistrations)
            .then(({ items }) => setEventsJoined(items.filter((r) => r.status === 'confirmed' && r.event?.type !== 'competition').length))
            .catch(() => {})
    }, [])

    const coverInputRef = useRef(null)
    const cvInputRef = useRef(null)
    const avatarInputRef = useRef(null)

    // Shared "are you sure?" dialog for the delete actions on this page.
    // { title, message, confirmLabel, run: async () => {} }
    const [confirmBox, setConfirmBox] = useState(null)
    const [confirmBusy, setConfirmBusy] = useState(false)

    // Add / edit course dialog (POST /my/courses, PATCH /my/courses/{id}).
    const [courseForm, setCourseForm] = useState(null)
    const [courseErrors, setCourseErrors] = useState({})
    const [courseBusy, setCourseBusy] = useState(false)

    const showToast = (msg, tone = 'success') => {
        setToast({ msg, tone })
        setTimeout(() => setToast(null), 2800)
    }

    const openPw = () => {
        setPw(EMPTY_PW)
        setPwErrors({})
        setPwOpen(true)
    }
    const closePw = () => { if (!pwBusy) setPwOpen(false) }

    // Privacy settings: a small menu that leads to "change password" or "change email".
    const [privacyOpen, setPrivacyOpen] = useState(false)
    const openPrivacy = () => setPrivacyOpen(true)
    const closePrivacy = () => setPrivacyOpen(false)

    // Change email (PATCH /profile { email, current_password }). The new address
    // is saved as pending_email and only replaces the login email once the owner
    // opens the confirmation link (/auth/confirm-email).
    const [emailOpen, setEmailOpen] = useState(false)
    const [emailForm, setEmailForm] = useState(EMPTY_EMAIL)
    const [emailErrors, setEmailErrors] = useState({})
    const [emailBusy, setEmailBusy] = useState(false)
    const openEmail = () => {
        setPrivacyOpen(false)
        setEmailForm(EMPTY_EMAIL)
        setEmailErrors({})
        setEmailOpen(true)
    }
    const closeEmail = () => { if (!emailBusy) setEmailOpen(false) }
    const openPwFromPrivacy = () => {
        setPrivacyOpen(false)
        openPw()
    }
    // Delete my account — third option of Privacy Settings, in 3 steps:
    // 1. reason (optional)  2. what happens  3. password + typing the confirm phrase.
    // DELETE /profile { current_password, reason }: the account is deactivated now and
    // deleted for good after DELETE_GRACE_DAYS; signing in before that cancels it.
    const [deleteOpen, setDeleteOpen] = useState(false)
    const [deleteStep, setDeleteStep] = useState(1)
    const [deleteReason, setDeleteReason] = useState('')
    const [deleteReasonOther, setDeleteReasonOther] = useState('')
    const [deletePassword, setDeletePassword] = useState('')
    const [deletePhrase, setDeletePhrase] = useState('')
    const [deleteError, setDeleteError] = useState('')
    const [deleteBusy, setDeleteBusy] = useState(false)
    const deleteConfirmPhrase = ar ? 'حذف حسابي' : 'delete my account'
    const phraseOk = deletePhrase.trim().toLowerCase() === deleteConfirmPhrase
    const openDelete = () => {
        setPrivacyOpen(false)
        setDeleteStep(1)
        setDeleteReason('')
        setDeleteReasonOther('')
        setDeletePassword('')
        setDeletePhrase('')
        setDeleteError('')
        setDeleteOpen(true)
    }
    const closeDelete = () => { if (!deleteBusy) setDeleteOpen(false) }
    const handleDeleteAccount = async (e) => {
        e.preventDefault()
        if (deleteStep < 3) { setDeleteStep((n) => n + 1); return }
        if (!deletePassword) {
            setDeleteError(ar ? 'أدخل كلمة المرور الحالية' : 'Enter your current password')
            return
        }
        if (!phraseOk || deleteBusy) return
        const reasonText = deleteReason === 'other' ? deleteReasonOther.trim() : deleteReason
        setDeleteBusy(true)
        setDeleteError('')
        try {
            // DELETE /profile — { password, confirmation, reason? }. The phrase was already
            // checked above; the API accepts 'حذف حسابي' or 'DELETE' as the confirmation.
            const res = await profileService.deleteAccount({
                password: deletePassword,
                confirmation: ar ? 'حذف حسابي' : 'DELETE',
                ...(reasonText ? { reason: reasonText } : {}),
            })
            // The server says when the account is deleted for good; fall back to today + grace days.
            const when = res?.data?.deletion_scheduled_at
                ? new Date(res.data.deletion_scheduled_at)
                : new Date(Date.now() + DELETE_GRACE_DAYS * 24 * 60 * 60 * 1000)
            const whenText = formatDate(when.toISOString(), ar)
            setDeleteOpen(false)
            logout()
            navigate('/auth/login', { replace: true })
            showGlobalToast(ar
                ? `سيُحذف حسابك نهائياً بتاريخ ${whenText}. سجّل الدخول قبل ذلك لإلغاء الحذف.`
                : `Your account will be deleted on ${whenText}. Sign in before then to cancel.`, 'success', 10000)
        } catch (err) {
            if (err?.errors?.password?.[0]) {
                setDeleteError(err.errors.password[0])
            } else if (err?.status === 404 || err?.status === 405) {
                // The endpoint is not on the server yet.
                setDeleteError(ar ? 'حذف الحساب غير متاح حالياً، حاول لاحقاً.' : 'Account deletion is not available yet. Please try later.')
            } else {
                setDeleteError(apiErrorMessage(err, ar))
            }
        } finally {
            setDeleteBusy(false)
        }
    }

    const handleEmailField = (e) => {
        const { name, value } = e.target
        setEmailForm((prev) => ({ ...prev, [name]: value }))
        if (emailErrors[name]) setEmailErrors((prev) => ({ ...prev, [name]: '' }))
    }

    const handleChangeEmail = async (e) => {
        e.preventDefault()
        const email = emailForm.email.trim().toLowerCase()
        const next = {}
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = ar ? 'أدخل بريداً إلكترونياً صحيحاً' : 'Enter a valid email address'
        else if (email === (account?.email || '').toLowerCase()) next.email = ar ? 'هذا هو بريدك الحالي' : 'This is already your email'
        if (!emailForm.current_password) next.current_password = ar ? 'أدخل كلمة المرور الحالية' : 'Enter your current password'
        setEmailErrors(next)
        if (Object.keys(next).length) return
        setEmailBusy(true)
        try {
            await profileService.update({ email, current_password: emailForm.current_password })
            await refresh()
            setEmailOpen(false)
            setEmailForm(EMPTY_EMAIL)
            showToast(ar
                ? `أرسلنا رابط تأكيد إلى ${email}. افتحه لإكمال تغيير البريد.`
                : `We sent a confirmation link to ${email}. Open it to finish changing your email.`)
        } catch (err) {
            if (err?.errors) {
                setEmailErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v?.[0]])))
            } else {
                showToast(apiErrorMessage(err, ar), 'error')
            }
        } finally {
            setEmailBusy(false)
        }
    }

    // The navbar menu links here with { openChangePassword: true } (the settings
    // panel is desktop-only). Open the dialog, then drop the flag so a refresh
    // or going back doesn't open it again.
    useEffect(() => {
        if (!location.state?.openChangePassword) return
        setPw(EMPTY_PW)
        setPwErrors({})
        setPwOpen(true)
        navigate(location.pathname, { replace: true, state: {} })
    }, [location.state, location.pathname, navigate])

    const handlePwField = (e) => {
        const { name, value } = e.target
        setPw((prev) => ({ ...prev, [name]: value }))
        if (pwErrors[name]) setPwErrors((prev) => ({ ...prev, [name]: '' }))
    }

    const handleChangePassword = async (e) => {
        e.preventDefault()
        const next = {}
        if (!pw.current_password) next.current_password = ar ? 'أدخل كلمة المرور الحالية' : 'Enter your current password'
        if (pw.password.length < 8) next.password = ar ? 'استخدم 8 أحرف على الأقل' : 'Use at least 8 characters'
        if (pw.password_confirmation !== pw.password) next.password_confirmation = ar ? 'كلمتا المرور غير متطابقتين' : 'The passwords do not match'
        setPwErrors(next)
        if (Object.keys(next).length) return
        setPwBusy(true)
        try {
            await profileService.changePassword(pw)
            setPwOpen(false)
            setPw(EMPTY_PW)
            showToast(ar ? 'تم تغيير كلمة المرور' : 'Password changed')
        } catch (err) {
            if (err?.errors) {
                setPwErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v?.[0]])))
            } else {
                showToast(apiErrorMessage(err, ar), 'error')
            }
        } finally {
            setPwBusy(false)
        }
    }

    const handleCoverChange = async (e) => {
        const file = e.target.files[0]
        e.target.value = ''
        if (!file) return
        try {
            await profileService.uploadCover(file)
            await refresh()
            showToast(ar ? 'تم تحديث صورة الغلاف' : 'Cover photo updated')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        }
    }

    const [cvDragging, setCvDragging] = useState(false)
    const [cvUploading, setCvUploading] = useState(false)
    const [cvDeleting, setCvDeleting] = useState(false)

    // Delete the CV straight away (no confirm dialog) — the card flips back to the upload box.
    const deleteCvNow = async () => {
        if (cvDeleting) return
        setCvDeleting(true)
        try {
            await profileService.deleteCv()
            await refresh()
            showToast(ar ? 'تم حذف السيرة الذاتية' : 'CV deleted')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        } finally {
            setCvDeleting(false)
        }
    }

    const uploadCvFile = async (file) => {
        if (!file || cvUploading) return
        if (!/\.(pdf|docx)$/i.test(file.name)) {
            showToast(ar ? 'الصيغ المدعومة: PDF أو DOCX فقط' : 'Only PDF or DOCX files are supported', 'error')
            return
        }
        if (file.size > 10 * 1024 * 1024) {
            showToast(ar ? 'حجم الملف أكبر من 10MB' : 'File is larger than 10MB', 'error')
            return
        }
        setCvUploading(true)
        try {
            await profileService.uploadCv(file)
            await refresh()
            showToast(ar ? `تم رفع ${file.name} بنجاح` : `${file.name} uploaded successfully`)
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        } finally {
            setCvUploading(false)
        }
    }

    const handleCvChange = async (e) => {
        const file = e.target.files[0]
        e.target.value = ''
        await uploadCvFile(file)
    }

    const handleCvDrop = (e) => {
        e.preventDefault()
        setCvDragging(false)
        uploadCvFile(e.dataTransfer.files?.[0])
    }

    const handleAvatarChange = async (e) => {
        const file = e.target.files[0]
        e.target.value = ''
        if (!file) return
        try {
            await profileService.uploadAvatar(file)
            await refresh()
            showToast(ar ? 'تم تحديث الصورة الشخصية' : 'Profile photo updated')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        }
    }

    const askDelete = (kind) => {
        const boxes = {
            avatar: {
                title: ar ? 'حذف الصورة الشخصية؟' : 'Remove profile photo?',
                message: ar ? 'ستظهر الأحرف الأولى من اسمك بدلاً منها.' : 'Your initials will show instead.',
                done: ar ? 'تم حذف الصورة الشخصية' : 'Profile photo removed',
                run: profileService.deleteAvatar,
            },
            cover: {
                title: ar ? 'حذف صورة الغلاف؟' : 'Remove cover photo?',
                message: ar ? 'سيظهر الغلاف الافتراضي بدلاً منها.' : 'The default cover will show instead.',
                done: ar ? 'تم حذف صورة الغلاف' : 'Cover photo removed',
                run: profileService.deleteCover,
            },
            cv: {
                title: ar ? 'حذف السيرة الذاتية؟' : 'Delete your CV?',
                message: ar ? 'لن تتمكن الجهات المنظمة من رؤيتها بعد الحذف.' : 'Organizations will no longer be able to see it.',
                done: ar ? 'تم حذف السيرة الذاتية' : 'CV deleted',
                run: profileService.deleteCv,
            },
        }
        const box = boxes[kind]
        setConfirmBox({
            title: box.title,
            message: box.message,
            confirmLabel: ar ? 'حذف' : 'Delete',
            run: async () => {
                await box.run()
                await refresh()
                showToast(box.done)
            },
        })
    }

    const runConfirm = async () => {
        if (!confirmBox || confirmBusy) return
        setConfirmBusy(true)
        try {
            await confirmBox.run()
            setConfirmBox(null)
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        } finally {
            setConfirmBusy(false)
        }
    }
    const closeConfirm = () => { if (!confirmBusy) setConfirmBox(null) }

    const openCourse = (course) => {
        setCourseForm(course
            ? {
                id: course.id, title: course.title || '', provider: course.provider || '', completed_at: course.completed_at || '', image: null, preview: '',
                // The saved file is private (it needs the token), so the form shows its name and type, not a picture.
                hasFile: !!course.has_certificate, fileType: course.certificate_type || '', fileName: course.certificate_name || '', removeFile: false,
            }
            : EMPTY_COURSE)
        setCourseErrors({})
    }
    const closeCourse = () => {
        if (courseBusy) return
        if (courseForm?.preview) URL.revokeObjectURL(courseForm.preview)
        setCourseForm(null)
    }

    // The course's saved file, still kept (not replaced by a new pick, not marked for removal).
    const savedCourseFile = !!courseForm && courseForm.hasFile && !courseForm.removeFile && !courseForm.image

    const pickCourseImage = (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        if (!CERT_FILE_TYPES.includes(file.type)) {
            setCourseErrors((prev) => ({ ...prev, image: ar ? 'اختر صورة (JPG أو PNG أو WEBP) أو ملف PDF.' : 'Choose an image (JPG, PNG or WEBP) or a PDF file.' }))
            return
        }
        if (file.size > CERT_FILE_MAX_BYTES) {
            setCourseErrors((prev) => ({ ...prev, image: ar ? 'حجم الملف أكبر من 2MB.' : 'The file is larger than 2MB.' }))
            return
        }
        setCourseErrors((prev) => ({ ...prev, image: undefined }))
        setCourseForm((prev) => {
            if (prev.preview) URL.revokeObjectURL(prev.preview)
            return { ...prev, image: file, removeFile: false, preview: file.type === 'application/pdf' ? '' : URL.createObjectURL(file) }
        })
    }

    const handleSaveCourse = async (e) => {
        e.preventDefault()
        const next = {}
        if (!courseForm.title.trim()) next.title = ar ? 'اسم الشهادة مطلوب' : 'Title is required'
        if (!courseForm.id && !courseForm.image) {
            next.image = ar ? 'ارفع صورة أو ملف PDF للشهادة.' : 'Upload an image or a PDF of the certificate.'
        }
        if (courseForm.completed_at && courseForm.completed_at > todayISO()) {
            next.completed_at = ar ? 'تاريخ الإنجاز لا يمكن أن يكون في المستقبل' : 'The completion date cannot be in the future'
        }
        setCourseErrors(next)
        if (Object.keys(next).length) return
        const body = {
            title: courseForm.title.trim(),
            provider: courseForm.provider.trim() || null,
            completed_at: courseForm.completed_at || null,
        }
        setCourseBusy(true)
        try {
            if (courseForm.id) {
                // Edit: the details first, then the file on its own route
                // (POST to replace it, DELETE to remove it; the course stays).
                await courseService.update(courseForm.id, body)
                if (courseForm.image) await courseService.uploadCertificate(courseForm.id, courseForm.image)
                else if (courseForm.removeFile && courseForm.hasFile) await courseService.deleteCertificate(courseForm.id)
            } else if (courseForm.image) {
                // New course with its file: one multipart request (field "certificate").
                const fd = new FormData()
                fd.append('title', body.title)
                fd.append('provider', body.provider || '')
                fd.append('completed_at', body.completed_at || '')
                fd.append('certificate', courseForm.image)
                await courseService.create(fd)
            } else {
                await courseService.create(body)
            }
            if (courseForm.preview) URL.revokeObjectURL(courseForm.preview)
            setCourseForm(null)
            loadLists()
            showToast(courseForm.id ? (ar ? 'تم تعديل الشهادة' : 'Certificate updated') : (ar ? 'تمت إضافة الشهادة' : 'Certificate added'))
        } catch (err) {
            // Editing: the details may be saved even if the file step failed, so show what the server has now.
            if (courseForm.id) loadLists()
            if (err?.errors) {
                // The API names the file "certificate"; the form shows its error under the file box.
                setCourseErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k === 'certificate' ? 'image' : k, v?.[0]])))
            } else {
                showToast(apiErrorMessage(err, ar), 'error')
            }
        } finally {
            setCourseBusy(false)
        }
    }

    const askDeleteCourse = (course) => {
        setConfirmBox({
            title: ar ? 'حذف الشهادة؟' : 'Delete certificate?',
            message: course.title,
            confirmLabel: ar ? 'حذف' : 'Delete',
            run: async () => {
                await courseService.remove(course.id)
                loadLists()
                showToast(ar ? 'تم حذف الشهادة' : 'Certificate deleted')
            },
        })
    }

    const handlePreviewCv = async () => {
        if (!account?.has_cv) {
            showToast(ar ? 'لم ترفع سيرة ذاتية بعد' : 'You have not uploaded a CV yet', 'info')
            return
        }
        try {
            const blob = await profileService.downloadCv()
            window.open(URL.createObjectURL(blob), '_blank')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        }
    }

    // Everything below comes from the API account (/me).
    const profile = {
        name: account?.name || '',
        headline: account?.headline || '',
        location: account?.location || '',
        major: account?.major || '',
        city: account?.city || '',
        about: account?.about || '',
    }
    // Keys come from the API (major / city); labels follow the site language.
    const majorLabel = profile.major && profile.major !== 'other' ? (MAJORS.find((m) => m.key === profile.major)?.[ar ? 'ar' : 'en'] || account?.major_label || '') : ''
    const cityLabel = profile.city ? (CITIES.find((c) => c.key === profile.city)?.[ar ? 'ar' : 'en'] || account?.city_label || '') : ''
    // A bio generated from the quick questions follows the site language.
    if (profile.headline && isAutoAbout(profile.about, profile.headline)) {
        profile.about = autoAbout(profile.headline, ar)
    }

    const effectiveSkills = Array.isArray(account?.skills) ? account.skills : []
    const effectiveInterests = Array.isArray(account?.interests) ? account.interests : []

    // `focus` ('experience' | 'projects') appends a blank entry and scrolls the form to that section.
    const openEdit = (focus) => {
        const experience = shownExperience.map(({ title, org, period, desc }) => ({ title, org: org || '', period: period || '', desc: desc || '' }))
        const projects = shownProjects.map(({ id, title, desc }) => ({ id, title, desc: desc || '' }))
        if (focus === 'experience') experience.push({ title: '', org: '', period: '', desc: '' })
        if (focus === 'projects') projects.push({ title: '', desc: '' })
        setDraft({ ...profile, skills: effectiveSkills.join(', '), interests: effectiveInterests.join(', '), experience, projects })
        setEditError('')
        setEditOpen(true)
        if (typeof focus === 'string') {
            setTimeout(() => document.getElementById(`edit-${focus}`)?.scrollIntoView({ block: 'start' }), 50)
        }
    }

    // Open edit modal automatically if triggered from external link/query param (e.g. from Home page)
    useEffect(() => {
        const params = new URLSearchParams(location.search)
        if (location.state?.openEdit || params.get('edit') === 'true') {
            openEdit()
            navigate('/app/profile', { replace: true, state: {} })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.search, location.state])

    const updateItem = (list, index, key, value) =>
        setDraft((d) => ({ ...d, [list]: d[list].map((item, i) => (i === index ? { ...item, [key]: value } : item)) }))
    const removeItem = (list, index) => setDraft((d) => ({ ...d, [list]: d[list].filter((_, i) => i !== index) }))
    const addItem = (list, blank) => setDraft((d) => ({ ...d, [list]: [...d[list], blank] }))

    const closeEdit = () => {
        setEditOpen(false)
        document.body.style.overflow = ''
    }

    const handleSaveProfile = async (e) => {
        if (e?.preventDefault) e.preventDefault()
        if (savingProfile) return
        const keepFilled = (list, requiredKey) => (list || [])
            .map((item) => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : (v ?? '')])))
            .filter((item) => item[requiredKey])
        const next = {
            name: (draft.name || '').trim(),
            headline: (draft.headline || '').trim(),
            location: (draft.location || '').trim(),
            major: draft.major || '',
            city: draft.city || '',
            about: (draft.about || '').trim(),
            skills: typeof draft.skills === 'string'
                ? draft.skills.split(/[,،]/).map((s) => s.trim()).filter(Boolean)
                : (Array.isArray(draft.skills) ? draft.skills : []),
            interests: typeof draft.interests === 'string'
                ? draft.interests.split(/[,،]/).map((s) => s.trim()).filter(Boolean)
                : (Array.isArray(draft.interests) ? draft.interests : []),
            experience: keepFilled(draft.experience, 'title'),
            // Each project keeps its place in the draft (draftIndex), so a project created
            // before a later step fails gets its new id back into the draft (no duplicate on retry).
            projects: keepFilled((draft.projects || []).map((item, i) => ({ ...item, draftIndex: i })), 'title'),
        }
        if (!next.name) {
            setEditError(ar ? 'الاسم مطلوب' : 'Name is required')
            return
        }
        // The API counts a profile as complete only with a headline and at least one skill;
        // without them the student is sent back to the first-time questions on the next login.
        if (!next.headline) {
            setEditError(ar ? 'المسمى التعريفي مطلوب' : 'Headline is required')
            return
        }
        if (next.skills.length === 0) {
            setEditError(ar ? 'أضف مهارة واحدة على الأقل' : 'Add at least one skill')
            return
        }
        setEditError('')
        setSavingProfile(true)
        try {
            // PATCH /profile — lists are sent whole and replace what was saved.
            await profileService.update({
                name: next.name,
                headline: next.headline || null,
                location: next.location || null,
                major: next.major || null,
                city: next.city || null,
                about: next.about || null,
                skills: [...new Map(next.skills.map((x) => [x.toLowerCase(), x])).values()],
                interests: [...new Map(next.interests.map((x) => [x.toLowerCase(), x])).values()],
                experience: next.experience.map((x) => ({
                    title: x.title,
                    organization: x.org || null,
                    period: x.period || null,
                    description: x.desc || null,
                })),
            })
            // Featured projects = challenge submissions: create new, update changed, delete removed.
            const keptIds = new Set(next.projects.filter((x) => x.id).map((x) => x.id))
            const jobs = []
            const created = [] // [draftIndex, promise] of the new projects
            submissions.forEach((sub) => { if (!keptIds.has(sub.id)) jobs.push(challengeService.remove(sub.id)) })
            next.projects.forEach((proj) => {
                const body = { title: proj.title, description: proj.desc || null }
                if (!proj.id) {
                    const job = challengeService.create(body)
                    created.push([proj.draftIndex, job])
                    jobs.push(job)
                } else {
                    const before = submissions.find((sub) => sub.id === proj.id)
                    if (!before || before.title !== proj.title || (before.description || '') !== (proj.desc || '')) {
                        jobs.push(challengeService.update(proj.id, body))
                    }
                }
            })
            const results = await Promise.allSettled(jobs)
            const failed = results.find((r) => r.status === 'rejected')
            if (failed) {
                // Some steps were saved: keep the new ids in the draft and show what the server has now.
                const newIds = new Map()
                await Promise.all(created.map(([index, job]) => job.then((res) => { if (res?.data?.id) newIds.set(index, res.data.id) }, () => {})))
                if (newIds.size) {
                    setDraft((d) => ({ ...d, projects: d.projects.map((item, i) => (newIds.has(i) ? { ...item, id: newIds.get(i) } : item)) }))
                }
                refresh().catch(() => {})
                loadLists()
                throw failed.reason
            }
            await refresh()
            loadLists()
            closeEdit()
            showToast(ar ? 'تم حفظ الملف الشخصي' : 'Profile saved')
        } catch (err) {
            setEditError(apiErrorMessage(err, ar))
        } finally {
            setSavingProfile(false)
        }
    }

    // While any modal/dialog on this page is open, the page behind it must not
    // scroll, and Escape closes whichever one is open (closest/most-recent first).
    useEffect(() => {
        const anyOpen = editOpen || pwOpen || privacyOpen || emailOpen || deleteOpen || !!confirmBox || !!courseForm || !!certModal
        if (!anyOpen) return undefined
        document.body.style.overflow = 'hidden'
        const onKey = (e) => {
            if (e.key !== 'Escape') return
            if (certModal) setCertModal(null)
            else if (courseForm) closeCourse()
            else if (confirmBox) closeConfirm()
            else if (deleteOpen) closeDelete()
            else if (emailOpen) closeEmail()
            else if (privacyOpen) closePrivacy()
            else if (pwOpen) closePw()
            else if (editOpen) closeEdit()
        }
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [editOpen, pwOpen, privacyOpen, emailOpen, deleteOpen, confirmBox, courseForm, certModal])



    const STATS = [
        {
            icon: 'emoji_events',
            color: 'text-primary',
            bg: 'bg-primary/10',
            value: String(account?.stats?.competitions_joined ?? 0),
            label: ar ? 'مسابقات انضممت إليها' : 'Competitions Joined',
        },
        {
            icon: 'event_available',
            color: 'text-secondary',
            bg: 'bg-secondary/10',
            value: String(eventsJoined),
            label: ar ? 'فعاليات وورش ودورات شاركت فيها' : 'Events, Workshops & Courses Joined',
        },
        {
            icon: 'group',
            color: 'text-tertiary',
            bg: 'bg-tertiary/10',
            value: String(account?.stats?.teams_led ?? 0),
            label: ar ? 'فرق قدتها' : 'Teams Led',
        },
    ]

    // Certifications = the student's courses (GET /my/courses).
    const CERTS = courses.map((c) => ({
        id: String(c.id),
        course: c,
        title: c.title,
        sub: [
            c.provider,
            c.is_completed
                ? (ar ? `أُنجزت ${formatDate(c.completed_at, ar)}` : `Completed ${formatDate(c.completed_at, ar)}`)
                : (ar ? 'قيد التعلّم' : 'In progress'),
        ].filter(Boolean).join(' - '),
    }))

    const shownExperience = (Array.isArray(account?.experience) ? account.experience : []).map((item, i) => ({
        icon: i % 2 ? 'terminal' : 'hub',
        iconColor: i % 2 ? 'text-secondary' : 'text-primary',
        orgColor: i % 2 ? 'text-secondary' : 'text-primary',
        title: item.title,
        org: item.organization || '',
        period: item.period || '',
        desc: item.description || '',
    }))
    // Featured projects = challenge submissions (GET /my/challenge-submissions).
    const shownProjects = submissions.map((sub) => ({ id: sub.id, img: null, title: sub.title, desc: sub.description || '', link: sub.link }))

    const coverImg = account?.cover_image || DEFAULT_COVER
    const avatarImg = account?.avatar || initialsAvatar(profile.name)

    return (
        <>
            <AppPageHead title={ar ? 'الملف الشخصي | EVENTIFY' : 'Profile | EVENTIFY'} />

            {/* Hidden file inputs */}
            <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
            <input ref={cvInputRef} type="file" accept=".pdf,.docx" className="hidden" onChange={handleCvChange} />
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />

            {/* Confirm delete dialog */}
            {confirmBox && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closeConfirm() }}>
                    <div
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-sm w-full shadow-2xl border border-gray-100 dark:border-white/10 p-6 space-y-4"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="confirm-box-title"
                    >
                        <h3 id="confirm-box-title" className="text-lg font-bold text-gray-900 dark:text-white">{confirmBox.title}</h3>
                        {confirmBox.message && <p className="text-sm text-on-surface-variant">{confirmBox.message}</p>}
                        <div className="flex justify-end gap-3 pt-2">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closeConfirm} disabled={confirmBusy}>
                                {ar ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="button" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: '#B3261E', color: '#ffffff' }} onClick={runConfirm} disabled={confirmBusy}>
                                {confirmBusy ? (ar ? 'جارٍ الحذف...' : 'Deleting...') : confirmBox.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add / Edit Course Modal */}
            {courseForm && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closeCourse() }}>
                    <form
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="course-form-title"
                        onSubmit={handleSaveCourse}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <h3 id="course-form-title" className="text-lg font-bold text-gray-900 dark:text-white">
                                {courseForm.id ? (ar ? 'تعديل الشهادة' : 'Edit certificate') : (ar ? 'إضافة شهادة' : 'Add certificate')}
                            </h3>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closeCourse}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-4">
                            <label className={LABEL}>
                                {ar ? 'اسم الشهادة / الكورس' : 'Certificate / course title'}
                                <input className={INPUT} maxLength={150} value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} aria-invalid={courseErrors.title ? true : undefined} />
                                {courseErrors.title && <span className="text-sm text-error font-normal" role="alert">{courseErrors.title}</span>}
                            </label>
                            <label className={LABEL}>
                                {ar ? 'الجهة المانحة (اختياري)' : 'Provider (optional)'}
                                <input className={INPUT} maxLength={100} value={courseForm.provider} onChange={(e) => setCourseForm({ ...courseForm, provider: e.target.value })} placeholder={ar ? 'مثال: Coursera' : 'e.g. Coursera'} />
                                {courseErrors.provider && <span className="text-sm text-error font-normal" role="alert">{courseErrors.provider}</span>}
                            </label>
                            <label className={LABEL}>
                                {ar ? 'تاريخ الإنجاز' : 'Completion date'}
                                <input className={INPUT} type="date" max={todayISO()} value={courseForm.completed_at} onChange={(e) => setCourseForm({ ...courseForm, completed_at: e.target.value })} aria-invalid={courseErrors.completed_at ? true : undefined} />
                                <span className="text-xs text-outline font-normal">{ar ? 'اتركه فارغاً إذا كنت ما زلت تتعلّم.' : 'Leave empty if you are still learning.'}</span>
                                {courseErrors.completed_at && <span className="text-sm text-error font-normal" role="alert">{courseErrors.completed_at}</span>}
                            </label>
                            <div className={LABEL}>
                                {ar ? `ملف الشهادة: صورة أو PDF${courseForm.id ? ' (اختياري)' : ''}` : `Certificate file: image or PDF${courseForm.id ? ' (optional)' : ''}`}
                                <label className={`${PRESS} flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-outline-variant bg-surface px-3 py-3 hover:border-primary`}>
                                    {courseForm.image && isPdfFile(courseForm.image) ? (
                                        <span className="material-symbols-outlined text-[36px] text-primary">picture_as_pdf</span>
                                    ) : courseForm.preview ? (
                                        <img src={courseForm.preview} alt="" className="h-14 w-14 shrink-0 rounded-md border border-outline-variant object-cover" />
                                    ) : savedCourseFile ? (
                                        <span className="material-symbols-outlined text-[36px] text-primary">{courseForm.fileType === 'pdf' ? 'picture_as_pdf' : 'image'}</span>
                                    ) : (
                                        <span className="material-symbols-outlined text-[28px] text-outline">upload_file</span>
                                    )}
                                    <span className="min-w-0 text-sm font-normal text-on-surface-variant">
                                        {courseForm.image
                                            ? courseForm.image.name
                                            : savedCourseFile
                                                ? (
                                                    <>
                                                        {courseForm.fileName && <span className="block truncate font-medium text-on-surface" dir="ltr">{courseForm.fileName}</span>}
                                                        {ar ? 'اضغط لاستبدال الملف' : 'Click to replace the file'}
                                                    </>
                                                )
                                                : (ar ? 'ارفع شهادتك (صورة JPG أو PNG أو WEBP، أو PDF، حتى 2MB)' : 'Upload your certificate (JPG, PNG, WEBP or PDF, up to 2MB)')}
                                    </span>
                                    <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={pickCourseImage} />
                                </label>
                                {savedCourseFile && (
                                    <button type="button" className={`${PRESS} self-start text-sm font-semibold text-error hover:underline`} onClick={() => setCourseForm({ ...courseForm, removeFile: true })}>
                                        {ar ? 'حذف الملف' : 'Remove the file'}
                                    </button>
                                )}
                                {courseForm.removeFile && courseForm.hasFile && !courseForm.image && (
                                    <span className="text-sm font-normal text-on-surface-variant">
                                        {ar ? 'سيُحذف ملف الشهادة عند الحفظ، وتبقى الشهادة.' : 'The certificate file will be removed when you save; the certificate stays.'}{' '}
                                        <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setCourseForm({ ...courseForm, removeFile: false })}>
                                            {ar ? 'تراجع' : 'Undo'}
                                        </button>
                                    </span>
                                )}
                                {courseErrors.image && <span className="text-sm text-error font-normal" role="alert">{courseErrors.image}</span>}
                            </div>
                        </div>
                        <footer className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closeCourse}>
                                {ar ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="submit" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }} disabled={courseBusy}>
                                {courseBusy ? (ar ? 'جارٍ الحفظ...' : 'Saving...') : (ar ? 'حفظ' : 'Save')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Toast */}
            {toast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full shadow-xl font-label-md text-white fade-in-up" style={{ backgroundColor: toast.tone === 'success' ? '#1e7a4f' : 'var(--accent)' }}>
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: '"FILL" 1' }}>
                        {toast.tone === 'success' ? 'check_circle' : 'info'}
                    </span>
                    {toast.msg}
                </div>
            )}

            {/* Edit Profile Modal */}
            {editOpen && draft && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closeEdit() }}>
                    <form
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="edit-profile-title"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleSaveProfile}
                        noValidate
                    >
                        <header className="shrink-0 flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="edit-profile-title" className="text-lg font-bold text-gray-900 dark:text-white">{ar ? 'تعديل الملف الشخصي' : 'Edit Profile'}</h3>
                                <p className="text-sm text-on-surface-variant">{ar ? 'حدّث بياناتك وسيظهر التعديل في ملفك مباشرة.' : 'Update your details and they show on your profile right away.'}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closeEdit}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>

                        <div data-edit-body className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-5">
                            <fieldset className="space-y-3 rounded-xl border border-outline-variant/50 p-4">
                                <legend className={LEGEND}><span className="material-symbols-outlined text-[18px] text-primary">person</span>{ar ? 'المعلومات الأساسية' : 'Basics'}</legend>
                                {[
                                    { key: 'name', label: ar ? 'الاسم' : 'Name', max: 60 },
                                    { key: 'headline', label: ar ? 'المسمى التعريفي' : 'Headline', max: 100 },
                                    { key: 'location', label: ar ? 'الموقع' : 'Location', max: 100 },
                                ].map(({ key, label, max }) => (
                                    <label key={key} className={LABEL}>
                                        {label}
                                        <input className={INPUT} maxLength={max} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
                                    </label>
                                ))}
                                {[
                                    { key: 'major', label: ar ? 'التخصص' : 'Major', options: MAJORS },
                                    { key: 'city', label: ar ? 'المدينة' : 'City', options: CITIES },
                                ].map(({ key, label, options }) => (
                                    <label key={key} className={LABEL}>
                                        {label}
                                        <select className={INPUT} value={draft[key] || ''} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}>
                                            <option value="">{ar ? 'غير محدد' : 'Not specified'}</option>
                                            {options.map((o) => <option key={o.key} value={o.key}>{ar ? o.ar : o.en}</option>)}
                                        </select>
                                    </label>
                                ))}
                                <label className={LABEL}>
                                    {ar ? 'نبذة عني' : 'About'}
                                    <textarea className={INPUT} rows={4} maxLength={600} value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} />
                                    <span className="text-xs text-outline">{draft.about.length} / 600</span>
                                </label>
                            </fieldset>

                            <fieldset className="space-y-3 rounded-xl border border-outline-variant/50 p-4">
                                <legend className={LEGEND}><span className="material-symbols-outlined text-[18px] text-primary">psychology</span>{ar ? 'المهارات' : 'Skills'}</legend>
                                <label className={LABEL}>
                                    {ar ? 'المهارات (افصل بينها بفاصلة)' : 'Skills (separate with commas)'}
                                    <input className={INPUT} value={draft.skills} onChange={(e) => setDraft({ ...draft, skills: e.target.value })} />
                                </label>
                            </fieldset>

                            <fieldset className="space-y-3 rounded-xl border border-outline-variant/50 p-4">
                                <legend className={LEGEND}><span className="material-symbols-outlined text-[18px] text-[color:var(--accent)]">interests</span>{ar ? 'مجالات الاهتمام والشغف' : 'Interests & Learning Aspirations'}</legend>
                                <label className={LABEL}>
                                    {ar ? 'المجالات والاهتمامات (افصل بينها بفاصلة)' : 'Topics & Interests (separate with commas)'}
                                    <input className={INPUT} value={draft.interests || ''} onChange={(e) => setDraft({ ...draft, interests: e.target.value })} placeholder={ar ? 'مثال: الذكاء الاصطناعي، الأمن السيبراني، تطوير الويب' : 'e.g. AI & ML, Cybersecurity, Web Development'} />
                                </label>
                            </fieldset>

                            <fieldset id="edit-experience" className="space-y-3 rounded-xl border border-outline-variant/50 p-4">
                                <legend className={LEGEND}><span className="material-symbols-outlined text-[18px] text-primary">work</span>{ar ? 'الخبرات' : 'Experience'}</legend>
                                {draft.experience.map((item, i) => (
                                    <div key={i} className="rounded-lg bg-surface-container-low p-3 space-y-2">
                                        {[
                                            { key: 'title', label: ar ? 'المسمى' : 'Title' },
                                            { key: 'org', label: ar ? 'الجهة' : 'Organization' },
                                            { key: 'period', label: ar ? 'الفترة' : 'Period' },
                                        ].map(({ key, label }) => (
                                            <input
                                                key={key}
                                                className={INPUT}
                                                aria-label={`${ar ? 'خبرة' : 'Experience'} ${i + 1} ${label}`}
                                                placeholder={label}
                                                maxLength={120}
                                                value={item[key]}
                                                onChange={(e) => updateItem('experience', i, key, e.target.value)}
                                            />
                                        ))}
                                        <textarea
                                            className={INPUT}
                                            aria-label={`${ar ? 'خبرة' : 'Experience'} ${i + 1} ${ar ? 'الوصف' : 'Description'}`}
                                            placeholder={ar ? 'الوصف' : 'Description'}
                                            rows={3}
                                            maxLength={400}
                                            value={item.desc}
                                            onChange={(e) => updateItem('experience', i, 'desc', e.target.value)}
                                        />
                                        <button type="button" className={`${PRESS} inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-error hover:bg-error/10`} onClick={() => removeItem('experience', i)}>
                                            <span className="material-symbols-outlined text-[16px]">delete</span>{ar ? 'حذف هذه الخبرة' : 'Remove this experience'}
                                        </button>
                                    </div>
                                ))}
                                <button type="button" className={`${PRESS} inline-flex items-center gap-1 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5`} onClick={() => addItem('experience', { title: '', org: '', period: '', desc: '' })}>
                                    <span className="material-symbols-outlined text-[18px]">add</span>{ar ? 'إضافة خبرة' : 'Add experience'}
                                </button>
                            </fieldset>

                            <fieldset id="edit-projects" className="space-y-3 rounded-xl border border-outline-variant/50 p-4">
                                <legend className={LEGEND}><span className="material-symbols-outlined text-[18px] text-primary">rocket_launch</span>{ar ? 'المشاريع المميزة' : 'Featured Projects'}</legend>
                                {draft.projects.map((item, i) => (
                                    <div key={i} className="rounded-lg bg-surface-container-low p-3 space-y-2">
                                        <input
                                            className={INPUT}
                                            aria-label={`${ar ? 'مشروع' : 'Project'} ${i + 1} ${ar ? 'العنوان' : 'Title'}`}
                                            placeholder={ar ? 'عنوان المشروع' : 'Project title'}
                                            maxLength={120}
                                            value={item.title}
                                            onChange={(e) => updateItem('projects', i, 'title', e.target.value)}
                                        />
                                        <textarea
                                            className={INPUT}
                                            aria-label={`${ar ? 'مشروع' : 'Project'} ${i + 1} ${ar ? 'الوصف' : 'Description'}`}
                                            placeholder={ar ? 'الوصف' : 'Description'}
                                            rows={3}
                                            maxLength={400}
                                            value={item.desc}
                                            onChange={(e) => updateItem('projects', i, 'desc', e.target.value)}
                                        />
                                        <button type="button" className={`${PRESS} inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-error hover:bg-error/10`} onClick={() => removeItem('projects', i)}>
                                            <span className="material-symbols-outlined text-[16px]">delete</span>{ar ? 'حذف هذا المشروع' : 'Remove this project'}
                                        </button>
                                    </div>
                                ))}
                                <button type="button" className={`${PRESS} inline-flex items-center gap-1 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5`} onClick={() => addItem('projects', { title: '', desc: '' })}>
                                    <span className="material-symbols-outlined text-[18px]">add</span>{ar ? 'إضافة مشروع' : 'Add project'}
                                </button>
                            </fieldset>
                        </div>

                        <footer className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-t border-outline-variant/40 bg-white dark:bg-slate-800">
                            <p className="text-sm text-error" role="alert">{editError}</p>
                            <div className="flex gap-3">
                                <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closeEdit}>
                                    {ar ? 'إلغاء' : 'Cancel'}
                                </button>
                                <button type="button" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }} onClick={handleSaveProfile} disabled={savingProfile}>
                                    {savingProfile ? (ar ? 'جارٍ الحفظ...' : 'Saving...') : (ar ? 'حفظ' : 'Save')}
                                </button>
                            </div>
                        </footer>
                    </form>
                </div>
            )}

            {/* Change Password Modal */}
            {pwOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closePw() }}>
                    <form
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="change-password-title"
                        onSubmit={handleChangePassword}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="change-password-title" className="text-lg font-bold text-gray-900 dark:text-white">{ar ? 'تغيير كلمة المرور' : 'Change Password'}</h3>
                                <p className="text-sm text-on-surface-variant">{ar ? 'سيتم تسجيل خروجك من الأجهزة الأخرى.' : 'You will be signed out on your other devices.'}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closePw}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-4">
                            {[
                                { name: 'current_password', label: ar ? 'كلمة المرور الحالية' : 'Current password', auto: 'current-password' },
                                { name: 'password', label: ar ? 'كلمة المرور الجديدة' : 'New password', auto: 'new-password' },
                                { name: 'password_confirmation', label: ar ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password', auto: 'new-password' },
                            ].map(({ name, label, auto }) => (
                                <label key={name} className={LABEL}>
                                    {label}
                                    <input
                                        className={INPUT}
                                        name={name}
                                        type="password"
                                        autoComplete={auto}
                                        value={pw[name]}
                                        onChange={handlePwField}
                                        aria-invalid={pwErrors[name] ? true : undefined}
                                    />
                                    {pwErrors[name] && <span className="text-sm text-error font-normal" role="alert">{pwErrors[name]}</span>}
                                </label>
                            ))}
                            <p className="text-sm text-on-surface-variant">{ar ? '8 أحرف على الأقل، وفيها حرف كبير وحرف صغير ورقم.' : 'At least 8 characters, with upper and lower case letters and a number.'}</p>
                        </div>
                        <footer className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closePw}>
                                {ar ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="submit" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }} disabled={pwBusy}>
                                {pwBusy ? (ar ? 'جارٍ الحفظ...' : 'Saving...') : (ar ? 'تغيير' : 'Update')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Privacy Settings Modal: choose what to change */}
            {privacyOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closePrivacy() }}>
                    <div
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="privacy-settings-title"
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="privacy-settings-title" className="text-lg font-bold text-gray-900 dark:text-white">{ar ? 'إعدادات الخصوصية' : 'Privacy Settings'}</h3>
                                <p className="text-sm text-on-surface-variant">{ar ? 'إدارة بيانات تسجيل الدخول لحسابك.' : 'Manage the sign-in details of your account.'}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closePrivacy}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-3">
                            {[
                                { icon: 'lock_reset', label: ar ? 'تغيير كلمة المرور' : 'Change Password', hint: ar ? 'سيتم تسجيل خروجك من الأجهزة الأخرى.' : 'You will be signed out on your other devices.', action: openPwFromPrivacy },
                                { icon: 'alternate_email', label: ar ? 'تغيير البريد الإلكتروني' : 'Change Email', hint: account?.email || '', action: openEmail },
                                { icon: 'delete_forever', label: ar ? 'حذف الحساب' : 'Delete Account', hint: ar ? 'حذف حسابك نهائياً من المنصة.' : 'Permanently delete your account.', action: openDelete, danger: true },
                            ].map(({ icon, label, hint, action, danger }) => (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={action}
                                    className={`${PRESS} w-full flex items-center gap-3 p-4 rounded-xl border text-start transition-colors ${danger ? 'border-error/40 hover:border-error hover:bg-error/5' : 'border-outline-variant/60 hover:border-primary hover:bg-primary/5'}`}
                                >
                                    <span className={`material-symbols-outlined ${danger ? 'text-error' : 'text-primary'}`}>{icon}</span>
                                    <span className="flex-1 min-w-0">
                                        <span className={`block font-label-md text-label-md ${danger ? 'text-error' : 'text-on-surface dark:text-white'}`}>{label}</span>
                                        {hint && <span className="block text-sm text-on-surface-variant truncate" dir="auto">{hint}</span>}
                                    </span>
                                    <span className={`material-symbols-outlined text-outline text-[18px] ${ar ? 'rotate-180' : ''}`}>chevron_right</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Account Modal — 3 steps */}
            {deleteOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDelete() }}>
                    <form
                        className="ev-fade-up bg-surface-container-lowest rounded-2xl max-w-md w-full flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-account-title"
                        onSubmit={handleDeleteAccount}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div className="flex items-start gap-3">
                                <span className="w-10 h-10 shrink-0 rounded-full bg-error/10 text-error flex items-center justify-center">
                                    <span className="material-symbols-outlined">warning</span>
                                </span>
                                <div>
                                    <h3 id="delete-account-title" className="text-lg font-bold text-error">{ar ? 'حذف الحساب' : 'Delete Account'}</h3>
                                    <p className="text-sm text-on-surface-variant">
                                        {ar ? `الخطوة ${deleteStep} من 3` : `Step ${deleteStep} of 3`}
                                        {' — '}
                                        {deleteStep === 1
                                            ? (ar ? 'لماذا تريد حذف حسابك؟' : 'Why are you leaving?')
                                            : deleteStep === 2
                                                ? (ar ? 'ماذا سيحدث' : 'What will happen')
                                                : (ar ? 'التأكيد' : 'Confirm')}
                                    </p>
                                </div>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closeDelete}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>

                        {/* progress */}
                        <div className="flex gap-1.5 px-6 pt-4" aria-hidden="true">
                            {[1, 2, 3].map((n) => (
                                <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= deleteStep ? 'bg-error' : 'bg-outline-variant/40'}`} />
                            ))}
                        </div>

                        <div className="px-6 py-5 space-y-4">
                            {deleteStep === 1 && (
                                <fieldset className="space-y-2.5">
                                    <legend className="text-sm text-on-surface-variant mb-2">{ar ? 'اختياري — يساعدنا رأيك على تحسين المنصة.' : 'Optional — your answer helps us improve.'}</legend>
                                    {DELETE_REASONS.map((r) => (
                                        <label key={r.key} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${deleteReason === r.key ? 'border-error bg-error/5' : 'border-outline-variant/60 hover:bg-surface-container'}`}>
                                            <input
                                                type="radio"
                                                name="delete-reason"
                                                value={r.key}
                                                checked={deleteReason === r.key}
                                                onChange={() => setDeleteReason(r.key)}
                                                className="text-error focus:ring-error/30"
                                            />
                                            <span className="text-sm text-on-surface">{ar ? r.ar : r.en}</span>
                                        </label>
                                    ))}
                                    {deleteReason === 'other' && (
                                        <textarea
                                            className={`${INPUT} min-h-[80px]`}
                                            maxLength={500}
                                            dir="auto"
                                            placeholder={ar ? 'اكتب السبب...' : 'Tell us why...'}
                                            value={deleteReasonOther}
                                            onChange={(e) => setDeleteReasonOther(e.target.value)}
                                            aria-label={ar ? 'سبب آخر' : 'Other reason'}
                                        />
                                    )}
                                </fieldset>
                            )}

                            {deleteStep === 2 && (
                                <div className="rounded-xl bg-error/5 border border-error/20 p-4 text-sm text-on-surface">
                                    <ul className="space-y-2 list-disc ps-5 text-on-surface-variant">
                                        <li>
                                            <span className="font-semibold text-on-surface">
                                                {ar
                                                    ? `يتوقف حسابك فوراً، ويُحذف نهائياً بعد ${DELETE_GRACE_DAYS} يوماً.`
                                                    : `Your account is deactivated now and deleted for good after ${DELETE_GRACE_DAYS} days.`}
                                            </span>
                                        </li>
                                        <li>
                                            {ar
                                                ? `إذا سجّلت الدخول خلال ${DELETE_GRACE_DAYS} يوماً يُلغى الحذف.`
                                                : `Signing in within ${DELETE_GRACE_DAYS} days cancels the deletion.`}
                                        </li>
                                        <li>{ar ? 'يُلغى تسجيلك في الفعاليات القادمة، وتخرج من فرقك.' : 'Your registrations in upcoming events are cancelled and you leave your teams.'}</li>
                                        <li>{ar ? 'إن كنت قائد فريق، تنتقل القيادة إلى أقدم عضو.' : 'If you lead a team, the longest-standing member becomes the leader.'}</li>
                                        <li>{ar ? 'ستصلك رسالة على بريدك الإلكتروني بموعد الحذف.' : 'We will email you the deletion date.'}</li>
                                    </ul>
                                </div>
                            )}

                            {deleteStep === 3 && (
                                <>
                                    <label className={LABEL}>
                                        {ar ? 'كلمة المرور الحالية' : 'Current password'}
                                        <input
                                            className={INPUT}
                                            name="current_password"
                                            type="password"
                                            autoComplete="current-password"
                                            value={deletePassword}
                                            onChange={(e) => { setDeletePassword(e.target.value); if (deleteError) setDeleteError('') }}
                                            aria-invalid={deleteError ? true : undefined}
                                        />
                                        {deleteError && <span className="text-sm text-error font-normal" role="alert">{deleteError}</span>}
                                    </label>
                                    <label className={LABEL}>
                                        <span>
                                            {ar ? 'اكتب ' : 'Type '}
                                            <bdi className="font-bold text-error">{deleteConfirmPhrase}</bdi>
                                            {ar ? ' للتأكيد' : ' to confirm'}
                                        </span>
                                        <input
                                            className={INPUT}
                                            // Unique name + no history/autofill, so Chrome stops
                                            // offering earlier entries (blue fill) in this box.
                                            name="eventify-delete-confirmation-words"
                                            type="text"
                                            autoComplete="off"
                                            autoCorrect="off"
                                            autoCapitalize="off"
                                            spellCheck={false}
                                            data-lpignore="true"
                                            data-1p-ignore="true"
                                            data-form-type="other"
                                            value={deletePhrase}
                                            onChange={(e) => setDeletePhrase(e.target.value)}
                                            aria-invalid={deletePhrase && !phraseOk ? true : undefined}
                                        />
                                    </label>
                                </>
                            )}
                        </div>

                        <footer className="flex justify-between gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button
                                type="button"
                                className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`}
                                onClick={() => (deleteStep === 1 ? closeDelete() : setDeleteStep((n) => n - 1))}
                                disabled={deleteBusy}
                            >
                                {deleteStep === 1 ? (ar ? 'تراجع' : 'Cancel') : (ar ? 'السابق' : 'Back')}
                            </button>
                            <button
                                type="submit"
                                className={`${PRESS} px-6 py-2.5 rounded-full font-semibold bg-error text-white hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0`}
                                disabled={deleteStep === 3 && (!deletePassword || !phraseOk || deleteBusy)}
                            >
                                {deleteStep < 3
                                    ? (ar ? 'التالي' : 'Next')
                                    : deleteBusy ? (ar ? 'جارٍ الحذف...' : 'Deleting...') : (ar ? 'حذف حسابي' : 'Delete my account')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Change Email Modal */}
            {emailOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) closeEmail() }}>
                    <form
                        className="ev-fade-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="change-email-title"
                        onSubmit={handleChangeEmail}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="change-email-title" className="text-lg font-bold text-gray-900 dark:text-white">{ar ? 'تغيير البريد الإلكتروني' : 'Change Email'}</h3>
                                <p className="text-sm text-on-surface-variant">{ar ? 'سنرسل رابط تأكيد إلى البريد الجديد، ويبقى بريدك الحالي فعّالاً حتى تأكيده.' : 'We will send a confirmation link to the new email. Your current email keeps working until then.'}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={ar ? 'إغلاق' : 'Close'} onClick={closeEmail}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-4">
                            <div className="text-sm">
                                <span className="text-on-surface-variant">{ar ? 'البريد الحالي: ' : 'Current email: '}</span>
                                <bdi className="font-semibold text-on-surface dark:text-white">{account?.email}</bdi>
                            </div>
                            {account?.pending_email && (
                                <p className="text-sm rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 px-3 py-2" role="status">
                                    {ar ? 'بانتظار تأكيد: ' : 'Waiting for confirmation: '}<bdi className="font-semibold">{account.pending_email}</bdi>
                                    {ar ? ' — افتح الرابط المرسل إليه، أو أدخل بريداً آخر أدناه.' : ' — open the link we sent there, or enter another email below.'}
                                </p>
                            )}
                            {[
                                { name: 'email', type: 'email', label: ar ? 'البريد الإلكتروني الجديد' : 'New email', auto: 'email' },
                                { name: 'current_password', type: 'password', label: ar ? 'كلمة المرور الحالية' : 'Current password', auto: 'current-password' },
                            ].map(({ name, type, label, auto }) => (
                                <label key={name} className={LABEL}>
                                    {label}
                                    <input
                                        className={INPUT}
                                        name={name}
                                        type={type}
                                        dir={type === 'email' ? 'ltr' : undefined}
                                        autoComplete={auto}
                                        value={emailForm[name]}
                                        onChange={handleEmailField}
                                        aria-invalid={emailErrors[name] ? true : undefined}
                                    />
                                    {emailErrors[name] && <span className="text-sm text-error font-normal" role="alert">{emailErrors[name]}</span>}
                                </label>
                            ))}
                        </div>
                        <footer className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closeEmail}>
                                {ar ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="submit" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }} disabled={emailBusy}>
                                {emailBusy ? (ar ? 'جارٍ الإرسال...' : 'Sending...') : (ar ? 'إرسال رابط التأكيد' : 'Send confirmation link')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Certificate Modal */}
            {certModal && (
                <div className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onClick={() => setCertModal(null)}>
                    <div
                        className="bg-white dark:bg-slate-800 rounded-2xl p-8 max-w-md w-full shadow-2xl border border-gray-100 dark:border-white/10 ev-fade-up"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="cert-modal-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="text-center space-y-4">
                            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                                <span className="material-symbols-outlined text-primary text-3xl" style={{ fontVariationSettings: '"FILL" 1' }}>workspace_premium</span>
                            </div>
                            <h3 id="cert-modal-title" className="text-lg font-bold text-gray-900 dark:text-white">{certModal.title}</h3>
                            <p className="font-body-sm text-body-sm text-gray-500 dark:text-gray-400">{certModal.sub}</p>
                            {certModal.course?.has_certificate && certFile.status === 'loading' ? (
                                <div className="flex items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface p-4 text-sm text-on-surface-variant" role="status">
                                    <span className="material-symbols-outlined animate-spin">progress_activity</span>
                                    {ar ? 'جارٍ تحميل ملف الشهادة...' : 'Loading the certificate file...'}
                                </div>
                            ) : certModal.course?.has_certificate && certFile.status === 'error' ? (
                                <div className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm text-error" role="alert">
                                    {ar ? 'تعذّر تحميل ملف الشهادة. حاول مرة أخرى لاحقاً.' : 'Could not load the certificate file. Try again later.'}
                                </div>
                            ) : certFile.status === 'ok' && certModal.course?.certificate_type === 'pdf' ? (
                                <a href={certFile.url} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface p-4 text-primary font-semibold hover:bg-primary/5">
                                    <span className="material-symbols-outlined">picture_as_pdf</span>
                                    {ar ? 'فتح ملف الشهادة (PDF)' : 'Open certificate (PDF)'}
                                </a>
                            ) : certFile.status === 'ok' ? (
                                <img src={certFile.url} alt={certModal.title} className="w-full max-h-72 rounded-xl border border-outline-variant object-contain bg-surface" />
                            ) : (
                                <div className="border border-dashed border-primary/40 rounded-xl p-4 bg-primary/5">
                                    <p className="text-sm font-semibold text-primary">{ar ? 'شهادة أضفتها بنفسك' : 'A certificate you added yourself'}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{ar ? 'لم يُرفع ملف لهذه الشهادة بعد.' : 'No file has been uploaded for this certificate yet.'}</p>
                                </div>
                            )}
                            <button className="w-full py-3 rounded-full font-semibold transition-all duration-200 hover:opacity-85 active:scale-95" style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }} onClick={() => setCertModal(null)}>
                                {ar ? 'إغلاق' : 'Close'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div
                className="max-w-[1280px] mx-auto flex gap-6 px-container-margin-mobile md:px-container-margin-desktop pt-24 pb-0 relative"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Left Sidebar (Single Source of Truth) */}
                <AppSidebar />

                {/* Main Content */}
                <main className="flex-1 flex flex-col gap-6 min-w-0 pb-12">
                    {/* Profile Header Card */}
                    <section className="ev-fade-up ev-stagger-1 bg-surface-container-lowest rounded-2xl overflow-hidden premium-shadow border border-outline-variant/50">
                        <div className="h-48 w-full bg-cover bg-center relative" style={{ backgroundImage: `url("${coverImg}")` }}>
                            <div className={`absolute top-4 ${ar ? 'left-4' : 'right-4'} flex gap-2`}>
                                {account?.cover_image && (
                                    <button
                                        type="button"
                                        className="bg-surface/80 backdrop-blur-md p-2 rounded-full text-on-surface-variant hover:text-error transition-colors"
                                        aria-label={ar ? 'حذف الغلاف' : 'Remove cover'}
                                        title={ar ? 'حذف الغلاف' : 'Remove cover'}
                                        onClick={() => askDelete('cover')}
                                    >
                                        <span className="material-symbols-outlined">delete</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="bg-surface/80 backdrop-blur-md p-2 rounded-full text-on-surface-variant hover:text-primary transition-colors"
                                    aria-label={ar ? 'تعديل الغلاف' : 'Edit cover'}
                                    title={ar ? 'تغيير الغلاف' : 'Change cover'}
                                    onClick={() => coverInputRef.current?.click()}
                                >
                                    <span className="material-symbols-outlined">edit</span>
                                </button>
                            </div>
                        </div>
                        <div className="px-8 pb-8 relative z-10 space-y-5">
                            <div className={`flex flex-col md:flex-row md:items-end gap-6`}>
                                <div className="-mt-2 relative w-28 h-28 shrink-0">
                                    <div className="w-28 h-28 rounded-full border-4 border-surface-container-lowest overflow-hidden premium-shadow bg-surface ring-4 ring-transparent hover:ring-[color:var(--accent)]/30 hover:shadow-[0_0_30px_rgb(var(--accent-rgb)/0.3)] transition-all duration-500 group">
                                        <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt={ar ? 'صورة الملف الشخصي' : 'Profile'} src={avatarImg} />
                                    </div>
                                    <button
                                        type="button"
                                        className={`absolute bottom-0 ${ar ? 'left-0' : 'right-0'} w-9 h-9 rounded-full flex items-center justify-center shadow-md border-2 border-surface-container-lowest transition-transform hover:scale-110 active:scale-95`}
                                        style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                                        aria-label={ar ? 'تغيير الصورة الشخصية' : 'Change profile photo'}
                                        title={ar ? 'تغيير الصورة الشخصية' : 'Change profile photo'}
                                        onClick={() => avatarInputRef.current?.click()}
                                    >
                                        <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                                    </button>
                                    {account?.avatar && (
                                        <button
                                            type="button"
                                            className={`absolute top-0 ${ar ? 'left-0' : 'right-0'} w-8 h-8 rounded-full flex items-center justify-center shadow-md bg-surface text-on-surface-variant hover:text-error border border-outline-variant transition-transform hover:scale-110 active:scale-95`}
                                            aria-label={ar ? 'حذف الصورة الشخصية' : 'Remove profile photo'}
                                            title={ar ? 'حذف الصورة الشخصية' : 'Remove profile photo'}
                                            onClick={() => askDelete('avatar')}
                                        >
                                            <span className="material-symbols-outlined text-[16px]">delete</span>
                                        </button>
                                    )}
                                </div>
                                <div className={`flex-1 min-w-0 ${ar ? 'text-right' : ''}`}>
                                    <div className={`flex items-center gap-2`}>
                                        <h1 className="font-headline-lg text-headline-lg text-on-surface">{profile.name}</h1>
                                        <span className="material-symbols-outlined text-primary-container" style={{ fontVariationSettings: '"FILL" 1' }} title={ar ? 'ملف موثّق' : 'Verified Profile'}>verified</span>
                                    </div>
                                    {(profile.headline || majorLabel) && (
                                        <p className={`font-title-lg text-title-lg text-on-surface-variant flex items-center gap-1.5`}>
                                            <span className="material-symbols-outlined text-[22px] shrink-0">school</span>
                                            {profile.headline || majorLabel}
                                        </p>
                                    )}
                                    {(cityLabel || profile.location) && (
                                        <p className={`font-body-md text-body-md text-outline mt-1 flex items-center gap-1`}>
                                            <span className="material-symbols-outlined text-[18px]">location_on</span>
                                            {cityLabel || profile.location}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="px-8 pb-8">
                            <h3 className="font-headline-md text-headline-md mb-2">{ar ? 'نبذة عني' : 'About'}</h3>
                            <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                                {profile.about}
                            </p>
                        </div>
                    </section>

                    {/* Stats */}
                    <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {STATS.map(({ icon, color, bg, value, label }, i) => {
                            const CardInner = (
                                <>
                                    <div className={`flex justify-between items-start mb-4`}>
                                        <span className={`material-symbols-outlined ${color} p-2 ${bg} rounded-lg`}>{icon}</span>
                                    </div>
                                    <p className="font-mono text-headline-lg text-on-surface" data-count>
                                        <AnimatedCounter value={parseInt(value, 10)} />
                                    </p>
                                    <p className="font-label-md text-label-md text-on-surface-variant">{label}</p>
                                </>
                            )

                            const cardClasses = "ev-card spotlight row-animated bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/50 premium-shadow group transition-all duration-300 block text-start"

                            return (
                                <div
                                    key={label}
                                    className={cardClasses}
                                    style={{ '--stagger-idx': i }}
                                >
                                    {CardInner}
                                </div>
                            )
                        })}
                    </section>

                    {/* Experience */}
                    <section className="ev-fade-up ev-stagger-2 bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <div className={`flex justify-between items-center mb-6`}>
                            <h3 className="font-headline-md text-headline-md">{ar ? 'الخبرات' : 'Experience'}</h3>
                        </div>
                        {shownExperience.length === 0 && (
                            <p className={`font-body-md text-body-md text-on-surface-variant ${ar ? 'text-right' : ''}`}>
                                {ar ? 'لم تُضف خبرات بعد. أضفها من «تعديل الملف».' : 'No experience added yet. Add it from “Edit Profile”.'}
                            </p>
                        )}
                        <div className="space-y-6">
                            {shownExperience.map(({ icon, iconColor, title, org, orgColor, period, desc }, index) => (
                                <div
                                    key={`${title}-${index}`}
                                    className={`row-animated flex gap-4 ${ar ? 'text-right' : ''} p-3 rounded-xl hover:bg-surface-container-low/60 transition-colors duration-200`}
                                    style={{ '--stagger-idx': index }}
                                >
                                    <div className="w-12 h-12 bg-surface-container rounded-lg shrink-0 flex items-center justify-center">
                                        <span className={`material-symbols-outlined ${iconColor}`}>{icon}</span>
                                    </div>
                                    <div>
                                        <h4 className="font-title-lg text-title-lg">{title}</h4>
                                        <p className={`font-label-md text-label-md ${orgColor}`}>{org}</p>
                                        <p className="font-label-sm text-label-sm text-outline">{period}</p>
                                        <p className="font-body-md text-body-md text-on-surface-variant mt-2">{desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Skills */}
                    <section className="ev-fade-up ev-stagger-3 bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <h3 className="font-headline-md text-headline-md mb-6">{ar ? 'المهارات' : 'Skills'}</h3>
                        <p className="font-body-md text-body-md text-on-surface-variant mb-6">
                            {ar ? 'أبرز مهاراتك وقدراتك الأساسية المكتسبة عبر المنصة واستبيان التقييم الذكي.' : 'Showcase the participant\'s core skills and strengths extracted from CV and questionnaire.'}
                        </p>
                        <div className={`flex flex-wrap gap-3`}>
                            {effectiveSkills.map((label, i) => (
                                <span
                                    key={label}
                                    className="row-animated px-4 py-2 font-label-md text-label-md rounded-full bg-[color:var(--accent)]/10 text-[color:var(--accent)] border border-[color:var(--accent)]/20 hover:scale-105 transition-transform duration-200 cursor-default"
                                    style={{ '--stagger-idx': i }}
                                >
                                    {label}
                                </span>
                            ))}
                        </div>
                    </section>

                    {/* Interests & Aspirations */}
                    <section className="ev-fade-up ev-stagger-3 bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <div className={`flex items-center justify-between mb-4`}>
                            <h3 className="font-headline-md text-headline-md">{ar ? 'مجالات الاهتمام والشغف' : 'Interests & Learning Aspirations'}</h3>
                        </div>
                        <p className="font-body-md text-body-md text-on-surface-variant mb-6">
                            {ar ? 'المجالات والمواضيع التي تتطلع لاستكشافها والتعلم فيها عبر الفعاليات ومسابقات الهاكاثون.' : 'Topics and tracks you are eager to explore and build skills in through events.'}
                        </p>
                        <div className={`flex flex-wrap gap-3`}>
                            {effectiveInterests.map((interest, i) => (
                                <span
                                    key={interest}
                                    className="row-animated inline-flex items-center gap-2 px-4 py-2 font-label-md text-label-md rounded-full bg-[color:var(--accent)]/10 text-[color:var(--accent)] border border-[color:var(--accent)]/20 hover:scale-105 transition-transform duration-200 cursor-default"
                                    style={{ '--stagger-idx': i }}
                                >
                                    {interest}
                                </span>
                            ))}
                        </div>
                    </section>

                    {/* Upload CV */}
                    <section className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <div className="flex flex-col gap-4">
                            <div className={`flex items-center justify-between mb-4`}>
                                <h3 className="font-headline-md text-headline-md">{ar ? 'السيرة الذاتية' : 'Your CV'}</h3>
                                <span className="material-symbols-outlined text-primary">upload_file</span>
                            </div>
                            {account?.has_cv && !cvUploading ? (
                                /* Uploaded state */
                                <div
                                    onDragOver={(e) => { e.preventDefault(); if (!cvDragging) setCvDragging(true) }}
                                    onDragLeave={() => setCvDragging(false)}
                                    onDrop={handleCvDrop}
                                    className={`ev-fade-up relative overflow-hidden rounded-2xl border transition-all duration-200 ${cvDragging ? 'border-2 border-dashed border-primary bg-primary/10' : 'border-outline-variant/60 bg-surface-container-lowest hover:shadow-md'}`}
                                >
                                    {/* accent strip */}
                                    <span className="absolute inset-y-0 start-0 w-1 bg-gradient-to-b from-emerald-500 to-emerald-400" aria-hidden="true" />

                                    <div className="flex items-center gap-4 p-5 ps-6">
                                        {/* document tile */}
                                        <div className="relative shrink-0">
                                            <div className="w-14 h-[68px] rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 border border-primary/20 flex flex-col items-center justify-center gap-0.5">
                                                <span className="material-symbols-outlined text-[26px] text-primary">description</span>
                                                <span className="text-[10px] font-bold tracking-wider text-primary uppercase">
                                                    {((account.cv_name || '').split('.').pop() || 'pdf').slice(0, 4)}
                                                </span>
                                            </div>
                                            <span
                                                className="material-symbols-outlined absolute -top-2 -end-2 text-[22px] text-emerald-500 bg-surface-container-lowest rounded-full"
                                                style={{ fontVariationSettings: "'FILL' 1" }}
                                            >
                                                check_circle
                                            </span>
                                        </div>

                                        {/* info */}
                                        <div className="flex-1 min-w-0 text-start">
                                            <p className="font-label-md text-label-md font-semibold text-on-surface truncate" title={account.cv_name || 'CV'}>
                                                {account.cv_name || 'CV'}
                                            </p>
                                            {cvDragging ? (
                                                <p className="mt-2 font-label-sm text-label-sm text-primary">
                                                    {ar ? 'أفلت الملف لاستبدال سيرتك الحالية' : 'Drop the file to replace your current CV'}
                                                </p>
                                            ) : (
                                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                                                        <span className="material-symbols-outlined text-[14px]">cloud_done</span>
                                                        {ar ? 'تم الرفع' : 'Uploaded'}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* actions */}
                                    <div className="grid grid-cols-3 border-t border-outline-variant/50 divide-x divide-outline-variant/50">
                                        <button
                                            type="button"
                                            onClick={handlePreviewCv}
                                            className="flex items-center justify-center gap-1.5 py-3 font-label-md text-label-md text-primary hover:bg-primary/5 transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">visibility</span>
                                            {ar ? 'معاينة' : 'Preview'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => cvInputRef.current?.click()}
                                            className="flex items-center justify-center gap-1.5 py-3 font-label-md text-label-md text-on-surface hover:bg-surface-container transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">sync</span>
                                            {ar ? 'استبدال' : 'Replace'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={cvDeleting}
                                            onClick={deleteCvNow}
                                            className="flex items-center justify-center gap-1.5 py-3 font-label-md text-label-md text-error hover:bg-error/5 transition-colors disabled:opacity-60 disabled:cursor-wait"
                                        >
                                            <span className={`material-symbols-outlined text-[18px] ${cvDeleting ? 'animate-spin' : ''}`}>
                                                {cvDeleting ? 'progress_activity' : 'delete'}
                                            </span>
                                            {ar ? 'حذف' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                /* Empty / uploading state */
                                <button
                                    type="button"
                                    disabled={cvUploading}
                                    onClick={() => cvInputRef.current?.click()}
                                    onDragOver={(e) => { e.preventDefault(); if (!cvDragging) setCvDragging(true) }}
                                    onDragLeave={() => setCvDragging(false)}
                                    onDrop={handleCvDrop}
                                    className={`w-full rounded-2xl border-2 border-dashed p-6 text-center transition-colors duration-200 cursor-pointer disabled:cursor-wait focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${cvDragging ? 'border-primary bg-primary/10' : 'border-outline-variant bg-surface-container hover:border-primary/60 hover:bg-primary/5'}`}
                                >
                                    <span className={`material-symbols-outlined text-5xl text-primary ${cvUploading ? 'animate-spin' : ''}`}>
                                        {cvUploading ? 'progress_activity' : 'cloud_upload'}
                                    </span>
                                    <p className="mt-4 font-label-md text-label-md">
                                        {cvUploading
                                            ? (ar ? 'جارٍ رفع السيرة الذاتية...' : 'Uploading your CV...')
                                            : cvDragging
                                                ? (ar ? 'أفلت الملف هنا' : 'Drop the file here')
                                                : (ar ? 'اسحب سيرتك الذاتية هنا أو انقر لاختيار ملف' : 'Drag your CV here or click to choose a file')}
                                    </p>
                                    <p className="mt-2 font-label-md text-label-md text-on-surface-variant">
                                        {ar ? 'الصيغ المدعومة: PDF, DOCX • الحجم الأقصى: 10MB' : 'Supported formats: PDF, DOCX • Max size: 10MB'}
                                    </p>
                                </button>
                            )}
                        </div>
                    </section>

                    {/* Projects */}
                    <section className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8`}>
                            <h3 className="font-headline-md text-headline-md">{ar ? 'المشاريع المميزة' : 'Featured Projects'}</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {listsNotice}
                            {listsState === 'ok' && shownProjects.length === 0 && (
                                <p className="py-8 text-center font-body-md text-body-md text-on-surface-variant md:col-span-2">
                                    {ar ? 'لم تضف أي مشروع بعد.' : 'You have not added any projects yet.'}
                                </p>
                            )}
                            {shownProjects.map(({ img, title, desc }, index) => (
                                <div
                                    key={title}
                                    className="row-animated group bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/30 hover:border-primary/50 hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300"
                                    style={{ '--stagger-idx': index }}
                                >
                                    <div className="h-48 bg-surface-container-low rounded-xl overflow-hidden mb-4">
                                        {img
                                            ? <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt={title} src={img} />
                                            : <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10"><span className="material-symbols-outlined text-primary text-5xl">rocket_launch</span></div>}
                                    </div>
                                    <h4 className={`font-title-lg text-title-lg group-hover:text-primary transition-colors ${ar ? 'text-right' : ''}`}>{title}</h4>
                                    <p className={`font-body-md text-body-md text-on-surface-variant ${ar ? 'text-right' : ''}`}>{desc}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Certifications */}
                    <section className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/50 premium-shadow">
                        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6`}>
                            <div className={ar ? 'text-right' : ''}>
                                <h3 className="font-headline-md text-headline-md">{ar ? 'الشهادات' : 'Certifications'}</h3>
                                <p className="font-body-md text-body-md text-on-surface-variant mt-2">
                                    {ar ? 'شهاداتك ودوراتك التي أضفتها بنفسك، معروضة هنا بتنسيق نظيف وسهل القراءة.' : 'The certificates and courses you added yourself, listed here in a clean, easy-to-scan format.'}
                                </p>
                            </div>
                            <div className={`flex items-center gap-2 shrink-0`}>
                                <span className={`inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-2 text-primary font-label-sm text-label-sm`}>
                                    <span className="material-symbols-outlined">school</span>
                                    {ar ? `${CERTS.length} شهادات` : `${CERTS.length} certificates`}
                                </span>
                                <button
                                    type="button"
                                    className={`inline-flex items-center justify-center rounded-full px-5 py-2 font-label-md text-label-md transition-opacity hover:opacity-85 gap-2`}
                                    style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                    onClick={() => openCourse(null)}
                                >
                                    <span className="material-symbols-outlined">add</span>
                                    {ar ? 'إضافة شهادة' : 'Add certificate'}
                                </button>
                            </div>
                        </div>
                        <div className="overflow-hidden rounded-[28px] bg-white dark:bg-slate-900 border border-outline-variant shadow-sm">
                            <div className={`grid grid-cols-[1fr_auto] gap-4 px-5 py-4 font-label-sm text-label-sm text-on-surface-variant border-b border-outline-variant/50 ${ar ? 'text-right' : ''}`}>
                                <span>{ar ? 'الفرصة' : 'Opportunity'}</span>
                                <span>{ar ? 'الإجراء' : 'Action'}</span>
                            </div>
                            <div className="space-y-3 p-4 overflow-y-auto max-h-[430px]">
                                {CERTS.map((cert, index) => (
                                    <div
                                        key={cert.id}
                                        className={`row-animated flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-3xl border border-surface-container-high p-4 bg-surface hover:border-primary/30 transition-all duration-200 ${ar ? 'text-right' : ''}`}
                                        style={{ '--stagger-idx': index }}
                                    >
                                        <div>
                                            <p className="font-label-md text-label-md text-on-surface">{cert.title}</p>
                                            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{cert.sub}</p>
                                        </div>
                                        <div className={`flex items-center gap-2 shrink-0`}>
                                            <button
                                                type="button"
                                                className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                                                aria-label={ar ? `تعديل ${cert.title}` : `Edit ${cert.title}`}
                                                title={ar ? 'تعديل' : 'Edit'}
                                                onClick={() => openCourse(cert.course)}
                                            >
                                                <span className="material-symbols-outlined text-[20px]">edit</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
                                                aria-label={ar ? `حذف ${cert.title}` : `Delete ${cert.title}`}
                                                title={ar ? 'حذف' : 'Delete'}
                                                onClick={() => askDeleteCourse(cert.course)}
                                            >
                                                <span className="material-symbols-outlined text-[20px]">delete</span>
                                            </button>
                                            <button
                                                className="inline-flex items-center justify-center rounded-full px-5 py-2 font-label-md text-label-md transition-all duration-200 hover:opacity-85 active:scale-95"
                                                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                                onClick={() => setCertModal(cert)}
                                            >
                                                {ar ? 'عرض الشهادة' : 'View certificate'}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                {listsNotice}
                                {listsState === 'ok' && CERTS.length === 0 && (
                                    <p className="py-8 text-center font-body-md text-body-md text-on-surface-variant">
                                        {ar ? 'لم تضف أي شهادة بعد.' : 'You have not added any certificates yet.'}
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>
                </main>

                {/* Right Settings Panel */}
                <aside className="hidden lg:flex flex-col gap-5 self-start sticky top-[calc(72px+24px)] h-[calc(100vh-120px)] overflow-y-auto w-60 shrink-0 glass-sidebar border border-outline-variant/30 rounded-2xl p-4">
                    <div className="flex flex-col gap-3">
                        <h3 className="flex items-center gap-2 px-1 font-label-md text-label-md text-on-surface dark:text-white">
                            <span className="material-symbols-outlined text-primary text-[20px]">manage_accounts</span>
                            {ar ? 'إدارة الملف الشخصي' : 'Profile Management'}
                        </h3>
                        <div className="flex flex-col gap-2.5">
                            {[
                                {
                                    icon: 'person_edit',
                                    tint: 'bg-primary/10 text-primary',
                                    label: ar ? 'تعديل الملف' : 'Edit Profile',
                                    hint: ar ? 'الاسم، النبذة والمهارات' : 'Name, bio & skills',
                                    action: openEdit,
                                },
                                {
                                    icon: 'shield_lock',
                                    tint: 'bg-secondary/10 text-secondary',
                                    label: ar ? 'إعدادات الخصوصية' : 'Privacy Settings',
                                    hint: ar ? 'تحكّم بمن يرى ملفك' : 'Control who sees you',
                                    action: openPrivacy,
                                },
                            ].map(({ icon, tint, label, hint, action }) => (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={action}
                                    className="group flex items-center gap-3 w-full p-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest/70 dark:bg-slate-800/60 hover:border-primary/40 hover:shadow-sm hover:-translate-y-0.5 transition-all duration-200 text-start text-on-surface dark:text-gray-200"
                                >
                                    <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${tint} group-hover:scale-105 transition-transform`}>
                                        <span className="material-symbols-outlined text-[20px]">{icon}</span>
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className="block font-label-md text-label-md leading-tight">{label}</span>
                                        <span className="block mt-0.5 text-[11px] leading-snug text-on-surface-variant">{hint}</span>
                                    </span>
                                    <span className={`material-symbols-outlined shrink-0 text-outline text-[18px] group-hover:text-primary transition-colors ${ar ? 'rotate-180' : ''}`}>chevron_right</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="pt-5 border-t border-outline-variant/30 dark:border-white/10 flex flex-col gap-3">
                        <h3 className="flex items-center gap-2 px-1 font-label-md text-label-md text-on-surface dark:text-white">
                            <span className="material-symbols-outlined text-primary text-[20px]">palette</span>
                            {ar ? 'الثيم' : 'Theme'}
                        </h3>
                        <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest/70 dark:bg-slate-800/60 p-3 flex flex-col items-center gap-2.5">
                            <div className="flex items-center justify-center gap-2.5" role="radiogroup" aria-label={ar ? 'الثيم' : 'Theme'}>
                                {BG_LIST.map((b) => (
                                    <button
                                        key={b.key}
                                        type="button"
                                        role="radio"
                                        aria-checked={bg === b.key}
                                        aria-label={ar ? b.ar : b.en}
                                        title={ar ? b.ar : b.en}
                                        onClick={() => setBg(b.key)}
                                        className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center border border-slate-300 dark:border-white/20 transition-transform hover:scale-110 cursor-pointer ${bg === b.key ? 'ring-2 ring-offset-2 ring-primary ring-offset-white dark:ring-offset-slate-900' : ''}`}
                                        style={{ backgroundColor: isDark ? b.dark : b.light }}
                                    >
                                        {bg === b.key && <span className="material-symbols-outlined text-[16px] text-slate-700 dark:text-white">check</span>}
                                    </button>
                                ))}
                            </div>
                            <span className="text-[12px] font-semibold text-on-surface-variant">{ar ? (BG_LIST.find((x) => x.key === bg) || BG_LIST[0]).ar : (BG_LIST.find((x) => x.key === bg) || BG_LIST[0]).en}</span>
                        </div>
                    </div>
                </aside>
            </div>
            <AppFooter />
        </>
    )
}
