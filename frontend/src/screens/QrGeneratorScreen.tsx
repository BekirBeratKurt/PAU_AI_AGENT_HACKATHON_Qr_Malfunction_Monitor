import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { QrMatrixSvg } from '../components/QrMatrixSvg';
import { DEMO_QR_PRESETS, type QrAssetParams } from '../types/ticket';
import { buildQrPayload } from '../utils/qrParser';

interface Props {
  onSimulateScan: (asset: QrAssetParams) => void;
}

export function QrGeneratorScreen({ onSimulateScan }: Props) {
  const [assetId, setAssetId] = useState(DEMO_QR_PRESETS[0].assetId);
  const [building, setBuilding] = useState(DEMO_QR_PRESETS[0].building);
  const [room, setRoom] = useState(DEMO_QR_PRESETS[0].room);
  const [device, setDevice] = useState(DEMO_QR_PRESETS[0].device);
  const [copied, setCopied] = useState(false);

  const currentAsset: QrAssetParams = {
    assetId: assetId.trim() || 'CIHAZ-01',
    building: building.trim() || 'Kampüs',
    room: room.trim() || 'Oda',
    device: device.trim() || 'Ekipman',
  };

  const qrPayload = buildQrPayload(currentAsset);

  const applyPreset = (preset: QrAssetParams) => {
    setAssetId(preset.assetId);
    setBuilding(preset.building);
    setRoom(preset.room);
    setDevice(preset.device);
    setCopied(false);
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(qrPayload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    Alert.alert('Kopyalandı', 'QR linki panoya kopyalandı.');
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>QR Etiket Üretici</Text>
        <Text style={styles.subtitle}>
          Herhangi bir derslik veya cihaz için anında taranabilir Kampüs QR kodu oluşturun.
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetsRow}
        >
          {DEMO_QR_PRESETS.map((p) => (
            <TouchableOpacity
              key={p.assetId}
              onPress={() => applyPreset(p)}
              style={styles.presetChip}
            >
              <Text style={styles.presetChipText}>{p.room} • {p.device}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.qrCard}>
          <QrMatrixSvg value={qrPayload} size={200} />
          <Text style={styles.qrDevice}>{currentAsset.device}</Text>
          <Text style={styles.qrLocation}>
            {currentAsset.building} • {currentAsset.room} ({currentAsset.assetId})
          </Text>
          <Text selectable numberOfLines={2} style={styles.payloadText}>
            {qrPayload}
          </Text>
        </View>

        <View style={styles.btnRow}>
          <TouchableOpacity onPress={handleCopy} style={styles.copyBtn}>
            <Ionicons
              name={copied ? 'checkmark-outline' : 'copy-outline'}
              size={18}
              color="#1D4ED8"
            />
            <Text style={styles.copyBtnText}>
              {copied ? 'Kopyalandı ✓' : 'Linki Kopyala'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onSimulateScan(currentAsset)}
            style={styles.testBtn}
          >
            <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
            <Text style={styles.testBtnText}>Uygulamada Aç</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.inputLabel}>Cihaz / Varlık Kodu (assetId)</Text>
          <TextInput
            value={assetId}
            onChangeText={setAssetId}
            placeholder="M204-PROJ"
            autoCapitalize="characters"
            style={styles.input}
          />

          <Text style={styles.inputLabel}>Bina / Fakülte</Text>
          <TextInput
            value={building}
            onChangeText={setBuilding}
            placeholder="Mühendislik"
            style={styles.input}
          />

          <Text style={styles.inputLabel}>Oda / Kat</Text>
          <TextInput
            value={room}
            onChangeText={setRoom}
            placeholder="M-204"
            style={styles.input}
          />

          <Text style={styles.inputLabel}>Cihaz Adı</Text>
          <TextInput
            value={device}
            onChangeText={setDevice}
            placeholder="Projeksiyon"
            style={styles.input}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  presetsRow: {
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  qrCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  qrDevice: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  qrLocation: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  payloadText: {
    fontSize: 11,
    color: '#64748B',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    width: '100%',
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 13,
    borderRadius: 12,
  },
  copyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  testBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 12,
  },
  testBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 5,
    marginTop: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 4,
  },
});
