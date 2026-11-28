import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { StatusStepper } from '../components/StatusStepper';
import { TicketImage } from '../components/TicketImage';
import {
  addTrackedTicketId,
  getUpvotedTicketIds,
  markTicketUpvoted,
} from '../storage/userHistory';
import {
  DEMO_QR_PRESETS,
  FAULT_CATEGORIES,
  type QrAssetParams,
  type Ticket,
} from '../types/ticket';
import { pickAndCompressImage } from '../utils/imageHelper';
import { parseQrPayload } from '../utils/qrParser';
import { validateFaultDescription } from '../api/geminiValidation';

interface Props {
  isFocused: boolean;
  pendingAsset: QrAssetParams | null;
  onClearPendingAsset: () => void;
  onOpenTracking: (ticketId: string) => void;
  connectionVersion: number;
}

export function ScanReportScreen({
  isFocused,
  pendingAsset,
  onClearPendingAsset,
  onOpenTracking,
  connectionVersion,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const scanLockRef = useRef(false);

  const [selectedAsset, setSelectedAsset] = useState<QrAssetParams | null>(null);
  const [loadingActive, setLoadingActive] = useState(false);
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState<string>(FAULT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [localPhotoUri, setLocalPhotoUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [upvoting, setUpvoting] = useState(false);

  // Gemini doğrulama state'leri
  const [aiWarning, setAiWarning] = useState<string | null>(null);
  const [aiChecking, setAiChecking] = useState(false);
  const descValidateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadAssetStatus = useCallback(async (asset: QrAssetParams) => {
    setSelectedAsset(asset);
    setLoadingActive(true);
    setLoadError(null);
    setActiveTicket(null);
    try {
      const [found, upvoted] = await Promise.all([
        apiClient.getActiveTicket(asset.assetId),
        getUpvotedTicketIds(),
      ]);
      setActiveTicket(found);
      setUpvotedIds(upvoted);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Cihaz durumu sorgulanamadı.'
      );
    } finally {
      setLoadingActive(false);
    }
  }, []);

  useEffect(() => {
    if (pendingAsset) {
      loadAssetStatus(pendingAsset);
      onClearPendingAsset();
    }
  }, [pendingAsset, loadAssetStatus, onClearPendingAsset]);

  useEffect(() => {
    if (selectedAsset) {
      loadAssetStatus(selectedAsset);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionVersion]);

  const handleResetScan = () => {
    scanLockRef.current = false;
    setSelectedAsset(null);
    setActiveTicket(null);
    setLoadError(null);
    setDescription('');
    setLocalPhotoUri(null);
    setCategory(FAULT_CATEGORIES[0]);
    setAiWarning(null);
    setAiChecking(false);
    if (descValidateTimer.current) clearTimeout(descValidateTimer.current);
  };

  // Kullanıcı yazmayı bıraktıktan 1.2sn sonra Gemini'ye sor
  const handleDescriptionChange = (text: string) => {
    setDescription(text);
    setAiWarning(null);
    if (descValidateTimer.current) clearTimeout(descValidateTimer.current);
    if (text.trim().length < 8 || !selectedAsset) return;
    descValidateTimer.current = setTimeout(async () => {
      setAiChecking(true);
      const result = await validateFaultDescription(selectedAsset.device, text);
      setAiChecking(false);
      if (!result.valid) setAiWarning(result.warning);
    }, 1200);
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanLockRef.current || selectedAsset) {
      return;
    }
    scanLockRef.current = true;
    const parsed = parseQrPayload(result.data);
    if (!parsed) {
      Alert.alert(
        'Geçersiz QR Kod',
        'Okutulan QR kod geçerli bir Kampüs QR cihaz etiketi içermiyor.',
        [
          {
            text: 'Tekrar Dene',
            onPress: () => {
              scanLockRef.current = false;
            },
          },
        ]
      );
      return;
    }
    void loadAssetStatus(parsed);
  };

  const handlePickPhoto = async (source: 'camera' | 'library') => {
    const uri = await pickAndCompressImage(source);
    if (uri) {
      setLocalPhotoUri(uri);
    }
  };

  const handleSubmitNew = async () => {
    if (!selectedAsset) return;
    if (!description.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen arızayı kısaca açıklayın.');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedUrl: string | null = null;
      if (localPhotoUri) {
        uploadedUrl = await apiClient.uploadImage(localPhotoUri);
      }

      const res = await apiClient.createTicket({
        assetId: selectedAsset.assetId,
        building: selectedAsset.building,
        room: selectedAsset.room,
        device: selectedAsset.device,
        category,
        description: description.trim(),
        reportPhotoUrl: uploadedUrl,
      });

      await addTrackedTicketId(res.ticket.id);
      if (res.duplicatePrevented) {
        await markTicketUpvoted(res.ticket.id);
        Alert.alert(
          'Mükerrer Bildirim Önlendi',
          'Siz formu doldururken başka bir kişi bu cihaz için kayıt açmış; desteğiniz +1 olarak eklendi.',
          [{ text: 'Takibe Git', onPress: () => onOpenTracking(res.ticket.id) }]
        );
      } else {
        onOpenTracking(res.ticket.id);
      }
      handleResetScan();
    } catch (err) {
      Alert.alert(
        'Gönderilemedi',
        err instanceof Error ? err.message : 'Arıza kaydı oluşturulamadı.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async () => {
    if (!activeTicket) return;
    setUpvoting(true);
    try {
      const updated = await apiClient.upvoteTicket(activeTicket.id);
      const nextUpvoted = await markTicketUpvoted(updated.id);
      await addTrackedTicketId(updated.id);
      setActiveTicket(updated);
      setUpvotedIds(nextUpvoted);
    } catch (err) {
      Alert.alert(
        'Hata',
        err instanceof Error ? err.message : 'Destek eklenemedi.'
      );
    } finally {
      setUpvoting(false);
    }
  };

  if (!selectedAsset) {
    return (
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.scanContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>Cihaz / Mekan QR Kodunu Okutun</Text>
          <Text style={styles.heroSubtitle}>
            Giriş yapmanıza gerek yok. Konum ve cihaz bilgisi QR koddan otomatik alınır.
          </Text>
        </View>

        <View style={styles.cameraCard}>
          {!permission ? (
            <View style={styles.permissionBox}>
              <ActivityIndicator color="#2563EB" />
              <Text style={styles.permissionText}>Kamera hazırlanıyor...</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.permissionBox}>
              <Ionicons name="camera-outline" size={42} color="#64748B" />
              <Text style={styles.permissionTitle}>Kamera İzni Gerekli</Text>
              <Text style={styles.permissionText}>
                Cihaz üzerindeki QR kodunu taramak için kameraya izin verin.
              </Text>
              {permission.canAskAgain ? (
                <TouchableOpacity
                  onPress={requestPermission}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Kamera İznini Aç</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => Linking.openSettings()}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Ayarlardan İzin Ver</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.cameraContainer}>
              <CameraView
                style={styles.camera}
                facing="back"
                active={isFocused && !selectedAsset}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarcodeScanned}
              />
              <View pointerEvents="none" style={styles.scanOverlay}>
                <View style={styles.scanFrame} />
                <Text style={styles.scanHint}>QR kodu çerçevenin içine hizalayın</Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.presetsCard}>
          <View style={styles.presetsHeader}>
            <Ionicons name="flash-outline" size={18} color="#1D4ED8" />
            <Text style={styles.presetsTitle}>Hızlı Demo QR Simülasyonu</Text>
          </View>
          <Text style={styles.presetsDesc}>
            Kamerasız test etmek için aşağıdaki hazır cihaz QR’larından birine dokunun:
          </Text>
          <View style={styles.presetList}>
            {DEMO_QR_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.assetId}
                onPress={() => void loadAssetStatus(preset)}
                style={styles.presetItem}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.presetName}>{preset.device}</Text>
                  <Text style={styles.presetMeta}>
                    {preset.building} • {preset.room} ({preset.assetId})
                  </Text>
                </View>
                <Ionicons name="qr-code-outline" size={20} color="#2563EB" />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    );
  }

  const alreadyUpvoted = activeTicket ? upvotedIds.includes(activeTicket.id) : false;

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.reportContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={handleResetScan} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color="#2563EB" />
          <Text style={styles.backText}>Yeni QR Tara</Text>
        </TouchableOpacity>

        <View style={styles.assetCard}>
          <View style={styles.assetTopRow}>
            <View style={styles.assetBadge}>
              <Ionicons name="qr-code" size={14} color="#1D4ED8" />
              <Text style={styles.assetBadgeText}>{selectedAsset.assetId}</Text>
            </View>
            <Text style={styles.assetAutoTag}>QR’dan Otomatik Doldu</Text>
          </View>
          <Text style={styles.assetDevice}>{selectedAsset.device}</Text>
          <Text style={styles.assetLocation}>
            {selectedAsset.building} • {selectedAsset.room}
          </Text>
        </View>

        {loadingActive ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={styles.loadingText}>Cihazın mevcut arıza durumu kontrol ediliyor...</Text>
          </View>
        ) : loadError ? (
          <View style={styles.errorCard}>
            <Ionicons name="warning-outline" size={28} color="#B91C1C" />
            <Text style={styles.errorTitle}>Bağlantı Hatası</Text>
            <Text style={styles.errorDesc}>{loadError}</Text>
            <TouchableOpacity
              onPress={() => void loadAssetStatus(selectedAsset)}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        ) : activeTicket ? (
          <View style={styles.duplicateCard}>
            <View style={styles.duplicateBanner}>
              <Ionicons name="shield-checkmark" size={20} color="#B45309" />
              <Text style={styles.duplicateBannerText}>
                Mükerrer Önleme: Bu cihaz için zaten açık bir kayıt var!
              </Text>
            </View>

            <View style={styles.ticketRow}>
              <Text style={styles.ticketIdText}>{activeTicket.id}</Text>
              <StatusBadge status={activeTicket.status} />
            </View>

            <StatusStepper status={activeTicket.status} />

            <Text style={styles.existingCategory}>{activeTicket.category}</Text>
            <Text style={styles.existingDesc}>{activeTicket.description}</Text>

            {activeTicket.reportPhotoUrl && (
              <View style={{ marginTop: 10 }}>
                <TicketImage rawUrl={activeTicket.reportPhotoUrl} height={150} />
              </View>
            )}

            <View style={styles.affectedPill}>
              <Text style={styles.affectedPillText}>
                🔥 {activeTicket.affectedCount} kişi bu sorundan etkileniyor
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleUpvote}
              disabled={alreadyUpvoted || upvoting || activeTicket.status === 'closed'}
              style={[
                styles.upvoteBtn,
                alreadyUpvoted && styles.upvoteBtnDone,
              ]}
            >
              {upvoting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name={alreadyUpvoted ? 'checkmark-circle' : 'hand-left-outline'}
                    size={20}
                    color="#FFFFFF"
                  />
                  <Text style={styles.upvoteBtnText}>
                    {alreadyUpvoted
                      ? 'Desteğin Kaydedildi ✓'
                      : '+1 Ben de Etkileniyorum'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                void addTrackedTicketId(activeTicket.id);
                onOpenTracking(activeTicket.id);
              }}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Canlı Takip Ekranına Git →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formCard}>
            <Text style={styles.sectionLabel}>Arıza Kategorisi</Text>
            <View style={styles.chipsWrap}>
              {FAULT_CATEGORIES.map((cat) => {
                const selected = cat === category;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>Sorunu Kısaca Açıklayın</Text>
            <TextInput
              value={description}
              onChangeText={handleDescriptionChange}
              placeholder="Örn: HDMI kablosu takılı ama ekrana görüntü gelmiyor..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={styles.textArea}
            />

            {/* Gemini AI Doğrulama Uyarısı */}
            {aiChecking && (
              <View style={styles.aiCheckingRow}>
                <ActivityIndicator size="small" color="#7C3AED" />
                <Text style={styles.aiCheckingText}>AI açıklamanızı kontrol ediyor...</Text>
              </View>
            )}
            {aiWarning && !aiChecking && (
              <View style={styles.aiWarningBox}>
                <Ionicons name="sparkles-outline" size={16} color="#7C3AED" />
                <Text style={styles.aiWarningText}>
                  <Text style={{ fontWeight: '800' }}>AI Uyarısı: </Text>
                  {aiWarning}
                </Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>Fotoğraf (İsteğe Bağlı)</Text>
            {localPhotoUri ? (
              <View style={styles.photoPreviewWrap}>
                <TicketImage rawUrl={localPhotoUri} height={150} caption="Önizleme" />
                <TouchableOpacity
                  onPress={() => setLocalPhotoUri(null)}
                  style={styles.removePhotoBtn}
                >
                  <Ionicons name="trash-outline" size={16} color="#B91C1C" />
                  <Text style={styles.removePhotoText}>Fotoğrafı Kaldır</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.photoBtnsRow}>
                <TouchableOpacity
                  onPress={() => void handlePickPhoto('camera')}
                  style={styles.photoActionBtn}
                >
                  <Ionicons name="camera-outline" size={20} color="#1D4ED8" />
                  <Text style={styles.photoActionText}>Kameradan Çek</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handlePickPhoto('library')}
                  style={styles.photoActionBtn}
                >
                  <Ionicons name="images-outline" size={20} color="#1D4ED8" />
                  <Text style={styles.photoActionText}>Galeriden Seç</Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              onPress={handleSubmitNew}
              disabled={submitting}
              style={[styles.submitBtn, submitting && styles.btnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="send" size={18} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>Arızayı Bildir</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scanContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  reportContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  heroCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  heroSubtitle: {
    marginTop: 4,
    fontSize: 13,
    color: '#1E40AF',
    lineHeight: 18,
  },
  cameraCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    height: 290,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  scanOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
  },
  scanFrame: {
    width: 190,
    height: 190,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#38BDF8',
    backgroundColor: 'transparent',
  },
  scanHint: {
    marginTop: 14,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  permissionBox: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  permissionText: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 6,
  },
  presetsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  presetsDesc: {
    marginTop: 4,
    fontSize: 12,
    color: '#64748B',
    marginBottom: 10,
  },
  presetList: {
    gap: 8,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  presetMeta: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
  },
  assetCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 16,
  },
  assetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  assetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  assetBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E40AF',
  },
  assetAutoTag: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  assetDevice: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  assetLocation: {
    marginTop: 4,
    fontSize: 13,
    color: '#CBD5E1',
  },
  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  loadingText: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#991B1B',
  },
  errorDesc: {
    fontSize: 13,
    color: '#B91C1C',
    textAlign: 'center',
  },
  duplicateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FCD34D',
    gap: 10,
  },
  duplicateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
  },
  duplicateBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ticketIdText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  existingCategory: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  existingDesc: {
    fontSize: 14,
    color: '#1E293B',
    lineHeight: 20,
  },
  affectedPill: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  affectedPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#C2410C',
  },
  upvoteBtn: {
    backgroundColor: '#EA580C',
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  upvoteBtnDone: {
    backgroundColor: '#16A34A',
  },
  upvoteBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  secondaryBtnText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '700',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 8,
    marginTop: 6,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipSelected: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    minHeight: 88,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  photoBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  photoActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  photoPreviewWrap: {
    marginBottom: 16,
    gap: 8,
  },
  removePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  removePhotoText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
  },
  primaryBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  submitBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  aiCheckingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  aiCheckingText: {
    fontSize: 12,
    color: '#7C3AED',
    fontStyle: 'italic',
  },
  aiWarningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  aiWarningText: {
    flex: 1,
    fontSize: 13,
    color: '#5B21B6',
    lineHeight: 18,
  },
});
