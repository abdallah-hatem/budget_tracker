import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from './PressableScale';

/**
 * The close (×) control every sheet carries in its header, on the right (the
 * side the capture "Added" card already uses). 44pt square so it is an easy
 * target; the backdrop tap still works too, but is never the only way out.
 *
 * testID must end in "-close": the static guard in
 * src/ui/__tests__/modalCloseGuard.test.ts looks for it.
 */
export function SheetCloseButton({
  onPress,
  testID,
  label = 'Close',
}: {
  onPress: () => void;
  testID: `${string}-close`;
  label?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.06)',
      }}
    >
      <Ionicons name="close" size={22} color="#A8B2AF" />
    </PressableScale>
  );
}
