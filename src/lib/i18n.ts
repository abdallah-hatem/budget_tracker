import type { Locale } from '@/src/types';

/**
 * Bilingual UI strings. Every entry MUST define both `en` and `ar`.
 * Keys are dotted namespaces; resolve with `t(key, locale)`.
 *
 * Flat keys (no dots) are Milestone-6 contract keys consumed by
 * the dashboard, transaction list, and capture screens.
 */
export const STRINGS: Record<string, { en: string; ar: string }> = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  'auth.signIn.title': { en: 'Sign in', ar: 'تسجيل الدخول' },
  'auth.signUp.title': { en: 'Create account', ar: 'إنشاء حساب' },
  'auth.email': { en: 'Email', ar: 'البريد الإلكتروني' },
  'auth.password': { en: 'Password', ar: 'كلمة المرور' },
  'auth.signInButton': { en: 'Sign in', ar: 'دخول' },
  'auth.signUpButton': { en: 'Create account', ar: 'إنشاء' },
  'auth.toSignUp': { en: "Don't have an account? Sign up", ar: 'ليس لديك حساب؟ سجّل' },
  'auth.toSignIn': { en: 'Already have an account? Sign in', ar: 'لديك حساب؟ سجّل الدخول' },
  'auth.checkEmail': {
    en: 'Check your inbox to confirm your email.',
    ar: 'تحقق من بريدك لتأكيد الحساب.',
  },
  'auth.genericError': { en: 'Something went wrong.', ar: 'حدث خطأ ما.' },
  // Email verification
  'auth.verifyTitle': { en: 'Verify your email', ar: 'فعّل بريدك الإلكتروني' },
  'auth.verifySentTo': {
    en: 'We sent a verification link to',
    ar: 'أرسلنا رابط تفعيل إلى',
  },
  'auth.verifyHint': {
    en: 'Tap the link in the email, then come back and sign in. Check your spam folder if you don’t see it.',
    ar: 'افتح الرابط في الرسالة ثم عُد وسجّل الدخول. تحقق من مجلد الرسائل غير المرغوبة إن لم تجدها.',
  },
  'auth.resend': { en: 'Resend email', ar: 'إعادة إرسال الرسالة' },
  'auth.resendIn': { en: 'Resend in', ar: 'إعادة الإرسال بعد' },
  'auth.resent': { en: 'Verification email sent again.', ar: 'تم إرسال رسالة التفعيل مرة أخرى.' },
  'auth.goToSignIn': { en: 'Back to sign in', ar: 'العودة لتسجيل الدخول' },
  'auth.emailNotConfirmed': {
    en: 'Please verify your email first — check your inbox for the link.',
    ar: 'فعّل بريدك أولًا — تحقق من الرسالة في بريدك.',
  },
  // Social sign-in
  'auth.or': { en: 'or', ar: 'أو' },
  'auth.continueGoogle': { en: 'Continue with Google', ar: 'المتابعة باستخدام Google' },
  'auth.continueApple': { en: 'Continue with Apple', ar: 'المتابعة باستخدام Apple' },

  // ── Home-screen quick actions (long-press app icon) ───────────────────────
  'qa.voice': { en: 'Voice', ar: 'بالصوت' },
  'qa.type': { en: 'Type', ar: 'بالكتابة' },
  'qa.manual': { en: 'Manual add', ar: 'إضافة يدوية' },
  'qa.list': { en: 'Transactions', ar: 'المعاملات' },

  // ── Tabs ──────────────────────────────────────────────────────────────────
  'tabs.home': { en: 'Home', ar: 'الرئيسية' },
  'tabs.capture': { en: 'Add', ar: 'إضافة' },
  'tabs.transactions': { en: 'List', ar: 'القائمة' },
  'tabs.settings': { en: 'Settings', ar: 'الإعدادات' },

  // ── Settings ──────────────────────────────────────────────────────────────
  'settings.title': { en: 'Settings', ar: 'الإعدادات' },
  'settings.account': { en: 'Account', ar: 'الحساب' },
  'settings.language': { en: 'Language', ar: 'اللغة' },
  'settings.month_start': { en: 'Start of month', ar: 'بداية الشهر' },
  'settings.month_start_hint': {
    en: 'Your “this month” runs from this day to the same day next month (e.g. your salary day).',
    ar: 'يبدأ شهرك من هذا اليوم حتى نفس اليوم الشهر القادم (مثلاً يوم راتبك).',
  },
  // Gold assets
  'gold.section': { en: 'Gold', ar: 'الذهب' },
  'gold.value': { en: 'Gold value', ar: 'قيمة الذهب' },
  'gold.net_worth': { en: 'Net worth', ar: 'صافي الثروة' },
  'gold.as_of': { en: 'as of', ar: 'حتى' },
  'gold.outdated': { en: 'price may be outdated', ar: 'قد يكون السعر قديمًا' },
  'gold.value_unavailable': { en: 'Value unavailable', ar: 'القيمة غير متاحة' },
  'gold.add': { en: 'Add gold', ar: 'إضافة ذهب' },
  'gold.grams': { en: 'Grams', ar: 'جرامات' },
  'gold.karat': { en: 'Karat', ar: 'العيار' },
  'gold.label_optional': { en: 'Label (optional)', ar: 'وصف (اختياري)' },
  'gold.empty': {
    en: 'No gold yet — add a piece to track its value.',
    ar: 'لا يوجد ذهب بعد — أضف قطعة لتتبع قيمتها.',
  },
  'cat.section': { en: 'Categories', ar: 'التصنيفات' },
  'cat.your': { en: 'Your categories', ar: 'تصنيفاتك' },
  'cat.builtin': { en: 'Built-in', ar: 'افتراضية' },
  'cat.add': { en: 'New category', ar: 'تصنيف جديد' },
  'cat.empty': {
    en: 'No custom categories yet — add one to tag spending your way.',
    ar: 'لا توجد تصنيفات مخصصة بعد — أضف واحدًا لتصنيف مصاريفك بطريقتك.',
  },
  'cat.name': { en: 'Name', ar: 'الاسم' },
  'cat.icon': { en: 'Icon', ar: 'الأيقونة' },
  'cat.color': { en: 'Color', ar: 'اللون' },
  'cat.deleteConfirm': {
    en: 'Delete this category? Its transactions move to Other.',
    ar: 'حذف هذا التصنيف؟ ستنتقل معاملاته إلى «أخرى».',
  },
  'cat.excludeFromTotals': { en: "Don't count in totals", ar: 'لا تُحتسب في الإجماليات' },
  'cat.excludeFromTotals.hint': {
    en: 'For money you move, like investments or savings — it stays in your list.',
    ar: 'للأموال التي تنقلها، مثل الاستثمارات أو المدخرات — تبقى في قائمتك.',
  },
  'cat.countGain': { en: 'Count profit as income', ar: 'احتساب الربح كدخل' },
  'cat.countGain.hint': {
    en: 'Turn off for savings circles (gameya) and money you only get back, never profit.',
    ar: 'أوقفه للجمعيات والأموال التي تستردها فقط دون أي ربح.',
  },
  'cat.notCountedBadge': { en: 'Not counted', ar: 'غير محتسب' },
  'notCounted.title': { en: 'Not counted', ar: 'غير محتسب' },
  'notCounted.out': { en: 'out', ar: 'خرج' },
  'notCounted.back': { en: 'back', ar: 'عاد' },
  'notCounted.gain': { en: 'gain', ar: 'ربح' },
  'notCounted.invested': { en: 'still invested', ar: 'لا يزال مستثمرًا' },
  'notCounted.toPay': { en: 'still to pay', ar: 'متبقٍ للدفع' },
  'notCounted.include': { en: 'Include not-counted', ar: 'تضمين غير المحتسب' },
  'cat.hide': { en: 'Hide', ar: 'إخفاء' },
  'cat.hidden': { en: 'Hidden:', ar: 'مخفي:' },
  'cat.hideHomePrompt': {
    en: 'Hide this category from Home? Long-press hides; tap it under "Hidden" to bring it back.',
    ar: 'إخفاء هذا التصنيف من الرئيسية؟ يمكنك إعادته بالضغط عليه تحت «مخفي».',
  },
  'cat.hideEverywhere.hint': {
    en: 'Tap a built-in category to hide it from every picker — adding a transaction, editing one, filtering, budgets, and rules. Tap it again to bring it back.',
    ar: 'اضغط على تصنيف افتراضي لإخفائه من كل قائمة اختيار — عند إضافة معاملة أو تعديلها أو التصفية أو الميزانيات والقواعد. اضغط عليه مرة أخرى لإعادته.',
  },
  'settings.langEnglish': { en: 'English', ar: 'الإنجليزية' },
  'settings.langArabic': { en: 'Arabic', ar: 'العربية' },
  'settings.signOut': { en: 'Sign out', ar: 'تسجيل الخروج' },
  'settings.signOutConfirm': {
    en: 'Sign out of your account?',
    ar: 'تسجيل الخروج من حسابك؟',
  },
  'settings.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'settings.deleteAccount': { en: 'Delete account', ar: 'حذف الحساب' },
  'settings.deleteAccountConfirm': {
    en: 'Delete your account? You will be signed out and won’t be able to sign back in.',
    ar: 'حذف حسابك؟ سيتم تسجيل خروجك ولن تتمكن من تسجيل الدخول مرة أخرى.',
  },

  // ── Accounts ──────────────────────────────────────────────────────────────
  'settings.accounts': { en: 'Accounts', ar: 'الحسابات' },
  'accounts.title': { en: 'Accounts', ar: 'الحسابات' },
  'accounts.total': { en: 'Total', ar: 'الإجمالي' },
  'accounts.add': { en: 'Add account', ar: 'إضافة حساب' },
  'accounts.name': { en: 'Name', ar: 'الاسم' },
  'accounts.starting_balance': { en: 'Starting balance', ar: 'الرصيد الابتدائي' },
  'accounts.make_default': { en: 'Make default', ar: 'تعيين كافتراضي' },
  'accounts.default': { en: 'Default', ar: 'افتراضي' },
  'accounts.set_default': { en: 'Set default', ar: 'تعيين افتراضي' },
  'accounts.edit': { en: 'Edit', ar: 'تعديل' },
  'accounts.delete': { en: 'Delete', ar: 'حذف' },
  'accounts.delete_confirm': {
    en: 'Delete this account? Its transactions stay in your totals but become unassigned.',
    ar: 'حذف هذا الحساب؟ ستبقى معاملاته ضمن إجماليّاتك لكن بدون حساب.',
  },
  'accounts.save': { en: 'Save', ar: 'حفظ' },
  'accounts.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'accounts.account': { en: 'Account', ar: 'الحساب' },
  'accounts.none': { en: 'No account', ar: 'بدون حساب' },
  'accounts.add_money': { en: 'Add money', ar: 'إضافة رصيد' },
  'accounts.amount_to_add': { en: 'Amount to add', ar: 'المبلغ المراد إضافته' },
  'accounts.topup_note': { en: 'Balance top-up', ar: 'إضافة رصيد' },

  // ── Stub placeholders (replaced by M5/M6) ─────────────────────────────────
  'home.placeholder': { en: 'Dashboard coming soon', ar: 'لوحة المعلومات قريباً' },
  'capture.placeholder': { en: 'Capture coming soon', ar: 'الإضافة قريباً' },
  'transactions.placeholder': { en: 'Transactions coming soon', ar: 'المعاملات قريباً' },

  // ── Generic ───────────────────────────────────────────────────────────────
  'common.loading': { en: 'Loading…', ar: 'جارٍ التحميل…' },

  // ── Milestone-6 contract keys (flat keys) ─────────────────────────────────
  // Dashboard screen
  dashboard_title: { en: 'Dashboard', ar: 'لوحة المعلومات' },
  net_this_month: { en: 'Net this month', ar: 'الصافي هذا الشهر' },
  spent_this_month: { en: 'Spent this month', ar: 'مصروفات هذا الشهر' },
  income_this_month: { en: 'Income this month', ar: 'دخل هذا الشهر' },
  income: { en: 'Income', ar: 'الدخل' },
  expense: { en: 'Expenses', ar: 'المصروفات' },
  earned_caption: { en: 'EARNED', ar: 'الدخل' },
  no_income: { en: 'No income', ar: 'لا دخل' },
  add: { en: 'Add', ar: 'إضافة' },
  add_manually: { en: 'Add manually', ar: 'إضافة يدوية' },
  by_category: { en: 'By category', ar: 'حسب الفئة' },
  recent: { en: 'Recent', ar: 'الأخيرة' },
  no_transactions: { en: 'No transactions yet', ar: 'لا توجد معاملات بعد' },

  // Statistics screen
  'stats.title': { en: 'Statistics', ar: 'الإحصائيات' },
  'stats.settings_hint': { en: 'Charts and category breakdowns', ar: 'رسوم بيانية وتوزيع حسب الفئة' },
  'stats.net': { en: 'Net', ar: 'الصافي' },
  'stats.trend': { en: 'Monthly trend', ar: 'الاتجاه الشهري' },
  'stats.earned': { en: 'EARNED', ar: 'الدخل' },
  'stats.empty': { en: 'No transactions in this period', ar: 'لا توجد معاملات في هذه الفترة' },
  'stats.range.1m': { en: 'Month', ar: 'شهر' },
  'stats.range.3m': { en: '3 months', ar: '٣ شهور' },
  'stats.range.6m': { en: '6 months', ar: '٦ شهور' },
  'stats.range.1y': { en: 'Year', ar: 'سنة' },
  'stats.range.all': { en: 'All time', ar: 'كل الوقت' },
  'stats.all_categories': { en: 'All', ar: 'الكل' },
  'stats.highlights': { en: 'Highlights', ar: 'أبرز الإحصائيات' },
  'stats.top_category': { en: 'Top category', ar: 'أعلى فئة' },
  'stats.lowest_category': { en: 'Lowest', ar: 'أقل فئة' },
  'stats.avg_txn': { en: 'Avg / transaction', ar: 'متوسط المعاملة' },
  'stats.count': { en: 'Transactions', ar: 'عدد المعاملات' },
  'stats.biggest': { en: 'Biggest', ar: 'أكبر معاملة' },
  'stats.avg_month': { en: 'Avg / month', ar: 'المتوسط الشهري' },
  'stats.total': { en: 'Total', ar: 'الإجمالي' },

  // Transactions screen
  transactions_title: { en: 'Transactions', ar: 'المعاملات' },
  all_categories: { en: 'All categories', ar: 'جميع الفئات' },
  internal_transfer: { en: 'Card payment', ar: 'سداد بطاقة' },

  // Actions
  edit: { en: 'Edit', ar: 'تعديل' },
  delete: { en: 'Delete', ar: 'حذف' },
  save: { en: 'Save', ar: 'حفظ' },
  cancel: { en: 'Cancel', ar: 'إلغاء' },

  // Capture / edit form fields
  amount: { en: 'Amount', ar: 'المبلغ' },
  note: { en: 'Note', ar: 'ملاحظة' },
  when: { en: 'When', ar: 'التاريخ والوقت' },

  // Month navigation
  prev_month: { en: 'Previous month', ar: 'الشهر السابق' },
  next_month: { en: 'Next month', ar: 'الشهر التالي' },
  hide_amounts: { en: 'Hide amounts', ar: 'إخفاء المبالغ' },
  show_amounts: { en: 'Show amounts', ar: 'إظهار المبالغ' },

  // Loading state
  loading: { en: 'Loading…', ar: 'جارٍ التحميل…' },

  // Pending inbox (P2.3/P2.4)
  pending_title: { en: 'Pending', ar: 'قيد المراجعة' },
  pending_empty: { en: 'No pending transactions', ar: 'لا توجد معاملات قيد المراجعة' },
  confirm: { en: 'Confirm', ar: 'تأكيد' },
  reject: { en: 'Reject', ar: 'رفض' },
  confirm_all: { en: 'Confirm all', ar: 'تأكيد الكل' },
  confirm_all_prompt: {
    en: 'Confirm all {n} pending transactions?',
    ar: 'تأكيد كل المعاملات المعلقة ({n})؟',
  },
  mic_hold_hint: {
    en: 'Hold to add manually or by typing',
    ar: 'اضغط مطولاً للإضافة يدويًا أو بالكتابة',
  },
  tap_anywhere: { en: 'Tap anywhere to continue', ar: 'اضغط في أي مكان للمتابعة' },
  via_sms: { en: 'via SMS', ar: 'عبر رسالة' },

  // SMS auto-capture / ingest token (P2.5)
  sms_capture: { en: 'SMS Auto-Capture', ar: 'التقاط الرسائل تلقائياً' },
  // ── Notification quick actions ──────────────────────────────────────────────
  'notifActions.section': {
    en: 'Notification quick actions',
    ar: 'إجراءات سريعة للإشعارات',
  },
  'notifActions.subtitle': {
    en: 'One-tap buttons on the SMS notification to file a transaction into a category. iOS shows a few at a time.',
    ar: 'أزرار بضغطة واحدة على إشعار الرسالة لتسجيل العملية في فئة. iOS يعرض عددًا محدودًا.',
  },
  'notifActions.add': { en: '+ Add quick action', ar: '+ إضافة إجراء سريع' },
  'notifActions.empty': { en: 'No quick actions yet.', ar: 'لا توجد إجراءات سريعة بعد.' },
  'notifActions.max': { en: 'Up to 3 (iOS limit).', ar: 'حتى ٣ (حد iOS).' },
  'notifActions.category': { en: 'Category', ar: 'الفئة' },
  'notifActions.note': { en: 'Default note (optional)', ar: 'ملاحظة افتراضية (اختياري)' },
  'notifActions.notePlaceholder': { en: 'e.g. coffee', ar: 'مثلاً: قهوة' },
  'notifActions.addNote': { en: 'Add note', ar: 'إضافة ملاحظة' },
  'rules.title': { en: 'SMS rules', ar: 'قواعد الرسائل' },
  'rules.subtitle': {
    en: 'When a bank SMS contains a keyword, force its category and note.',
    ar: 'لما رسالة البنك تحتوي على كلمة، اضبط فئتها وملاحظتها تلقائيًا.',
  },
  'rules.keyword': { en: 'Keyword', ar: 'كلمة مفتاحية' },
  'rules.note_optional': { en: 'Note (optional)', ar: 'ملاحظة (اختياري)' },
  'rules.add': { en: 'Add rule', ar: 'أضف قاعدة' },
  'rules.delete': { en: 'Delete', ar: 'حذف' },
  'rules.empty': { en: 'No rules yet.', ar: 'لا توجد قواعد بعد.' },
  sms_token_intro: {
    en: 'Have your bank SMS logged automatically.',
    ar: 'خلّي رسائل البنك تتسجّل كمعاملات تلقائيًا.',
  },
  sms_recommended: {
    en: '✨ Set it up in the Shortcuts app',
    ar: '✨ إعداده من تطبيق الاختصارات',
  },
  generate_token: { en: 'Generate token', ar: 'إنشاء رمز' },
  regenerate_token: { en: 'Regenerate token', ar: 'إعادة إنشاء الرمز' },
  revoke_token: { en: 'Revoke token', ar: 'إلغاء الرمز' },
  token_shown_once: {
    en: 'Copy this token now — it won\'t be shown again.',
    ar: 'انسخ هذا الرمز الآن — لن يُعرض مجدداً.',
  },
  copy: { en: 'Copy', ar: 'نسخ' },
  copied: { en: 'Copied!', ar: 'تم النسخ!' },
  shortcut_guide: { en: 'Manual setup (advanced)', ar: 'الإعداد اليدوي (متقدم)' },

  // SMS auto-capture onboarding tutorial
  'sms_tut.heading': { en: 'Auto-capture your bank SMS', ar: 'التقاط رسائل بنكك تلقائيًا' },
  'sms_tut.sub': {
    en: 'Set this up once — then every bank SMS becomes a transaction to review.',
    ar: 'اضبطه مرة واحدة — وكل رسالة بنك تتحوّل لمعاملة تراجعها.',
  },
  'sms_tut.s1.t': { en: 'Open Masareef once, signed in', ar: 'افتح مصاريف مرة وأنت مسجّل الدخول' },
  'sms_tut.s1.d': {
    en: 'Sets up your secure key automatically — no copy-paste.',
    ar: 'يجهّز مفتاحك الآمن تلقائيًا — بدون نسخ ولصق.',
  },
  'sms_tut.s2.t': { en: 'Shortcuts → Automation → tap +', ar: 'الاختصارات ← الأتمتة ← اضغط +' },
  'sms_tut.s2.d': { en: 'Create a new personal automation.', ar: 'أنشئ أتمتة شخصية جديدة.' },
  'sms_tut.s3.t': { en: 'Message → “Contains” → type EGP', ar: 'رسالة ← «تحتوي على» ← اكتب EGP' },
  'sms_tut.s3.d': {
    en: 'You can use your bank’s name too. Choose Run Immediately.',
    ar: 'تقدر تستخدم اسم بنكك أيضًا. اختر «تشغيل فوري».',
  },
  'sms_tut.s4.t': { en: 'Add “Log SMS to Masareef”', ar: 'أضف «Log SMS to Masareef»' },
  'sms_tut.s4.d': { en: 'Set its Message to Shortcut Input.', ar: 'اضبط Message على «مدخلات الاختصار».' },
  'sms_tut.s5.t': { en: 'Done — review in Pending', ar: 'تم — راجِعها في «قيد المراجعة»' },
  'sms_tut.s5.d': {
    en: 'New bank SMS appear there to confirm or edit.',
    ar: 'تظهر رسائل البنك الجديدة هناك للتأكيد أو التعديل.',
  },
  'sms_tut.start': { en: 'Get started', ar: 'لنبدأ' },
  'sms_tut.skip': { en: 'Skip for now', ar: 'تخطّي الآن' },
  'sms_tut.done': { en: 'Got it', ar: 'تمام' },
  'sms_tut.view': { en: 'View SMS setup guide', ar: 'عرض دليل إعداد الرسائل' },

  // ── Budgets ─────────────────────────────────────────────────────────────────
  'budgets.section': { en: 'Budgets', ar: 'الميزانيات' },
  'budgets.title': { en: 'Budgets', ar: 'الميزانيات' },
  'budgets.subtitle': {
    en: 'Set a spending cap per category or overall. You get a daily nudge as you approach it.',
    ar: 'حدد سقفًا للإنفاق لكل فئة أو إجمالاً. ستصلك تنبيهات يومية عند الاقتراب منه.',
  },
  'budgets.showOnHome': {
    en: 'Show budgets on the home screen',
    ar: 'إظهار الميزانيات في الشاشة الرئيسية',
  },
  'budgets.empty': { en: 'No budgets yet.', ar: 'لا توجد ميزانيات بعد.' },
  'budgets.add': { en: '+ Add budget', ar: '+ إضافة ميزانية' },
  'budgets.overall': { en: 'Overall', ar: 'الإجمالي' },
  'budgets.category': { en: 'Category', ar: 'فئة' },
  'budgets.monthly': { en: 'Monthly', ar: 'شهري' },
  'budgets.weekly': { en: 'Weekly', ar: 'أسبوعي' },
  'budgets.amount': { en: 'Cap amount', ar: 'قيمة السقف' },
  'budgets.warnAt': { en: 'Warn at %', ar: 'التنبيه عند %' },
  'budgets.spentOf': { en: 'spent of', ar: 'من أصل' },
  'budgets.remaining': { en: 'left', ar: 'متبقي' },
  'budgets.over': { en: 'over', ar: 'تجاوز' },
  'budgets.scope': { en: 'Applies to', ar: 'ينطبق على' },
  'budgets.period': { en: 'Period', ar: 'الفترة' },
  'budgets.save': { en: 'Save', ar: 'حفظ' },
  'budgets.saveChanges': { en: 'Save changes', ar: 'حفظ التغييرات' },
  'budgets.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'budgets.settings_hint': { en: 'Spending caps and progress', ar: 'سقوف الإنفاق ونسبة الاستهلاك' },
  'budgets.error.duplicate': {
    en: 'You already have a budget for this category and period.',
    ar: 'لديك بالفعل ميزانية لهذه الفئة وهذه الفترة.',
  },
  'budgets.error.save_failed': { en: 'Could not save this budget. Please try again.', ar: 'تعذّر حفظ الميزانية. حاول مرة أخرى.' },
  'budgets.error.delete_failed': { en: 'Could not delete this budget. Please try again.', ar: 'تعذّر حذف الميزانية. حاول مرة أخرى.' },

  // ── Category view (year of months + month day calendar) ──────────────────
  'cv.spentIn': { en: 'Spent in {year}', ar: 'المصروف في {year}' },
  'cv.receivedIn': { en: 'Received in {year}', ar: 'المستلم في {year}' },
  'cv.outIn': { en: 'Out in {year}', ar: 'الخارج في {year}' },
  'cv.avgMonth': { en: 'avg / month', ar: 'المتوسط / شهر' },
  'cv.budgetMonth': { en: 'budget / month', ar: 'الميزانية / شهر' },
  'cv.soFar': { en: 'so far', ar: 'حتى الآن' },
  'cv.ofBudget': { en: '{pct}% of budget', ar: '{pct}% من الميزانية' },
  'cv.payments': { en: '{n} payments', ar: '{n} معاملات' },
  'cv.payment': { en: '1 payment', ar: 'معاملة واحدة' },
  'cv.less': { en: 'Less', ar: 'أقل' },
  'cv.more': { en: 'More', ar: 'أكثر' },
  'cv.changeMore': { en: '{pct}% more than {month} ({amount})', ar: 'أكثر بنسبة {pct}% من {month} ({amount})' },
  'cv.changeLess': { en: '{pct}% less than {month} ({amount})', ar: 'أقل بنسبة {pct}% من {month} ({amount})' },
  'cv.changeSame': { en: 'Same as {month}', ar: 'مثل {month} تمامًا' },
  'cv.changeNew': { en: 'Nothing in {month}', ar: 'لا شيء في {month}' },
  'cv.changeMoreSoFar': {
    en: '{pct}% more than the first {d} days of {month} ({amount})',
    ar: 'أكثر بنسبة {pct}% من أول {d} يوم من {month} ({amount})',
  },
  'cv.changeLessSoFar': {
    en: '{pct}% less than the first {d} days of {month} ({amount})',
    ar: 'أقل بنسبة {pct}% من أول {d} يوم من {month} ({amount})',
  },
  'cv.changeSameSoFar': { en: 'Same as the first {d} days of {month}', ar: 'مثل أول {d} يوم من {month} تمامًا' },
  'cv.changeNewSoFar': { en: 'Nothing in the first {d} days of {month}', ar: 'لا شيء في أول {d} يوم من {month}' },
  'cv.budgetReached': { en: 'Budget reached', ar: 'تم بلوغ الميزانية' },
  'cv.budgetUsed': { en: '{pct}% of the budget used', ar: 'استُخدم {pct}% من الميزانية' },
  'cv.budgetLeft': { en: '{amount} left', ar: 'متبقٍ {amount}' },
  'cv.budgetOver': { en: 'Over budget by {amount}', ar: 'تجاوز الميزانية بمقدار {amount}' },
  'cv.paymentsAvg': { en: '{n} payments, average {amount}', ar: '{n} معاملات، بمتوسط {amount}' },
  'cv.paymentAvg': { en: '1 payment of {amount}', ar: 'معاملة واحدة بقيمة {amount}' },
  'cv.in': { en: 'In: {amount}', ar: 'دخل: {amount}' },
  'cv.profit': { en: 'Profit: {amount}', ar: 'ربح: {amount}' },
  'cv.whereWent': { en: 'Where it went', ar: 'أين ذهبت' },
  'cv.whereFrom': { en: 'Where it came from', ar: 'من أين جاءت' },
  'cv.noNote': { en: 'No note', ar: 'بدون وصف' },
  'cv.seeMonth': { en: "See {month}'s transactions", ar: 'عرض معاملات {month}' },
  'cv.yourYear': { en: 'Your year', ar: 'عامك' },
  'cv.highest': { en: 'Highest: {month} ({amount})', ar: 'الأعلى: {month} ({amount})' },
  'cv.lowest': { en: 'Lowest: {month} ({amount})', ar: 'الأقل: {month} ({amount})' },
  'cv.overMonths': { en: 'Over budget in {n} of {m} months', ar: 'تجاوزت الميزانية في {n} من {m} شهور' },
  'cv.emptyTitle': { en: 'Nothing here yet', ar: 'لا شيء هنا بعد' },
  'cv.emptyBody': {
    en: 'Transactions in this category will show up here.',
    ar: 'ستظهر هنا معاملات هذه الفئة.',
  },
  'cv.emptyYear': { en: 'Nothing in {year}', ar: 'لا شيء في {year}' },
  'cv.emptyMonth': { en: 'Nothing this month', ar: 'لا شيء هذا الشهر' },
  'cv.daysOf': { en: '{d} of {m} days', ar: '{d} من {m} يوم' },
  'cv.nothingDay': { en: 'Nothing on this day', ar: 'لا شيء في هذا اليوم' },
  'cv.habits': { en: 'Habits', ar: 'عاداتك' },
  'cv.biggestDay': { en: 'Biggest day: {date} ({amount})', ar: 'أكبر يوم: {date} ({amount})' },
  'cv.zeroDays': { en: '{n} days with nothing', ar: '{n} يوم بلا شيء' },
  'cv.avgPayment': { en: 'Average payment: {amount}', ar: 'متوسط المعاملة: {amount}' },
  'cv.open': { en: 'Open {name}', ar: 'فتح {name}' },
  'cv.details': { en: 'Category details', ar: 'تفاصيل الفئة' },
  'cv.prevYear': { en: 'Previous year', ar: 'السنة السابقة' },
  'cv.nextYear': { en: 'Next year', ar: 'السنة التالية' },
  'cv.back': { en: 'Back', ar: 'رجوع' },

  // ── Lent money (English only: the owner dropped Arabic, so `ar` reuses `en`) ──
  'loans.title': { en: 'Loans', ar: 'Loans' },
  'loans.settingsRow': { en: 'Lent money', ar: 'Lent money' },
  'loans.settingsHint': { en: 'Money friends owe you', ar: 'Money friends owe you' },
  'loans.stillOwed': { en: 'Still owed to you', ar: 'Still owed to you' },
  'loans.paidBack': { en: 'Paid back', ar: 'Paid back' },
  'loans.open': { en: 'Open · {n}', ar: 'Open · {n}' },
  'loans.closed': { en: 'Closed · {n}', ar: 'Closed · {n}' },
  'loans.left': { en: 'left', ar: 'left' },
  'loans.of': { en: 'of {amount}', ar: 'of {amount}' },
  'loans.meta': { en: 'Lent {date} · from {account}', ar: 'Lent {date} · from {account}' },
  'loans.deletedAccount': { en: 'a deleted account', ar: 'a deleted account' },
  'loans.gotMoneyBack': { en: 'Got money back', ar: 'Got money back' },
  'loans.lendMoney': { en: '+ Lend money', ar: '+ Lend money' },
  'loans.lend': { en: 'Lend money', ar: 'Lend money' },
  'loans.emptyTitle': { en: 'No loans yet', ar: 'No loans yet' },
  'loans.emptyBody': { en: 'Money you lend a friend shows here until it is paid back.', ar: 'Money you lend a friend shows here until it is paid back.' },
  'loans.emptyClosed': { en: 'No closed loans yet', ar: 'No closed loans yet' },
  'loans.tag.overdue1': { en: 'Overdue · 1 day', ar: 'Overdue · 1 day' },
  'loans.tag.overdueN': { en: 'Overdue · {n} days', ar: 'Overdue · {n} days' },
  'loans.tag.dueToday': { en: 'Due today', ar: 'Due today' },
  'loans.tag.due': { en: 'Due {date}', ar: 'Due {date}' },
  'loans.tag.noDue': { en: 'No due date', ar: 'No due date' },
  'loans.tag.paid': { en: 'Paid back', ar: 'Paid back' },
  'loans.tag.forgiven': { en: 'Forgiven', ar: 'Forgiven' },
  'loans.friend': { en: 'Friend', ar: 'Friend' },
  'loans.friendPlaceholder': { en: 'Friend\'s name', ar: 'Friend\'s name' },
  'loans.amount': { en: 'Amount', ar: 'Amount' },
  'loans.date': { en: 'Date', ar: 'Date' },
  'loans.account': { en: 'Account', ar: 'Account' },
  'loans.dueDate': { en: 'Due date', ar: 'Due date' },
  'loans.addDueDate': { en: 'Add a due date', ar: 'Add a due date' },
  'loans.clearDueDate': { en: 'No due date', ar: 'No due date' },
  'loans.note': { en: 'Note', ar: 'Note' },
  'loans.notePlaceholder': { en: 'Optional', ar: 'Optional' },
  'loans.save': { en: 'Save', ar: 'Save' },
  'loans.cancel': { en: 'Cancel', ar: 'Cancel' },
  'loans.pickPayment': { en: 'Already in the app? Pick the payment', ar: 'Already in the app? Pick the payment' },
  'loans.pickIncome': { en: 'Already in the app? Pick the income', ar: 'Already in the app? Pick the income' },
  'loans.pickNone': { en: 'No payments from the last 60 days to pick.', ar: 'No payments from the last 60 days to pick.' },
  'loans.enterNew': { en: 'Enter it instead', ar: 'Enter it instead' },
  'loans.history': { en: 'History', ar: 'History' },
  'loans.histLent': { en: 'Lent', ar: 'Lent' },
  'loans.histBack': { en: 'Paid back', ar: 'Paid back' },
  'loans.histForgiven': { en: 'Forgiven', ar: 'Forgiven' },
  'loans.forgive': { en: 'Forgive the rest', ar: 'Forgive the rest' },
  'loans.forgiveTitle': { en: 'Forgive {amount}?', ar: 'Forgive {amount}?' },
  'loans.forgiveBody': { en: 'The loan closes and {amount} counts as spending today, in the category you pick. No account balance changes.', ar: 'The loan closes and {amount} counts as spending today, in the category you pick. No account balance changes.' },
  'loans.forgiveCategory': { en: 'Count it as', ar: 'Count it as' },
  'loans.forgiveConfirm': { en: 'Forgive', ar: 'Forgive' },
  'loans.edit': { en: 'Edit', ar: 'Edit' },
  'loans.delete': { en: 'Delete loan', ar: 'Delete loan' },
  'loans.deleteTitle': { en: 'Delete this loan?', ar: 'Delete this loan?' },
  'loans.deleteBody': { en: 'Its money out and money back records are deleted. Payments you picked from the app go back to being ordinary transactions.', ar: 'Its money out and money back records are deleted. Payments you picked from the app go back to being ordinary transactions.' },
  'loans.removeRepayment': { en: 'Remove', ar: 'Remove' },
  'loans.removeRepaymentTitle': { en: 'Remove this repayment?', ar: 'Remove this repayment?' },
  'loans.removeRepaymentBody': { en: 'What is still owed goes up by this amount.', ar: 'What is still owed goes up by this amount.' },
  'loans.owedToYou': { en: 'Owed to you', ar: 'Owed to you' },
  'loans.overdueCount': { en: '{n} overdue', ar: '{n} overdue' },
  'loans.loanTo': { en: 'Loan to {name}', ar: 'Loan to {name}' },
  'loans.paidBackBy': { en: 'Paid back by {name}', ar: 'Paid back by {name}' },
  'loans.forgivenFor': { en: 'Forgiven — {name}', ar: 'Forgiven — {name}' },
  'loans.loanGeneric': { en: 'Loan', ar: 'Loan' },
  'loans.partOfLoan': { en: 'Part of a loan — open loan', ar: 'Part of a loan — open loan' },
  'loans.partOfLoanHint': { en: 'Only the note can be changed here. Change the money on the loan.', ar: 'Only the note can be changed here. Change the money on the loan.' },
  'loans.error.nameRequired': { en: 'Enter your friend\'s name', ar: 'Enter your friend\'s name' },
  'loans.error.nameTooLong': { en: 'Keep the name to 40 characters', ar: 'Keep the name to 40 characters' },
  'loans.error.amountInvalid': { en: 'Enter an amount', ar: 'Enter an amount' },
  'loans.error.amountTooManyDecimals': { en: 'Use at most 2 decimals', ar: 'Use at most 2 decimals' },
  'loans.error.amountNotPositive': { en: 'Enter an amount greater than 0', ar: 'Enter an amount greater than 0' },
  'loans.error.futureDate': { en: 'The date can\'t be in the future', ar: 'The date can\'t be in the future' },
  'loans.error.dueBeforeLend': { en: 'Due date can\'t be before the lend date', ar: 'Due date can\'t be before the lend date' },
  'loans.error.beforeLend': { en: 'Money back can\'t be before the money was lent', ar: 'Money back can\'t be before the money was lent' },
  'loans.error.overOwed': { en: 'That is more than is still owed', ar: 'That is more than is still owed' },
  'loans.error.closed': { en: 'This loan is already closed', ar: 'This loan is already closed' },
  'loans.error.linkWrongType': { en: 'That payment can\'t be used here', ar: 'That payment can\'t be used here' },
  'loans.error.linkNotAllowed': { en: 'That payment can\'t be picked', ar: 'That payment can\'t be picked' },
  'loans.error.server': { en: 'Something went wrong. Please try again.', ar: 'Something went wrong. Please try again.' },

  // Forced-update gate
  'update.title': { en: 'Update required', ar: 'مطلوب تحديث' },
  'update.body': {
    en: 'A newer version of Masareef is required to continue. Please update from the App Store.',
    ar: 'يلزم تحديث مصاريف للمتابعة. رجاءً حدّث التطبيق من App Store.',
  },
  'update.cta': { en: 'Update now', ar: 'حدّث الآن' },
};

export function isRTL(locale: Locale): boolean {
  return locale === 'ar';
}

/**
 * Resolve a string for the given locale.
 * Falls back to English if the Arabic value is missing, and to the
 * key itself if the key is unknown.
 */
export function t(key: string, locale: Locale): string {
  const entry = STRINGS[key];
  if (!entry) return key;
  return entry[locale] ?? entry.en ?? key;
}
