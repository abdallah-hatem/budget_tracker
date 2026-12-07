/**
 * Lent money — the sheets: Lend (new or picked payment), Got money back (new
 * or picked income), Edit, Forgive. All money rules live in math.ts / api.ts;
 * these only collect input and show the refusal in plain words.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppText, CategoryAvatar, Money, NumericInput, PressableScale } from '../../ui';
import { SheetCloseButton } from '../../ui/SheetCloseButton';
import { DateTimeField } from '../../ui/DateTimeField';
import { FONT } from '../../lib/font';
import { t } from '../../lib/i18n';
import { localDayKey } from '../../lib/day';
import { formatMoney } from '../../lib/money';
import { excludedFromTotalsSlugs, SYSTEM_CATEGORIES } from '../../lib/categories';
import { categoryLabel } from '../transactions/display';
import { useVisibleCategories } from '../categories/hiddenCategories';
import { fill } from '../categoryView/labels';
import {
  LoanRuleError,
  forgiveLoan,
  lendFromPayment,
  lendMoney,
  listRecentForLinking,
  recordRepayment,
  repayFromPayment,
  updateLoan,
} from './api';
import { errorText, shortDay } from './labels';
import {
  fromCents,
  linkCandidates,
  parseAmountCents,
  validateDueDate,
  validateLendDates,
  validateName,
  validateRepayment,
  type LoanError,
  type LoanView,
} from './math';
import { C } from './tokens';
import type { AccountBalance, Locale, Transaction } from '../../types';

const SYSTEM: ReadonlySet<string> = new Set(SYSTEM_CATEGORIES.map((c) => c.slug));

function messageFor(e: unknown, locale: Locale): string {
  if (e instanceof LoanRuleError) return errorText(e.code, locale);
  return errorText('server', locale);
}

const labelStyle = {
  fontFamily: FONT.jakartaMd,
  fontSize: 12,
  color: C.ink3,
  letterSpacing: 0.8,
  textTransform: 'uppercase' as const,
};

const inputStyle = {
  fontFamily: FONT.jakartaMd,
  fontSize: 15,
  color: C.ink,
  backgroundColor: C.surface,
  borderRadius: 14,
  paddingHorizontal: 16,
  paddingVertical: 12,
};

// ---------------------------------------------------------------------------
// Frame + small fields
// ---------------------------------------------------------------------------

export function SheetFrame({
  visible,
  onClose,
  title,
  children,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // The sheet's top stays at least insets.top + SHEET_TOP_GAP below the top of
  // the screen, so a long pick list never covers the backdrop: tapping above
  // the sheet always closes it (and the × in the header always does).
  const maxHeight = Math.max(0, height - insets.top - SHEET_TOP_GAP);
  const closeID = `${testID ?? 'loan-sheet'}-close` as const;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          testID={testID ? `${testID}-backdrop` : undefined}
          accessibilityLabel={t('loans.close', 'en')}
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }}
        />
        <Pressable
          testID={testID}
          onPress={() => Keyboard.dismiss()}
          style={{
            backgroundColor: C.overlay,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxHeight,
          }}
        >
          {/* Header stays put above the scrolling body, so × is always reachable. */}
          <View style={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: 4, gap: 8 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: C.border }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <AppText weight="bold" numberOfLines={2} style={{ fontSize: 20, flex: 1 }}>
                {title}
              </AppText>
              <SheetCloseButton testID={closeID} label={t('loans.close', 'en')} onPress={onClose} />
            </View>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 28 + insets.bottom, gap: 16 }}
          >
            {children}
          </ScrollView>
        </Pressable>
      </View>
    </Modal>
  );
}

/** Minimum gap between the status bar and the sheet's top edge (pt). */
export const SHEET_TOP_GAP = 48;
/** The pick lists show this many payments at first, and this many more per "Show more". */
export const PICK_PAGE = 20;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={labelStyle}>{label}</Text>
      {children}
    </View>
  );
}

