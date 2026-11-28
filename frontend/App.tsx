import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ConnectionModal } from './src/components/ConnectionModal';
import {
  loadConnectionSettings,
  type ConnectionSettings,
} from './src/config';
import { AdminScreen } from './src/screens/AdminScreen';
import { QrGeneratorScreen } from './src/screens/QrGeneratorScreen';
import { ScanReportScreen } from './src/screens/ScanReportScreen';
import { TrackingScreen } from './src/screens/TrackingScreen';
import type { QrAssetParams } from './src/types/ticket';
import { parseQrPayload } from './src/utils/qrParser';

type TabKey = 'scan' | 'tracking' | 'admin' | 'qr';

function MainShell() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('scan');
  const [pendingAsset, setPendingAsset] = useState<QrAssetParams | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settings, setSettings] = useState<ConnectionSettings>({
    useMock: true,
    apiBaseUrl: '',
  });
  const [connectionVersion, setConnectionVersion] = useState(0);

  const handleIncomingUrl = useCallback((url: string | null) => {
    if (!url) return;
    const parsed = parseQrPayload(url);
    if (parsed) {
      setPendingAsset(parsed);
      setActiveTab('scan');
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const loaded = await loadConnectionSettings();
      const initialUrl = await Linking.getInitialURL();
      if (!mounted) return;
      setSettings(loaded);
      handleIncomingUrl(initialUrl);
      setReady(true);
    })();

    const sub = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url);
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, [handleIncomingUrl]);

  const handleOpenTracking = useCallback((ticketId: string) => {
    setSelectedTicketId(ticketId);
    setActiveTab('tracking');
  }, []);

  const handleSimulateScan = useCallback((asset: QrAssetParams) => {
    setPendingAsset(asset);
    setActiveTab('scan');
  }, []);

  const handleSettingsChanged = (next: ConnectionSettings) => {
    setSettings(next);
    setConnectionVersion((v) => v + 1);
  };

  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.brandRow}>
          <View style={styles.logoIcon}>
            <Ionicons name="qr-code" size={18} color="#FFFFFF" />
          </View>
          <View>
            <Text style={styles.brandTitle}>Kampüs QR</Text>
            <Text style={styles.brandSub}>Arıza & Bakım Asistanı</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => setSettingsModalOpen(true)}
          style={[
            styles.modePill,
            settings.useMock ? styles.modePillMock : styles.modePillLive,
          ]}
        >
          <View
            style={[
              styles.modeDot,
              { backgroundColor: settings.useMock ? '#D97706' : '#16A34A' },
            ]}
          />
          <Text
            style={[
              styles.modeText,
              { color: settings.useMock ? '#92400E' : '#15803D' },
            ]}
          >
            {settings.useMock ? 'Mock Mod' : 'Canlı API'}
          </Text>
          <Ionicons
            name="settings-outline"
            size={13}
            color={settings.useMock ? '#92400E' : '#15803D'}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {activeTab === 'scan' && (
          <ScanReportScreen
            isFocused={activeTab === 'scan'}
            pendingAsset={pendingAsset}
            onClearPendingAsset={() => setPendingAsset(null)}
            onOpenTracking={handleOpenTracking}
            connectionVersion={connectionVersion}
          />
        )}
        {activeTab === 'tracking' && (
          <TrackingScreen
            isFocused={activeTab === 'tracking'}
            selectedTicketId={selectedTicketId}
            onSelectTicketId={setSelectedTicketId}
            onGoToScan={() => setActiveTab('scan')}
            connectionVersion={connectionVersion}
          />
        )}
        {activeTab === 'admin' && (
          <AdminScreen
            isFocused={activeTab === 'admin'}
            connectionVersion={connectionVersion}
            onDemoResetDone={() => {
              setSelectedTicketId(null);
              setConnectionVersion((v) => v + 1);
            }}
          />
        )}
        {activeTab === 'qr' && (
          <QrGeneratorScreen onSimulateScan={handleSimulateScan} />
        )}
      </View>

      <View
        style={[
          styles.tabBar,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <TabButton
          icon="scan"
          label="QR Tara"
          active={activeTab === 'scan'}
          onPress={() => setActiveTab('scan')}
        />
        <TabButton
          icon="time"
          label="Takibim"
          active={activeTab === 'tracking'}
          onPress={() => setActiveTab('tracking')}
        />
        <TabButton
          icon="construct"
          label="Teknisyen"
          active={activeTab === 'admin'}
          onPress={() => setActiveTab('admin')}
        />
        <TabButton
          icon="qr-code"
          label="QR Üret"
          active={activeTab === 'qr'}
          onPress={() => setActiveTab('qr')}
        />
      </View>

      <ConnectionModal
        visible={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onSettingsChanged={handleSettingsChanged}
      />
    </View>
  );
}

function TabButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.tabItem}>
      <Ionicons
        name={active ? icon : (`${icon}-outline` as keyof typeof Ionicons.glyphMap)}
        size={22}
        color={active ? '#2563EB' : '#64748B'}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  brandSub: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  modePillMock: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  modePillLive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  modeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 44,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  tabLabelActive: {
    color: '#2563EB',
    fontWeight: '800',
  },
});
