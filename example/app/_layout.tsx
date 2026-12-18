import React, { useEffect } from 'react';
import { StyleSheet, Platform, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Klaviyo } from 'klaviyo-react-native-sdk';
import { BuildInfoButton } from '../components/BuildInfoModal';
import { ExampleColors, useExampleTheme } from '../theme';
import { StatusBar } from 'expo-status-bar';

const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND-NOTIFICATION-TASK';

// Define the background task
TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async ({ data, error, executionInfo }) => {
  console.log('Received a notification in background task!', {
    data,
    error,
    executionInfo
  });

  if (error) {
    console.error('Error in background notification task:', error);
    return;
  }

  if (data) {
    const notification = (data as any).notification;
    const aps = notification?.request?.content?.data?.aps as Record<string, unknown> | undefined;
    const isSilentPush = aps?.contentAvailable === 1 && aps?.alert == null;

    if (isSilentPush) {
      // True silent push — no visible notification was shown. Add any background
      // processing logic here, e.g. prefetch content or sync state.
      console.log('Background task: true silent push received (content-available=1, no alert)');
    } else {
      // Standard push with content-available — a visible notification was shown and
      // iOS also woke the app for background fetch. Add any background processing
      // logic here, e.g. cache media or update local data before the user taps.
      console.log('Background task: standard push with content-available received (alert was shown)');
    }

    const notificationData = {
      ...data,
      receivedAt: new Date().toISOString(),
      isBackground: true
    };
    global.lastBackgroundNotification = notificationData;
    console.log('Stored background notification:', notificationData);
  }
});

// Helper function to check for new background notifications
export const checkForBackgroundNotifications = () => {
  if (global.lastBackgroundNotification) {
    console.log('Found background notification:', global.lastBackgroundNotification);
    return global.lastBackgroundNotification;
  }
  return null;
};

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // A push is only a true silent push if content-available=1 AND there is no visible
    // alert content. A standard push can also carry content-available=1 to request a
    // background fetch — that is NOT a silent push and should still show an alert.
    const aps = notification.request.content.data?.aps as Record<string, unknown> | undefined;
    const isSilentPush = aps?.contentAvailable === 1 && aps?.alert == null;
    
    console.log('Notification received:', {
      isSilentPush,
      data: notification.request.content.data
    });

    // For silent notifications, we don't want to show an alert
    if (isSilentPush) {
      return {
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    }

    // For regular notifications, show alert and play sound
    return {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    };
  },
});

// Helper function to handle deeplink URLs from notifications
const handleDeeplink = (notification: Notifications.Notification | Notifications.NotificationResponse) => {
  const request = 'notification' in notification 
    ? notification.notification.request 
    : notification.request;

  const deeplinkUrl = Platform.OS === 'ios'
    ? (request.trigger as any)?.payload?.url
    : request.content.data?.url;

  if (deeplinkUrl) {
    console.log('Opening deeplink URL:', deeplinkUrl);
    Linking.openURL(deeplinkUrl);
  }
};

export default function AppLayout() {
  const colors = useExampleTheme();
  const styles = createStyles(colors);

  useEffect(() => {
    // Initialize Klaviyo from stored API key
    const initializeKlaviyo = async () => {
      try {
        const storedApiKey = await AsyncStorage.getItem('klaviyoApiKey');
        if (storedApiKey && storedApiKey.length === 6) {
          console.log('Initializing Klaviyo with stored API key:', storedApiKey);
          Klaviyo.initialize(storedApiKey);
        }
      } catch (error) {
        console.error('Error initializing Klaviyo from storage:', error);
      }
    };

    initializeKlaviyo();

    // Register the background task
    Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK);

    // Foreground notification listener
    console.log('Setting up foreground notification listener');
    const foregroundSubscription = Notifications.addNotificationReceivedListener(notification => {
      const aps = notification.request.content.data?.aps as Record<string, unknown> | undefined;
      const isSilentPush = aps?.contentAvailable === 1 && aps?.alert == null;
      
      console.log('Received foreground notification:', JSON.stringify({
        actionIdentifier: 'foreground',
        isSilentPush,
        notification: {
          request: {
            trigger: notification.request.trigger,
            content: {
              title: notification.request.content.title,
              body: notification.request.content.body,
              data: notification.request.content.data
            },
            identifier: notification.request.identifier
          },
          date: notification.date
        }
      }, null, 2));

      // Store the notification in the app's state
      if (isSilentPush) {
        Alert.alert('Silent Push (Foreground)', 'content-available=1, no alert payload.');
        // Store the notification data globally
        global.lastBackgroundNotification = {
          ...notification.request.content.data,
          receivedAt: new Date().toISOString()
        };
      } else if (aps?.contentAvailable === 1) {
        Alert.alert('Standard Push + content-available (Foreground)', 'content-available=1 WITH alert payload.');
      }
    });

    // Background/Quit notification listener
    console.log('Setting up background notification listener');
    const backgroundSubscription = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('Received background notification response:', JSON.stringify({
        actionIdentifier: response.actionIdentifier,
        notification: {
          request: {
            trigger: response.notification.request.trigger,
            content: {
              title: response.notification.request.content.title,
              body: response.notification.request.content.body,
              data: response.notification.request.content.data
            },
            identifier: response.notification.request.identifier
          },
          date: response.notification.date
        }
      }, null, 2));

      handleDeeplink(response);
    });

    // Cleanup listeners on unmount
    return () => {
      console.log('Removing notification listeners');
      foregroundSubscription.remove();
      backgroundSubscription.remove();
    };
    
  }, []);

  return (
    <>
    <StatusBar style="auto" />
    <Tabs
      screenOptions={{
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.secondaryText,
        tabBarStyle: styles.tabBar,
        headerStyle: styles.header,
        headerTitleStyle: styles.headerTitle,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Profile',
          tabBarButtonTestID: 'profile_tab',
          headerRight: () => <BuildInfoButton />,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="forms"
        options={{
          title: 'Forms',
          tabBarButtonTestID: 'forms_tab',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="document-text" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="push"
        options={{
          title: 'Push',
          tabBarButtonTestID: 'push_tab',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="notifications" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Inbox',
          tabBarButtonTestID: 'inbox_tab',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mail" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="geofencing"
        options={{
          title: 'Geofencing',
          tabBarButtonTestID: 'geofencing_tab',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="location" size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
    </>
  );
}

const createStyles = (colors: ExampleColors) => StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
});