/** A local calendar day picker ("YYYY-MM-DD"), optional with a clear chip. */
function DayField({
  label,
  value,
  onChange,
  addLabel,
  clearLabel,
  testID,
}: {
  label: string;
  value: string | null;
  onChange: (day: string | null) => void;
  addLabel: string;
  clearLabel: string;
  testID: string;
}) {
  const asDate = value ? new Date(`${value}T12:00:00`) : new Date();
  const pick = (d?: Date) => {
    if (d) onChange(localDayKey(d));
  };
  return (
    <Field label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {value === null ? (
          <Chip testID={`${testID}-add`} label={addLabel} active={false} onPress={() => onChange(localDayKey(new Date()))} />
        ) : Platform.OS === 'ios' ? (
          <DateTimePicker
            testID={testID}
            value={asDate}
            mode="date"
            display="compact"
            themeVariant="dark"
            accentColor={C.accent}
            onChange={(_e: DateTimePickerEvent, d?: Date) => pick(d)}
          />
        ) : (
          <Chip
            testID={testID}
            label={value}
            active
            onPress={() => DateTimePickerAndroid.open({ value: asDate, mode: 'date', onChange: (_e, d) => pick(d) })}
          />
        )}
        {value !== null ? (
          <Chip testID={`${testID}-clear`} label={clearLabel} active={false} onPress={() => onChange(null)} />
        ) : null}
      </View>
    </Field>
  );
}

function Chip({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: active ? C.accentSoft : C.surface,
        borderWidth: active ? 1 : 0,
        borderColor: active ? 'rgba(43,217,142,0.4)' : 'transparent',
      }}
    >
      <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 13, color: active ? C.accent : C.ink2 }}>{label}</Text>
    </PressableScale>
  );
}

function AccountPicker({
  accounts,
  value,
  onChange,
  locale,
}: {
  accounts: AccountBalance[];
  value: string | null;
  onChange: (id: string) => void;
  locale: Locale;
}) {
  if (accounts.length === 0) return null;
  return (
    <Field label={t('loans.account', locale)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {accounts.map((a) => (
          <Chip key={a.id} testID={`loan-account-${a.id}`} label={a.name} active={value === a.id} onPress={() => onChange(a.id)} />
        ))}
      </ScrollView>
    </Field>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text testID="loan-form-error" style={{ fontFamily: FONT.jakartaMd, fontSize: 13, color: C.danger }}>
      {text}
    </Text>
  );
}

function SaveButton({ label, onPress, busy, testID }: { label: string; onPress: () => void; busy: boolean; testID: string }) {
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={busy}
      style={{
        backgroundColor: C.accent,
        borderRadius: 16,
        height: 54,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: busy ? 0.6 : 1,
      }}
    >
      <Text style={{ fontFamily: FONT.jakartaB, fontSize: 15, color: C.onAccent }}>{label}</Text>
    </PressableScale>
  );
}

/** A picked/offered payment line. */
function PaymentLine({
  txn,
  locale,
  today,
  active,
  onPress,
}: {
  txn: Transaction;
  locale: Locale;
  today: Date;
  active: boolean;
  /** Omitted: the line is shown, not tappable (a payment picked for you). */
  onPress?: () => void;
}) {
  const title = txn.note?.trim() ? txn.note : categoryLabel(txn.category_slug, locale);
  const pending = txn.status === 'pending';
  return (
    <PressableScale
      testID={`loan-pick-${txn.id}`}
      onPress={onPress}
      disabled={!onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 14,
        backgroundColor: active ? C.accentSoft : C.surface,
      }}
    >
      <CategoryAvatar slug={txn.category_slug} size={32} />
      <View style={{ flex: 1 }}>
        <AppText weight="semibold" numberOfLines={1} style={{ fontSize: 14 }}>
          {title}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText className="text-ink2" style={{ fontSize: 12 }}>
            {shortDay(localDayKey(txn.occurred_at), today)}
          </AppText>
          {pending ? (
            <View
              testID={`loan-pick-pending-${txn.id}`}
              style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: C.warningSoft }}
            >
              <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 11, color: C.warning }}>
                {t('loans.pendingTag', locale)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <Money amount={txn.amount} tone={txn.type === 'income' ? 'accent' : 'ink'} sign="none" size={15} />
    </PressableScale>
  );
}

/**
 * "Already in the app?" list: the way back to manual entry first (always
 * visible, at the top), then the PICK_PAGE most recent payments, with
 * "Show more" revealing PICK_PAGE more at a time.
 */
