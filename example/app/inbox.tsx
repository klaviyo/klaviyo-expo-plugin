import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  Klaviyo,
  InboxError,
  InboxErrorCode,
  type InboxMessage,
  type InboxMessageStateChange,
} from "klaviyo-react-native-sdk";
import { ExampleColors, useExampleTheme } from "../theme";

const PAGE_SIZE = 20;

function describeError(error: unknown): string {
  if (error instanceof InboxError) return `${error.name}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

/**
 * Mobile Inbox, using only the SDK's public inbox API: fetchPage, fetchUnreadCount, updateMessageState and
 * subscribe. A refresh reloads the first page; "Load more" follows the cursor from the page on screen.
 *
 * Needs `inboxEnabled: true` on both platforms in the plugin props (see app.config.js). Without it the
 * native module is not in the build and the first fetch rejects with INBOX_UNAVAILABLE.
 */
export default function InboxScreen() {
  const colors = useExampleTheme();
  const styles = createStyles(colors);

  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [unreadCount, setUnreadCount] = useState(0);
  const [available, setAvailable] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // A slow response must not overwrite a newer one.
  const latestRequest = useRef(0);
  // Set synchronously: a state flag only changes on the next render, so two quick presses on Load more could
  // both get past it and fetch the same cursor, and append the same messages twice.
  const isLoadingMore = useRef(false);

  const fail = useCallback((error: unknown) => {
    if (error instanceof InboxError && error.code === InboxErrorCode.Unavailable) {
      setAvailable(false);
      return;
    }
    setErrorMessage(describeError(error));
  }, []);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    setIsLoading(true);
    try {
      const [page, count] = await Promise.all([
        Klaviyo.fetchPage({ pageSize: PAGE_SIZE }),
        Klaviyo.fetchUnreadCount(),
      ]);
      if (request !== latestRequest.current) return;
      setMessages([...page.messages]);
      setNextCursor(page.nextCursor);
      setUnreadCount(count);
      setAvailable(true);
      setErrorMessage(null);
    } catch (error) {
      if (request === latestRequest.current) fail(error);
    } finally {
      if (request === latestRequest.current) setIsLoading(false);
    }
  }, [fail]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore.current) return;
    isLoadingMore.current = true;
    const request = latestRequest.current;
    setIsLoading(true);
    try {
      const page = await Klaviyo.fetchPage({ pageSize: PAGE_SIZE, cursor: nextCursor });
      if (request !== latestRequest.current) return;
      setMessages((current) => [...current, ...page.messages]);
      setNextCursor(page.nextCursor);
    } catch (error) {
      // A refresh that started meanwhile owns the error and loading state now.
      if (request === latestRequest.current) fail(error);
    } finally {
      isLoadingMore.current = false;
      if (request === latestRequest.current) setIsLoading(false);
    }
  }, [nextCursor, fail]);

  const changeState = useCallback(
    async (messageId: string, change: InboxMessageStateChange) => {
      try {
        await Klaviyo.updateMessageState(messageId, change);
        await refresh();
      } catch (error) {
        fail(error);
      }
    },
    [refresh, fail]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A push can be captured while the app is closed or in the background, so look again when it comes back.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  // The SDK signals a change when a message is captured, changed or cleared.
  useEffect(() => Klaviyo.subscribe(() => void refresh()), [refresh]);

  if (!available) {
    return (
      <View style={styles.container} testID="inbox_screen">
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">Inbox</Text>
          <Text style={styles.warning} testID="inbox_unavailable">
            The Mobile Inbox module is not included in this build. Set inboxEnabled to true for both platforms in
            the klaviyo-expo-plugin props, then run prebuild and rebuild.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="inbox_screen">
      <ScrollView contentContainerStyle={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Inbox</Text>
        <Text style={styles.summary} testID="inbox_unread_count">
          {unreadCount} unread · {messages.length} loaded
        </Text>
        {errorMessage ? (
          <Text style={styles.error} testID="inbox_error">{errorMessage}</Text>
        ) : null}

        <TouchableOpacity
          style={[styles.button, styles.fullWidthButton]}
          testID="inbox_refresh_button"
          accessibilityRole="button"
          accessibilityLabel="Refresh the inbox"
          onPress={() => void refresh()}
        >
          <Text style={styles.buttonText}>{isLoading ? "Loading…" : "Refresh"}</Text>
        </TouchableOpacity>

        {messages.length === 0 && !isLoading ? (
          <Text style={styles.empty} testID="inbox_empty">
            No messages yet. Set an API key on the Profile tab, then send a push to this device.
          </Text>
        ) : null}

        {messages.map((message) => (
          <View key={message.id} style={styles.row} testID={`inbox_message_${message.id}`}>
            <Text style={styles.rowTitle}>
              {message.state.isRead ? "" : "● "}
              {message.title ?? "(no title)"}
              {message.state.isArchived ? "  [archived]" : ""}
            </Text>
            {message.body ? <Text style={styles.rowBody}>{message.body}</Text> : null}
            <Text style={styles.rowMeta}>{new Date(message.sentAt).toLocaleString()}</Text>
            <View style={styles.rowActions}>
              <TouchableOpacity
                style={[styles.button, styles.smallButton]}
                testID={`inbox_read_toggle_${message.id}`}
                accessibilityRole="button"
                accessibilityLabel={message.state.isRead ? "Mark as unread" : "Mark as read"}
                onPress={() => void changeState(message.id, message.state.isRead ? "unread" : "read")}
              >
                <Text style={styles.buttonText}>{message.state.isRead ? "Mark unread" : "Mark read"}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.smallButton]}
                testID={`inbox_archive_toggle_${message.id}`}
                accessibilityRole="button"
                accessibilityLabel={message.state.isArchived ? "Unarchive" : "Archive"}
                onPress={() =>
                  void changeState(message.id, message.state.isArchived ? "unarchived" : "archived")
                }
              >
                <Text style={styles.buttonText}>{message.state.isArchived ? "Unarchive" : "Archive"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {nextCursor ? (
          <TouchableOpacity
            style={[styles.button, styles.fullWidthButton]}
            testID="inbox_load_more_button"
            accessibilityRole="button"
            accessibilityLabel="Load more messages"
            onPress={() => void loadMore()}
          >
            <Text style={styles.buttonText}>Load more</Text>
          </TouchableOpacity>
        ) : messages.length > 0 ? (
          <Text style={styles.empty} testID="inbox_end">End of inbox</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ExampleColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  section: {
    padding: 20,
    gap: 15,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "bold",
  },
  summary: {
    color: colors.secondaryText,
    fontSize: 14,
  },
  error: {
    color: colors.warningText,
    backgroundColor: colors.warningBackground,
    borderColor: colors.warningBorder,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  warning: {
    color: colors.warningText,
    backgroundColor: colors.warningBackground,
    borderColor: colors.warningBorder,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  empty: {
    color: colors.secondaryText,
    fontSize: 14,
  },
  row: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  rowBody: {
    color: colors.text,
    fontSize: 14,
  },
  rowMeta: {
    color: colors.secondaryText,
    fontSize: 12,
  },
  rowActions: {
    flexDirection: "row",
    gap: 10,
  },
  button: {
    backgroundColor: colors.button,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  fullWidthButton: {
    width: "100%",
  },
  smallButton: {
    flex: 1,
    paddingHorizontal: 10,
  },
  buttonText: {
    color: colors.onButton,
    fontSize: 16,
    fontWeight: "bold",
  },
});
