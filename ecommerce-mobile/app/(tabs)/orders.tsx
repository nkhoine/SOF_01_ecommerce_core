import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { AlertTriangle, ChevronRight, Package, Search } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch, resolveAssetUrl } from '@/lib/api-client';
import type { OrderListItem, OrderStatus } from '@/lib/api-types';
import { ORDER_FILTER_TABS, ORDER_STATUS_META } from '@/lib/constants';
import { formatDateTime, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function OrdersScreen() {
  const theme = useAppTheme();
  const token = useAuthStore((s) => s.token);
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setKeyword(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['orders', statusFilter, keyword],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (keyword) params.set('keyword', keyword);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<{ items: OrderListItem[] }>(`/orders${qs}`);
      return res.data.items ?? [];
    },
    enabled: Boolean(token),
  });

  if (!token) {
    return (
      <EmptyState
        icon={<Package size={28} color={theme.colors.textMuted} />}
        title="Đăng nhập để xem đơn hàng"
        description="Theo dõi trạng thái giao hàng và lịch sử thanh toán."
        actionLabel="Đăng nhập"
        onAction={() => router.push('/(auth)/login')}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.tabsBar,
          { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border },
        ]}
      >
        <View style={styles.searchWrapContainer}>
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: theme.colors.inputBg, borderColor: theme.colors.border },
            ]}
          >
            <Search size={16} color={theme.colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: theme.colors.text, fontSize: theme.fs(13) }]}
              placeholder="Tìm theo mã đơn hàng..."
              placeholderTextColor={theme.colors.textMuted}
              value={searchInput}
              onChangeText={setSearchInput}
            />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {ORDER_FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setStatusFilter(tab.key)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceAlt,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : theme.colors.textSecondary,
                    fontWeight: '600',
                    fontSize: theme.fs(12),
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => item.order_code}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={theme.colors.primary}
            />
          }
          renderItem={({ item }) => {
            const thumb = resolveAssetUrl(item.first_thumbnail);
            return (
              <Pressable
                onPress={() => router.push(`/order/${item.order_code}`)}
                style={[
                  styles.card,
                  { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.code, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
                    #{item.order_code}
                  </Text>
                  <StatusBadge meta={ORDER_STATUS_META[item.order_status]} compact />
                </View>

                <View style={styles.bodyRow}>
                  <View style={[styles.thumb, { backgroundColor: theme.colors.surfaceAlt }]}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumbImg} resizeMode="cover" />
                    ) : (
                      <Package size={20} color={theme.colors.textMuted} />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
                      {item.item_count} sản phẩm • {item.payment_method}
                    </Text>
                    <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(11) }}>
                      {formatDateTime(item.created_at)}
                    </Text>
                    {item.tracking_code ? (
                      <Text style={{ color: theme.colors.textSecondary, fontSize: theme.fs(11) }}>
                        Vận đơn ({item.carrier_code ?? '—'}): {item.tracking_code}
                      </Text>
                    ) : null}
                    <View style={styles.flagRow}>
                      {item.cancel_request_status && item.cancel_request_status !== 'NONE' ? (
                        <View style={[styles.flagBadge, { backgroundColor: theme.colors.warningSoft }]}>
                          <Text style={{ color: theme.colors.warning, fontSize: theme.fs(10), fontWeight: '700' }}>
                            YC hủy: {item.cancel_request_status}
                          </Text>
                        </View>
                      ) : null}
                      {item.has_payment_conflict ? (
                        <View style={[styles.flagBadge, { backgroundColor: theme.colors.dangerSoft }]}>
                          <AlertTriangle size={10} color={theme.colors.danger} />
                          <Text style={{ color: theme.colors.danger, fontSize: theme.fs(10), fontWeight: '700' }}>
                            Xung đột TT
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>

                <View style={styles.cardBottom}>
                  <Text style={[styles.total, { color: theme.colors.primary, fontSize: theme.fs(15) }]}>
                    {formatVnd(item.total_amount)}
                  </Text>
                  <View style={styles.detailLink}>
                    <Text style={{ color: theme.colors.textSecondary, fontSize: theme.fs(12) }}>
                      Chi tiết
                    </Text>
                    <ChevronRight size={16} color={theme.colors.textMuted} />
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={<Package size={28} color={theme.colors.textMuted} />}
              title="Chưa có đơn hàng nào"
              description="Đơn hàng của bạn sẽ xuất hiện tại đây."
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsBar: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 10 },
  searchWrapContainer: { paddingHorizontal: 16 },
  searchWrap: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 0, height: '100%' },
  tabsRow: { paddingHorizontal: 16, gap: 8 },
  tabChip: { height: 32, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  card: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bodyRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  thumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: { width: '100%', height: '100%' },
  flagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  code: { fontWeight: '700' },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  total: { fontWeight: '700', letterSpacing: -0.2 },
  detailLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
