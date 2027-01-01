import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { RootScreenProps } from '../../navigation/types';
import { useChild, useFamily } from '../../parent/FamilyProvider';
import { FormMessage } from '../../shared/components';
import { colors, spacing, typography } from '../../theme';
import { SessionCard } from '../components/SessionCard';
import { TitleScreen } from '../components/TitleScreen';

/** When a child had the parent's phone in the last week. */
export function ChildModeHistoryScreen({
  navigation,
  route,
}: RootScreenProps<'ChildModeHistory'>) {
  const child = useChild(route.params.childId);
  const { error, statusMs } = useFamily();

  // The child was removed (here or on another phone): leave the screen.
  useEffect(() => {
    if (child === null && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [child, navigation]);

  return (
    <TitleScreen
      testID="child-mode-history"
      title="Child mode history"
      subtitle={
        child
          ? `When ${child.name} had your phone in the last 7 days.`
          : 'The last 7 days.'
      }
      onBack={navigation.goBack}
    >
      <FormMessage message={error} />
      {child ? (
        child.sessions.length === 0 ? (
          <Text style={styles.empty} testID="history-empty">
            {`${child.name} has not used Child mode in the last 7 days.`}
          </Text>
        ) : (
          child.sessions.map(session => (
            <SessionCard key={session.id} session={session} nowMs={statusMs} />
          ))
        )
      ) : error ? null : (
        <ActivityIndicator
          color={colors.primary}
          size="large"
          style={styles.loader}
        />
      )}
    </TitleScreen>
  );
}

const styles = StyleSheet.create({
  empty: {
    ...typography.body,
  },
  loader: {
    marginVertical: spacing.xxl,
  },
});
