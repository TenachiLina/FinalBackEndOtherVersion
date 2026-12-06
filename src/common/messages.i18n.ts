/**
 * Translations of the API's error messages (English is the source).
 * The app sends Accept-Language: en | fr | ar; AllExceptionsFilter uses
 * translateMessage() so every error reaches the user in their language.
 */

export type ApiLang = 'en' | 'fr' | 'ar';
type Tr = { fr: string; ar: string };

export function pickLang(header: unknown): ApiLang {
  const value = String(header ?? '').toLowerCase();
  if (value.startsWith('fr')) return 'fr';
  if (value.startsWith('ar')) return 'ar';
  return 'en';
}

const EXACT: Record<string, Tr> = {
  // auth
  'Invalid email or password': {
    fr: 'E-mail ou mot de passe incorrect',
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  },
  'Too many failed attempts. Try again in a few minutes.': {
    fr: 'Trop de tentatives échouées. Réessayez dans quelques minutes.',
    ar: 'محاولات فاشلة كثيرة. حاول مرة أخرى بعد بضع دقائق.',
  },
  'This company account is suspended': {
    fr: 'Le compte de cette entreprise est suspendu',
    ar: 'حساب هذه الشركة معلّق',
  },
  'Current password is incorrect': {
    fr: 'Le mot de passe actuel est incorrect',
    ar: 'كلمة المرور الحالية غير صحيحة',
  },
  'Not logged in': { fr: "Vous n'êtes pas connecté", ar: 'لم تسجّل الدخول' },
  'This session was ended. Please log in again.': {
    fr: 'Cette session a été fermée. Veuillez vous reconnecter.',
    ar: 'تم إنهاء هذه الجلسة. يرجى تسجيل الدخول مجددًا.',
  },
  'This session was ended for security reasons. Please log in again.': {
    fr: 'Cette session a été fermée par sécurité. Veuillez vous reconnecter.',
    ar: 'تم إنهاء هذه الجلسة لأسباب أمنية. يرجى تسجيل الدخول مجددًا.',
  },
  'Session already renewed': {
    fr: 'Session déjà renouvelée',
    ar: 'تم تجديد الجلسة بالفعل',
  },
  'Session not found': {
    fr: 'Session introuvable',
    ar: 'الجلسة غير موجودة',
  },
  'Too many requests. Please wait a moment and try again.': {
    fr: 'Trop de requêtes. Patientez un instant puis réessayez.',
    ar: 'طلبات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.',
  },
  'HTTPS is required': {
    fr: 'HTTPS est obligatoire',
    ar: 'يجب استخدام HTTPS',
  },
  'Password is too long (72 characters max)': {
    fr: 'Mot de passe trop long (72 caractères maximum)',
    ar: 'كلمة المرور طويلة جدًا (72 حرفًا كحد أقصى)',
  },
  'Password must contain at least one letter and one number': {
    fr: 'Le mot de passe doit contenir au moins une lettre et un chiffre',
    ar: 'يجب أن تحتوي كلمة المرور على حرف ورقم على الأقل',
  },
  'This password is too easy to guess. Choose another one.': {
    fr: 'Ce mot de passe est trop facile à deviner. Choisissez-en un autre.',
    ar: 'كلمة المرور هذه سهلة التخمين. اختر كلمة أخرى.',
  },
  'The new password must be different from the current one': {
    fr: "Le nouveau mot de passe doit être différent de l'actuel",
    ar: 'يجب أن تختلف كلمة المرور الجديدة عن الحالية',
  },
  'Session expired, please log in again': {
    fr: 'Session expirée, veuillez vous reconnecter',
    ar: 'انتهت الجلسة، يرجى تسجيل الدخول مجددًا',
  },
  'Account is disabled': {
    fr: 'Ce compte est désactivé',
    ar: 'هذا الحساب معطّل',
  },
  'Your account has no company': {
    fr: "Votre compte n'est rattaché à aucune entreprise",
    ar: 'حسابك غير مرتبط بأي شركة',
  },
  'Company not found': {
    fr: 'Entreprise introuvable',
    ar: 'الشركة غير موجودة',
  },
  'This account can only clock employees in and out': {
    fr: 'Ce compte peut seulement pointer les arrivées et départs',
    ar: 'هذا الحساب مخصص لتسجيل الحضور والانصراف فقط',
  },
  'This account can only see its own information': {
    fr: 'Ce compte peut seulement consulter ses propres informations',
    ar: 'هذا الحساب يمكنه فقط الاطلاع على معلوماته الخاصة',
  },
  'An employee account must be linked to an employee': {
    fr: 'Un compte employé doit être rattaché à un employé',
    ar: 'يجب ربط حساب الموظف بموظف',
  },
  'Your account is not linked to an employee': {
    fr: "Votre compte n'est rattaché à aucun employé",
    ar: 'حسابك غير مرتبط بأي موظف',
  },
  'year and month are required (e.g. year=2026&month=11)': {
    fr: 'year et month sont obligatoires (ex. year=2026&month=11)',
    ar: 'السنة والشهر مطلوبان (مثال: year=2026&month=11)',
  },
  'Choose a company first': {
    fr: "Choisissez d'abord une entreprise",
    ar: 'اختر شركة أولًا',
  },
  'You do not have permission to do this': {
    fr: "Vous n'avez pas l'autorisation de faire cela",
    ar: 'ليست لديك صلاحية للقيام بذلك',
  },
  // users
  'A valid email is required': {
    fr: 'Une adresse e-mail valide est requise',
    ar: 'يلزم بريد إلكتروني صالح',
  },
  'Name is required': { fr: 'Le nom est obligatoire', ar: 'الاسم مطلوب' },
  'A user with this email already exists': {
    fr: 'Un utilisateur avec cet e-mail existe déjà',
    ar: 'يوجد مستخدم بهذا البريد الإلكتروني بالفعل',
  },
  'User not found': { fr: 'Utilisateur introuvable', ar: 'المستخدم غير موجود' },
  'Sending emails is not set up on the server': {
    fr: "L'envoi d'e-mails n'est pas configuré sur le serveur",
    ar: 'إرسال البريد الإلكتروني غير مُعدّ على الخادم',
  },
  'The email could not be sent. Try again later, or send the message another way.': {
    fr: "L'e-mail n'a pas pu être envoyé. Réessayez plus tard ou envoyez le message autrement.",
    ar: 'تعذّر إرسال البريد الإلكتروني. حاول لاحقًا أو أرسل الرسالة بطريقة أخرى.',
  },
  'Write a subject and a message': {
    fr: 'Écrivez un objet et un message',
    ar: 'اكتب موضوعًا ورسالة',
  },
  'The message is too long': {
    fr: 'Le message est trop long',
    ar: 'الرسالة طويلة جدًا',
  },
  'This employee is already linked to another user': {
    fr: 'Cet employé est déjà lié à un autre utilisateur',
    ar: 'هذا الموظف مرتبط بالفعل بمستخدم آخر',
  },
  "You can't see or change another manager's information": {
    fr: "Vous ne pouvez pas voir ni modifier les informations d'un autre responsable",
    ar: 'لا يمكنك رؤية معلومات مسؤول آخر أو تعديلها',
  },
  'Only an admin can change your salary': {
    fr: 'Seul un administrateur peut modifier votre salaire',
    ar: 'يمكن للمدير فقط تعديل راتبك',
  },
  "You can't delete your own employee record": {
    fr: 'Vous ne pouvez pas supprimer votre propre fiche employé',
    ar: 'لا يمكنك حذف سجل الموظف الخاص بك',
  },
  'You cannot remove your own admin access': {
    fr: 'Vous ne pouvez pas retirer votre propre accès administrateur',
    ar: 'لا يمكنك إزالة صلاحية المدير الخاصة بك',
  },
  'You cannot delete your own account': {
    fr: 'Vous ne pouvez pas supprimer votre propre compte',
    ar: 'لا يمكنك حذف حسابك',
  },
  'The company must keep at least one active admin': {
    fr: "L'entreprise doit garder au moins un administrateur actif",
    ar: 'يجب أن تحتفظ الشركة بمدير نشط واحد على الأقل',
  },
  // companies
  'Company name is required': {
    fr: "Le nom de l'entreprise est obligatoire",
    ar: 'اسم الشركة مطلوب',
  },
  'Sign-in link name: lowercase letters, numbers and dashes only': {
    fr: 'Nom du lien de connexion : lettres minuscules, chiffres et tirets uniquement',
    ar: 'اسم رابط الدخول: أحرف لاتينية صغيرة وأرقام وشرطات فقط',
  },
  'Devices must be a list': {
    fr: 'Les appareils doivent être une liste',
    ar: 'يجب أن تكون الأجهزة قائمة',
  },
  'Each device serial can be listed once': {
    fr: "Chaque numéro de série ne peut apparaître qu'une fois",
    ar: 'لا يمكن ذكر الرقم التسلسلي للجهاز إلا مرة واحدة',
  },
  'Logo must be a PNG, JPEG, WebP or SVG image under 300 KB': {
    fr: 'Le logo doit être une image PNG, JPEG, WebP ou SVG de moins de 300 Ko',
    ar: 'يجب أن يكون الشعار صورة PNG أو JPEG أو WebP أو SVG أقل من 300 كيلوبايت',
  },
  'Colour must look like #1E40AF': {
    fr: 'La couleur doit ressembler à #1E40AF',
    ar: 'يجب أن يكون اللون بصيغة ‎#1E40AF',
  },
  'Currency must be 1 to 8 characters': {
    fr: 'La devise doit faire de 1 à 8 caractères',
    ar: 'يجب أن تتكون العملة من 1 إلى 8 أحرف',
  },
  'UTC offset must look like +01:00': {
    fr: 'Le décalage UTC doit ressembler à +01:00',
    ar: 'يجب أن يكون فارق التوقيت بصيغة ‎+01:00',
  },
  'That sign-in link name or one of the device serials is already used by another company':
    {
      fr: "Ce nom de lien ou l'un des numéros de série est déjà utilisé par une autre entreprise",
      ar: 'اسم الرابط هذا أو أحد الأرقام التسلسلية مستخدم بالفعل من شركة أخرى',
    },
  'Language must be en, fr or ar': {
    fr: 'La langue doit être en, fr ou ar',
    ar: 'يجب أن تكون اللغة en أو fr أو ar',
  },
  // employees, attendance, kiosk
  'Employee not found': { fr: 'Employé introuvable', ar: 'الموظف غير موجود' },
  'from and to must be YYYY-MM-DD dates, from first': {
    fr: 'Les dates doivent être au format AAAA-MM-JJ, la première avant la seconde',
    ar: 'يجب أن يكون التاريخان بصيغة YYYY-MM-DD، الأول قبل الثاني',
  },
  'The period can be at most 93 days': {
    fr: 'La période peut durer 93 jours au plus',
    ar: 'لا يمكن أن تتجاوز الفترة 93 يومًا',
  },
  'paidOn must be a YYYY-MM-DD date': {
    fr: 'La date de paiement doit être au format AAAA-MM-JJ',
    ar: 'يجب أن يكون تاريخ الدفع بصيغة YYYY-MM-DD',
  },
  'amount must be a number': {
    fr: 'Le montant doit être un nombre',
    ar: 'يجب أن يكون المبلغ رقمًا',
  },
  'Choose Clock in or Clock out': {
    fr: 'Choisissez Arrivée ou Départ',
    ar: 'اختر الحضور أو الانصراف',
  },
  'No clocking machine is set up for this company': {
    fr: "Aucune pointeuse n'est configurée pour cette entreprise",
    ar: 'لا يوجد جهاز تسجيل حضور مُعدّ لهذه الشركة',
  },
  'Invalid attendance log ID': {
    fr: 'Identifiant de pointage invalide',
    ar: 'معرّف تسجيل الحضور غير صالح',
  },
  'Attendance log not found': {
    fr: 'Pointage introuvable',
    ar: 'تسجيل الحضور غير موجود',
  },
  'Invalid timestamp': {
    fr: 'Date et heure invalides',
    ar: 'التاريخ والوقت غير صالحين',
  },
  'punchType must be "in" or "out"': {
    fr: 'Le pointage doit être une arrivée ou un départ',
    ar: 'يجب أن يكون التسجيل دخولًا أو خروجًا',
  },
  'Shift not found': { fr: 'Créneau introuvable', ar: 'الفترة غير موجودة' },
  'Task not found': { fr: 'Poste introuvable', ar: 'المنصب غير موجود' },
  'Bonus not found': { fr: 'Prime introuvable', ar: 'المكافأة غير موجودة' },
  'amount must be greater than 0': {
    fr: 'Le montant doit être supérieur à 0',
    ar: 'يجب أن يكون المبلغ أكبر من 0',
  },
  'date must be YYYY-MM-DD': {
    fr: 'La date doit être au format AAAA-MM-JJ',
    ar: 'يجب أن يكون التاريخ بصيغة YYYY-MM-DD',
  },
  'start and end must be YYYY-MM-DD dates': {
    fr: 'Le début et la fin doivent être des dates au format AAAA-MM-JJ',
    ar: 'يجب أن تكون البداية والنهاية تواريخ بصيغة YYYY-MM-DD',
  },
  'start must be on or before end': {
    fr: 'Le début doit être avant ou égal à la fin',
    ar: 'يجب أن تكون البداية قبل النهاية أو مساوية لها',
  },
  'The period can be at most 366 days': {
    fr: 'La période ne peut pas dépasser 366 jours',
    ar: 'لا يمكن أن تتجاوز الفترة 366 يومًا',
  },
  'This month is closed: its hours and pay can no longer be changed': {
    fr: 'Ce mois est clôturé : ses heures et sa paie ne peuvent plus être modifiées',
    ar: 'هذا الشهر مغلق: لا يمكن تعديل ساعاته ورواتبه بعد الآن',
  },
  'This month is not over yet': {
    fr: "Ce mois n'est pas encore terminé",
    ar: 'هذا الشهر لم ينته بعد',
  },
  'This month is already closed': {
    fr: 'Ce mois est déjà clôturé',
    ar: 'هذا الشهر مغلق بالفعل',
  },
  'This month is not closed': {
    fr: "Ce mois n'est pas clôturé",
    ar: 'هذا الشهر ليس مغلقًا',
  },
  'year must be a year (e.g. 2026)': {
    fr: "L'année doit être une année (ex. 2026)",
    ar: 'يجب أن تكون السنة سنة صحيحة (مثال: 2026)',
  },
  'Days before a month closes must be a whole number between 0 and 365': {
    fr: 'Le nombre de jours avant la clôture doit être un entier entre 0 et 365',
    ar: 'يجب أن يكون عدد الأيام قبل إغلاق الشهر عددًا صحيحًا بين 0 و 365',
  },
  'This page is not enabled for this company': {
    fr: "Cette page n'est pas activée pour cette entreprise",
    ar: 'هذه الصفحة غير مفعّلة لهذه الشركة',
  },
  'Your subscription has ended: the account is read-only until it is renewed': {
    fr: "Votre abonnement est terminé : le compte est en lecture seule jusqu'à son renouvellement",
    ar: 'انتهى اشتراككم: الحساب للقراءة فقط إلى أن يُجدَّد',
  },
  'Your pack is full: it has no room for another employee. Contact us to upgrade': {
    fr: "Votre pack est complet : il n'y a plus de place pour un autre employé. Contactez-nous pour passer au pack supérieur",
    ar: 'باقتكم ممتلئة: لا يوجد مكان لموظف آخر. اتصلوا بنا للترقية',
  },
  'Pack not found': {
    fr: 'Pack introuvable',
    ar: 'الباقة غير موجودة',
  },
  'This pack is used by a company: archive it instead of deleting it': {
    fr: 'Ce pack est utilisé par une entreprise : archivez-le au lieu de le supprimer',
    ar: 'هذه الباقة مستخدمة من طرف شركة: أرشفوها بدل حذفها',
  },
  'Pack name is required': {
    fr: 'Le nom du pack est obligatoire',
    ar: 'اسم الباقة مطلوب',
  },
  'Pack name must be at most 60 characters': {
    fr: 'Le nom du pack ne peut pas dépasser 60 caractères',
    ar: 'يجب ألا يتجاوز اسم الباقة 60 حرفًا',
  },
  'Description must be at most 300 characters': {
    fr: 'La description ne peut pas dépasser 300 caractères',
    ar: 'يجب ألا يتجاوز الوصف 300 حرف',
  },
  'Price must be 0 or more': {
    fr: 'Le prix doit être supérieur ou égal à 0',
    ar: 'يجب أن يكون السعر 0 أو أكثر',
  },
  'Billing period must be 1 to 36 months': {
    fr: 'La période de facturation doit être de 1 à 36 mois',
    ar: 'يجب أن تكون فترة الفوترة من 1 إلى 36 شهرًا',
  },
  'Unknown page': {
    fr: 'Page inconnue',
    ar: 'صفحة غير معروفة',
  },
  'Employee limit must be a whole number, or empty for no limit': {
    fr: "La limite d'employés doit être un nombre entier, ou vide pour aucune limite",
    ar: 'يجب أن يكون حد الموظفين عددًا صحيحًا، أو فارغًا لعدم التحديد',
  },
  'Trial length must be 0 to 365 days': {
    fr: "La durée de l'essai doit être de 0 à 365 jours",
    ar: 'يجب أن تكون مدة التجربة من 0 إلى 365 يومًا',
  },
  'Trial length must be 1 to 365 days': {
    fr: "La durée de l'essai doit être de 1 à 365 jours",
    ar: 'يجب أن تكون مدة التجربة من 1 إلى 365 يومًا',
  },
  'A pack with this name already exists': {
    fr: 'Un pack portant ce nom existe déjà',
    ar: 'توجد باقة بهذا الاسم بالفعل',
  },
  'Choose a trial or a paid subscription': {
    fr: 'Choisissez un essai ou un abonnement payant',
    ar: 'اختاروا تجربة أو اشتراكًا مدفوعًا',
  },
  'This pack is archived: choose another one': {
    fr: 'Ce pack est archivé : choisissez-en un autre',
    ar: 'هذه الباقة مؤرشفة: اختاروا باقة أخرى',
  },
  'Choose a pack': {
    fr: 'Choisissez un pack',
    ar: 'اختاروا باقة',
  },
  'Start date must be YYYY-MM-DD': {
    fr: 'La date de début doit être au format AAAA-MM-JJ',
    ar: 'يجب أن يكون تاريخ البداية بصيغة YYYY-MM-DD',
  },
  'End date must be YYYY-MM-DD': {
    fr: 'La date de fin doit être au format AAAA-MM-JJ',
    ar: 'يجب أن يكون تاريخ النهاية بصيغة YYYY-MM-DD',
  },
  'Months must be 1 to 36': {
    fr: 'Le nombre de mois doit être de 1 à 36',
    ar: 'يجب أن يكون عدد الأشهر من 1 إلى 36',
  },
  'Months must be 0 to 36': {
    fr: 'Le nombre de mois doit être de 0 à 36',
    ar: 'يجب أن يكون عدد الأشهر من 0 إلى 36',
  },
  'The end date must be on or after the start': {
    fr: 'La date de fin doit être égale ou postérieure au début',
    ar: 'يجب أن يكون تاريخ النهاية في يوم البداية أو بعده',
  },
  'Give this company a pack before recording a payment': {
    fr: "Attribuez un pack à cette entreprise avant d'enregistrer un paiement",
    ar: 'امنحوا هذه الشركة باقة قبل تسجيل دفعة',
  },
  'Note must be at most 300 characters': {
    fr: 'La note ne peut pas dépasser 300 caractères',
    ar: 'يجب ألا تتجاوز الملاحظة 300 حرف',
  },
  'Payment method must be at most 40 characters': {
    fr: 'Le mode de paiement ne peut pas dépasser 40 caractères',
    ar: 'يجب ألا تتجاوز طريقة الدفع 40 حرفًا',
  },
  'Reference must be at most 80 characters': {
    fr: 'La référence ne peut pas dépasser 80 caractères',
    ar: 'يجب ألا يتجاوز المرجع 80 حرفًا',
  },
  'status must be active, archived or all': {
    fr: 'Le statut doit être active, archived ou all',
    ar: 'يجب أن تكون الحالة active أو archived أو all',
  },
  'This employee has planning, hours or pay on record: archive them instead of deleting them':
    {
      fr: "Cet employé a du planning, des heures ou de la paie enregistrés : archivez-le au lieu de le supprimer",
      ar: 'لهذا الموظف تخطيط أو ساعات أو رواتب مسجّلة: أرشفوه بدل حذفه',
    },
  'This post is used in the planning: archive it instead of deleting it': {
    fr: 'Ce poste est utilisé dans le planning : archivez-le au lieu de le supprimer',
    ar: 'هذا المنصب مستخدم في التخطيط: أرشفوه بدل حذفه',
  },
  "You can't archive your own employee record": {
    fr: 'Vous ne pouvez pas archiver votre propre fiche employé',
    ar: 'لا يمكنكم أرشفة ملفكم الوظيفي',
  },
  'keys must be a list of notification keys': {
    fr: 'keys doit être une liste de clés de notification',
    ar: 'يجب أن تكون keys قائمة بمفاتيح الإشعارات',
  },
  'Name must be at most 80 characters': {
    fr: 'Le nom ne peut pas dépasser 80 caractères',
    ar: 'يجب ألا يتجاوز الاسم 80 حرفًا',
  },
  'The photo must be a PNG, JPEG or WebP image of at most 200 KB': {
    fr: 'La photo doit être une image PNG, JPEG ou WebP de 200 Ko au maximum',
    ar: 'يجب أن تكون الصورة بصيغة PNG أو JPEG أو WebP وبحجم 200 كيلوبايت على الأكثر',
  },
  'empId must be an employee number': {
    fr: "empId doit être un numéro d'employé",
    ar: 'يجب أن يكون empId رقم موظف',
  },
  'month must be YYYY-MM (e.g. 2026-11)': {
    fr: 'Le mois doit être au format AAAA-MM (ex. 2026-11)',
    ar: 'يجب أن يكون الشهر بصيغة YYYY-MM (مثال: 2026-11)',
  },
  'emp_id is required': { fr: "L'employé est obligatoire", ar: 'الموظف مطلوب' },
  'reason is required': { fr: 'Le motif est obligatoire', ar: 'السبب مطلوب' },
  'Choose the month to copy and the month to copy to': {
    fr: 'Choisissez le mois à copier et le mois de destination',
    ar: 'اختر الشهر المراد نسخه والشهر المراد النسخ إليه',
  },
  'Choose the month and the weekday to delete': {
    fr: 'Choisissez le mois et le jour de la semaine à supprimer',
    ar: 'اختر الشهر ويوم الأسبوع المراد حذفه',
  },
  'Choose the month to delete': {
    fr: 'Choisissez le mois à supprimer',
    ar: 'اختر الشهر المراد حذفه',
  },
  "The current month's planning cannot be deleted": {
    fr: 'Le planning du mois en cours ne peut pas être supprimé',
    ar: 'لا يمكن حذف تخطيط الشهر الحالي',
  },
  'This month already has clock-ins or clock-outs: its planning cannot be deleted': {
    fr: 'Ce mois contient déjà des pointages : son planning ne peut pas être supprimé',
    ar: 'يحتوي هذا الشهر على تسجيلات دخول أو خروج: لا يمكن حذف تخطيطه',
  },
  'Invalid planning date': {
    fr: 'Date de planning invalide',
    ar: 'تاريخ التخطيط غير صالح',
  },
  // correction requests (employees report mistakes from the mobile app)
  'Choose what the mistake is about: worked time, an advance or a bonus': {
    fr: "Choisissez l'objet de l'erreur : temps travaillé, avance ou prime",
    ar: 'اختر موضوع الخطأ: وقت العمل أو سلفة أو مكافأة',
  },
  'Describe the mistake in a few words': {
    fr: "Décrivez l'erreur en quelques mots",
    ar: 'صف الخطأ في بضع كلمات',
  },
  'The message can be at most 500 characters': {
    fr: 'Le message ne peut pas dépasser 500 caractères',
    ar: 'لا يمكن أن تتجاوز الرسالة 500 حرف',
  },
  'The reply can be at most 500 characters': {
    fr: 'La réponse ne peut pas dépasser 500 caractères',
    ar: 'لا يمكن أن يتجاوز الرد 500 حرف',
  },
  'Choose Corrected or Rejected': {
    fr: 'Choisissez Corrigé ou Refusé',
    ar: 'اختر تم التصحيح أو مرفوض',
  },
  'status must be pending, corrected, rejected or all': {
    fr: 'Le statut doit être pending, corrected, rejected ou all',
    ar: 'يجب أن تكون الحالة pending أو corrected أو rejected أو all',
  },
  'This record was not found': {
    fr: 'Cet enregistrement est introuvable',
    ar: 'هذا السجل غير موجود',
  },
  'You already reported this. Wait for the answer.': {
    fr: 'Vous avez déjà signalé cela. Attendez la réponse.',
    ar: 'لقد أبلغت عن هذا بالفعل. انتظر الرد.',
  },
  'You have too many reports waiting. Wait for the answers first.': {
    fr: "Vous avez trop de signalements en attente. Attendez d'abord les réponses.",
    ar: 'لديك بلاغات كثيرة قيد الانتظار. انتظر الردود أولًا.',
  },
  'Correction request not found': {
    fr: 'Demande de correction introuvable',
    ar: 'طلب التصحيح غير موجود',
  },
  'This request was already handled': {
    fr: 'Cette demande a déjà été traitée',
    ar: 'تمت معالجة هذا الطلب بالفعل',
  },
  // generic (AllExceptionsFilter)
  'The data sent was not valid': {
    fr: 'Les données envoyées ne sont pas valides',
    ar: 'البيانات المرسلة غير صالحة',
  },
  'The data sent is too large': {
    fr: 'Les données envoyées sont trop volumineuses',
    ar: 'البيانات المرسلة كبيرة جدًا',
  },
  'This link or record ID is not valid': {
    fr: "Ce lien ou cet identifiant n'est pas valide",
    ar: 'هذا الرابط أو المعرّف غير صالح',
  },
  'Something went wrong on our side. Please try again.': {
    fr: 'Un problème est survenu de notre côté. Veuillez réessayer.',
    ar: 'حدث خطأ من جهتنا. يرجى المحاولة مرة أخرى.',
  },
  'Planning entry not found': {
    fr: 'Entrée de planning introuvable',
    ar: 'عنصر التخطيط غير موجود',
  },
};

