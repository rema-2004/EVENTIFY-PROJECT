import React, { useState, useEffect } from 'react';
import { MotionModal } from '../shared/MotionPrimitives';
import { useLanguage } from '../../hooks/useLanguage';
import { teamService } from '../../services/user/teamService.js';
import { apiErrorMessage, initialsAvatar } from '../../pages/app/studentApi.js';
import { majorLabel, cityLabel } from '../../utils/studentOptions.js';

export default function RecruitMemberModal({
  isOpen,
  onClose,
  vacantRoles = [{ en: 'Product Design', ar: 'تصميم المنتج' }],
  teamName = 'AI Pioneers',
  teamId = null,
  currentVacancy = null,
  maxMembers = 6,
  currentMemberCount = 4,
  pendingInvitesCount = 0,
  pendingInvites = [],
  onInviteSent,
  onVacancyPublished,
  onVacancyRemoved,
}) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const defaultRole = ar ? (vacantRoles[0]?.ar || 'تصميم المنتج') : (vacantRoles[0]?.en || 'Product Design');

  // Free seats = team limit minus members minus pending invitations.
  const effectiveInvitesCount = Math.max(pendingInvitesCount, pendingInvites.length);
  const totalOpenSlots = Math.max(0, maxMembers - currentMemberCount - effectiveInvitesCount);

  // Mode: 'by-name' | 'public'
  const [method, setMethod] = useState('by-name');

  // Multi-invite list: [{ id, userId?, email?, name, role, avatar }]
  const [selectedList, setSelectedList] = useState([]);

  // Search & manual inputs
  const [searchQuery, setSearchQuery] = useState('');
  const [customEmailInput, setCustomEmailInput] = useState('');
  const [customRoleInput, setCustomRoleInput] = useState(defaultRole);

  // Students found by GET /teams/{team}/candidates (it already leaves out members and invited students).
  const [candidates, setCandidates] = useState([]);
  const [searchState, setSearchState] = useState('idle'); // idle | loading | done | error
  const [searchError, setSearchError] = useState('');

  // Public vacancy state: multiple roles support
  const [vacancyCount, setVacancyCount] = useState(Math.min(totalOpenSlots, Math.max(1, vacantRoles.length)));
  // The team's published vacancy (team.vacancy from the API) fills the form so the leader can edit it.
  const [vacancyRole, setVacancyRole] = useState(currentVacancy?.role || '');
  const [vacancySkills, setVacancySkills] = useState((currentVacancy?.skills || []).join(', '));
  const [vacancyError, setVacancyError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [warningMessage, setWarningMessage] = useState(null);

  const showWarning = (msg, ms = 5000) => {
    setWarningMessage(msg);
    if (ms) setTimeout(() => setWarningMessage((cur) => (cur === msg ? null : cur)), ms);
  };

  // Search as the leader types (350ms pause): an email searches exactly, otherwise 2+ letters of the name.
  useEffect(() => {
    if (!isOpen || !teamId) return undefined;
    const q = searchQuery.trim();
    const isEmail = q.includes('@');
    if (!isEmail && q.length < 2) {
      setCandidates([]);
      setSearchState('idle');
      setSearchError('');
      return undefined;
    }
    let cancelled = false;
    setSearchState('loading');
    const timer = setTimeout(() => {
      teamService.candidates(teamId, isEmail ? { email: q } : { name: q })
        .then((res) => {
          if (cancelled) return;
          setCandidates(res?.data || []);
          setSearchState('done');
        })
        .catch((err) => {
          if (cancelled) return;
          setCandidates([]);
          setSearchError(apiErrorMessage(err, ar));
          setSearchState('error');
        });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [searchQuery, teamId, isOpen, ar]);

  // While open, the page behind it must not scroll; Escape closes it.
  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const seatsFullWarning = () =>
    showWarning(
      ar
        ? `لا يمكن دعوة أعضاء إضافيين: وصل الفريق للحد الأقصى (${maxMembers} أعضاء ودعوات معلقة).`
        : `Cannot invite more members: Team reached maximum capacity (${maxMembers}).`
    );

  // Toggle selection of a found student
  const toggleCandidate = (cand) => {
    const key = `user-${cand.id}`;
    if (selectedList.some((item) => item.id === key)) {
      setSelectedList((prev) => prev.filter((item) => item.id !== key));
      setWarningMessage(null);
      return;
    }
    if (totalOpenSlots === 0) { seatsFullWarning(); return; }
    if (selectedList.length >= totalOpenSlots) {
      showWarning(
        ar
          ? `لا يمكنك دعوة أكثر من ${totalOpenSlots} (المتبقي ${totalOpenSlots} مقعد فقط لتصل للحد الأقصى ${maxMembers}).`
          : `You can only invite up to ${totalOpenSlots} member(s) (remaining slots out of ${maxMembers}).`
      );
      return;
    }
    setSelectedList((prev) => [
      ...prev,
      { id: key, userId: cand.id, name: cand.name, role: majorLabel(cand.major, ar), avatar: cand.avatar },
    ]);
    setWarningMessage(null);
  };

  // Add someone by email (the API finds the account; it answers the same way when none is available).
  const addCustomMember = () => {
    const email = customEmailInput.trim().toLowerCase();
    if (!email) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showWarning(ar ? 'اكتب بريداً إلكترونياً صحيحاً.' : 'Enter a valid email address.');
      return;
    }
    if (selectedList.some((item) => item.email === email)) {
      showWarning(ar ? `"${email}" مضاف بالفعل في قائمة الدعوات الحالية.` : `"${email}" is already in the current invitation list.`);
      return;
    }
    if (totalOpenSlots === 0) { seatsFullWarning(); return; }
    if (selectedList.length >= totalOpenSlots) {
      showWarning(
        ar
          ? `تم بلوغ الحد الأقصى للمقاعد المتاحة (${totalOpenSlots} من أصل ${maxMembers}).`
          : `Maximum vacant slots reached (${totalOpenSlots} out of ${maxMembers}).`
      );
      return;
    }
    setSelectedList((prev) => [
      ...prev,
      { id: `email-${email}`, email, name: email, role: customRoleInput.trim(), avatar: null },
    ]);
    setCustomEmailInput('');
  };

  // Remove a member from the invite list
  const removeFromList = (id) => {
    setSelectedList((prev) => prev.filter((item) => item.id !== id));
  };

  // Send every invitation (POST /teams/{team}/invitations). Failed ones stay selected with the reason.
  const handleSendMultiInvites = async (e) => {
    e.preventDefault();
    if (selectedList.length === 0 || isSubmitting || !teamId) return;

    setIsSubmitting(true);
    const sent = [];
    const failed = [];
    for (const item of selectedList) {
      try {
        const res = await teamService.invite(teamId, item.userId ? { user_id: item.userId } : { email: item.email });
        sent.push({ ...item, invitation: res?.data });
      } catch (err) {
        failed.push({ item, message: apiErrorMessage(err, ar) });
      }
    }
    setIsSubmitting(false);

    if (sent.length && onInviteSent) onInviteSent(sent);
    if (failed.length === 0) {
      setSelectedList([]);
      onClose();
      return;
    }
    setSelectedList(failed.map((f) => f.item));
    showWarning(
      failed.map((f) => `${f.item.name}: ${f.message}`).join(' — '),
      0
    );
  };

  // Publish the vacancy (PUT /teams/{team}/vacancy): one role + up to 10 skills; it replaces the old one
  // and marks the team as looking for members.
  const handlePublishPublic = async (e) => {
    e.preventDefault();
    const role = vacancyRole.trim();
    if (!role || isSubmitting || !teamId) return;
    const skills = vacancySkills.split(/[,،]/).map((x) => x.trim()).filter(Boolean);
    if (skills.length > 10) {
      setVacancyError(ar ? 'يمكنك إضافة 10 مهارات كحد أقصى.' : 'You can add up to 10 skills.');
      return;
    }
    setIsSubmitting(true);
    setVacancyError('');
    try {
      const res = await teamService.setVacancy(teamId, { role, skills });
      if (onVacancyPublished) onVacancyPublished({ role, skills, count: vacancyCount, team: res?.data });
      onClose();
    } catch (err) {
      setVacancyError(apiErrorMessage(err, ar));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Take the vacancy down (DELETE /teams/{team}/vacancy); the team stops looking for members.
  const handleRemoveVacancy = async () => {
    if (isSubmitting || !teamId) return;
    setIsSubmitting(true);
    setVacancyError('');
    try {
      await teamService.clearVacancy(teamId);
      if (onVacancyRemoved) onVacancyRemoved();
      onClose();
    } catch (err) {
      setVacancyError(apiErrorMessage(err, ar));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MotionModal
      open={isOpen}
      onBackdropClick={onClose}
      overlayClassName="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto"
      panelClassName="relative w-full max-w-xl my-6 bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 transition-colors"
      dir={ar ? 'rtl' : 'ltr'}
    >
        {/* Header */}
        <div className="flex items-start justify-between pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[color:var(--accent)] animate-pulse"></span>
              <span className="text-xs font-bold text-[color:var(--accent)] uppercase tracking-wider">
                {ar ? `تعويض الشواغر (${totalOpenSlots} مقاعد متاحة)` : `Fill Vacancies (${totalOpenSlots} Open Slots)`}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {ar ? 'إضافة أو دعوة أعضاء للفريق' : 'Add or Invite Team Members'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {ar
                ? `يمكنك دعوة عدة أعضاء معاً دفعة واحدة لسد المقاعد الشاغرة في فريق ${teamName}.`
                : `You can invite multiple members at once to fill open team spots.`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label={ar ? 'إغلاق' : 'Close'}
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Warning Notification Banner */}
        {warningMessage && (
          <div
            data-testid="recruit-warning-banner"
            className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between animate-fade-in my-3 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-amber-600 text-base shrink-0">warning</span>
              <span className="font-medium leading-relaxed">{warningMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setWarningMessage(null)}
              className="text-amber-600 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-100 p-1 shrink-0"
              aria-label={ar ? 'تجاهل' : 'Dismiss'}
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl my-6">
          <button
            type="button"
            onClick={() => setMethod('by-name')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              method === 'by-name'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-lg">group_add</span>
            <span>{ar ? 'إضافة بالاسم (متعدد)' : 'Invite by Name (Multi)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMethod('public')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              method === 'public'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-lg">campaign</span>
            <span>{ar ? 'نشر شواغر عامة' : 'Post Vacancies'}</span>
          </button>
        </div>

        {/* ================= TAB 1: MULTI-INVITE BY NAME ================= */}
        {method === 'by-name' && (
          <form onSubmit={handleSendMultiInvites} className="space-y-4">
            
            {/* Selected Members Chips Bar */}
            {selectedList.length > 0 && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {ar
                      ? `الأعضاء المختارون للدعوة (${selectedList.length} من ${totalOpenSlots}):`
                      : `Selected to invite (${selectedList.length}/${totalOpenSlots}):`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedList([])}
                    className="text-[11px] font-semibold text-rose-500 hover:underline"
                  >
                    {ar ? 'مسح الكل' : 'Clear all'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedList.map((item) => (
                    <div
                      key={item.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[color:var(--accent)]/10 text-[color:var(--accent)] border border-[color:var(--accent)]/20"
                    >
                      <span>{item.name}</span>
                      {item.role && <span className="text-[10px] opacity-75">({item.role})</span>}
                      <button
                        type="button"
                        onClick={() => removeFromList(item.id)}
                        className="hover:text-red-700"
                      >
                        <span className="material-symbols-outlined text-sm leading-none">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Candidate Search */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ar ? 'ابحث عن طالب واختر شخصاً أو أكثر:' : 'Search for students and pick one or more:'}
              </label>
              <div className="relative">
                <span
                  className={`material-symbols-outlined absolute ${
                    ar ? 'right-3' : 'left-3'
                  } top-1/2 -translate-y-1/2 text-slate-400 text-lg pointer-events-none`}
                >
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={ar ? 'ابحث بالاسم أو البريد الإلكتروني...' : 'Search by name or email...'}
                  className={`w-full py-2.5 ${
                    ar ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3 text-left'
                  } text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[color:var(--accent)] focus:outline-none transition-all`}
                />
              </div>
            </div>

            {/* Search results */}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1" aria-live="polite">
              {searchState === 'idle' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  {ar ? 'اكتب حرفين على الأقل من الاسم، أو البريد الإلكتروني كاملاً.' : 'Type at least 2 letters of the name, or the full email.'}
                </p>
              )}
              {searchState === 'loading' && (
                <p className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
                  {ar ? 'جارٍ البحث...' : 'Searching...'}
                </p>
              )}
              {searchState === 'error' && (
                <p className="text-[11px] text-error px-1">{searchError}</p>
              )}
              {searchState === 'done' && candidates.length === 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  {ar ? 'لا يوجد طالب متاح بهذا الاسم أو البريد.' : 'No available student matches this name or email.'}
                </p>
              )}
              {searchState === 'done' && candidates.map((cand) => {
                const isSelected = selectedList.some((item) => item.id === `user-${cand.id}`);
                const subLine = [majorLabel(cand.major, ar), cityLabel(cand.city, ar)].filter(Boolean).join(' · ');

                return (
                  <div
                    key={cand.id}
                    data-testid={`candidate-card-${cand.id}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => toggleCandidate(cand)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCandidate(cand); } }}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/5 shadow-sm'
                        : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:border-[color:var(--accent)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={cand.avatar || initialsAvatar(cand.name)}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {cand.name}
                        </p>
                        {subLine && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subLine}</p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`material-symbols-outlined text-lg ${
                        isSelected ? 'text-[color:var(--accent)]' : 'text-slate-300'
                      }`}
                    >
                      {isSelected ? 'check_box' : 'check_box_outline_blank'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Add Custom Person Manually */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {ar ? 'أو أضف شخصاً بالبريد الإلكتروني إلى قائمة الدعوات:' : 'Or add someone by email:'}
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  dir={customEmailInput ? 'ltr' : undefined}
                  value={customEmailInput}
                  onChange={(e) => setCustomEmailInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomMember(); } }}
                  placeholder={ar ? 'بريد العضو (مثال: ahmad@example.com)' : 'Member email'}
                  className="flex-1 py-2 px-3 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[color:var(--accent)] focus:outline-none"
                />
                <input
                  type="text"
                  value={customRoleInput}
                  onChange={(e) => setCustomRoleInput(e.target.value)}
                  placeholder={ar ? 'الدور' : 'Role'}
                  className="w-32 py-2 px-3 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[color:var(--accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomMember}
                  disabled={!customEmailInput.trim()}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 transition-colors disabled:opacity-40"
                >
                  {ar ? '+ إضافة' : '+ Add'}
                </button>
              </div>
            </div>

            {/* Submit Multi-Invites */}
            <div className="flex gap-2.5 pt-3">
              <button
                type="submit"
                disabled={isSubmitting || selectedList.length === 0}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-sm text-white bg-[color:var(--accent)] hover:bg-[#e03d20] active:scale-95 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-base">
                      progress_activity
                    </span>
                    <span>{ar ? 'جاري الإرسال...' : 'Sending...'}</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-base">send</span>
                    <span>
                      {selectedList.length > 0
                        ? ar
                          ? `إرسال (${selectedList.length}) دعوات انضمام دفعة واحدة`
                          : `Send (${selectedList.length}) Invitations`
                        : ar
                        ? 'اختر عضواً على الأقل للإرسال'
                        : 'Select at least one member'}
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-3 px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </form>
        )}

        {/* ================= TAB 2: MULTI-VACANCY PUBLIC POST ================= */}
        {method === 'public' && (
          <form onSubmit={handlePublishPublic} className="space-y-4">
            
            {/* Number of Vacancies Counter */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {ar ? 'عدد الأعضاء المطلوبين:' : 'Number of members needed:'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {ar ? `المقاعد المتاحة بفريقك: ${totalOpenSlots}` : `Total open slots: ${totalOpenSlots}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVacancyCount((c) => Math.max(1, c - 1))}
                  className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold text-sm flex items-center justify-center hover:bg-slate-100"
                >
                  -
                </button>
                <span className="w-8 text-center font-bold text-sm text-[color:var(--accent)]">
                  {vacancyCount}
                </span>
                <button
                  type="button"
                  onClick={() => setVacancyCount((c) => Math.min(totalOpenSlots, c + 1))}
                  className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold text-sm flex items-center justify-center hover:bg-slate-100"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ar ? 'الأدوار والتخصصات المطلوبة:' : 'Roles & Specializations:'}
              </label>
              <input
                type="text"
                value={vacancyRole}
                onChange={(e) => setVacancyRole(e.target.value)}
                placeholder={ar ? 'مصمم UI/UX، مهندس بيانات، مطور واجهات...' : 'UI/UX Designer, Data Engineer, Frontend...'}
                className="w-full py-2.5 px-3.5 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[color:var(--accent)] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ar ? 'المهارات المطلوبة للمقاعد الشاغرة:' : 'Required Skills for Vacancies:'}
              </label>
              <input
                type="text"
                value={vacancySkills}
                onChange={(e) => setVacancySkills(e.target.value)}
                placeholder="Figma, React, Python, Cloud..."
                className="w-full py-2.5 px-3.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[color:var(--accent)] focus:outline-none"
                required
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-[color:var(--accent)]/5 border border-[color:var(--accent)]/15 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[color:var(--accent)] text-lg shrink-0 mt-0.5">
                campaign
              </span>
              <p className="leading-relaxed">
                {ar
                  ? `سيتم نشر إعلان يطلب (${vacancyCount}) أعضاء لفريق ${teamName} على صفحة Explore ومطابقة المتقدمين تلقائياً.`
                  : `Publishing a vacancy for (${vacancyCount}) members on the Explore page.`}
              </p>
            </div>

            {vacancyError && (
              <p className="text-xs text-error" role="alert">{vacancyError}</p>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !vacancyRole.trim()}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-sm text-white bg-[color:var(--accent)] hover:bg-[#e03d20] active:scale-95 transition-all shadow-md flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-base">
                      progress_activity
                    </span>
                    <span>{ar ? 'جاري النشر...' : 'Publishing...'}</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-base">publish</span>
                    <span>
                      {ar
                        ? `نشر (${vacancyCount}) شواغر بنقرة واحدة`
                        : `Publish (${vacancyCount}) Vacancies`}
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-3 px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
            </div>

            {currentVacancy && (
              <button
                type="button"
                onClick={handleRemoveVacancy}
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-error hover:bg-error/10 rounded-xl transition-colors disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base">delete</span>
                {ar ? `إيقاف الشاغر المنشور حالياً (${currentVacancy.role})` : `Take down the current vacancy (${currentVacancy.role})`}
              </button>
            )}
          </form>
        )}
    </MotionModal>
  );
}
