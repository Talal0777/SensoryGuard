import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { APP_VERSION } from '../../config/app';
import type { InfoPage, RootScreenProps } from '../../navigation/types';
import {
  Icon,
  Logo,
  ScreenContainer,
  ScreenHeader,
} from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';

const TITLES: Record<InfoPage, string> = {
  account: 'Account',
  privacy: 'Privacy',
  about: 'About',
};

/** A page opened from Settings: account, privacy or about. */
export function InfoScreen({ navigation, route }: RootScreenProps<'Info'>) {
  const { page } = route.params;
  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID={`info-${page}`}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={navigation.goBack} title={TITLES[page]} />
        {page === 'account' ? (
          <Account />
        ) : page === 'privacy' ? (
          <Privacy />
        ) : (
          <About />
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function Account() {
  const { profile } = useAuth();
  return (
    <View style={styles.card} testID="account-card">
      <Row label="Name" value={profile?.displayName || 'Not set'} />
      <Row label="Email" value={profile?.email ?? 'Unknown'} />
      <Row
        label="Signed in with"
        value={
          profile?.signInMethod === 'google' ? 'Google' : 'Email and password'
        }
      />
    </View>
  );
}

function Privacy() {
  return (
    <View style={styles.card} testID="privacy-card">
      <Text style={styles.body}>
        SensoryGuard keeps only what it needs to protect your children:
      </Text>
      <Point text="Your name and email, to sign you in." />
      <Point text="Each child's name and their phone's model." />
      <Point text="How many Shorts each phone watched and hid per day, and when it was last online." />
      <Point text="Each phone's daily screen time, and its most-used apps." />
      <Point text="For Child mode on your phone: its model, when it was on and for which child, if protection was on, and the child's Shorts, screen time and most-used apps in that time." />
      <Point text="Whether protection, screen time and uninstall protection are on." />
      <Text style={[styles.body, styles.paragraph]}>
        Your Child mode PIN and recovery code never leave your phone. When Child
        mode is off, nothing about how you use your phone is checked or sent.
      </Text>
      <Text style={[styles.body, styles.paragraph]}>
        SensoryGuard does not record videos, messages, passwords or anything you
        type. Deleting your account removes all of this data.
      </Text>
    </View>
  );
}

function About() {
  return (
    <View style={[styles.card, styles.about]} testID="about-card">
      <Logo size={72} />
      <Text style={styles.appName}>SensoryGuard</Text>
      <Text style={styles.version} testID="app-version">
        {`Version ${APP_VERSION}`}
      </Text>
      <Text style={[styles.body, styles.aboutText]}>
        Real-time protection for children on YouTube Shorts. Final Year Project.
      </Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Point({ text }: { text: string }) {
  return (
    <View style={styles.point}>
      <View style={styles.pointIcon}>
        <Icon name="check" size={18} strokeWidth={2.6} />
      </View>
      <Text style={[styles.body, styles.pointText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
  },
  card: {
    padding: spacing.screen,
    borderRadius: radius.xl,
    backgroundColor: colors.peachLight,
  },
  row: {
    paddingVertical: spacing.sm,
  },
  rowLabel: {
    ...typography.caption,
    fontSize: 14,
  },
  rowValue: {
    ...typography.label,
    fontSize: 17,
  },
  body: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  paragraph: {
    marginTop: spacing.md,
  },
  point: {
    flexDirection: 'row',
    marginTop: 12,
  },
  pointIcon: {
    marginTop: 2,
    marginRight: 10,
  },
  pointText: {
    flex: 1,
  },
  about: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  appName: {
    ...typography.title,
    fontSize: 24,
    lineHeight: 32,
    marginTop: 12,
  },
  version: {
    ...typography.caption,
    fontSize: 14,
  },
  aboutText: {
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