// Field names used inside messages (see FIELD_LABELS in the filter)
const FIELDS: Record<string, Tr> = {
  'employee number': { fr: "numéro d'employé", ar: 'رقم الموظف' },
  employee: { fr: 'employé', ar: 'الموظف' },
  'task number': { fr: 'numéro de poste', ar: 'رقم المنصب' },
  'task name': { fr: 'nom du poste', ar: 'اسم المنصب' },
  'first name': { fr: 'prénom', ar: 'الاسم الشخصي' },
  'last name': { fr: 'nom', ar: 'اللقب' },
  'base salary': { fr: 'salaire de base', ar: 'الراتب الأساسي' },
  'phone number': { fr: 'numéro de téléphone', ar: 'رقم الهاتف' },
  'start time': { fr: 'heure de début', ar: 'وقت البداية' },
  'end time': { fr: 'heure de fin', ar: 'وقت النهاية' },
  shift: { fr: 'créneau', ar: 'الفترة' },
  date: { fr: 'date', ar: 'التاريخ' },
  'device record': { fr: 'enregistrement de la pointeuse', ar: 'سجل الجهاز' },
  'device user': { fr: 'utilisateur de la pointeuse', ar: 'مستخدم الجهاز' },
  'sign-in link name': {
    fr: 'nom du lien de connexion',
    ar: 'اسم رابط الدخول',
  },
  'device serial': { fr: 'numéro de série', ar: 'الرقم التسلسلي' },
  email: { fr: 'e-mail', ar: 'البريد الإلكتروني' },
  value: { fr: 'valeur', ar: 'القيمة' },
  'job title': { fr: 'poste', ar: 'المسمى الوظيفي' },
  'family status': { fr: 'situation familiale', ar: 'الحالة العائلية' },
  'date of birth': { fr: 'date de naissance', ar: 'تاريخ الميلاد' },
  'hire date': { fr: "date d'embauche", ar: 'تاريخ التوظيف' },
  'insurance number': { fr: "numéro d'assurance", ar: 'رقم التأمين' },
  'declared salary': { fr: 'salaire déclaré', ar: 'الراتب المصرّح به' },
  photo: { fr: 'photo', ar: 'الصورة' },
  'work date': { fr: 'date de travail', ar: 'تاريخ العمل' },
  address: { fr: 'adresse', ar: 'العنوان' },
  insured: { fr: 'assuré', ar: 'مؤمَّن' },
  'clock-in time': { fr: "heure d'arrivée", ar: 'وقت الدخول' },
  'clock-out time': { fr: 'heure de départ', ar: 'وقت الخروج' },
  'worked hours': { fr: 'heures travaillées', ar: 'ساعات العمل' },
  'late minutes': { fr: 'minutes de retard', ar: 'دقائق التأخير' },
  'overtime minutes': {
    fr: "minutes d'heures supplémentaires",
    ar: 'دقائق العمل الإضافي',
  },
  consumption: { fr: 'consommation', ar: 'الاستهلاك' },
  penalty: { fr: 'pénalité', ar: 'الغرامة' },
  bonus: { fr: 'prime', ar: 'المكافأة' },
  absent: { fr: 'absence', ar: 'الغياب' },
  'absence reason': { fr: "motif d'absence", ar: 'سبب الغياب' },
  'backup employee': { fr: 'employé remplaçant', ar: 'الموظف البديل' },
  'backup employees': { fr: 'employés remplaçants', ar: 'الموظفون البدلاء' },
  'replaced employee': { fr: 'employé remplacé', ar: 'الموظف المُستبدَل' },
  tasks: { fr: 'tâches', ar: 'المهام' },
  title: { fr: 'titre', ar: 'العنوان' },
  subtitle: { fr: "texte d'accueil", ar: 'نص الترحيب' },
  colour: { fr: 'couleur', ar: 'اللون' },
  'hours per day': { fr: 'heures par jour', ar: 'ساعات العمل في اليوم' },
  'working days per month': {
    fr: 'jours travaillés par mois',
    ar: 'أيام العمل في الشهر',
  },
  'weekly advance ratio': {
    fr: "part d'avance hebdomadaire",
    ar: 'نسبة التسبيق الأسبوعي',
  },
};

