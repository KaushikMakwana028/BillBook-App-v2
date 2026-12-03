import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';

function buildPageList(cur, total) {
  if (total <= 6) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, '…', total];
  if (cur >= total - 3) return [1, '…', total - 3, total - 2, total - 1, total];
  return [1, '…', cur - 1, cur, cur + 1, '…', total];
}

export function PaginationBar({
  page = 1,
  totalPages = 1,
  totalRows = 0,
  pageSize = 10,
  currentCount = 0,
  onPageChange,
  loading = false,
  compact = false,
  style,
}) {
  if (totalRows <= 0) return null;

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min((safePage - 1) * pageSize + Math.max(currentCount, 0), totalRows);

  const go = (nextPage) => {
    if (loading) return;
    if (nextPage < 1 || nextPage > safeTotalPages || nextPage === safePage) return;
    onPageChange?.(nextPage);
  };

  return (
    <View style={[s.wrap, compact && s.wrapCompact, style]}>
      <Text style={[s.showing, compact && s.showingCompact]}>
        Showing{' '}
        <Text style={s.showingBold}>
          {startIdx}-{Math.max(startIdx, endIdx)}
        </Text>{' '}
        of <Text style={s.showingBold}>{totalRows}</Text>
      </Text>

      {safeTotalPages > 1 ? (
        <View style={[s.pager, compact && s.pagerCompact]}>
          <Pressable
            style={[s.pageBtn, compact && s.pageBtnCompact, (safePage === 1 || loading) && s.pageBtnDisabled]}
            disabled={safePage === 1 || loading}
            onPress={() => go(safePage - 1)}
            hitSlop={4}
          >
            <Ionicons name="chevron-back" size={compact ? 14 : 16} color={colors.slate} />
          </Pressable>

          {buildPageList(safePage, safeTotalPages).map((p, idx) =>
            p === '…' ? (
              <Text key={`gap-${idx}`} style={s.pageGap}>
                …
              </Text>
            ) : (
              <Pressable
                key={p}
                disabled={loading}
                style={[
                  s.pageBtn,
                  compact && s.pageBtnCompact,
                  p === safePage && s.pageBtnActive,
                ]}
                onPress={() => go(p)}
              >
                <Text
                  style={[
                    s.pageText,
                    compact && s.pageTextCompact,
                    p === safePage && s.pageTextActive,
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            )
          )}

          <Pressable
            style={[
              s.pageBtn,
              compact && s.pageBtnCompact,
              (safePage === safeTotalPages || loading) && s.pageBtnDisabled,
            ]}
            disabled={safePage === safeTotalPages || loading}
            onPress={() => go(safePage + 1)}
            hitSlop={4}
          >
            <Ionicons name="chevron-forward" size={compact ? 14 : 16} color={colors.slate} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginTop: 6,
  },
  wrapCompact: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EEF1F6',
  },
  showing: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.muted,
  },
  showingCompact: {
    fontSize: 11.5,
  },
  showingBold: {
    fontFamily: fonts.bold,
    color: colors.navy,
  },
  pager: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  pagerCompact: {
    gap: 5,
    marginTop: 8,
  },
  pageBtn: {
    minWidth: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.navy,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    borderWidth: 1,
    borderColor: '#EEF1F6',
  },
  pageBtnCompact: {
    minWidth: 30,
    height: 30,
    borderRadius: 8,
  },
  pageBtnActive: {
    backgroundColor: colors.blue,
    borderColor: colors.blue,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.navy,
  },
  pageTextCompact: {
    fontSize: 12,
  },
  pageTextActive: {
    color: '#fff',
  },
  pageGap: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.muted,
    paddingHorizontal: 2,
  },
});

export default PaginationBar;
