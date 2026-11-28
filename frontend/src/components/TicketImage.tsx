import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveImageUrl } from '../config';

interface TicketImageProps {
  rawUrl: string | null | undefined;
  height?: number;
  caption?: string;
}

export function TicketImage({ rawUrl, height = 160, caption }: TicketImageProps) {
  const [hasError, setHasError] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const resolved = resolveImageUrl(rawUrl);

  if (!resolved) {
    return null;
  }

  if (resolved === 'mock://resolved-sample') {
    return (
      <View style={[styles.mockSampleBox, { height }]}>
        <View style={styles.mockSampleIcon}>
          <Ionicons name="checkmark-circle" size={34} color="#0F766E" />
        </View>
        <Text style={styles.mockSampleTitle}>Örnek Onarım Kanıtı (Mock)</Text>
        <Text style={styles.mockSampleSub}>
          Turnike sensörü temizlendi ve kart okuma testi yapıldı
        </Text>
      </View>
    );
  }

  if (hasError) {
    return (
      <View style={[styles.errorBox, { height: Math.min(height, 110) }]}>
        <Ionicons name="image-outline" size={24} color="#94A3B8" />
        <Text style={styles.errorText}>Görsel yüklenemedi</Text>
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setZoomOpen(true)}
        style={styles.wrapper}
      >
        <Image
          source={{ uri: resolved }}
          style={[styles.image, { height }]}
          resizeMode="cover"
          onError={() => setHasError(true)}
        />
        <View style={styles.zoomBadge}>
          <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
          <Text style={styles.zoomBadgeText}>{caption ?? 'Büyüt'}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={zoomOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalClose} onPress={() => setZoomOpen(false)}>
            <Ionicons name="close-circle" size={34} color="#FFFFFF" />
          </Pressable>
          <Image
            source={{ uri: resolved }}
            style={styles.fullImage}
            resizeMode="contain"
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  image: {
    width: '100%',
  },
  zoomBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  zoomBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  mockSampleBox: {
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  mockSampleIcon: {
    marginBottom: 6,
  },
  mockSampleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  mockSampleSub: {
    marginTop: 4,
    fontSize: 12,
    color: '#115E59',
    textAlign: 'center',
  },
  errorBox: {
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  errorText: {
    fontSize: 12,
    color: '#64748B',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalClose: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 10,
  },
  fullImage: {
    width: '100%',
    height: '80%',
  },
});
