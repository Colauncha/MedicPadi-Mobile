import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MarkdownMessage } from '@/components/ai/MarkdownMessage';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyle';
import { apiGetAiChatHistory, apiSendAiAgentMessage } from '@/services/api';
import { useTheme } from '@/theme/ThemeProvider';
import { storage } from '@/utils/storage';

type MessageRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
}

const SUGGESTED_PROMPTS = [
  'How can I improve my sleep?',
  'What should I ask my doctor at my next visit?',
  'Help me understand a common health term',
];

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export default function AiAssistantScreen() {
  const router = useRouter();
  const { token, user, subscription } = useAuth();
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const canUseAssistant = subscription?.plan.code !== 'free';
  const sessionStorageKey = `medicpadi_ai_session_${user?.id ?? 'active'}`;
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const messageCount = useRef(0);

  const styles = useThemedStyles((appTheme) =>
    StyleSheet.create({
      container: {
        flex: 1,
        backgroundColor: appTheme.colors.background,
        paddingBottom: theme.spacing.xxl + 20,
      },
      keyboard: {
        flex: 1,
      },
      content: {
        flex: 1,
        paddingHorizontal: appTheme.spacing.base,
        paddingTop: appTheme.spacing.md,
        paddingBottom: appTheme.spacing.md,
      },
      toolbar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: appTheme.spacing.md,
      },
      assistantIdentity: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: appTheme.spacing.sm,
      },
      assistantIcon: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: appTheme.radius.full,
        backgroundColor: appTheme.colors.primary.shallow,
      },
      assistantName: {
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.md,
        fontWeight: '700',
      },
      assistantStatus: {
        marginTop: 2,
        color: appTheme.colors.success,
        fontSize: appTheme.typography.sizes.xs,
      },
      newChatButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: appTheme.spacing.xs,
        paddingHorizontal: appTheme.spacing.md,
        paddingVertical: appTheme.spacing.sm,
        borderWidth: 1,
        borderColor: appTheme.colors.border,
        borderRadius: appTheme.radius.full,
      },
      newChatText: {
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.xs,
        fontWeight: '600',
      },
      list: {
        flex: 1,
      },
      listContent: {
        flexGrow: 1,
        justifyContent: 'flex-end',
        gap: appTheme.spacing.md,
        paddingBottom: appTheme.spacing.md,
      },
      welcome: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: appTheme.spacing.xl,
      },
      welcomeIcon: {
        width: 62,
        height: 62,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: appTheme.spacing.md,
        borderRadius: appTheme.radius.full,
        backgroundColor: appTheme.colors.primary.shallow,
      },
      welcomeHeading: {
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.xl,
        fontWeight: '700',
        textAlign: 'center',
      },
      welcomeDescription: {
        maxWidth: 330,
        marginTop: appTheme.spacing.sm,
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.md,
        lineHeight: 21,
        textAlign: 'center',
      },
      promptList: {
        width: '100%',
        gap: appTheme.spacing.sm,
        marginTop: appTheme.spacing.xl,
      },
      prompt: {
        paddingHorizontal: appTheme.spacing.md,
        paddingVertical: appTheme.spacing.md,
        borderWidth: 1,
        borderColor: appTheme.colors.border,
        borderRadius: appTheme.radius.md,
        backgroundColor: appTheme.colors.surfaceCard,
      },
      promptText: {
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.sm,
      },
      messageRow: {
        flexDirection: 'row',
      },
      messageRowUser: {
        justifyContent: 'flex-end',
      },
      messageBubble: {
        maxWidth: '88%',
        paddingHorizontal: appTheme.spacing.md,
        paddingVertical: appTheme.spacing.md,
        borderRadius: appTheme.radius.lg,
        backgroundColor: appTheme.colors.surfaceCard,
      },
      userBubble: {
        borderBottomRightRadius: appTheme.radius.sm,
        backgroundColor: appTheme.colors.primary.deep,
      },
      assistantBubble: {
        borderBottomLeftRadius: appTheme.radius.sm,
      },
      userMessage: {
        color: appTheme.colors.buttonText,
        fontSize: appTheme.typography.sizes.md,
        lineHeight: 21,
      },
      assistantMessage: {
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.md,
        lineHeight: 21,
      },
      typingBubble: {
        alignSelf: 'flex-start',
        paddingHorizontal: appTheme.spacing.lg,
      },
      errorBox: {
        padding: appTheme.spacing.md,
        marginBottom: appTheme.spacing.sm,
        borderRadius: appTheme.radius.md,
        backgroundColor: appTheme.colors.dangerBg,
      },
      errorText: {
        color: appTheme.colors.danger,
        fontSize: appTheme.typography.sizes.sm,
        lineHeight: 19,
      },
      composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: appTheme.spacing.sm,
        padding: appTheme.spacing.sm,
        marginBottom: appTheme.spacing.lg,
        borderWidth: 1,
        borderColor: appTheme.colors.border,
        borderRadius: appTheme.radius.xl,
        backgroundColor: appTheme.colors.surfaceCard,
      },
      input: {
        flex: 1,
        maxHeight: 120,
        minHeight: 42,
        paddingHorizontal: appTheme.spacing.sm,
        paddingTop: appTheme.spacing.md,
        paddingBottom: appTheme.spacing.sm,
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.md,
      },
      sendButton: {
        width: 42,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: appTheme.radius.full,
        backgroundColor: appTheme.colors.primary.deep,
      },
      sendButtonDisabled: {
        backgroundColor: appTheme.colors.surface,
      },
      disclaimer: {
        paddingHorizontal: appTheme.spacing.md,
        paddingTop: appTheme.spacing.sm,
        color: appTheme.colors.textMuted,
        fontSize: appTheme.typography.sizes.xs,
        lineHeight: 16,
        textAlign: 'center',
      },
      lockedCard: {
        alignItems: 'center',
        padding: appTheme.spacing.xl,
        marginTop: appTheme.spacing.xl,
        borderRadius: appTheme.radius.lg,
        backgroundColor: appTheme.colors.surfaceCard,
      },
      lockedHeading: {
        marginTop: appTheme.spacing.md,
        color: appTheme.colors.text,
        fontSize: appTheme.typography.sizes.lg,
        fontWeight: '700',
        textAlign: 'center',
      },
      lockedDescription: {
        marginTop: appTheme.spacing.sm,
        color: appTheme.colors.textSecondary,
        fontSize: appTheme.typography.sizes.md,
        lineHeight: 21,
        textAlign: 'center',
      },
      upgradeButton: {
        minHeight: 46,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: appTheme.spacing.xl,
        marginTop: appTheme.spacing.lg,
        borderRadius: appTheme.radius.md,
        backgroundColor: appTheme.colors.primary.deep,
      },
      upgradeText: {
        color: appTheme.colors.buttonText,
        fontSize: appTheme.typography.sizes.md,
        fontWeight: '700',
      },
      loading: {
        paddingVertical: appTheme.spacing.xl,
      },
    })
  );

  useEffect(() => {
    let active = true;

    const restoreConversation = async () => {
      if (!token || !canUseAssistant) {
        setLoadingHistory(false);
        return;
      }

      setLoadingHistory(true);
      try {
        const storedSessionId = await storage.getItem(sessionStorageKey);
        if (!active || !storedSessionId) return;

        setSessionId(storedSessionId);
        const history = await apiGetAiChatHistory(storedSessionId, token);
        if (!active) return;

        const restoredMessages = history.messages.map((message, index) => ({
          id: message.id ?? `${storedSessionId}-${index}`,
          role: message.role === 'user' ? 'user' as const : 'assistant' as const,
          content: message.content,
        }));
        setMessages(restoredMessages);
        messageCount.current = restoredMessages.length;
      } catch (restoreError) {
        if (active) {
          setError(`Couldn't load your previous conversation: ${errorMessage(restoreError)}`);
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    };

    void restoreConversation();
    return () => {
      active = false;
    };
  }, [canUseAssistant, sessionStorageKey, token]);

  const sendMessage = async (value = input) => {
    const message = value.trim();
    if (!message || !token || sending || !canUseAssistant) return;

    const userMessage: ChatMessage = {
      id: `local-${++messageCount.current}`,
      role: 'user',
      content: message,
    };
    setMessages((current) => [...current, userMessage]);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const response = await apiSendAiAgentMessage(
        { message, ...(sessionId ? { sessionId } : {}) },
        token
      );
      if (!response.sessionId || !response.reply) {
        throw new Error('The assistant returned an incomplete response.');
      }

      setSessionId(response.sessionId);
      setMessages((current) => [
        ...current,
        {
          id: `local-${++messageCount.current}`,
          role: 'assistant',
          content: response.reply,
        },
      ]);

      try {
        await storage.setItem(sessionStorageKey, response.sessionId);
      } catch (storageError) {
        console.error('Failed to save AI assistant session:', storageError);
        setError('Your reply arrived, but this conversation could not be saved on this device.');
      }
    } catch (sendError) {
      setMessages((current) =>
        current.filter((item) => item.id !== userMessage.id)
      );
      setError(errorMessage(sendError));
      setInput(message);
    } finally {
      setSending(false);
    }
  };

  const startNewChat = async () => {
    setMessages([]);
    setSessionId(null);
    setError(null);
    messageCount.current = 0;
    try {
      await storage.deleteItem(sessionStorageKey);
    } catch (storageError) {
      console.error('Failed to clear AI assistant session:', storageError);
      setError('A new chat started, but the previous session could not be cleared from this device.');
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.messageRow, isUser && styles.messageRowUser]}>
        <View
          style={[
            styles.messageBubble,
            isUser ? styles.userBubble : styles.assistantBubble,
          ]}
        >
          {isUser ? (
            <Text style={styles.userMessage}>{item.content}</Text>
          ) : (
            <MarkdownMessage
              content={item.content}
              textStyle={styles.assistantMessage}
            />
          )}
        </View>
      </View>
    );
  };

  const welcome = (
    <View style={styles.welcome}>
      <View style={styles.welcomeIcon}>
        <IconSymbol
          name="sparkles"
          size={30}
          color={theme.colors.primary.deep}
        />
      </View>
      <Text style={styles.welcomeHeading}>How can I help today?</Text>
      <Text style={styles.welcomeDescription}>
        Ask a health question or get help preparing for a conversation with your
        care team.
      </Text>
      <View style={styles.promptList}>
        {SUGGESTED_PROMPTS.map((prompt) => (
          <Pressable
            key={prompt}
            accessibilityRole="button"
            disabled={sending}
            onPress={() => void sendMessage(prompt)}
            style={styles.prompt}
          >
            <Text style={styles.promptText}>{prompt}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
      >
        <View style={styles.content}>
          <View style={styles.toolbar}>
            <View style={styles.assistantIdentity}>
              <View style={styles.assistantIcon}>
                <IconSymbol
                  name="sparkles"
                  size={20}
                  color={theme.colors.primary.deep}
                />
              </View>
              <View>
                <Text style={styles.assistantName}>MedicPadi Assistant</Text>
                <Text style={styles.assistantStatus}>Here to help</Text>
              </View>
            </View>
            {canUseAssistant && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Start a new chat"
                disabled={sending || loadingHistory}
                onPress={() => void startNewChat()}
                style={styles.newChatButton}
              >
                <IconSymbol
                  name="plus"
                  size={15}
                  color={theme.colors.textSecondary}
                />
                <Text style={styles.newChatText}>New chat</Text>
              </TouchableOpacity>
            )}
          </View>

          {!canUseAssistant ? (
            <View style={styles.lockedCard}>
              <IconSymbol
                name="lock.fill"
                size={30}
                color={theme.colors.primary.deep}
              />
              <Text style={styles.lockedHeading}>Upgrade to use AI Assistant</Text>
              <Text style={styles.lockedDescription}>
                The AI Assistant is available with a Basic or Premium
                subscription.
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push('/subscription')}
                style={styles.upgradeButton}
              >
                <Text style={styles.upgradeText}>View plans</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
              {loadingHistory ? (
                <ActivityIndicator
                  style={styles.loading}
                  color={theme.colors.primary.deep}
                />
              ) : (
                <FlatList
                  ref={listRef}
                  data={messages}
                  renderItem={renderMessage}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={styles.listContent}
                  style={styles.list}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={welcome}
                  ListFooterComponent={
                    sending ? (
                      <View style={[styles.messageBubble, styles.typingBubble]}>
                        <ActivityIndicator
                          size="small"
                          color={theme.colors.primary.deep}
                        />
                      </View>
                    ) : null
                  }
                  onContentSizeChange={() =>
                    listRef.current?.scrollToEnd({ animated: true })
                  }
                  onLayout={() =>
                    listRef.current?.scrollToEnd({ animated: true })
                  }
                />
              )}
              <View style={styles.composer}>
                <TextInput
                  accessibilityLabel="Message the AI Assistant"
                  value={input}
                  onChangeText={setInput}
                  placeholder="Type your question..."
                  placeholderTextColor={theme.colors.textMuted}
                  multiline
                  maxLength={2000}
                  editable={!sending && !loadingHistory}
                  style={styles.input}
                  onSubmitEditing={() => void sendMessage()}
                  blurOnSubmit={false}
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                  disabled={!input.trim() || sending || loadingHistory}
                  onPress={() => void sendMessage()}
                  style={[
                    styles.sendButton,
                    (!input.trim() || sending || loadingHistory) &&
                      styles.sendButtonDisabled,
                  ]}
                >
                  {sending ? (
                    <ActivityIndicator color={theme.colors.buttonText} />
                  ) : (
                    <IconSymbol
                      name="paperplane.fill"
                      size={18}
                      color={
                        input.trim()
                          ? theme.colors.buttonText
                          : theme.colors.textMuted
                      }
                    />
                  )}
                </TouchableOpacity>
              </View>
              <Text style={styles.disclaimer}>
                AI responses are for general information only and are not a
                substitute for advice from a licensed healthcare professional.
              </Text>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
