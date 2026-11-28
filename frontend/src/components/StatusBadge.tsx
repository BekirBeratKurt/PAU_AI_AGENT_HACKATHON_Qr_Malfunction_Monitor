import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { STATUS_META, type TicketStatus } from '../types/ticket';

interface Props {
  status: TicketStatus;
  compact?: boolean;
}

export function StatusBadge({ status, compact = false }: Props) {
  const meta = STATUS_META[status];
  return (
    <View
      style={[
        styles.badge,
        compact && styles.badgeCompact,
        {
          backgroundColor: meta.bgColor,
          borderColor: meta.borderColor,
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          compact && styles.textCompact,
          { color: meta.textColor },
        ]}
      >
        {compact ? meta.shortLabel : meta.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
  textCompact: {
    fontSize: 11,
  },
});
