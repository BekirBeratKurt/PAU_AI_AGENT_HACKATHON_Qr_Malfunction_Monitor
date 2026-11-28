import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { STATUS_META, STATUS_STEPS, type TicketStatus } from '../types/ticket';

interface Props {
  status: TicketStatus;
}

export function StatusStepper({ status }: Props) {
  const activeIndex = STATUS_META[status].stepIndex;

  return (
    <View style={styles.container}>
      {STATUS_STEPS.map((step, index) => {
        const isCompleted = index < activeIndex || (status === 'closed' && index === 4);
        const isCurrent = index === activeIndex && status !== 'closed';
        const isLast = index === STATUS_STEPS.length - 1;

        return (
          <View key={step.key} style={styles.stepWrapper}>
            <View style={styles.topRow}>
              <View
                style={[
                  styles.dot,
                  isCompleted && styles.dotCompleted,
                  isCurrent && styles.dotCurrent,
                ]}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      styles.dotNumber,
                      isCurrent && styles.dotNumberCurrent,
                    ]}
                  >
                    {index + 1}
                  </Text>
                )}
              </View>
              {!isLast && (
                <View
                  style={[
                    styles.line,
                    index < activeIndex && styles.lineCompleted,
                  ]}
                />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                (isCompleted || isCurrent) && styles.labelActive,
              ]}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  stepWrapper: {
    flex: 1,
    alignItems: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
    position: 'relative',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  dotCompleted: {
    backgroundColor: '#16A34A',
  },
  dotCurrent: {
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#93C5FD',
  },
  dotNumber: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  dotNumberCurrent: {
    color: '#FFFFFF',
  },
  line: {
    position: 'absolute',
    left: '50%',
    right: '-50%',
    height: 3,
    backgroundColor: '#E2E8F0',
    zIndex: 1,
  },
  lineCompleted: {
    backgroundColor: '#16A34A',
  },
  label: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    textAlign: 'center',
  },
  labelActive: {
    color: '#1E293B',
  },
});
