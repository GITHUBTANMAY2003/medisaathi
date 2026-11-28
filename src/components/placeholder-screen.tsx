import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

type PlaceholderScreenProps = {
  title: string;
  owner: string;
  children?: ReactNode;
};

/** Temporary screen body: shows the screen's name and owner. Replace when building the real screen. */
export function PlaceholderScreen({ title, owner, children }: PlaceholderScreenProps) {
  const theme = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
    >
      <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text variant="titleLarge" style={{ color: theme.colors.onSurfaceVariant }}>
        {owner}
      </Text>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </ScrollView>
  );
}

type PlaceholderButtonProps = {
  label: string;
  onPress: () => void;
  mode?: 'contained' | 'outlined';
};

/** Large, easy-to-tap button for placeholder navigation. */
export function PlaceholderButton({ label, onPress, mode = 'contained' }: PlaceholderButtonProps) {
  return (
    <Button
      mode={mode}
      onPress={onPress}
      contentStyle={styles.buttonContent}
      labelStyle={styles.buttonLabel}
    >
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    gap: 12,
  },
  title: {
    fontWeight: '700',
  },
  actions: {
    marginTop: 24,
    gap: 16,
  },
  buttonContent: {
    minHeight: 56,
  },
  buttonLabel: {
    fontSize: 20,
    lineHeight: 28,
  },
});
