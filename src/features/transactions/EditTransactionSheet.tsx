import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Pressable, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { updateTransaction, deleteTransaction } from './api';
import { listAccountBalances } from '../accounts/api';
import { categoryLabel } from './display';
import { useVisibleCategories } from '../categories/hiddenCategories';
import { t, isRTL } from '../../lib/i18n';
import { CategoryAvatar, PressableScale, NumericInput } from '../../ui';
import { DateTimeField } from '../../ui/DateTimeField';
import { SheetCloseButton } from '../../ui/SheetCloseButton';
import { LoanTxnSheet } from '../loans/LoanTxnSheet';
import { FONT } from '../../lib/font';
import type { Transaction, TxnType, Locale, AccountBalance } from '../../types';

interface Props {
  transaction: Transaction;
  locale: Locale;
  onDone: () => void;
  onCancel: () => void;
  /** When true the Save action also sets status:'confirmed' on the patch. */
  confirmOnSave?: boolean;
  /**
   * When true (pending items), show a separate "Confirm" action that saves the
   * edits AND sets status:'confirmed' — while plain Save keeps it pending. The
   * Confirm button takes Cancel's slot (tap outside the sheet to dismiss).
   */
  showConfirm?: boolean;
}

/**
 * Editable sheet for a single transaction: type / amount / category / note,
 * with Save (updateTransaction), Delete (deleteTransaction), and Cancel.
 * Parent re-queries via its own refresh() inside onDone.
 */
