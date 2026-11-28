import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { StatusStepper } from '../components/StatusStepper';
import { TicketImage } from '../components/TicketImage';
import { getTrackedTicketIds } from '../storage/userHistory';
import type { Ticket } from '../types/ticket';

interface Props {
  isFocused: boolean;
  selectedTicketId: string | null;
  onSelectTicketId: (id: string | null) => void;
  onGoToScan: () => void;
  connectionVersion: number;
}

export function TrackingScreen({
  isFocused,
  selectedTicketId,
  onSelectTicketId,
  onGoToScan,
  connectionVersion,
}: Props) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [trackedIds, setTrackedIds] = useState<string[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [detailTicket, setDetailTicket] = useState<Ticket | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [verifying, setVerifying] = useState(false);

  const fetchList = useCallback(async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const [all, mine] = await Promise.all([
        apiClient.getTickets(),
        getTrackedTicketIds(),
      ]);
      setTickets(all);
      setTrackedIds(mine);
    } catch {
      // Polling sırasında sessizce tekrar denenecek
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const fetchDetail = useCallback(async (id: string, silent = false) => {
    if (!silent) setLoadingDetail(true);
    try {
      const item = await apiClient.getTicketById(id);
      setDetailTicket(item);
    } catch (err) {
      if (!silent) {
        Alert.alert(
          'Kayıt Bulunamadı',
          err instanceof Error ? err.message : 'Arıza kaydı yüklenemedi.'
        );
        onSelectTicketId(null);
      }
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, [onSelectTicketId]);

  useEffect(() => {
    if (!isFocused) return;
    if (selectedTicketId) {
      void fetchDetail(selectedTicketId, false);
      const timer = setInterval(() => {
        void fetchDetail(selectedTicketId, true);
      }, 3000);
      return () => clearInterval(timer);
    } else {
      void fetchList(false);
      const timer = setInterval(() => {
        void fetchList(true);
      }, 3000);
      return () => clearInterval(timer);
    }
  }, [isFocused, selectedTicketId, connectionVersion, fetchDetail, fetchList]);

  useEffect(() => {
    setShowReopenBox(false);
    setFeedback('');
  }, [selectedTicketId]);

  const handleVerify = async (approved: boolean) => {
    if (!detailTicket) return;
    setVerifying(true);
    try {
      const updated = await apiClient.verifyTicket(detailTicket.id, {
        approved,
        feedback: approved ? undefined : feedback.trim() || undefined,
      });
      setDetailTicket(updated);
      setShowReopenBox(false);
      setFeedback('');
      Alert.alert(
        approved ? 'Teşekkürler!' : 'Kayıt Tekrar Açıldı',
        approved
          ? 'Sorunun çözüldüğünü onayladınız. Kayıt tamamlandı olarak kapatıldı.'
          : 'Bildiriminiz teknik ekibe yeniden öncelikli olarak iletildi.'
      );
    } catch (err) {
      Alert.alert(
        'İşlem Başarısız',
        err instanceof Error ? err.message : 'Onay gönderilemedi.'
      );
    } finally {
      setVerifying(false);
    }
  };

  if (selectedTicketId) {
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
          <View style={styles.detailTopBar}>
            <TouchableOpacity
              onPress={() => onSelectTicketId(null)}
              style={styles.backRow}
            >
              <Ionicons name="arrow-back" size={18} color="#2563EB" />
              <Text style={styles.backText}>Tüm Kayıtlara Dön</Text>
            </TouchableOpacity>
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>Canlı (3 sn)</Text>
            </View>
          </View>

          {loadingDetail && !detailTicket ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#2563EB" />
            </View>
          ) : detailTicket ? (
            <>
              <View style={styles.detailCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.ticketId}>{detailTicket.id}</Text>
                  <StatusBadge status={detailTicket.status} />
                </View>

                <Text style={styles.deviceTitle}>{detailTicket.device}</Text>
                <Text style={styles.locationText}>
                  {detailTicket.building} • {detailTicket.room} • {detailTicket.assetId}
                </Text>

                <View style={styles.stepperWrap}>
                  <StatusStepper status={detailTicket.status} />
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.catBadge}>
                    <Text style={styles.catBadgeText}>{detailTicket.category}</Text>
                  </View>
                  <View style={styles.affectedBadge}>
                    <Text style={styles.affectedText}>
                      🔥 {detailTicket.affectedCount} kişi etkileniyor
                    </Text>
                  </View>
                </View>

                <Text style={styles.descText}>{detailTicket.description}</Text>

                {detailTicket.reportPhotoUrl && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.photoLabel}>Bildirim Fotoğrafı</Text>
                    <TicketImage rawUrl={detailTicket.reportPhotoUrl} height={160} />
                  </View>
                )}
              </View>

              {detailTicket.status === 'resolved_pending_approval' && (
                <View style={styles.approvalCard}>
                  <View style={styles.approvalHeader}>
                    <Ionicons name="checkmark-done-circle" size={22} color="#0F766E" />
                    <Text style={styles.approvalTitle}>
                      Onarım Tamamlandı — Onayınız Bekleniyor
                    </Text>
                  </View>

                  {detailTicket.resolutionNote ? (
                    <Text style={styles.resolutionNote}>
                      Teknisyen Notu: {detailTicket.resolutionNote}
                    </Text>
                  ) : null}

                  {detailTicket.resolutionPhotoUrl && (
                    <View style={{ marginTop: 8 }}>
                      <Text style={styles.photoLabel}>Onarım Sonrası Kanıt</Text>
                      <TicketImage
                        rawUrl={detailTicket.resolutionPhotoUrl}
                        height={180}
                        caption="Çözüm Kanıtı"
                      />
                    </View>
                  )}

                  <Text style={styles.approvalQuestion}>
                    Bu cihazdaki sorun gerçekten çözüldü mü?
                  </Text>

                  <TouchableOpacity
                    onPress={() => void handleVerify(true)}
                    disabled={verifying}
                    style={styles.approveBtn}
                  >
                    {verifying ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                        <Text style={styles.approveBtnText}>Evet, Sorun Çözüldü ✓</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {!showReopenBox ? (
                    <TouchableOpacity
                      onPress={() => setShowReopenBox(true)}
                      disabled={verifying}
                      style={styles.reopenToggleBtn}
                    >
                      <Ionicons name="refresh-outline" size={18} color="#B91C1C" />
                      <Text style={styles.reopenToggleText}>
                        Hayır, Sorun Devam Ediyor ↺
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.reopenForm}>
                      <TextInput
                        value={feedback}
                        onChangeText={setFeedback}
                        placeholder="Sorunun neden devam ettiğini kısaca yazın..."
                        placeholderTextColor="#94A3B8"
                        multiline
                        style={styles.feedbackInput}
                      />
                      <View style={styles.reopenActions}>
                        <TouchableOpacity
                          onPress={() => setShowReopenBox(false)}
                          style={styles.cancelBtn}
                        >
                          <Text style={styles.cancelBtnText}>Vazgeç</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleVerify(false)}
                          disabled={verifying}
                          style={styles.reopenSubmitBtn}
                        >
                          <Text style={styles.reopenSubmitText}>Kaydı Tekrar Aç</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              )}

              {detailTicket.status === 'closed' && (
                <View style={styles.closedBanner}>
                  <Ionicons name="lock-closed" size={20} color="#15803D" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.closedTitle}>Kayıt Başarıyla Kapatıldı</Text>
                    <Text style={styles.closedSub}>
                      Kullanıcı onayı alındı ve bakım döngüsü tamamlandı.
                    </Text>
                  </View>
                </View>
              )}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const myTickets = tickets.filter((t) => trackedIds.includes(t.id));
  const otherTickets = tickets.filter((t) => !trackedIds.includes(t.id));

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.pageHeading}>Arıza Takibim</Text>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>Canlı</Text>
        </View>
      </View>

      {loadingList && tickets.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : (
        <>
          <Text style={styles.groupTitle}>Bildirdiğim / Desteklediğim Kayıtlar</Text>
          {myTickets.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="clipboard-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Henüz takip ettiğiniz kayıt yok</Text>
              <Text style={styles.emptyDesc}>
                Bir QR kodu okutup arıza bildirdiğinizde veya +1 desteği verdiğinizde anlık durumu burada görünür.
              </Text>
              <TouchableOpacity onPress={onGoToScan} style={styles.scanCtaBtn}>
                <Text style={styles.scanCtaText}>QR Okutmaya Git</Text>
              </TouchableOpacity>
            </View>
          ) : (
            myTickets.map((t) => (
              <TicketSummaryCard
                key={t.id}
                ticket={t}
                onPress={() => onSelectTicketId(t.id)}
              />
            ))
          )}

          {otherTickets.length > 0 && (
            <>
              <Text style={[styles.groupTitle, { marginTop: 10 }]}>
                Kampüsteki Diğer Kayıtlar (İncele / Onayla)
              </Text>
              {otherTickets.map((t) => (
                <TicketSummaryCard
                  key={t.id}
                  ticket={t}
                  onPress={() => onSelectTicketId(t.id)}
                />
              ))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

function TicketSummaryCard({
  ticket,
  onPress,
}: {
  ticket: Ticket;
  onPress: () => void;
}) {
  const needsApproval = ticket.status === 'resolved_pending_approval';
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.summaryCard, needsApproval && styles.summaryCardHighlight]}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.summaryId}>{ticket.id}</Text>
        <StatusBadge status={ticket.status} compact />
      </View>
      <Text style={styles.summaryDevice}>{ticket.device}</Text>
      <Text style={styles.summaryLocation}>
        {ticket.building} • {ticket.room}
      </Text>
      <View style={[styles.rowBetween, { marginTop: 8 }]}>
        <Text style={styles.summaryAffected}>
          🔥 {ticket.affectedCount} kişi etkileniyor
        </Text>
        <Text style={styles.summaryLink}>
          {needsApproval ? 'Onay Ver →' : 'Detay →'}
        </Text>
      </View>
    </TouchableOpacity>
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
    gap: 10,
  },
  pageHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  groupTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    marginTop: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#16A34A',
  },
  liveText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  centerBox: {
    padding: 36,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  scanCtaBtn: {
    marginTop: 4,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  scanCtaText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryCardHighlight: {
    borderColor: '#5EEAD4',
    backgroundColor: '#F0FDFA',
  },
  summaryId: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  summaryDevice: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryLocation: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
  },
  summaryAffected: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C2410C',
  },
  summaryLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ticketId: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  deviceTitle: {
    marginTop: 6,
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  locationText: {
    marginTop: 2,
    fontSize: 13,
    color: '#64748B',
  },
  stepperWrap: {
    marginVertical: 12,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  catBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  catBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  affectedBadge: {
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  affectedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C2410C',
  },
  descText: {
    fontSize: 14,
    color: '#1E293B',
    lineHeight: 20,
  },
  photoLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  approvalCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#5EEAD4',
    gap: 10,
  },
  approvalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  approvalTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: '#0F766E',
  },
  resolutionNote: {
    fontSize: 13,
    color: '#115E59',
    backgroundColor: '#CCFBF1',
    padding: 10,
    borderRadius: 10,
  },
  approvalQuestion: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  approveBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  approveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  reopenToggleBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  reopenToggleText: {
    color: '#B91C1C',
    fontSize: 14,
    fontWeight: '700',
  },
  reopenForm: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 10,
  },
  feedbackInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    minHeight: 70,
    fontSize: 13,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  reopenActions: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  reopenSubmitBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
  },
  reopenSubmitText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  closedBanner: {
    backgroundColor: '#DCFCE7',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  closedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#15803D',
  },
  closedSub: {
    fontSize: 12,
    color: '#166534',
    marginTop: 2,
  },
});
