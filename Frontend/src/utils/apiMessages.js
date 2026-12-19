import i18n from 'i18next'

// Arabic text for the messages the Laravel API sends in English
// ({ message, errors }). Used by services/http.js when it builds an ApiError,
// so every page that shows err.message / err.errors gets Arabic on the Arabic site.
// A message that is not listed here is shown as the API sent it.

const EXACT = {
    // General (bootstrap/app.php error handler)
    'Validation failed. Please check your inputs.': 'يرجى تصحيح الحقول المحددة.',
    'Resource not found.': 'العنصر المطلوب غير موجود.',
    'Method not allowed.': 'هذا الطلب غير مسموح.',
    'Request failed.': 'تعذّر إتمام الطلب، حاول مجدداً.',
    'Too many requests. Please try again later.': 'طلبات كثيرة، يرجى المحاولة لاحقاً.',
    'Unauthenticated. Please log in.': 'انتهت جلستك، يرجى تسجيل الدخول من جديد.',
    'You do not have permission to perform this action.': 'لا تملك صلاحية القيام بهذا الإجراء.',

    // Auth / accounts
    'Invalid credentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'Unauthenticated.': 'انتهت جلستك، يرجى تسجيل الدخول من جديد.',
    'This action is unauthorized.': 'لا تملك صلاحية القيام بهذا الإجراء.',
    'Too Many Attempts.': 'محاولات كثيرة، يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
    'This email is already registered.': 'هذا البريد الإلكتروني مسجّل مسبقاً.',
    'This email is already registered to another account.': 'هذا البريد الإلكتروني مسجّل لحساب آخر.',
    'This phone number is already registered.': 'رقم الهاتف هذا مسجّل مسبقاً.',
    'This password reset link is invalid or has expired.': 'رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية.',
    'This confirmation link is invalid or has expired.': 'رابط التأكيد غير صالح أو منتهي الصلاحية.',
    'The current password is incorrect.': 'كلمة المرور الحالية غير صحيحة.',
    // Account deletion (DELETE /profile)
    'The password is incorrect.': 'كلمة المرور غير صحيحة.',
    'Please type the confirmation words to delete your account.': 'اكتب عبارة التأكيد لحذف حسابك.',
    'The confirmation words do not match.': 'عبارة التأكيد غير مطابقة.',
    'Your account is already scheduled for deletion.': 'حسابك مجدول للحذف مسبقاً.',
    'The new password must be different from the current password.': 'يجب أن تختلف كلمة المرور الجديدة عن الحالية.',
    'Your current password is required to change the email.': 'أدخل كلمة المرور الحالية لتغيير البريد الإلكتروني.',
    'Please enter a valid phone number (8-15 digits, optionally starting with +).': 'أدخل رقم هاتف صحيحاً (8-15 رقماً، ويمكن أن يبدأ بـ +).',
    'Only student accounts can change this profile.': 'هذا الملف خاص بحسابات المشاركين فقط.',
    'Only student accounts can update this profile.': 'هذا الملف خاص بحسابات المشاركين فقط.',
    'Only student accounts can register for events.': 'التسجيل في الفعاليات متاح لحسابات المشاركين فقط.',
    'Only student accounts can save opportunities.': 'حفظ الفرص متاح لحسابات المشاركين فقط.',
    'Only student accounts can manage courses.': 'إدارة الدورات متاحة لحسابات المشاركين فقط.',
    'Only student accounts can manage challenge submissions.': 'تسليمات التحديات متاحة لحسابات المشاركين فقط.',
    'You have not uploaded a CV yet.': 'لم ترفع سيرتك الذاتية بعد.',

    // Organization account / verification
    'Your organization is under review. We will email you once a decision is made.': 'منظمتك قيد المراجعة، وسنراسلك عبر البريد الإلكتروني فور صدور القرار.',
    'Your registration is not complete. Please register again and send the verification request.': 'تسجيلك غير مكتمل. يرجى التسجيل من جديد وإرسال طلب التوثيق.',
    'Your organization account has been suspended. Please contact support.': 'تم إيقاف حساب منظمتك. يرجى التواصل مع الدعم.',
    'Your organization is not verified yet.': 'منظمتك لم تُوثَّق بعد.',
    'Your organization must be approved by an admin before you can publish posts.': 'يجب أن يوافق المشرف على منظمتك قبل أن تتمكن من نشر المنشورات.',
    'This email can no longer be used to register an organization.': 'لم يعد بالإمكان استخدام هذا البريد لتسجيل منظمة.',
    'The organization description is required.': 'وصف المنظمة مطلوب.',
    // Organization settings: success messages (shown through localizeApiMessage)
    'Profile updated successfully': 'تم حفظ الإعدادات.',
    'Profile updated. Open the link we sent to your new email to confirm it.': 'تم حفظ الإعدادات. افتح الرابط الذي أرسلناه إلى بريدك الجديد لتأكيده.',
    'Your email has been changed.': 'تم تغيير بريدك الإلكتروني.',
    'Password changed successfully': 'تم تغيير كلمة المرور.',
    'Logo saved successfully': 'تم حفظ الشعار.',
    'Logo removed': 'تم حذف الشعار.',
    'License document saved successfully': 'تم حفظ وثيقة الترخيص.',
    // Organization posts
    'The post needs a title.': 'المنشور يحتاج عنواناً.',
    'The post needs some text.': 'المنشور يحتاج نصاً.',
    'Choose one of your published events.': 'اختر إحدى فعالياتك المنشورة.',
    // Organization reports
    'Only published or completed events can have a report.': 'يمكن إنشاء تقرير للفعاليات المنشورة أو المكتملة فقط.',
    'Forbidden. This report does not belong to your organization.': 'هذا التقرير لا يتبع لمنظمتك.',
    'The report name is required.': 'اسم التقرير مطلوب.',
    'Choose the event for the event performance report.': 'اختر الفعالية لتقرير أداء الفعالية.',
    'This event was not found in your organization.': 'هذه الفعالية غير موجودة في منظمتك.',
    'The start date is required for a custom period.': 'تاريخ البداية مطلوب للفترة المخصصة.',
    'The end date is required for a custom period.': 'تاريخ النهاية مطلوب للفترة المخصصة.',
    'The end date must be after the start date.': 'يجب أن يكون تاريخ النهاية بعد تاريخ البداية.',
    'The format must be pdf or excel.': 'الصيغة يجب أن تكون PDF أو Excel.',
    'Your organization must be approved by an admin before you can create events.': 'يجب أن يوافق المشرف على منظمتك قبل أن تتمكن من إنشاء الفعاليات.',
    'The verification request was already submitted.': 'تم إرسال طلب التوثيق مسبقاً.',
    'You have not uploaded a license document yet.': 'لم ترفع وثيقة الترخيص بعد.',
    'The license document was already reviewed and can no longer be changed.': 'تمت مراجعة وثيقة الترخيص ولم يعد بالإمكان تغييرها.',
    'Please attach the verification document.': 'يرجى إرفاق وثيقة التوثيق.',
    'Please choose the organization type.': 'يرجى اختيار نوع الجهة.',
    'The document must be a PDF file.': 'يجب أن تكون الوثيقة ملف PDF.',
    'The document must not be larger than 10 MB.': 'يجب ألا يتجاوز حجم الوثيقة 10 ميغابايت.',
    'The representative name is required.': 'اسم الممثل مطلوب.',
    'The representative phone is required.': 'رقم هاتف الممثل مطلوب.',
    'You must confirm that the information is accurate.': 'يجب أن تؤكد أن المعلومات صحيحة.',
    'You must confirm that you are authorized to represent this organization.': 'يجب أن تؤكد أنك مخوّل بتمثيل هذه الجهة.',

    // Files (CV, images, logo, license)
    'Please choose a CV file.': 'يرجى اختيار ملف السيرة الذاتية.',
    'Please choose an image.': 'يرجى اختيار صورة.',
    'Please choose the license document.': 'يرجى اختيار وثيقة الترخيص.',
    'The CV must be a PDF or a Word document.': 'يجب أن تكون السيرة الذاتية ملف PDF أو Word.',
    'The CV must not be larger than 10 MB.': 'يجب ألا يتجاوز حجم السيرة الذاتية 10 ميغابايت.',
    'The file must be an image.': 'يجب أن يكون الملف صورة.',
    'The image must be a JPG, PNG or WEBP file.': 'يجب أن تكون الصورة بصيغة JPG أو PNG أو WEBP.',
    'The license must be a PDF file.': 'يجب أن تكون وثيقة الترخيص ملف PDF.',
    'The license must not be larger than 10 MB.': 'يجب ألا يتجاوز حجم وثيقة الترخيص 10 ميغابايت.',
    'The logo must be a JPG, PNG or WEBP file.': 'يجب أن يكون الشعار بصيغة JPG أو PNG أو WEBP.',
    'The logo must not be larger than 2 MB.': 'يجب ألا يتجاوز حجم الشعار 2 ميغابايت.',
    'License document file not found on server.': 'ملف وثيقة الترخيص غير موجود على الخادم.',
    'This organization has no license document uploaded.': 'لم ترفع هذه المنظمة وثيقة ترخيص.',
    'Forbidden. This challenge submission does not belong to you.': 'هذا التسليم لا يخصّك.',
    'Forbidden. This course does not belong to you.': 'هذه الدورة لا تخصّك.',

    // Admin actions
    'Admin accounts cannot be changed from here.': 'لا يمكن تعديل حسابات المشرفين من هنا.',
    'Only active accounts can be suspended.': 'يمكن تعليق الحسابات الفعّالة فقط.',
    'This account is already active.': 'هذا الحساب فعّال مسبقاً.',
    'This account is already banned.': 'هذا الحساب محظور مسبقاً.',
    'This organization is already approved.': 'تم قبول هذه المنظمة مسبقاً.',
    'This organization is already rejected.': 'تم رفض هذه المنظمة مسبقاً.',

    // Events / registrations
    'Event not found.': 'الفعالية غير موجودة.',
    'This event is full.': 'اكتمل العدد في هذه الفعالية.',
    'This event is full. Raise the capacity before approving more people.': 'اكتمل العدد في هذه الفعالية. ارفع السعة قبل قبول المزيد.',
    'Registration has not started yet.': 'لم يبدأ التسجيل بعد.',
    'Registration is closed for this event.': 'التسجيل مغلق في هذه الفعالية.',
    'Registration is closed, so you can no longer withdraw.': 'أُغلق التسجيل، لذلك لم يعد بإمكانك الانسحاب.',
    'You are already registered for this event.': 'أنت مسجّل في هذه الفعالية مسبقاً.',
    'You are already registered for this event. Cancel your registration first to create a team.': 'أنت مسجّل في هذه الفعالية كفرد. ألغِ تسجيلك أولاً لتنشئ فريقاً.',
    'You are already registered for this event. Cancel your registration first to join a team.': 'أنت مسجّل في هذه الفعالية كفرد. ألغِ تسجيلك أولاً لتنضم إلى فريق.',
    'You have no active registration for this event.': 'ليس لديك تسجيل فعّال في هذه الفعالية.',
    'Your registration was rejected and you can no longer apply to this event.': 'تم رفض تسجيلك ولم يعد بإمكانك التقدّم لهذه الفعالية.',
    'Registration not found for this event.': 'التسجيل غير موجود في هذه الفعالية.',
    'This competition requires a team.': 'هذه المسابقة تتطلب فريقاً.',
    'This competition is for individual participants only.': 'هذه المسابقة للمشاركين الأفراد فقط.',
    'Team registrations are managed by the team leader.': 'تسجيل الفريق يديره قائد الفريق.',
    'Only pending registrations can be approved.': 'يمكن قبول التسجيلات المعلّقة فقط.',
    'Only pending registrations can be rejected.': 'يمكن رفض التسجيلات المعلّقة فقط.',
    'Only draft events can be deleted.': 'يمكن حذف المسودات فقط.',
    'Only draft or published events can be deleted.': 'يمكن حذف المسودات والفعاليات المنشورة فقط.',
    'This event has already ended and is kept as a record, so it cannot be deleted.': 'انتهت هذه الفعالية وتُحفظ كسجل، لذلك لا يمكن حذفها.',
    // Editing an event (EventEditPolicy / UpdateEventRequest)
    'This field is locked because students have already registered.': 'هذا الحقل مقفل لأن طلاباً سجّلوا في الفعالية.',
    'This event has ended and can no longer be edited.': 'انتهت هذه الفعالية ولم يعد بالإمكان تعديلها.',
    'This event is closed and can no longer be edited.': 'أُغلقت هذه الفعالية ولم يعد بالإمكان تعديلها.',
    'The end date can only be extended, not shortened.': 'يمكن تمديد تاريخ النهاية فقط، لا تقديمه.',
    'The registration deadline can only be extended, not shortened.': 'يمكن تمديد آخر موعد للتسجيل فقط، لا تقديمه.',
    'The registration start date cannot be removed because students have already registered.': 'لا يمكن حذف تاريخ بدء التسجيل لأن طلاباً سجّلوا في الفعالية.',
    'The registration start date cannot be moved later because students have already registered.': 'لا يمكن تأخير تاريخ بدء التسجيل لأن طلاباً سجّلوا في الفعالية.',
    'The registration start date cannot be after the registration deadline.': 'لا يمكن أن يكون بدء التسجيل بعد آخر موعد للتسجيل.',
    'The registration start date cannot be after the start date.': 'لا يمكن أن يكون بدء التسجيل بعد تاريخ بداية الفعالية.',
    'The end date cannot be before the start date.': 'لا يمكن أن يكون تاريخ النهاية قبل تاريخ البداية.',
    'The registration deadline cannot be after the start date.': 'لا يمكن أن يكون آخر موعد للتسجيل بعد تاريخ بداية الفعالية.',
    'A solo-only competition cannot have a team size.': 'المسابقة الفردية لا يكون لها حجم فريق.',
    'The maximum team size must be at least the minimum team size.': 'يجب ألا يقل الحد الأعلى للفريق عن الحد الأدنى.',
    'Forbidden. This event does not belong to your organization.': 'هذه الفعالية لا تتبع لمنظمتك.',
    'You have already saved this event.': 'هذه الفعالية محفوظة لديك مسبقاً.',
    'This event is not in your saved list.': 'هذه الفعالية ليست في قائمة المحفوظات.',
    'You must provide a reason.': 'يجب كتابة السبب.',
    'You must provide a reason for rejection.': 'يجب كتابة سبب الرفض.',

    // Teams
    'Teams are only available for competitions.': 'الفرق متاحة للمسابقات فقط.',
    'Team not found.': 'الفريق غير موجود.',
    'Team not found for this event.': 'الفريق غير موجود في هذه الفعالية.',
    'The team is already full.': 'اكتمل عدد أعضاء الفريق.',
    'This team is not accepting new members.': 'هذا الفريق لا يستقبل أعضاء جدداً.',
    'This team was already submitted.': 'تم إرسال هذا الفريق مسبقاً.',
    'This team is already approved.': 'تم قبول هذا الفريق مسبقاً.',
    'This team was rejected and cannot be submitted again.': 'تم رفض هذا الفريق ولا يمكن إرساله مجدداً.',
    'Only submitted teams can be approved.': 'يمكن قبول الفرق المُرسلة للمراجعة فقط.',
    'Only submitted teams can be rejected.': 'يمكن رفض الفرق المُرسلة للمراجعة فقط.',
    'Only the team leader can submit the team.': 'قائد الفريق فقط يمكنه إرسال الفريق.',
    'Only the team leader can transfer the leadership.': 'قائد الفريق فقط يمكنه نقل القيادة.',
    'Only the team leader can respond to join requests.': 'قائد الفريق فقط يمكنه الرد على طلبات الانضمام.',
    'Only the team leader can view join requests.': 'قائد الفريق فقط يمكنه عرض طلبات الانضمام.',
    'Respond to all pending join requests before submitting the team.': 'رُدّ على كل طلبات الانضمام المعلّقة قبل إرسال الفريق.',
    'Wait for the invited students to answer, or cancel the pending invitations, before submitting the team.': 'انتظر رد المدعوين على الدعوات أو ألغِ الدعوات المعلّقة قبل إرسال الفريق.',
    'Post not found.': 'المنشور غير موجود أو تم حذفه.',
    'You have already saved this post.': 'هذا المنشور محفوظ لديك مسبقاً.',
    'This post is not in your saved list.': 'هذا المنشور غير موجود في محفوظاتك.',
    'Only student accounts can save posts.': 'حفظ المنشورات متاح لحسابات الطلاب فقط.',
    'Organization not found.': 'المنظمة غير موجودة.',
    'This team was already submitted and is waiting for the organization.': 'تم إرسال الفريق مسبقاً وهو بانتظار مراجعة المنظمة.',
    'The seats are taken by members and pending invitations. Cancel an invitation first.': 'المقاعد مشغولة بالأعضاء والدعوات المعلّقة. ألغِ دعوة أولاً.',
    'Please choose the certificate file.': 'اختر ملف الشهادة.',
    'The certificate must be a PDF, JPG, PNG or WEBP file.': 'ملف الشهادة يجب أن يكون PDF أو صورة JPG أو PNG أو WEBP.',
    'The certificate must not be larger than 2 MB.': 'حجم ملف الشهادة يجب ألا يزيد عن 2MB.',
    'The certificate must be a file.': 'ملف الشهادة غير صالح.',
    'This course has no certificate file.': 'لا يوجد ملف لهذه الشهادة.',
    'You already have a pending request or membership in this team.': 'لديك طلب معلّق أو عضوية في هذا الفريق مسبقاً.',
    'You are already the leader of this team.': 'أنت قائد هذا الفريق مسبقاً.',
    'The new leader must be an approved member of this team.': 'يجب أن يكون القائد الجديد عضواً مقبولاً في الفريق.',
    'You are the leader of your team and cannot cancel your registration. Transfer the leadership first.': 'أنت قائد الفريق ولا يمكنك إلغاء تسجيلك. انقل القيادة أولاً.',
    'Your team is under review. You cannot leave until the organization responds.': 'فريقك قيد المراجعة، ولا يمكنك المغادرة حتى ترد المنظمة.',
    'Join request not found.': 'طلب الانضمام غير موجود.',
    'No pending request found.': 'لا يوجد طلب معلّق.',

    // Team invitations
    'Type at least 2 letters of the name, or the full email.': 'اكتب حرفين على الأقل من الاسم، أو البريد الإلكتروني كاملاً.',
    'Only the team leader can invite students.': 'قائد الفريق فقط يمكنه دعوة الطلاب.',
    'Only the team leader can view the invitations.': 'قائد الفريق فقط يمكنه عرض الدعوات.',
    'Only the team leader can cancel invitations.': 'قائد الفريق فقط يمكنه إلغاء الدعوات.',
    'No available student was found.': 'لم يُعثر على طالب متاح بهذه البيانات.',
    'This student can no longer apply to this event.': 'لم يعد بإمكان هذا الطالب التقديم على هذه الفعالية.',
    'This student already has a pending request or membership in the team.': 'لدى هذا الطالب طلب معلّق أو عضوية في الفريق مسبقاً.',
    'This student is already registered for this event.': 'هذا الطالب مسجّل في هذه الفعالية مسبقاً.',
    'This student was already invited.': 'تمت دعوة هذا الطالب مسبقاً.',
    'No room: members and pending invitations already fill the team.': 'لا توجد مقاعد: الأعضاء والدعوات المعلّقة تملأ الفريق.',
    'This team is closed.': 'هذا الفريق مغلق.',
    'This team is under review. Wait for the organization to respond.': 'الفريق قيد المراجعة. انتظر رد المنظمة.',
    'This team was rejected and cannot invite students.': 'تم رفض هذا الفريق ولا يمكنه دعوة الطلاب.',
    'Invitation not found.': 'الدعوة غير موجودة.',
    'This invitation was already answered.': 'تم الرد على هذه الدعوة مسبقاً.',
    'This invitation was already handled.': 'تم التعامل مع هذه الدعوة مسبقاً.',
    'This team is no longer taking members.': 'هذا الفريق لم يعد يستقبل أعضاء.',
    'Your registration was rejected and you can no longer apply to this event.': 'تم رفض تسجيلك ولم يعد بإمكانك التقديم على هذه الفعالية.',
    'You are already registered for this event. Cancel your registration first to join this team.': 'أنت مسجّل في هذه الفعالية كفرد. ألغِ تسجيلك أولاً لتنضم إلى هذا الفريق.',
    'Send the email of the student, or pick one from the search results.': 'اكتب بريد الطالب، أو اختره من نتائج البحث.',

    // Team vacancy / looking for members
    'Say which role the team is looking for.': 'اكتب الدور الذي يبحث عنه الفريق.',
    'Only the team leader can change this.': 'قائد الفريق فقط يمكنه تغيير ذلك.',
    'This team was rejected and cannot look for members.': 'تم رفض هذا الفريق ولا يمكنه البحث عن أعضاء.',

    // Notifications / profile extras
    'Notification not found.': 'الإشعار غير موجود.',
    'Each experience needs a title.': 'كل خبرة تحتاج عنواناً.',
    'Each interest can be added only once.': 'لا يمكن إضافة الاهتمام نفسه مرتين.',
    'Each skill can be added only once.': 'لا يمكن إضافة المهارة نفسها مرتين.',
    'The about text must not be longer than 600 characters.': 'يجب ألا تتجاوز النبذة 600 حرف.',
    'The completion date cannot be in the future.': 'لا يمكن أن يكون تاريخ الإنجاز في المستقبل.',
    'You can add up to 10 experiences.': 'يمكنك إضافة 10 خبرات كحد أقصى.',
    'You can add up to 20 interests.': 'يمكنك إضافة 20 اهتماماً كحد أقصى.',
    'You can add up to 30 skills.': 'يمكنك إضافة 30 مهارة كحد أقصى.',
}

