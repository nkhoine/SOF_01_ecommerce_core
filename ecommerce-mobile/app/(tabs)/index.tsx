import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryChip } from '@/components/CategoryChip';
import { EmptyState } from '@/components/EmptyState';
import { ProductCard } from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/ProductCardSkeleton';
import { apiFetch } from '@/lib/api-client';
import type { CategoriesResponse, ProductListItem } from '@/lib/api-types';
import { useAppTheme } from '@/lib/useTheme';
import { usePreferencesStore } from '@/stores/preferences.store';

type SortOption = 'newest' | 'price_asc' | 'price_desc';

export default function HomeScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const productLayout = usePreferencesStore((s) => s.productLayout);
  const setProductLayout = usePreferencesStore((s) => s.setProductLayout);
  const pinnedCategories = usePreferencesStore((s) => s.pinnedCategories);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);

  const hasActiveFilter =
    sortBy !== 'newest' || minPrice.trim().length > 0 || maxPrice.trim().length > 0;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: categoriesRaw = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await apiFetch<CategoriesResponse>('/products/categories');
      return Array.isArray(res.data?.items) ? res.data.items : [];
    },
  });

  const sortedCategories = useMemo(() => {
    const names = categoriesRaw.filter((n): n is string => typeof n === 'string' && n.length > 0);
    const pinned = names.filter((n) => pinnedCategories.includes(n));
    const rest = names.filter((n) => !pinnedCategories.includes(n));
    return ['ALL', ...pinned, ...rest];
  }, [categoriesRaw, pinnedCategories]);

  const {
    data,
    isLoading,
    isError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isRefetching,
  } = useInfiniteQuery({
    queryKey: ['products', debouncedQuery, selectedCategory, sortBy, minPrice, maxPrice],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      params.set('page', String(pageParam));
      params.set('page_size', '12');
      if (debouncedQuery) params.set('keyword', debouncedQuery);
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (minPrice.trim()) params.set('min_price', minPrice.trim());
      if (maxPrice.trim()) params.set('max_price', maxPrice.trim());
      if (sortBy === 'price_asc') params.set('sort', 'price_asc');
      if (sortBy === 'price_desc') params.set('sort', 'price_desc');
      return apiFetch<{ items: ProductListItem[] }>(`/products?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => {
      const p = lastPage.meta.pagination;
      if (!p) return undefined;
      return p.page < p.total_pages ? p.page + 1 : undefined;
    },
  });

  const products = useMemo(
    () => data?.pages.flatMap((p) => p.data.items ?? []) ?? [],
    [data]
  );

  const resetFilters = useCallback(() => {
    setSearchInput('');
    setSelectedCategory('ALL');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
  }, []);

  const keyExtractor = useCallback((item: ProductListItem) => String(item.product_id), []);

  const renderItem = useCallback(
    ({ item }: { item: ProductListItem }) => (
      <View style={productLayout === 'grid' ? styles.gridItem : undefined}>
        <ProductCard
          product={item}
          layout={productLayout}
          hideCategory={selectedCategory !== 'ALL'}
          onPress={() => router.push(`/product/${item.product_id}`)}
        />
      </View>
    ),
    [productLayout, selectedCategory]
  );

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Flat Header & Search */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.hairline,
          },
        ]}
      >
        <View style={styles.searchRow}>
          <View style={[styles.searchWrap, { backgroundColor: theme.colors.inputBg }]}>
            <Search size={17} color={theme.colors.textMuted} strokeWidth={1.9} />
            <TextInput
              style={[
                styles.searchInput,
                {
                  color: theme.colors.text,
                  fontSize: theme.fs(14),
                },
              ]}
              placeholder="Tìm sản phẩm..."
              placeholderTextColor={theme.colors.textMuted}
              value={searchInput}
              onChangeText={setSearchInput}
              returnKeyType="search"
            />
            {searchInput.length > 0 ? (
              <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
                <X size={16} color={theme.colors.textMuted} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setFilterVisible(true)}
            hitSlop={4}
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <SlidersHorizontal size={20} color={theme.colors.text} strokeWidth={1.85} />
            {hasActiveFilter ? (
              <View style={[styles.filterDot, { backgroundColor: theme.colors.primary }]} />
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => setProductLayout(productLayout === 'grid' ? 'list' : 'grid')}
            hitSlop={4}
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            {productLayout === 'grid' ? (
              <List size={21} color={theme.colors.text} strokeWidth={1.85} />
            ) : (
              <LayoutGrid size={20} color={theme.colors.text} strokeWidth={1.85} />
            )}
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
        >
          {sortedCategories.map((cat) => (
            <CategoryChip
              key={cat}
              label={cat === 'ALL' ? 'Tất cả' : cat}
              active={selectedCategory === cat}
              pinned={cat !== 'ALL' && pinnedCategories.includes(cat)}
              onPress={() => setSelectedCategory(cat)}
            />
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <ProductCardSkeleton layout={productLayout} count={6} />
      ) : isError ? (
        <EmptyState
          icon={<AlertCircle size={26} color={theme.colors.danger} strokeWidth={1.75} />}
          title="Không thể tải sản phẩm"
          description="Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại."
          actionLabel="Thử lại"
          onAction={() => refetch()}
        />
      ) : (
        <FlatList
          key={productLayout}
          data={products}
          numColumns={productLayout === 'grid' ? 2 : 1}
          keyExtractor={keyExtractor}
          keyboardDismissMode="on-drag"
          columnWrapperStyle={productLayout === 'grid' ? styles.columnWrap : undefined}
          contentContainerStyle={
            productLayout === 'grid' ? styles.gridContent : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={theme.colors.primary}
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          renderItem={renderItem}
          ListEmptyComponent={
            <EmptyState
              icon={<Search size={26} color={theme.colors.textMuted} strokeWidth={1.75} />}
              title="Không tìm thấy sản phẩm"
              description="Hãy thử đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc."
              actionLabel="Đặt lại bộ lọc"
              onAction={resetFilters}
            />
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator style={styles.footerLoader} color={theme.colors.primary} />
            ) : null
          }
        />
      )}

      {/* Flat Filter Bottom Sheet */}
      <Modal
        visible={filterVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.colors.overlay }]}>
          <Pressable style={styles.backdropTouch} onPress={() => setFilterVisible(false)} />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: theme.colors.surface,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
          >
            <View style={[styles.dragHandle, { backgroundColor: theme.colors.border }]} />
            <Text
              style={[
                styles.modalTitle,
                { color: theme.colors.text, fontSize: theme.fs(17), lineHeight: theme.fs(22) },
              ]}
            >
              Bộ lọc & Sắp xếp
            </Text>

            <Text
              style={[
                styles.filterLabel,
                { color: theme.colors.textSecondary, fontSize: theme.fs(13), lineHeight: theme.fs(18) },
              ]}
            >
              Sắp xếp theo
            </Text>
            <View style={styles.sortRow}>
              {[
                { key: 'newest', label: 'Mới nhất' },
                { key: 'price_asc', label: 'Giá tăng dần' },
                { key: 'price_desc', label: 'Giá giảm dần' },
              ].map((opt) => {
                const active = sortBy === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setSortBy(opt.key as SortOption)}
                    style={({ pressed }) => [
                      styles.sortChip,
                      {
                        backgroundColor: active
                          ? theme.colors.activeChipBg
                          : theme.colors.surfaceAlt,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.colors.activeChipText : theme.colors.text,
                        fontWeight: '600',
                        fontSize: theme.fs(13),
                        lineHeight: theme.fs(18),
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[
                styles.filterLabel,
                { color: theme.colors.textSecondary, fontSize: theme.fs(13), lineHeight: theme.fs(18) },
              ]}
            >
              Khoảng giá (VND)
            </Text>
            <View style={styles.priceRow}>
              <TextInput
                style={[
                  styles.priceInput,
                  {
                    backgroundColor: theme.colors.inputBg,
                    color: theme.colors.text,
                    fontSize: theme.fs(14),
                  },
                ]}
                placeholder="Từ"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
                value={minPrice}
                onChangeText={setMinPrice}
              />
              <Text style={{ color: theme.colors.textMuted }}>—</Text>
              <TextInput
                style={[
                  styles.priceInput,
                  {
                    backgroundColor: theme.colors.inputBg,
                    color: theme.colors.text,
                    fontSize: theme.fs(14),
                  },
                ]}
                placeholder="Đến"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
                value={maxPrice}
                onChangeText={setMaxPrice}
              />
            </View>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setMinPrice('');
                  setMaxPrice('');
                  setSortBy('newest');
                }}
                style={({ pressed }) => [
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.text,
                    fontWeight: '600',
                    fontSize: theme.fs(14),
                  }}
                >
                  Đặt lại
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterVisible(false)}
                style={({ pressed }) => [
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontWeight: '700',
                    fontSize: theme.fs(14),
                  }}
                >
                  Áp dụng
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchWrap: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    gap: 8,
    marginRight: 4,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    height: '100%',
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  catRow: {
    gap: 8,
  },
  gridContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 24,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  columnWrap: {
    gap: 10,
  },
  gridItem: {
    flex: 1,
    maxWidth: '48.8%',
    marginBottom: 16,
  },
  footerLoader: {
    paddingVertical: 16,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 12,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontWeight: '700',
  },
  filterLabel: {
    fontWeight: '600',
    marginTop: 2,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sortChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  priceInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 0,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
