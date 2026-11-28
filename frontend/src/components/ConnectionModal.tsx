import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getCachedConnectionSettings,
  normalizeBaseUrl,
  saveConnectionSettings,
  type ConnectionSettings,
} from '../config';
import { apiClient } from '../api/client';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSettingsChanged: (settings: ConnectionSettings) => void;
}

export function ConnectionModal({ visible, onClose, onSettingsChanged }: Props) {
  const [useMock, setUseMock] = useState(true);
  const [apiUrl, setApiUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (visible) {
      const current = getCachedConnectionSettings();
      setUseMock(current.useMock);
      setApiUrl(current.apiBaseUrl);
      setStatusMessage(null);
    }
  }, [visible]);

  const handleTest = async () => {
    const clean = normalizeBaseUrl(apiUrl);
    if (!clean) {
      setStatusMessage({ type: 'err', text: 'Lütfen backend HTTPS adresini girin.' });
      return;
    }
    setTesting(true);
    setStatusMessage(null);
    try {
      const ok = await apiClient.checkHealth(clean);
      setStatusMessage(
        ok
          ? { type: 'ok', text: 'Bağlantı başarılı! Backend ayakta.' }
          : { type: 'err', text: 'Backend beklenen yanıtı vermedi.' }
      );
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Bağlantı başarısız.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    const clean = normalizeBaseUrl(apiUrl);
    if (!useMock && !clean) {
      setStatusMessage({
        type: 'err',
        text: 'Canlı mod için backend URL adresi zorunludur.',
      });
      return;
    }
    const saved = await saveConnectionSettings({
      useMock,
      apiBaseUrl: clean,
    });
    onSettingsChanged(saved);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Backend Bağlantı Ayarı</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#475569" />
            </TouchableOpacity>
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.switchTitle}>Mock Mod (Çevrimdışı Demo)</Text>
              <Text style={styles.switchDesc}>
                Açıkken cihaz hafızasındaki örnek verilerle çalışır. Kişi A backend linkini atınca kapatıp URL girin.
              </Text>
            </View>
            <Switch
              value={useMock}
              onValueChange={setUseMock}
              trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
              thumbColor={useMock ? '#2563EB' : '#F8FAFC'}
            />
          </View>

          <Text style={styles.inputLabel}>Canlı Backend URL (Cloudflared / Ngrok)</Text>
          <TextInput
            value={apiUrl}
            onChangeText={setApiUrl}
            placeholder="https://ornek-tunel.trycloudflare.com"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!useMock}
            style={[styles.input, useMock && styles.inputDisabled]}
          />

          {!useMock && (
            <TouchableOpacity
              onPress={handleTest}
              disabled={testing}
              style={styles.testBtn}
            >
              {testing ? (
                <ActivityIndicator size="small" color="#1D4ED8" />
              ) : (
                <Ionicons name="pulse-outline" size={18} color="#1D4ED8" />
              )}
              <Text style={styles.testBtnText}>
                {testing ? 'Test ediliyor...' : 'Bağlantıyı Test Et (/api/health)'}
              </Text>
            </TouchableOpacity>
          )}

          {statusMessage && (
            <View
              style={[
                styles.statusBox,
                statusMessage.type === 'ok' ? styles.statusOk : styles.statusErr,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  statusMessage.type === 'ok'
                    ? styles.statusTextOk
                    : styles.statusTextErr,
                ]}
              >
                {statusMessage.text}
              </Text>
            </View>
          )}

          <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>Ayarları Kaydet</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 34,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  switchDesc: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  inputDisabled: {
    backgroundColor: '#F1F5F9',
    color: '#94A3B8',
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 12,
  },
  testBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  statusBox: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  statusOk: {
    backgroundColor: '#DCFCE7',
  },
  statusErr: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusTextOk: {
    color: '#15803D',
  },
  statusTextErr: {
    color: '#B91C1C',
  },
  saveBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
