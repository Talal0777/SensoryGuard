import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  IconBadge,
  PastelCard,
  PrimaryButton,
  ScreenContainer,
  ScreenHeader,
  SecondaryButton,
  type IconName,
} from '../../shared/components';
import { disclosures, type ConsentStep } from '../../protection/disclosures';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';

const ICONS: Record<ConsentStep, IconName> = {
  protection: 'shield',
  usage: 'clock',
  uninstall: 'lock',
  'parent-protection': 'shield',
  'parent-usage': 'clock',
};

/**
 * Explains one setup step and asks for consent, on a child's phone and on the
 * parent's own phone. Android settings open only after "Agree". Going back or
 * "Not now" is never consent.
 */
export function ConsentScreen({
  navigation,
  route,
}: RootScreenProps<'Consent'>) {
  const { title, intro, sections, storage, forParent, onAgree } =
    disclosures[route.params.step];

  const agree = () => {
    // Ignore a second tap while this screen is closing.
    if (!navigation.isFocused()) {
      return;
    }
    // Close this screen first, so the steps show when the user comes back.
    navigation.goBack();
    onAgree();
  };

  return (
    <ScreenContainer padded={false}>
      <ScrollView contentContainerStyle={styles.content} testID="consent">
        <ScreenHeader onBack={navigation.goBack} />
        <IconBadge
          icon={ICONS[route.params.step]}
          size={64}
          background={colors.primaryLight}
        />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {forParent ? null : (
          <PastelCard tone="lavender" style={styles.parentNote}>
            <Text style={styles.parentNoteText}>
              Read this together with your parent or guardian.
            </Text>
          </PastelCard>
        )}
        <Text style={[styles.body, forParent && styles.bodyAlone]}>
          {intro}
        </Text>

        {sections.map(({ heading, points }) => (
          <View key={heading} style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              {heading}
            </Text>
            {points.map(point => (
              <View key={point} style={styles.point}>
                <Text style={styles.dot}>•</Text>
                <Text style={styles.pointText}>{point}</Text>
              </View>
            ))}
          </View>
        ))}

        <Text style={styles.storage}>{storage}</Text>
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryButton
          testID="consent-agree"
          title="Agree and continue"
          onPress={agree}
        />
        <SecondaryButton
          testID="consent-decline"
          title="Not now"
          onPress={navigation.goBack}
          style={styles.decline}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
  },
  parentNote: {
    marginVertical: spacing.md,
    borderRadius: radius.lg,
  },
  parentNoteText: {
    ...typography.label,
    fontSize: 15,
  },
  body: {
    ...typography.body,
  },
  bodyAlone: {
    marginTop: spacing.sm,
  },
  section: {
    marginTop: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.peachLight,
  },
  heading: {
    ...typography.label,
  },
  point: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  dot: {
    ...typography.body,
    width: 18,
    color: colors.primary,
  },
  pointText: {
    ...typography.body,
    flex: 1,
  },
  storage: {
    ...typography.body,
    fontSize: 15,
    marginTop: spacing.lg,
  },
  actions: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  decline: {
    marginTop: spacing.sm,
  },
});