function field(name: string, lang: Exclude<ApiLang, 'en'>): string {
  return FIELDS[name.toLowerCase()]?.[lang] ?? name;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Messages with a variable part: [pattern, French, Arabic]
const PATTERNS: [
  RegExp,
  (m: RegExpMatchArray) => string,
  (m: RegExpMatchArray) => string,
][] = [
  [
    /^(.+) is already clocked in$/,
    (m) => `${m[1]} a déjà pointé son arrivée`,
    (m) => `${m[1]} سجّل حضوره بالفعل`,
  ],
  [
    /^(.+) isn't clocked in yet$/,
    (m) => `${m[1]} n'a pas encore pointé son arrivée`,
    (m) => `${m[1]} لم يسجّل حضوره بعد`,
  ],
  [
    /^The (.+) "(.+)" is already used$/,
    (m) => `${cap(field(m[1], 'fr'))} « ${m[2]} » est déjà utilisé`,
    (m) => `${field(m[1], 'ar')} «${m[2]}» مستخدم بالفعل`,
  ],
  [
    /^This (.+) is already used$/,
    (m) => `Ce ${field(m[1], 'fr')} est déjà utilisé`,
    (m) => `${field(m[1], 'ar')} مستخدم بالفعل`,
  ],
  [
    /^(.+) is required$/,
    (m) => `${cap(field(m[1], 'fr'))} : champ obligatoire`,
    (m) => `${field(m[1], 'ar')} مطلوب`,
  ],
  [
    /^(.+) is too small$/,
    (m) => `${cap(field(m[1], 'fr'))} : valeur trop petite`,
    (m) => `${field(m[1], 'ar')}: القيمة صغيرة جدًا`,
  ],
  [
    /^(.+) is too large$/,
    (m) => `${cap(field(m[1], 'fr'))} : valeur trop grande`,
    (m) => `${field(m[1], 'ar')}: القيمة كبيرة جدًا`,
  ],
  [
    /^(.+) has a value that isn't allowed$/,
    (m) => `${cap(field(m[1], 'fr'))} : valeur non autorisée`,
    (m) => `${field(m[1], 'ar')}: قيمة غير مسموح بها`,
  ],
  [
    /^(.+) has an invalid value$/,
    (m) => `${cap(field(m[1], 'fr'))} : valeur invalide`,
    (m) => `${field(m[1], 'ar')}: قيمة غير صالحة`,
  ],
  [
    /^(.+) must be between 0 and (\d+)$/,
    (m) => `${cap(field(m[1], 'fr'))} doit être entre 0 et ${m[2]}`,
    (m) => `يجب أن تكون ${field(m[1], 'ar')} بين 0 و${m[2]}`,
  ],
  [
    /^(.+) must be at most (\d+) characters$/,
    (m) => `${cap(field(m[1], 'fr'))} : ${m[2]} caractères maximum`,
    (m) => `${field(m[1], 'ar')}: ${m[2]} حرفًا كحد أقصى`,
  ],
  [
    /^Password must be at least (\d+) characters$/,
    (m) => `Le mot de passe doit contenir au moins ${m[1]} caractères`,
    (m) => `يجب أن تتكون كلمة المرور من ${m[1]} أحرف على الأقل`,
  ],
  [
    /^Role must be one of: (.+)$/,
    (m) => `Le rôle doit être l'un de : ${m[1]}`,
    (m) => `يجب أن يكون الدور أحد: ${m[1]}`,
  ],
  [
    /^Features must be from: (.+)$/,
    (m) => `Les fonctionnalités doivent être parmi : ${m[1]}`,
    (m) => `يجب أن تكون الميزات من: ${m[1]}`,
  ],
  [
    /^The "(.+)" feature is not enabled for this company$/,
    () => `Cette fonctionnalité n'est pas activée pour cette entreprise`,
    () => `هذه الميزة غير مفعّلة لهذه الشركة`,
  ],
  [
    /^Advance (.+) not found\.?$/,
    () => 'Avance introuvable',
    () => 'التسبيق غير موجود',
  ],
  [
    /^An advance for employee (.+) on (.+) already exists\.?$/,
    (m) => `Une avance existe déjà pour l'employé ${m[1]} le ${m[2]}`,
    (m) => `يوجد تسبيق بالفعل للموظف ${m[1]} بتاريخ ${m[2]}`,
  ],
  // Users never need the record's id
  [
    /^Worktime with id .+ not found$/,
    () => "Cet enregistrement de temps de travail n'existe plus",
    () => 'سجل وقت العمل هذا لم يعد موجودًا',
  ],
];

export function translateMessage(message: string, lang: ApiLang): string {
  if (lang === 'en' || typeof message !== 'string') return message;
  const exact = EXACT[message];
  if (exact) return exact[lang];
  for (const [re, fr, ar] of PATTERNS) {
    const m = message.match(re);
    if (m) return lang === 'fr' ? fr(m) : ar(m);
  }
  return message;
}