// Messages with values inside, and Laravel's default validation messages
// (shown under their own field, so the field name is not repeated).
const PATTERNS = [
    [/^Your team needs at least (\d+) approved members before it can be submitted\.$/, (m) => `يحتاج فريقك إلى ${m[1]} أعضاء مقبولين على الأقل قبل إرساله.`],
    [/^Not enough seats: this team has (\d+) members to accept but only (\d+) seats are left\.?$/, (m) => `لا توجد مقاعد كافية: الفريق فيه ${m[1]} أعضاء والمتبقي ${m[2]} مقاعد فقط.`],
    [/failed to upload\.?$/, () => 'تعذّر رفع الملف، قد يكون حجمه أكبر من المسموح. جرّب ملفاً أصغر.'],
    [/^The image must not be larger than (.+?)\.?$/, (m) => `يجب ألا يتجاوز حجم الصورة ${m[1]}.`],
    [/^This request was already handled\./, () => 'تم التعامل مع هذا الطلب مسبقاً.'],
    [/^The capacity cannot be lower than the number of accepted participants and seats kept by approved teams \((\d+)\)\.?$/, (m) => `لا يمكن أن تقل السعة عن عدد المقبولين والمقاعد المحجوزة للفرق المقبولة (${m[1]}).`],
    // Login of a rejected organization (OrgAuthController::login).
    [/^Your organization application was rejected\.(?: Reason: (.*?))?( You can register again with the same email\.| This email can no longer be used to register\.)$/s, (m) =>
        'تم رفض طلب تسجيل منظمتك.'
        + (m[1] ? ` السبب: ${m[1]}` : '')
        + (m[2].includes('register again') ? ' يمكنك التسجيل مجدداً بنفس البريد الإلكتروني.' : ' لم يعد بالإمكان استخدام هذا البريد للتسجيل.')],
    [/^Your account is (\w+)/, () => 'حسابك غير مفعّل حالياً. يرجى التواصل مع الدعم.'],
    [/\(and \d+ more errors?\)$/, () => 'يرجى تصحيح الحقول المحددة.'],
    [/field is required\.?$/, () => 'هذا الحقل مطلوب.'],
    [/field is required when .+ (?:is|are) (?:not )?(?:present|required)\.?$/, () => 'هذا الحقل مطلوب.'],
    [/must be a valid email address\.?$/, () => 'يرجى إدخال بريد إلكتروني صحيح.'],
    [/has already been taken\.?$/, () => 'هذه القيمة مستخدمة مسبقاً.'],
    [/must be at least (\d+) characters\.?$/, (m) => `يجب ألا يقل عن ${m[1]} أحرف.`],
    [/must not be greater than (\d+) characters\.?$/, (m) => `يجب ألا يزيد عن ${m[1]} حرفاً.`],
    [/must not be greater than (\d+) kilobytes\.?$/, (m) => `يجب ألا يتجاوز حجم الملف ${Math.round(m[1] / 1024)} ميغابايت.`],
    [/confirmation does not match\.?$/, () => 'التأكيد غير مطابق.'],
    [/must contain at least one uppercase and one lowercase letter\.?$/, () => 'يجب أن تحتوي على حرف كبير وحرف صغير على الأقل.'],
    [/must contain at least one number\.?$/, () => 'يجب أن تحتوي على رقم واحد على الأقل.'],
    [/must contain at least one symbol\.?$/, () => 'يجب أن تحتوي على رمز واحد على الأقل.'],
    [/must contain at least one letter\.?$/, () => 'يجب أن تحتوي على حرف واحد على الأقل.'],
    [/has appeared in a data leak/, () => 'كلمة المرور هذه ظهرت في تسريب بيانات، اختر كلمة مرور أخرى.'],
    [/must be a valid URL\.?$/, () => 'يرجى إدخال رابط صحيح.'],
    [/must be a file of type: (.+?)\.?$/, (m) => `نوع الملف يجب أن يكون: ${m[1]}.`],
    [/must be a date after or equal to (.+?)\.?$/, () => 'يجب أن يكون التاريخ في نفس اليوم أو بعده.'],
    [/must be a date after (.+?)\.?$/, () => 'يجب أن يكون التاريخ بعد التاريخ المحدد.'],
    [/must be a date before (.+?)\.?$/, () => 'يجب أن يكون التاريخ قبل التاريخ المحدد.'],
    [/must be a valid date\.?$/, () => 'يرجى إدخال تاريخ صحيح.'],
    [/must be at least (\d+)\.?$/, (m) => `يجب ألا يقل عن ${m[1]}.`],
    [/must be an integer\.?$/, () => 'يجب أن يكون رقماً صحيحاً.'],
    [/must be a number\.?$/, () => 'يجب أن يكون رقماً.'],
    [/^The selected .+ is invalid\.?$/, () => 'القيمة المختارة غير صالحة.'],
    [/must be accepted\.?$/, () => 'يجب الموافقة على هذا الحقل.'],
    [/^Request failed \((\d+)\)$/, () => 'تعذّر إتمام الطلب، حاول مجدداً.'],
]

function translate(message) {
    if (typeof message !== 'string' || !message) return message
    const text = message.trim()
    if (EXACT[text]) return EXACT[text]
    for (const [re, build] of PATTERNS) {
        const m = text.match(re)
        if (m) return build(m)
    }
    return message
}

const isArabic = () => (i18n.language || '').startsWith('ar')

/** The API message in the site language (unchanged on the English site or when unknown). */
export function localizeApiMessage(message) {
    return isArabic() ? translate(message) : message
}

/** Laravel's { field: [messages] } with each message in the site language. */
export function localizeApiErrors(errors) {
    if (!errors || typeof errors !== 'object' || !isArabic()) return errors
    const out = {}
    Object.entries(errors).forEach(([field, list]) => {
        out[field] = Array.isArray(list) ? list.map(translate) : translate(list)
    })
    return out
}
