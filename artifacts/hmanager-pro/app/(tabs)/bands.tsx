import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useRouter } from '@/context/RouterContext';
import { BandOption, NETWORK_MODES, G3_BANDS, G4_BANDS, G4_CA_BANDS } from '@/lib/huawei';

function BandBtn({ option, currentMode, currentLteBand, onPress, loading }: {
  option: BandOption;
  currentMode: string | undefined;
  currentLteBand: string | undefined;
  onPress: (o: BandOption) => void;
  loading: boolean;
}) {
  const colors = useColors();
  const isActive =
    currentMode === option.mode &&
    (option.lteBand === '7FFFFFFFFFFFFFFF'
      ? true
      : currentLteBand?.toLowerCase() === option.lteBand.toLowerCase());

  return (
    <TouchableOpacity
      onPress={() => onPress(option)}
      activeOpacity={0.7}
      disabled={loading}
      style={[
        styles.bandBtn,
        {
          backgroundColor: isActive ? colors.primary : colors.card,
          borderColor: isActive ? colors.primary : colors.border,
          opacity: loading ? 0.6 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={isActive ? 'check-circle' : 'circle-outline'}
        size={16}
        color={isActive ? colors.primaryForeground : colors.mutedForeground}
      />
      <Text style={[styles.bandLabel, { color: isActive ? colors.primaryForeground : colors.foreground }]}>
        {option.label}
      </Text>
    </TouchableOpacity>
  );
}

export default function BandsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { netMode, applyBand, isConnected } = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const feedbackTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => { if (feedbackTimer.current) clearTimeout(feedbackTimer.current); };
  }, []);

  const topPad = insets.top + (Platform.OS === 'web' ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === 'web' ? 34 : 0);

  const handleBand = async (option: BandOption) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setLoading(true);
    setFeedback(null);
    const ok = await applyBand(option);
    setLoading(false);
    setFeedback(ok ? `تم تطبيق: ${option.label}` : 'فشل تطبيق التردد');
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 3000);
  };

  if (!isConnected) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <MaterialCommunityIcons name="radio-tower" size={64} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>غير متصل</Text>
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
          اتصل بالراوتر أولاً لتغيير الترددات
        </Text>
      </View>
    );
  }

  const currentMode = netMode?.networkMode;
  const currentLteBand = netMode?.lteBand;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingTop: topPad + 8, paddingBottom: bottomPad + 80 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Feedback */}
      {feedback && (
        <View style={[styles.feedbackBanner, {
          backgroundColor: feedback.startsWith('تم') ? colors.success + '22' : colors.destructive + '22',
          borderColor: feedback.startsWith('تم') ? colors.success : colors.destructive,
        }]}>
          <MaterialCommunityIcons
            name={feedback.startsWith('تم') ? 'check-circle' : 'alert-circle'}
            size={16}
            color={feedback.startsWith('تم') ? colors.success : colors.destructive}
          />
          <Text style={[styles.feedbackText, {
            color: feedback.startsWith('تم') ? colors.success : colors.destructive,
          }]}>
            {feedback}
          </Text>
        </View>
      )}

      {loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>جارٍ التطبيق...</Text>
        </View>
      )}

      {/* Current state */}
      <View style={[styles.currentCard, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}>
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
        <View>
          <Text style={[styles.currentLabel, { color: colors.mutedForeground }]}>الوضع الحالي</Text>
          <Text style={[styles.currentValue, { color: colors.foreground }]}>
            {currentMode === '00' ? 'تلقائي' :
             currentMode === '01' ? '2G فقط' :
             currentMode === '02' ? '3G فقط' :
             currentMode === '03' ? '4G فقط' : '—'}
            {currentLteBand ? `  ·  Band ${currentLteBand}` : ''}
          </Text>
        </View>
      </View>

      {/* Network Mode */}
      <SectionHeader title="نمط الشبكة" />
      <View style={styles.bandGrid}>
        {NETWORK_MODES.map((m, i) => (
          <BandBtn key={i} option={m} currentMode={currentMode} currentLteBand={currentLteBand} onPress={handleBand} loading={loading} />
        ))}
      </View>

      {/* 3G Bands */}
      <SectionHeader title="ترددات 3G" />
      <View style={styles.bandGrid}>
        {G3_BANDS.map((m, i) => (
          <BandBtn key={i} option={m} currentMode={currentMode} currentLteBand={currentLteBand} onPress={handleBand} loading={loading} />
        ))}
      </View>

      {/* 4G Single Bands */}
      <SectionHeader title="ترددات 4G (بند واحد)" />
      <View style={styles.bandGrid}>
        {G4_BANDS.map((m, i) => (
          <BandBtn key={i} option={m} currentMode={currentMode} currentLteBand={currentLteBand} onPress={handleBand} loading={loading} />
        ))}
      </View>

      {/* 4G+ CA Bands */}
      <SectionHeader title="ترددات 4G+ (تجميع الحاملات)" />
      <View style={styles.bandGrid}>
        {G4_CA_BANDS.map((m, i) => (
          <BandBtn key={i} option={m} currentMode={currentMode} currentLteBand={currentLteBand} onPress={handleBand} loading={loading} />
        ))}
      </View>
    </ScrollView>
  );
}

function SectionHeader({ title }: { title: string }) {
  const colors = useColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, gap: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyTitle: { fontFamily: 'Inter_700Bold', fontSize: 20, marginTop: 16 },
  emptyDesc: { fontFamily: 'Inter_400Regular', fontSize: 15, textAlign: 'center' },
  feedbackBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8,
  },
  feedbackText: { fontFamily: 'Inter_500Medium', fontSize: 14 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  loadingText: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  currentCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 14, borderWidth: 1.5, marginBottom: 16,
  },
  currentLabel: { fontFamily: 'Inter_400Regular', fontSize: 11, marginBottom: 2 },
  currentValue: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  sectionHeader: { marginTop: 14, marginBottom: 8 },
  sectionTitle: { fontFamily: 'Inter_500Medium', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  bandGrid: { gap: 8, marginBottom: 4 },
  bandBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, paddingVertical: 13, borderRadius: 12, borderWidth: 1.5,
  },
  bandLabel: { fontFamily: 'Inter_500Medium', fontSize: 14, flex: 1 },
});
