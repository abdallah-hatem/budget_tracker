import React, { useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Money, PressableScale } from '../../ui';
import { SheetCloseButton } from '../../ui/SheetCloseButton';
import { FONT } from '../../lib/font';
import { t } from '../../lib/i18n';
import { updateTransaction } from '../transactions/api';
import { useLoanName } from './loanNames';
import { loanTxnLabel } from './labels';
import { C } from './tokens';
import type { Locale, Transaction } from '../../types';

/**
 * The Transactions edit sheet for a loan row (decision 13): read-only except
 * the note. Amount, type, category, account, date and delete are changed on
 * the loan, so "Part of a loan — open loan" takes the user there.
 */
export function LoanTxnSheet({
  transaction,
  locale,
  onDone,
  onCancel,
}: {
  transaction: Transaction;
  locale: Locale;
  onDone: () => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const name = useLoanName(transaction.loan_id);
  const [note, setNote] = useState(transaction.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // Only the note: never the money fields of a loan row.
      await updateTransaction(transaction.id, { note: note.trim() === '' ? null : note.trim() });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      testID="loan-txn-sheet"
      onPress={() => Keyboard.dismiss()}
      style={{
        backgroundColor: C.overlay,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 12,
        paddingHorizontal: 20,
        paddingBottom: 32 + insets.bottom,
        gap: 16,
      }}
    >
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: C.border }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 17, color: C.ink, flex: 1 }} numberOfLines={1}>
          {loanTxnLabel(transaction, name, locale)}
        </Text>
        <Money amount={transaction.amount} tone={transaction.type === 'income' ? 'accent' : 'ink'} sign="none" size={18} />
        <SheetCloseButton testID="loan-txn-close" label={t('loans.close', locale)} onPress={onCancel} />
      </View>
      <PressableScale
        testID="loan-txn-open-loan"
        onPress={() => {
          onCancel();
          if (transaction.loan_id) router.push(`/loans/${transaction.loan_id}` as Href);
        }}
        style={{ backgroundColor: C.surface, borderRadius: 14, padding: 14, gap: 4 }}
      >
        <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 14, color: C.accent }}>{t('loans.partOfLoan', locale)}</Text>
        <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 12, color: C.ink2 }}>{t('loans.partOfLoanHint', locale)}</Text>
      </PressableScale>
      <View style={{ gap: 6 }}>
        <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 12, color: C.ink3, letterSpacing: 0.8, textTransform: 'uppercase' }}>
          {t('note', locale)}
        </Text>
        <TextInput
          testID="loan-txn-note"
          value={note}
          onChangeText={setNote}
          placeholderTextColor={C.ink3}
          style={{
            fontFamily: FONT.jakartaMd,
            fontSize: 15,
            color: C.ink,
            backgroundColor: C.surface,
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}
        />
      </View>
      {error ? <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 13, color: C.danger }}>{error}</Text> : null}
      <PressableScale
        testID="loan-txn-save"
        onPress={save}
        disabled={busy}
        style={{ borderRadius: 14, paddingVertical: 14, alignItems: 'center', backgroundColor: C.accent, opacity: busy ? 0.7 : 1 }}
      >
        <Text style={{ fontFamily: FONT.jakartaSb, fontSize: 14, color: C.onAccent }}>{t('save', locale)}</Text>
      </PressableScale>
    </Pressable>
  );
}
