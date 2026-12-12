import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyle';
import {
  cancelSubscription,
  getMySubscription,
  getSubscriptionPlans,
  subscribeToPlan,
  SubscriptionPlans,
} from '@/services/api';
import { useTheme } from '@/theme/ThemeProvider';

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

const formatPrice = (price: number, currency: string) => {
  if (price <= 0) return 'Free';

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString()}`;
  }
};

const formatInterval = (interval: string) => {
  const value = interval.toLowerCase();
  if (value === 'month' || value === 'monthly') return 'per month';
  if (value === 'year' || value === 'yearly' || value === 'annual') {
    return 'per year';
  }
  return value ? `per ${value}` : '';
};

export default function SubscriptionScreen() {
  const { token, subscription, setSubscription } = useAuth();
  const { theme } = useTheme();
  const [plans, setPlans] = useState<SubscriptionPlans[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(
    null
  );
  const [actingPlanCode, setActingPlanCode] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const styles = useThemedStyles((appTheme) =>
    StyleSheet.create({
      container: {
        flex: 1,
        backgroundColor: appTheme.colors.background,
      },
      scroll: {
        padding: appTheme.spacing.base,
        paddingBottom: appTheme.spacing.xxl,
      },
      hero: {
        alignItems: 'center',
        paddingHorizontal: appTheme.spacing.lg,
        paddingVertical: appTheme.spacing.xl,
        marginBottom: appTheme.spacing.xl,
        borderRadius: appTheme.radius.xl,
        backgroundColor: appTheme.colors.surfaceCardLight,
      },
      heroIcon: {
        width: 58,
        height: 58,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: appTheme.spacing.md,
        borderRadius: appTheme.radius.full,
        backgroundColor: appTheme.colors.primary.shallow,
      },
      heading: {
        color: appTheme.colors.text,
        fontFamily: appTheme.typography.fonts?.rounded,
        fontSize: appTheme.typography.sizes.xl,
        fontWeight: '700',
        textAlign: 'center',
      },
      description: {
        marginTop: appTheme.spacing.sm,
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.md,
        lineHeight: 21,
        textAlign: 'center',
      },
      currentPlan: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: appTheme.spacing.sm,
        marginTop: appTheme.spacing.lg,
        paddingHorizontal: appTheme.spacing.md,
        paddingVertical: appTheme.spacing.sm,
        borderRadius: appTheme.radius.full,
        backgroundColor: appTheme.colors.background,
      },
      currentPlanText: {
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.sm,
        fontWeight: '600',
      },
      sectionHeading: {
        marginBottom: appTheme.spacing.md,
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.lg,
        fontWeight: '700',
      },
      planCard: {
        marginBottom: appTheme.spacing.md,
        padding: appTheme.spacing.lg,
        borderWidth: 1,
        borderColor: appTheme.colors.border,
        borderRadius: appTheme.radius.lg,
        backgroundColor: appTheme.colors.surfaceCard,
      },
      currentPlanCard: {
        borderColor: appTheme.colors.primary.mid,
      },
      planHeadingRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: appTheme.spacing.md,
      },
      planName: {
        flex: 1,
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.lg,
        fontWeight: '700',
      },
      activeBadge: {
        color: appTheme.colors.primary.deep,
        fontSize: appTheme.typography.sizes.xs,
        fontWeight: '700',
        textTransform: 'uppercase',
      },
      planDescription: {
        marginTop: appTheme.spacing.xs,
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.sm,
        lineHeight: 19,
      },
      priceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: appTheme.spacing.xs,
        marginTop: appTheme.spacing.lg,
      },
      price: {
        color: appTheme.colors.text,
        fontSize: 28,
        fontWeight: '700',
      },
      interval: {
        color: appTheme.colors.textMuted,
        fontSize: appTheme.typography.sizes.sm,
      },
      featureList: {
        gap: appTheme.spacing.sm,
        marginTop: appTheme.spacing.lg,
        marginBottom: appTheme.spacing.lg,
      },
      featureRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: appTheme.spacing.sm,
      },
      featureText: {
        flex: 1,
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.sm,
        lineHeight: 19,
      },
      actionButton: {
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: appTheme.spacing.md,
        borderRadius: appTheme.radius.md,
        backgroundColor: appTheme.colors.primary.deep,
      },
      actionButtonDisabled: {
        backgroundColor: appTheme.colors.surface,
      },
      actionButtonText: {
        color: appTheme.colors.buttonText,
        fontSize: appTheme.typography.sizes.md,
        fontWeight: '700',
      },
      disabledButtonText: {
        color: appTheme.colors.textMuted,
      },
      cancelButton: {
        alignItems: 'center',
        paddingVertical: appTheme.spacing.md,
        marginTop: appTheme.spacing.sm,
      },
      cancelText: {
        color: appTheme.colors.danger,
        fontSize: appTheme.typography.sizes.sm,
        fontWeight: '600',
      },
      errorBox: {
        padding: appTheme.spacing.md,
        marginBottom: appTheme.spacing.md,
        borderRadius: appTheme.radius.md,
        backgroundColor: appTheme.colors.dangerBg,
      },
      errorText: {
        color: appTheme.colors.danger,
        fontSize: appTheme.typography.sizes.sm,
        lineHeight: 19,
      },
      emptyText: {
        paddingVertical: appTheme.spacing.xl,
        color: appTheme.colors.textSecondary,
        textAlign: 'center',
      },
      loading: {
        paddingVertical: appTheme.spacing.xxl,
      },
    })
  );

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!token) {
        setError('Sign in to view subscription plans.');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      setSubscriptionError(null);

      const [plansResult, subscriptionResult] = await Promise.allSettled([
        getSubscriptionPlans(token),
        getMySubscription(token),
      ]);

      if (plansResult.status === 'fulfilled') {
        setPlans(plansResult.value.filter((plan) => plan.is_active));
      } else {
        setError(errorMessage(plansResult.reason));
      }

      if (subscriptionResult.status === 'fulfilled') {
        setSubscription(subscriptionResult.value);
      } else {
        setSubscriptionError(errorMessage(subscriptionResult.reason));
      }

      setLoading(false);
      setRefreshing(false);
    },
    [setSubscription, token]
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadData();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadData]);

  const handleSubscribe = async (plan: SubscriptionPlans) => {
    if (!token || actingPlanCode) return;
    setActingPlanCode(plan.code);
    setError(null);

    try {
      const result = await subscribeToPlan(plan.code, token);
      if (!result.authorization_url) {
        throw new Error('The payment provider did not return a checkout link.');
      }
      await WebBrowser.openBrowserAsync(result.authorization_url);

      try {
        setSubscription(await getMySubscription(token));
      } catch (refreshError) {
        setSubscriptionError(errorMessage(refreshError));
      }
    } catch (subscribeError) {
      setError(errorMessage(subscribeError));
    } finally {
      setActingPlanCode(null);
    }
  };

  const handleCancelSubscription = async () => {
    if (!token || cancelling) return;
    setCancelling(true);
    setSubscriptionError(null);

    try {
      const result = await cancelSubscription(token);
      Alert.alert(
        'Subscription update',
        result.message || 'Your cancellation request was received.'
      );
      try {
        setSubscription(await getMySubscription(token));
      } catch (refreshError) {
        setSubscriptionError(errorMessage(refreshError));
      }
    } catch (cancelError) {
      Alert.alert('Unable to cancel subscription', errorMessage(cancelError));
    } finally {
      setCancelling(false);
    }
  };

  const confirmCancellation = () =>
    Alert.alert(
      'Cancel subscription?',
      'You can review the available plans again at any time.',
      [
        { text: 'Keep plan', style: 'cancel' },
        {
          text: 'Cancel subscription',
          style: 'destructive',
          onPress: () => void handleCancelSubscription(),
        },
      ]
    );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor={theme.colors.primary.deep}
            colors={[theme.colors.primary.deep]}
          />
        }
      >
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <IconSymbol
              name="crown.fill"
              size={28}
              color={theme.colors.primary.deep}
            />
          </View>
          <Text style={styles.heading}>Choose your plan</Text>
          <Text style={styles.description}>
            Get the care and tools you need with a plan that works for you.
          </Text>
          <View style={styles.currentPlan}>
            <IconSymbol
              name="star.circle.fill"
              size={17}
              color={theme.colors.primary.deep}
            />
            <Text style={styles.currentPlanText}>
              Current plan: {subscription?.plan.name ?? 'Not available'}
            </Text>
          </View>
        </View>

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {!!subscriptionError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>
              We couldn&apos;t refresh your current plan: {subscriptionError}
            </Text>
          </View>
        )}

        <Text style={styles.sectionHeading}>Available plans</Text>
        {loading ? (
          <ActivityIndicator
            style={styles.loading}
            size="large"
            color={theme.colors.primary.deep}
          />
        ) : plans.length === 0 && !error ? (
          <Text style={styles.emptyText}>No plans are available right now.</Text>
        ) : (
          plans.map((plan) => {
            const isCurrent = subscription?.plan.code === plan.code;
            const isActing = actingPlanCode === plan.code;

            return (
              <View
                key={plan.id}
                style={[styles.planCard, isCurrent && styles.currentPlanCard]}
              >
                <View style={styles.planHeadingRow}>
                  <Text style={styles.planName}>{plan.name}</Text>
                  {isCurrent && <Text style={styles.activeBadge}>Current</Text>}
                </View>
                {!!plan.description && (
                  <Text style={styles.planDescription}>{plan.description}</Text>
                )}
                <View style={styles.priceRow}>
                  <Text style={styles.price}>
                    {formatPrice(plan.price, plan.currency)}
                  </Text>
                  {plan.price > 0 && (
                    <Text style={styles.interval}>
                      {formatInterval(plan.interval)}
                    </Text>
                  )}
                </View>

                {!!plan.features.length && (
                  <View style={styles.featureList}>
                    {plan.features.map((feature) => (
                      <View key={feature} style={styles.featureRow}>
                        <IconSymbol
                          name="checkmark"
                          size={16}
                          color={theme.colors.success}
                        />
                        <Text style={styles.featureText}>{feature}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={isCurrent || !!actingPlanCode}
                  onPress={() => void handleSubscribe(plan)}
                  style={[
                    styles.actionButton,
                    (isCurrent || !!actingPlanCode) && styles.actionButtonDisabled,
                  ]}
                >
                  {isActing ? (
                    <ActivityIndicator color={theme.colors.buttonText} />
                  ) : (
                    <Text
                      style={[
                        styles.actionButtonText,
                        isCurrent && styles.disabledButtonText,
                      ]}
                    >
                      {isCurrent ? 'Current plan' : 'Choose plan'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            );
          })
        )}

        {subscription && subscription.plan.code !== 'free' && (
          <TouchableOpacity
            accessibilityRole="button"
            disabled={cancelling}
            onPress={confirmCancellation}
            style={styles.cancelButton}
          >
            {cancelling ? (
              <ActivityIndicator color={theme.colors.danger} />
            ) : (
              <Text style={styles.cancelText}>Cancel subscription</Text>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}