function PickList({
  prefix,
  label,
  candidates,
  locale,
  today,
  onPick,
  onManual,
}: {
  prefix: 'lend' | 'repay';
  label: string;
  candidates: Transaction[];
  locale: Locale;
  today: Date;
  onPick: (t: Transaction) => void;
  onManual: () => void;
}) {
  const [shown, setShown] = useState(PICK_PAGE);
  return (
    <Field label={label}>
      <PressableScale
        testID={`${prefix}-enter-new`}
        accessibilityRole="button"
        onPress={onManual}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 14,
          minHeight: 44,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: 'rgba(43,217,142,0.4)',
          backgroundColor: C.accentSoft,
        }}
      >
        <Ionicons name="create-outline" size={18} color={C.accent} />
        <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 14, color: C.accent }}>{t('loans.enterManually', locale)}</Text>
      </PressableScale>
      {candidates.length === 0 ? (
        <AppText className="text-ink2" style={{ fontSize: 13 }}>
          {t('loans.pickNone', locale)}
        </AppText>
      ) : (
        <View style={{ gap: 8 }}>
          {candidates.slice(0, shown).map((c) => (
            <PaymentLine key={c.id} txn={c} locale={locale} today={today} active={false} onPress={() => onPick(c)} />
          ))}
        </View>
      )}
      {candidates.length > shown ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Chip
            testID={`${prefix}-show-more`}
            label={fill(t('loans.showMore', locale), { n: String(Math.min(PICK_PAGE, candidates.length - shown)) })}
            active={false}
            onPress={() => setShown((s) => s + PICK_PAGE)}
          />
        </View>
      ) : null}
    </Field>
  );
}

/** Under a picked pending item: saving also confirms it (§6). */
function PendingNote({ locale }: { locale: Locale }) {
  return (
    <AppText testID="loan-pick-confirms" className="text-ink2" style={{ fontSize: 12, lineHeight: 17 }}>
      {t('loans.pendingWillConfirm', locale)}
    </AppText>
  );
}

function usePickList(type: 'expense' | 'income', open: boolean) {
  const [rows, setRows] = useState<Transaction[]>([]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const today = new Date();
    listRecentForLinking(type, today)
      .then((r) => {
        if (alive) setRows(linkCandidates(r, type, today, excludedFromTotalsSlugs(), SYSTEM));
      })
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [type, open]);
  return rows;
}

function defaultAccountId(accounts: AccountBalance[]): string | null {
  return accounts.find((a) => a.is_default)?.id ?? accounts[0]?.id ?? null;
}

/**
 * A synchronous in-flight latch: `busy` state only updates on the next render,
 * so two taps in the same frame could both pass `if (busy)`. The ref flips at
 * once, so the second tap is dropped.
 */
export function useSubmitOnce() {
  const inFlight = useRef(false);
  return async function once(fn: () => Promise<void>): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      await fn();
    } finally {
      inFlight.current = false;
    }
  };
}

// ---------------------------------------------------------------------------
// Lend
// ---------------------------------------------------------------------------