export function EditTransactionSheet({ transaction, locale, onDone, onCancel, confirmOnSave = false, showConfirm = false }: Props) {
  const rtl = isRTL(locale);
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<TxnType>(transaction.type);
  const [amount, setAmount] = useState<string>(String(transaction.amount));
  const [categorySlug, setCategorySlug] = useState<string>(transaction.category_slug);
  const [note, setNote] = useState<string>(transaction.note ?? '');
  const [when, setWhen] = useState<Date>(() => new Date(transaction.occurred_at));
  const [accountId, setAccountId] = useState<string | null>(transaction.account_id);
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAccountBalances().then(setAccounts).catch(() => {});
  }, []);

  // Auto-scroll the selected category chip into view (on open + on tap).
  const catScrollRef = useRef<ScrollView>(null);
  const chipX = useRef<Record<string, number>>({});
  const didInitialScroll = useRef(false);
  const scrollToSlug = (slug: string, animated: boolean) => {
    const x = chipX.current[slug];
    if (x != null) catScrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated });
  };

  // keepSlug = the transaction's own category_slug: it MUST stay in the list
  // even if the user has since hidden it — otherwise this sheet couldn't
  // represent (or preserve on save) the row's current category.
  const expenseCats = useVisibleCategories('expense', categorySlug);
  const incomeCats = useVisibleCategories('income', categorySlug);
  const cats = type === 'income' ? incomeCats : expenseCats;

  // Persist the edits. `confirm` also flips status → 'confirmed' (Confirm
  // button / confirmOnSave); otherwise the row keeps its current status.
  async function persist(confirm: boolean) {
    if (busy) return;
    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter an amount greater than 0');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await updateTransaction(transaction.id, {
        type,
        amount: parsed,
        category_slug: categorySlug,
        note: note.trim() === '' ? null : note.trim(),
        account_id: accountId,
        occurred_at: when.toISOString(),
        ...(confirm ? { status: 'confirmed' as const } : {}),
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const handleSave = () => persist(confirmOnSave);
  const handleConfirm = () => persist(true);

  async function handleDelete() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await deleteTransaction(transaction.id);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // A loan row is read-only here except its note (decision 13): its money is
  // changed on the loan, so the money rules can't be bypassed from the list.
  if (transaction.loan_id) {
    return <LoanTxnSheet transaction={transaction} locale={locale} onDone={onDone} onCancel={onCancel} />;
  }

  return (
    // Tapping the sheet background (a label, the drag handle, empty space)
    // dismisses the keyboard — the numeric amount keypad has no Done key.
    <Pressable
      onPress={() => Keyboard.dismiss()}
      style={{
        backgroundColor: '#1C2322',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 12,
        paddingHorizontal: 20,
        paddingBottom: 32 + insets.bottom,
        gap: 20,
        direction: rtl ? 'rtl' : 'ltr',
      }}
    >
      {/* Drag handle, with the close (×) on the right */}
      <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 44, marginBottom: -8 }}>
        <View
          style={{
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: '#2A3331',
          }}
        />
        <View style={{ position: 'absolute', right: 0, top: 0 }}>
          <SheetCloseButton testID="edit-close" onPress={onCancel} />
        </View>
      </View>

      {/* ── Type toggle — two pills ── */}
      <View
        style={{
          flexDirection: rtl ? 'row-reverse' : 'row',
          gap: 8,
          backgroundColor: '#14191A',
          borderRadius: 14,
          padding: 4,
        }}
      >
        {(['expense', 'income'] as TxnType[]).map((ty) => {
          const active = type === ty;
          return (
            <PressableScale
              key={ty}
              testID={`edit-type-${ty}`}
              onPress={() => {
                setType(ty);
                const next = ty === 'income' ? incomeCats : expenseCats;
                if (!next.some((c) => c.slug === categorySlug)) {
                  setCategorySlug(next[0]?.slug ?? categorySlug);
                }
              }}
              style={{
                flex: 1,
                borderRadius: 10,
                paddingVertical: 10,
                alignItems: 'center',
                backgroundColor: active ? '#2BD98E' : 'transparent',
              }}
            >
              <Text
                style={{
                  fontFamily: FONT.jakartaSb,
                  fontSize: 14,
                  color: active ? '#06251A' : '#6B7672',
                }}
              >
                {t(ty, locale)}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {/* ── Amount field ── */}
      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 12,
            color: '#6B7672',
            letterSpacing: 0.8,
            textTransform: 'uppercase',
            textAlign: rtl ? 'right' : 'left',
          }}
        >
          {t('amount', locale)}
        </Text>
        <NumericInput
          testID="edit-amount"
          value={amount}
          onChangeValue={setAmount}
          placeholderTextColor="#6B7672"
          style={{
            fontFamily: FONT.soraSb,
            fontSize: 28,
            color: '#F4F7F5',
            backgroundColor: '#14191A',
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 14,
            textAlign: rtl ? 'right' : 'left',
            fontVariant: ['tabular-nums', 'lining-nums'],
          }}
        />
      </View>

      {/* ── Category chips ── */}
      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 12,
            color: '#6B7672',
            letterSpacing: 0.8,
            textTransform: 'uppercase',
            textAlign: rtl ? 'right' : 'left',
          }}
        >
          {t('by_category', locale)}
        </Text>
        <ScrollView
          ref={catScrollRef}
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 4 }}
        >
          {cats.map((c) => {
            const active = categorySlug === c.slug;
            return (
              <PressableScale
                key={c.slug}
                testID={`edit-cat-${c.slug}`}
                onLayout={(e) => {
                  chipX.current[c.slug] = e.nativeEvent.layout.x;
                  if (c.slug === categorySlug && !didInitialScroll.current) {
                    didInitialScroll.current = true;
                    scrollToSlug(c.slug, false);
                  }
                }}
                onPress={() => {
                  setCategorySlug(c.slug);
                  scrollToSlug(c.slug, true);
                }}
                style={{
                  flexDirection: rtl ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: active
                    ? 'rgba(43,217,142,0.16)'
                    : '#14191A',
                  borderWidth: active ? 1 : 0,
                  borderColor: active ? 'rgba(43,217,142,0.4)' : 'transparent',
                }}
              >
                <CategoryAvatar slug={c.slug} size={24} />
                <Text
                  style={{
                    fontFamily: FONT.jakartaMd,
                    fontSize: 13,
                    color: active ? '#2BD98E' : '#A8B2AF',
                  }}
                >
                  {categoryLabel(c.slug, locale)}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Note field ── */}
      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 12,
            color: '#6B7672',
            letterSpacing: 0.8,
            textTransform: 'uppercase',
            textAlign: rtl ? 'right' : 'left',
          }}
        >
          {t('note', locale)}
        </Text>
        <TextInput
          testID="edit-note"
          value={note}
          onChangeText={setNote}
          placeholderTextColor="#6B7672"
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 15,
            color: '#F4F7F5',
            backgroundColor: '#14191A',
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 12,
            textAlign: rtl ? 'right' : 'left',
          }}
        />
      </View>

      {/* ── Account picker ── */}
      {accounts.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text
            style={{
              fontFamily: FONT.jakartaMd,
              fontSize: 12,
              color: '#6B7672',
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              textAlign: rtl ? 'right' : 'left',
            }}
          >
            {t('accounts.account', locale)}
          </Text>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              gap: 8,
              paddingRight: 4,
              flexDirection: rtl ? 'row-reverse' : 'row',
            }}
          >
            {accounts.map((a) => {
              const on = accountId === a.id;
              return (
                <PressableScale
                  key={a.id}
                  testID={`edit-account-${a.id}`}
                  onPress={() => setAccountId(a.id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: on ? 'rgba(43,217,142,0.16)' : '#14191A',
                    borderWidth: on ? 1 : 0,
                    borderColor: on ? 'rgba(43,217,142,0.4)' : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FONT.jakartaSb,
                      fontSize: 13,
                      color: on ? '#2BD98E' : '#A8B2AF',
                    }}
                  >
                    {a.name}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ── When (date + time) ── */}
      <DateTimeField
        testID="edit-when"
        label={t('when', locale)}
        value={when}
        onChange={setWhen}
        locale={locale}
      />

      {/* ── Error ── */}
      {error ? (
        <Text
          testID="edit-error"
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 13,
            color: '#FF5C6C',
            textAlign: rtl ? 'right' : 'left',
          }}
        >
          {error}
        </Text>
      ) : null}

      {/* ── Actions ── */}
      <View
        style={{
          flexDirection: rtl ? 'row-reverse' : 'row',
          gap: 8,
          paddingTop: 4,
        }}
      >
        {/* Save — first slot. Saves the edits and keeps the row's current status.
            (No Cancel button — dismiss by tapping outside the sheet.) It's the
            green primary on a normal edit, and subdued for a pending item where
            Confirm is the green primary. */}
        <PressableScale
          testID="edit-save"
          onPress={handleSave}
          disabled={busy}
          style={{
            flex: 1,
            borderRadius: 14,
            paddingVertical: 14,
            alignItems: 'center',
            backgroundColor: showConfirm ? '#14191A' : '#2BD98E',
            opacity: busy ? 0.7 : 1,
          }}
        >
          <Text
            style={{
              fontFamily: FONT.jakartaSb,
              fontSize: 14,
              color: showConfirm ? '#A8B2AF' : '#06251A',
            }}
          >
            {t('save', locale)}
          </Text>
        </PressableScale>

        {/* Delete */}
        <PressableScale
          testID="edit-delete"
          onPress={handleDelete}
          disabled={busy}
          style={{
            flex: 1,
            borderRadius: 14,
            paddingVertical: 14,
            alignItems: 'center',
            backgroundColor: 'rgba(255,92,108,0.1)',
            borderWidth: 1,
            borderColor: 'rgba(255,92,108,0.4)',
            opacity: busy ? 0.5 : 1,
          }}
        >
          <Text
            style={{
              fontFamily: FONT.jakartaSb,
              fontSize: 14,
              color: '#FF5C6C',
            }}
          >
            {t('delete', locale)}
          </Text>
        </PressableScale>

        {/* Confirm (pending only) — the green primary; saves the edits AND
            confirms the item. */}
        {showConfirm && (
          <PressableScale
            testID="edit-confirm"
            onPress={handleConfirm}
            disabled={busy}
            style={{
              flex: 1,
              borderRadius: 14,
              paddingVertical: 14,
              alignItems: 'center',
              backgroundColor: '#2BD98E',
              opacity: busy ? 0.7 : 1,
            }}
          >
            <Text
              style={{
                fontFamily: FONT.jakartaSb,
                fontSize: 14,
                color: '#06251A',
              }}
            >
              {t('confirm', locale)}
            </Text>
          </PressableScale>
        )}
      </View>
    </Pressable>
  );
}
