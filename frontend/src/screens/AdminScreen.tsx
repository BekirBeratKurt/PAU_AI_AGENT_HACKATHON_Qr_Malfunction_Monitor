import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { TicketImage } from '../components/TicketImage';
import { clearUserHistory } from '../storage/userHistory';
import type { Ticket } from '../types/ticket';
import { pickAndCompressImage } from '../utils/imageHelper';

type FilterTab = 'active' | 'all' | 'pending' | 'closed';

interface Props {
  isFocused: boolean;
  connectionVersion: number;
  onDemoResetDone: () => void;
}

export function AdminScreen({
  isFocused,
  connectionVersion,
  onDemoResetDone,
}: Props) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('active');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [resolveTarget, setResolveTarget] = useState<Ticket | null>(null);
  const [resolvePhotoUri, setResolvePhotoUri] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [submittingResolve, setSubmittingResolve] = useState(false);

  const loadTickets = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await apiClient.getTickets();
      setTickets(list);
    } catch {
      // Polling sırasında sessizce yeniden dener
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isFocused) return;
    void loadTickets(false);
    const timer = setInterval(() => {
      void loadTickets(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [isFocused, connectionVersion, loadTickets]);

  const handleQuickStatus = async (
    ticketId: string,
    status: 'assigned' | 'waiting_part'
  ) => {
    setBusyId(ticketId);
    try {
      await apiClient.updateStatus(ticketId, { status });
      await loadTickets(true);
    } catch (err) {
      Alert.alert(
        'Hata',
        err instanceof Error ? err.message : 'Durum güncellenemedi.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openResolveModal = (ticket: Ticket) => {
    setResolveTarget(ticket);
    setResolvePhotoUri(null);
    setResolveNote('');
  };

  const handlePickResolvePhoto = async (source: 'camera' | 'library') => {
    const uri = await pickAndCompressImage(source);
    if (uri) {
      setResolvePhotoUri(uri);
    }
  };

  const handleSubmitResolve = async () => {
    if (!resolveTarget || !resolvePhotoUri) return;
    setSubmittingResolve(true);
    try {
      const uploadedUrl = await apiClient.uploadImage(resolvePhotoUri);
      await apiClient.updateStatus(resolveTarget.id, {
        status: 'resolved_pending_approval',
        resolutionPhotoUrl: uploadedUrl,
        resolutionNote: resolveNote.trim() || null,
      });
      setResolveTarget(null);
      await loadTickets(true);
      Alert.alert(
        'Onaya Gönderildi',
        'Onarım fotoğrafı eklendi. Kullanıcı onay verdiğinde kayıt kapanacaktır.'
      );
    } catch (err) {
      Alert.alert(
        'Gönderilemedi',
        err instanceof Error ? err.message : 'Çözüm kaydı güncellenemedi.'
      );
    } finally {
      setSubmittingResolve(false);
    }
  };

  const handleDemoReset = () => {
    Alert.alert(
      'Demoyu Sıfırla',
      'Tüm test kayıtları silinip başlangıçtaki 4 örnek kampüs arızası yüklensin mi?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sıfırla',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.resetDemo();
              await clearUserHistory();
              await loadTickets(false);
              onDemoResetDone();
              Alert.alert('Hazır', 'Demo verileri sıfırlandı.');
            } catch (err) {
              Alert.alert(
                'Sıfırlanamadı',
                err instanceof Error ? err.message : 'Hata oluştu.'
              );
            }
          },
        },
      ]
    );
  };

  const openCount = tickets.filter((t) => t.status === 'reported').length;
  const inProgressCount = tickets.filter(
    (t) => t.status === 'assigned' || t.status === 'waiting_part'
  ).length;
  const doneCount = tickets.filter(
    (t) => t.status === 'resolved_pending_approval' || t.status === 'closed'
  ).length;

  const filteredTickets = tickets.filter((t) => {
    if (filter === 'active') return t.status !== 'closed';
    if (filter === 'pending') return t.status === 'resolved_pending_approval';
    if (filter === 'closed') return t.status === 'closed';
    return true;
  });

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <View>
            <Text style={styles.title}>Teknisyen Paneli</Text>
            <Text style={styles.subtitle}>
              Etkilenen kişi sayısına (+1) göre sıralı iş emirleri
            </Text>
          </View>
          <TouchableOpacity onPress={handleDemoReset} style={styles.resetBtn}>
            <Ionicons name="refresh" size={15} color="#B91C1C" />
            <Text style={styles.resetBtnText}>Demo Sıfırla</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { borderColor: '#FCA5A5' }]}>
            <Text style={[styles.statNum, { color: '#B91C1C' }]}>{openCount}</Text>
            <Text style={styles.statLabel}>Bildirildi</Text>
          </View>
          <View style={[styles.statCard, { borderColor: '#93C5FD' }]}>
            <Text style={[styles.statNum, { color: '#1D4ED8' }]}>
              {inProgressCount}
            </Text>
            <Text style={styles.statLabel}>İşlemde</Text>
          </View>
          <View style={[styles.statCard, { borderColor: '#86EFAC' }]}>
            <Text style={[styles.statNum, { color: '#15803D' }]}>{doneCount}</Text>
            <Text style={styles.statLabel}>Onay / Kapalı</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              ['active', 'Aktifler'],
              ['pending', 'Onay Bekleyen'],
              ['closed', 'Tamamlanan'],
              ['all', 'Tümü'],
            ] as [FilterTab, string][]
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && styles.filterTextActive,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading && tickets.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : filteredTickets.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Bu filtrede arıza kaydı bulunmuyor.</Text>
          </View>
        ) : (
          filteredTickets.map((ticket) => {
            const isBusy = busyId === ticket.id;
            return (
              <View key={ticket.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.idAndHeat}>
                    <Text style={styles.ticketId}>{ticket.id}</Text>
                    <View style={styles.heatBadge}>
                      <Text style={styles.heatText}>
                        🔥 {ticket.affectedCount} kişi
                      </Text>
                    </View>
                  </View>
                  <StatusBadge status={ticket.status} compact />
                </View>

                <Text style={styles.cardDevice}>{ticket.device}</Text>
                <Text style={styles.cardMeta}>
                  {ticket.building} • {ticket.room} • {ticket.category}
                </Text>
                <Text style={styles.cardDesc}>{ticket.description}</Text>

                {ticket.reportPhotoUrl && (
                  <View style={{ marginTop: 8 }}>
                    <TicketImage
                      rawUrl={ticket.reportPhotoUrl}
                      height={120}
                      caption="Arıza Fotoğrafı"
                    />
                  </View>
                )}

                {ticket.status === 'resolved_pending_approval' && (
                  <View style={styles.pendingBanner}>
                    <Ionicons name="time-outline" size={16} color="#0F766E" />
                    <Text style={styles.pendingBannerText}>
                      Çözüm fotoğrafı yüklendi, kullanıcı onayı bekleniyor.
                    </Text>
                  </View>
                )}

                {ticket.status !== 'closed' &&
                  ticket.status !== 'resolved_pending_approval' && (
                    <View style={styles.actionsRow}>
                      {ticket.status !== 'assigned' && (
                        <TouchableOpacity
                          disabled={isBusy}
                          onPress={() => void handleQuickStatus(ticket.id, 'assigned')}
                          style={styles.actionBlue}
                        >
                          <Text style={styles.actionBlueText}>
                            {ticket.status === 'waiting_part'
                              ? 'Devam Et'
                              : 'Üstlen'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {ticket.status !== 'waiting_part' && (
                        <TouchableOpacity
                          disabled={isBusy}
                          onPress={() =>
                            void handleQuickStatus(ticket.id, 'waiting_part')
                          }
                          style={styles.actionAmber}
                        >
                          <Text style={styles.actionAmberText}>Parça Bekl.</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        disabled={isBusy}
                        onPress={() => openResolveModal(ticket)}
                        style={styles.actionGreen}
                      >
                        <Text style={styles.actionGreenText}>Çözüldü Bildir</Text>
                      </TouchableOpacity>
                    </View>
                  )}
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={Boolean(resolveTarget)} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Onarım Kanıtı Yükle ({resolveTarget?.id})
              </Text>
              <TouchableOpacity onPress={() => setResolveTarget(null)}>
                <Ionicons name="close" size={24} color="#475569" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              {resolveTarget?.building} • {resolveTarget?.room} — {resolveTarget?.device}
            </Text>

            <Text style={styles.modalLabel}>
              Çözüm Fotoğrafı (Kullanıcı Onayı İçin Zorunlu)
            </Text>
            {resolvePhotoUri ? (
              <View style={{ gap: 8, marginBottom: 12 }}>
                <TicketImage rawUrl={resolvePhotoUri} height={150} />
                <TouchableOpacity
                  onPress={() => setResolvePhotoUri(null)}
                  style={styles.removeBtn}
                >
                  <Text style={styles.removeBtnText}>Fotoğrafı Değiştir</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.photoPickerRow}>
                <TouchableOpacity
                  onPress={() => void handlePickResolvePhoto('camera')}
                  style={styles.photoPickBtn}
                >
                  <Ionicons name="camera-outline" size={20} color="#1D4ED8" />
                  <Text style={styles.photoPickText}>Kamera</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handlePickResolvePhoto('library')}
                  style={styles.photoPickBtn}
                >
                  <Ionicons name="images-outline" size={20} color="#1D4ED8" />
                  <Text style={styles.photoPickText}>Galeri</Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.modalLabel}>Teknisyen Notu (İsteğe Bağlı)</Text>
            <TextInput
              value={resolveNote}
              onChangeText={setResolveNote}
              placeholder="Örn: Arızalı kablo yenilendi, görüntü testi yapıldı."
              placeholderTextColor="#94A3B8"
              multiline
              style={styles.noteInput}
            />

            <TouchableOpacity
              onPress={handleSubmitResolve}
              disabled={!resolvePhotoUri || submittingResolve}
              style={[
                styles.modalSubmitBtn,
                (!resolvePhotoUri || submittingResolve) && styles.btnDisabled,
              ]}
            >
              {submittingResolve ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.modalSubmitText}>
                  Onarım Fotoğrafı ile Onaya Gönder
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  statNum: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  filterRow: {
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  centerBox: {
    padding: 32,
    alignItems: 'center',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  idAndHeat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ticketId: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  heatBadge: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  heatText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#C2410C',
  },
  cardDevice: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  cardMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  cardDesc: {
    fontSize: 13,
    color: '#1E293B',
    lineHeight: 19,
    marginTop: 2,
  },
  pendingBanner: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    padding: 9,
    borderRadius: 10,
  },
  pendingBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  actionBlue: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionBlueText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  actionAmber: {
    flex: 1,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionAmberText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  actionGreen: {
    flex: 1.2,
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionGreenText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 34,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
    marginBottom: 14,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  photoPickerRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  photoPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  photoPickText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  removeBtn: {
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
  },
  removeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  noteInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    minHeight: 74,
    fontSize: 13,
    color: '#0F172A',
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  modalSubmitBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