export function LendSheet({
  visible,
  accounts,
  locale,
  onClose,
  onSaved,
  initialPick = null,
}: {
  visible: boolean;
  accounts: AccountBalance[];
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
  /**
   * A payment already chosen for this loan (from the Pending screen's "Add to
   * loans"). It is shown locked; saving links it — and confirms it if pending.
   */
  initialPick?: Transaction | null;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [when, setWhen] = useState(() => new Date());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Transaction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const candidates = usePickList('expense', visible && picking);

  useEffect(() => {
    if (!visible) return;
    setName('');
    setAmount('');
    setWhen(new Date());
    setAccountId(defaultAccountId(accounts));
    setDueDate(null);
    setNote('');
    setPicking(false);
    setPicked(initialPick);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  useEffect(() => {
    if (visible && accountId === null) setAccountId(defaultAccountId(accounts));
  }, [accounts, visible, accountId]);

  const once = useSubmitOnce();
  const save = () => once(saveNow);
  async function saveNow() {
    if (busy) return;
    const n = validateName(name);
    if ('error' in n) return setError(errorText(n.error, locale));
    const today = new Date();
    const details = { name: n.name, dueDate, note: note.trim() === '' ? null : note.trim() };
    let rule: LoanError | null;
    setError(null);
    if (picked) {
      rule = validateLendDates(new Date(picked.occurred_at), dueDate, today);
      if (rule) return setError(errorText(rule, locale));
      setBusy(true);
      try {
        await lendFromPayment({ ...details, txn: picked });
        onSaved();
      } catch (e) {
        setError(messageFor(e, locale));
      } finally {
        setBusy(false);
      }
      return;
    }
    const a = parseAmountCents(amount);
    if ('error' in a) return setError(errorText(a.error, locale));
    rule = validateLendDates(when, dueDate, today);
    if (rule) return setError(errorText(rule, locale));
    setBusy(true);
    try {
      await lendMoney({ ...details, amount: fromCents(a.cents), occurredAt: when.toISOString(), accountId });
      onSaved();
    } catch (e) {
      setError(messageFor(e, locale));
    } finally {
      setBusy(false);
    }
  }

  const today = new Date();
  return (
    <SheetFrame visible={visible} onClose={onClose} title={t('loans.lend', locale)} testID="lend-sheet">
      <Field label={t('loans.friend', locale)}>
        <TextInput
          testID="lend-name"
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder={t('loans.friendPlaceholder', locale)}
          placeholderTextColor={C.ink3}
          style={inputStyle}
        />
      </Field>

      {picked ? (
        <Field label={t('loans.pickPayment', locale)}>
          <PaymentLine
            txn={picked}
            locale={locale}
            today={today}
            active
            onPress={initialPick ? undefined : () => setPicked(null)}
          />
          {picked.status === 'pending' ? <PendingNote locale={locale} /> : null}
        </Field>
      ) : picking ? (
        <PickList
          prefix="lend"
          label={t('loans.pickPayment', locale)}
          candidates={candidates}
          locale={locale}
          today={today}
          onPick={setPicked}
          onManual={() => setPicking(false)}
        />
      ) : (
        <>
          <Field label={t('loans.amount', locale)}>
            <NumericInput
              testID="lend-amount"
              value={amount}
              onChangeValue={setAmount}
              placeholder="0"
              placeholderTextColor={C.ink3}
              style={{ ...inputStyle, fontFamily: FONT.soraSb, fontSize: 18 }}
            />
          </Field>
          <DateTimeField testID="lend-when" label={t('loans.date', locale)} value={when} onChange={setWhen} locale={locale} maximumDate={new Date()} />
          <AccountPicker accounts={accounts} value={accountId} onChange={setAccountId} locale={locale} />
          <Chip testID="lend-pick" label={t('loans.pickPayment', locale)} active={false} onPress={() => setPicking(true)} />
        </>
      )}

      <DayField
        testID="lend-due"
        label={t('loans.dueDate', locale)}
        value={dueDate}
        onChange={setDueDate}
        addLabel={t('loans.addDueDate', locale)}
        clearLabel={t('loans.clearDueDate', locale)}
      />
      <Field label={t('loans.note', locale)}>
        <TextInput
          testID="lend-note"
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder={t('loans.notePlaceholder', locale)}
          placeholderTextColor={C.ink3}
          style={inputStyle}
        />
      </Field>
      <ErrorLine text={error} />
      <SaveButton testID="lend-save" label={t('loans.save', locale)} onPress={save} busy={busy} />
    </SheetFrame>
  );
}

// ---------------------------------------------------------------------------
// Got money back
// ---------------------------------------------------------------------------

export function RepaySheet({
  visible,
  view,
  accounts,
  locale,
  onClose,
  onSaved,
  initialPick = null,
}: {
  visible: boolean;
  view: LoanView | null;
  accounts: AccountBalance[];
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
  /** An income already chosen (Pending → "Add to loans"); shown locked. */
  initialPick?: Transaction | null;
}) {
  return (
    <SheetFrame visible={visible} onClose={onClose} title={repayTitle(view, locale)} testID="repay-sheet">
      <RepayForm active={visible} view={view} accounts={accounts} locale={locale} onSaved={onSaved} initialPick={initialPick} />
    </SheetFrame>
  );
}

/** "Got money back · <friend>" — the Got money back sheet's title. */
export function repayTitle(view: LoanView | null, locale: Locale): string {
  return view ? `${t('loans.gotMoneyBack', locale)} · ${view.loan.name}` : t('loans.gotMoneyBack', locale);
}

/**
 * The Got money back form WITHOUT a frame, so a caller that already shows a
 * sheet (Pending → "Add to loans") can switch its content to this form inside
 * the same Modal instead of stacking a second one (iOS won't present a Modal
 * while another is still dismissing). `active` going true resets the form.
 */
export function RepayForm({
  active,
  view,
  accounts,
  locale,
  onSaved,
  initialPick = null,
}: {
  active: boolean;
  view: LoanView | null;
  accounts: AccountBalance[];
  locale: Locale;
  onSaved: () => void;
  initialPick?: Transaction | null;
}) {
  const visible = active;
  const [amount, setAmount] = useState('');
  const [when, setWhen] = useState(() => new Date());
  const [accountId, setAccountId] = useState<string | null>(() => defaultAccountId(accounts));
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Transaction | null>(initialPick);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const candidates = usePickList('income', visible && picking);

  useEffect(() => {
    if (!visible) return;
    setAmount('');
    setWhen(new Date());
    setAccountId(defaultAccountId(accounts));
    setPicking(false);
    setPicked(initialPick);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const once = useSubmitOnce();
  const save = () => once(saveNow);
  async function saveNow() {
    if (busy || !view) return;
    const today = new Date();
    setError(null);
    if (picked) {
      const rule = validateRepayment(view, Math.round(picked.amount * 100), new Date(picked.occurred_at), today);
      if (rule) return setError(errorText(rule, locale));
      setBusy(true);
      try {
        await repayFromPayment({ loanId: view.loan.id, txn: picked, today });
        onSaved();
      } catch (e) {
        setError(messageFor(e, locale));
      } finally {
        setBusy(false);
      }
      return;
    }
    const a = parseAmountCents(amount);
    if ('error' in a) return setError(errorText(a.error, locale));
    const rule = validateRepayment(view, a.cents, when, today);
    if (rule) return setError(errorText(rule, locale));
    setBusy(true);
    try {
      await recordRepayment({ loanId: view.loan.id, amount: fromCents(a.cents), occurredAt: when.toISOString(), accountId, today });
      onSaved();
    } catch (e) {
      setError(messageFor(e, locale));
    } finally {
      setBusy(false);
    }
  }

  const today = new Date();
  return (
    <>
      {view ? (
        <AppText className="text-ink2" style={{ fontSize: 13 }}>
          {`${t('loans.stillOwed', locale)}: ${formatMoney(fromCents(view.owedC), { sign: 'none' })}`}
        </AppText>
      ) : null}
      {picked ? (
        <Field label={t('loans.pickIncome', locale)}>
          <PaymentLine
            txn={picked}
            locale={locale}
            today={today}
            active
            onPress={initialPick ? undefined : () => setPicked(null)}
          />
          {picked.status === 'pending' ? <PendingNote locale={locale} /> : null}
        </Field>
      ) : picking ? (
        <PickList
          prefix="repay"
          label={t('loans.pickIncome', locale)}
          candidates={candidates}
          locale={locale}
          today={today}
          onPick={setPicked}
          onManual={() => setPicking(false)}
        />
      ) : (
        <>
          <Field label={t('loans.amount', locale)}>
            <NumericInput
              testID="repay-amount"
              value={amount}
              onChangeValue={setAmount}
              placeholder="0"
              placeholderTextColor={C.ink3}
              style={{ ...inputStyle, fontFamily: FONT.soraSb, fontSize: 18 }}
            />
          </Field>
          <DateTimeField testID="repay-when" label={t('loans.date', locale)} value={when} onChange={setWhen} locale={locale} maximumDate={new Date()} />
          <AccountPicker accounts={accounts} value={accountId} onChange={setAccountId} locale={locale} />
          <Chip testID="repay-pick" label={t('loans.pickIncome', locale)} active={false} onPress={() => setPicking(true)} />
        </>
      )}
      <ErrorLine text={error} />
      <SaveButton testID="repay-save" label={t('loans.save', locale)} onPress={save} busy={busy} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Edit (name, due date, note — never money)
// ---------------------------------------------------------------------------

export function EditLoanSheet({
  visible,
  view,
  locale,
  onClose,
  onSaved,
}: {
  visible: boolean;
  view: LoanView | null;
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !view) return;
    setName(view.loan.name);
    setDueDate(view.loan.due_date);
    setNote(view.loan.note ?? '');
    setError(null);
  }, [visible, view]);

  async function save() {
    if (busy || !view) return;
    const n = validateName(name);
    if ('error' in n) return setError(errorText(n.error, locale));
    const rule = validateDueDate(dueDate, view.lentDay);
    if (rule) return setError(errorText(rule, locale));
    setBusy(true);
    try {
      await updateLoan(view.loan.id, { name: n.name, dueDate, note: note.trim() === '' ? null : note.trim() });
      onSaved();
    } catch (e) {
      setError(messageFor(e, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SheetFrame visible={visible} onClose={onClose} title={t('loans.edit', locale)} testID="edit-loan-sheet">
      <Field label={t('loans.friend', locale)}>
        <TextInput testID="edit-loan-name" value={name} onChangeText={setName} maxLength={60} style={inputStyle} />
      </Field>
      <DayField
        testID="edit-loan-due"
        label={t('loans.dueDate', locale)}
        value={dueDate}
        onChange={setDueDate}
        addLabel={t('loans.addDueDate', locale)}
        clearLabel={t('loans.clearDueDate', locale)}
      />
      <Field label={t('loans.note', locale)}>
        <TextInput
          testID="edit-loan-note"
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder={t('loans.notePlaceholder', locale)}
          placeholderTextColor={C.ink3}
          style={inputStyle}
        />
      </Field>
      <ErrorLine text={error} />
      <SaveButton testID="edit-loan-save" label={t('loans.save', locale)} onPress={save} busy={busy} />
    </SheetFrame>
  );
}

// ---------------------------------------------------------------------------
// Forgive the rest (category pick + confirm)
// ---------------------------------------------------------------------------

/**
 * Expense categories forgiveness may be counted in (decision 10): built-in and
 * custom expense categories, minus "Don't count in totals" ones (the money
 * would then never count) and those hidden everywhere.
 */
export function useForgiveCategories() {
  const visible = useVisibleCategories('expense');
  return useMemo(
    () => visible.filter((c) => c.kind === 'expense' && c.exclude_from_totals !== true),
    [visible],
  );
}

export function ForgiveSheet({
  visible,
  view,
  locale,
  onClose,
  onSaved,
}: {
  visible: boolean;
  view: LoanView | null;
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
}) {
  const cats = useForgiveCategories();
  const [slug, setSlug] = useState('other_expense');
  const [busy, setBusy] = useState(false);
  const once = useSubmitOnce();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSlug('other_expense');
    setError(null);
  }, [visible]);

  const amountText = view ? formatMoney(fromCents(view.owedC), { sign: 'none' }) : '';

  function confirm() {
    if (busy || !view) return;
    Alert.alert(
      fill(t('loans.forgiveTitle', locale), { amount: amountText }),
      fill(t('loans.forgiveBody', locale), { amount: amountText }),
      [
        { text: t('loans.cancel', locale), style: 'cancel' },
        {
          text: t('loans.forgiveConfirm', locale),
          style: 'destructive',
          onPress: () =>
            once(async () => {
              setBusy(true);
              try {
                await forgiveLoan({ loanId: view.loan.id, categorySlug: slug });
                onSaved();
              } catch (e) {
                setError(messageFor(e, locale));
              } finally {
                setBusy(false);
              }
            }),
        },
      ],
    );
  }

  return (
    <SheetFrame visible={visible} onClose={onClose} title={t('loans.forgive', locale)} testID="forgive-sheet">
      <AppText className="text-ink2" style={{ fontSize: 13, lineHeight: 19 }}>
        {fill(t('loans.forgiveBody', locale), { amount: amountText })}
      </AppText>
      <Field label={t('loans.forgiveCategory', locale)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {cats.map((c) => (
            <Chip key={c.slug} testID={`forgive-cat-${c.slug}`} label={categoryLabel(c.slug, locale)} active={slug === c.slug} onPress={() => setSlug(c.slug)} />
          ))}
        </View>
      </Field>
      <ErrorLine text={error} />
      <SaveButton testID="forgive-save" label={t('loans.forgiveConfirm', locale)} onPress={confirm} busy={busy} />
    </SheetFrame>
  );
}
