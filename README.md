# klaviyo-expo-plugin
## Contents

- [klaviyo-expo-plugin](#klaviyo-expo-plugin)
  - [Introduction](#introduction)
  - [Requirements](#requirements)
    - [Expo](#expo)
    - [Android](#android)
    - [iOS](#ios)
  - [Installation](#installation)
  - [Configuration](#configuration)
    - [Plugin props](#plugin-props)
    - [Required config values](#required-config-values)
  - [Native iOS SDK source](#native-ios-sdk-source)
  - [Universal Links](#universal-links)
    - [iOS Setup](#ios-setup)
    - [Android Setup](#android-setup)
    - [React Native Code](#react-native-code)
  - [Geofencing](#geofencing)
    - [Configuration](#geofencing-configuration)
    - [Requesting Permissions](#requesting-permissions)
  - [In-App Forms](#in-app-forms)
    - [Personalized Forms](#personalized-forms)
  - [Mobile Inbox](#mobile-inbox)
  - [Example app](#example-app)
  - [Troubleshooting](#troubleshooting)
  - [License](#license)

## Introduction

The Klaviyo Expo plugin is a configuration plugin for Expo that automates the integration of Klaviyo's native SDKs into your Expo project. This plugin handles all the necessary native code modifications required for Klaviyo functionality, eliminating the need for manual native code changes.

The plugin is designed to work with the [klaviyo-react-native-sdk](https://github.com/klaviyo/klaviyo-react-native-sdk) and automates the setup of:

- Push notification open tracking
- Rich push notification support
- Badge count management (iOS)
- Key:value pair data reading
- Notification service extension setup (iOS)
- Icon / color notification configuration (Android)
- Universal links / App links support

> **Upgrading from an earlier version?** See the [Migration Guide](./MIGRATION_GUIDE.md) for breaking
> changes and the steps to move between versions.

## Requirements

### Expo

- Your Expo app needs to be run as a [development build](https://docs.expo.dev/develop/development-builds/introduction/). This plugin will not work in Expo Go.
- **Supported: Expo SDK 54 through 58.** That matches Expo's own documented support window. SDK 57 is the primary target.
- SDK 52 and 53 are covered by CI and did build and launch in testing, but are **not** a support commitment. Expo no longer documents them.
- The `expo` peer range is `*`, following [Expo's guidance for library authors](https://docs.expo.dev/modules/existing-library/). npm will therefore not block installation on any SDK. **The table below is the support statement, not the peer range.** On an older unsupported SDK the plugin prints a warning during `expo prebuild`. There is no upper ceiling, so a newer SDK never warns.

| Expo SDK | Status | Evidence |
| --- | --- | --- |
| `49.x` and older | **Not supported** | Builds, but push silently never works. See below |
| `50.x` | **Not supported** | Android build impossible. See below |
| `51.x` | **Not supported** | Android build impossible. See below |
| `52.0.x` | Tested, not supported | Compiled and launched, iOS + Android |
| `53.0.x` | Tested, not supported | Compiled and launched, iOS + Android |
| `54.0.x` | **Supported** | Compiled and launched, iOS + Android |
| `55.0.x` | **Supported** | Compiled and launched, iOS + Android |
| `56.0.x` | **Supported** | Compiled and launched, iOS + Android |
| `57.0.x` | **Supported** (primary target) | Compiled and launched, iOS + Android |
| `58.x` | **Supported** | Compiled and launched, iOS + Android |

> **Why older SDKs are unsupported.** **SDK 50 and 51:** `klaviyo-react-native-sdk` pulls `klaviyo-android-sdk`, which strictly requires `androidx.core` 1.16.0. That needs compileSdk 35 and Android Gradle Plugin 8.6, while SDK 50 and 51 ship compileSdk 34 and AGP 8.1 to 8.2. No Android build is possible on those SDKs, and no plugin setting avoids it. **SDK 49 and older:** Expo autolinking in those versions does not understand the `apple` platform key this plugin uses, so its native iOS module is dropped without any error. Prebuild succeeds and the app builds, but push notification handling is never installed. Use SDK 54 or newer.

> **Note on Expo 56 and iOS deployment targets.** `expo-modules-core` raised its iOS deployment target to 16.4 in 56.0.0. The `reconcile_expo_module_deployment_targets` step that lifts this plugin's pod to match arrived in `expo-modules-autolinking` 56.0.13. Every `expo@56.0.x` release depends on that package with a range that resolves to the newest 56.0.x, so a normal install already has the fix. If your lockfile pins `expo-modules-autolinking` at 56.0.12 or lower, run `npm update expo-modules-autolinking`.

### Android

- `minSdkVersion` of `24+`
- `compileSdkVersion` of `35+`

The `compileSdk` floor is `35`, not `36`: this plugin sets no `compileSdk` itself, and the binding
constraint is `androidx.core` 1.16.0 (pulled in by `klaviyo-android-sdk` via
`klaviyo-react-native-sdk`), which requires `35`. That is also why Expo SDK 50 and 51 cannot work -
they ship `34`. Expo SDK 57 defaults to `36`, so a normal install is already above the floor; `35` is
stated here so a working project on `35` is not told it is unsupported.

### iOS

- Minimum Deployment Target `15.1+` (the floor declared by the plugin's pod). Expo SDK 56 and later require an app deployment target of `16.4`
- Apple Push Notification Service (APNs) set up
- CocoaPods. The plugin adds the Klaviyo `Specs/` source to your Podfile for you (see [Native iOS SDK source](#native-ios-sdk-source)).

> **⚠️ Important Note for Federated Apple Developer Accounts:** If you're using a federated Apple Developer account, you'll need to provide an ASC API token with Admin access. While Expo supports federated accounts through ASC API tokens, the EAS CLI cannot directly log into federated accounts for credential management. See [Expo's documentation on federated accounts](https://docs.expo.dev/app-signing/apple-developer-program-roles-and-permissions/#federated-apple-developer-accounts) for more details.

## Installation

1. Install the plugin in your Expo project. You need both `klaviyo-react-native-sdk` and `klaviyo-expo-plugin` for full functionality:

```sh
npm install klaviyo-react-native-sdk
npx expo install klaviyo-expo-plugin
```

The plugin declares `klaviyo-react-native-sdk` `^2.5.0` as a peer dependency. npm 7+ fails the install with `ERESOLVE` when your installed version is outside that range, and installs a matching version if it is missing. Yarn and pnpm print a peer dependency warning instead.

2. Add the plugin to your `app.json` or `app.config.js`:

```json
{
  "expo": {
    "plugins": [
        //... other plugins
      [
        "klaviyo-expo-plugin",
        {
          "android": {
            "logLevel": 1,
            "automaticPushOpenTracking": true,
            "notificationIconFilePath": "./your/notification/icon/path.png",
            "notificationColor": "#00FF00"
          },
          "ios": {
            "badgeAutoclearing": true,
            "codeSigningStyle": "Automatic",
            "devTeam": undefined // your devTeam ID here
          }
        }
      ]
    ]
  }
}
```

3. Run a `prebuild` to apply the Expo plugin to your project:

```bash
npx expo prebuild
```

> **⚠️ `prebuild` changed in Expo SDK 57.** From SDK 57, `npx expo prebuild` erases the `ios/` and `android/` folders and generates them again on every run. It preserves nothing. Not gitignored files, not `Pods/`, not your `.xcworkspace`. If you keep anything in those folders that the plugin does not generate, use `--no-clean` for the previous additive behavior:
>
> ```bash
> npx expo prebuild --no-clean
> ```
>

4. (optional) We recommend using the `expo-notifications` library for push permissions, token retrieval, and reading push content. Check out our `/example` project for some ideas on how to use this.

## Configuration

#### Plugin props

| Plugin prop | Type | Required | Description |
|-------------|------|----|-------------|
| `android.logLevel` | int | optional | Sets the logging level for the Klaviyo Android SDK. Default: `1` (DEBUG). Values: `0` (NONE), `1` (VERBOSE), `2` (DEBUG), `3` (INFO), `4` (WARNING), `5` (ERROR), `6` (ASSERT) |
| `android.notificationIconFilePath` | string | optional | Path to the notification icon file. Should be a white, transparent PNG. Default: none specified. Note that you should set this instead of `expo-notifications`, as they can conflict with each other. |
| `android.notificationColor` | string | optional | Hex color for notification accent. Must be a valid hex value, e.g., `"#FF0000"` Default: `undefined` |
| `android.geofencingEnabled` | boolean | optional | Controls whether the full location module (with geofencing and permissions) is included. When `false`, only the lightweight location-core module is included (no location permissions). Sets the `klaviyoIncludeLocation` gradle property. Default: `false` |
| `android.formsEnabled` | boolean | optional | Controls whether the full forms module (in-app forms rendering with WebView) is included. When `false`, only the lightweight forms-core module is included. Sets the `klaviyoIncludeForms` gradle property. Default: `true` |
| `android.inboxEnabled` | boolean | optional | Includes the Mobile Inbox module, which stores Klaviyo pushes on the device for your app to show. Requires `klaviyo-react-native-sdk` 2.9.0 or higher, older versions ignore it. Sets the `klaviyoIncludeInbox` gradle property. Default: `false` |
| `android.automaticPushOpenTracking` | boolean | optional | Tracks notification opens automatically. Set to `false` to opt out and call `Klaviyo.handlePush(intent)` yourself. Default: `true` |
| `android.automaticPushTokenForwarding` | boolean | optional | Forwards the FCM push token to Klaviyo. Leaving this unset keeps the native SDK's default (forwards a token only when FCM delivers one); set to `true` to additionally fetch the token at init/foreground, or `false` to disable forwarding entirely. Default: unset |
| `ios.badgeAutoclearing` | boolean | optional | Enables automatic badge count clearing when app is opened. Default: `true` |
|`ios.codeSigningStyle`| string | optional | Declares management style for Code Signing Identity, Entitlements, and Provisioning Profile handled through XCode. Must be either "Manual" or "Automatic". Default: `"Automatic"`. Note: We highly recommend using the automatic signing style. If you select manual, you may need to go into your [developer.apple.com](https://developer.apple.com/) console and import the appropriate files and enable capabilities yourself.|
|`ios.devTeam`| string | optional| The 10-digit alphanumeric Apple Development Team ID associated with the necessary signing capabilities, provisioning profile, etc. Format: "XXXXXXXXXX" Default: `undefined`|
|`ios.geofencingEnabled`| boolean | optional | Enables geofencing/location tracking support. When `true`, injects the necessary dependencies to set up registering for geofencing on app launch. When `false`, sets the `KLAVIYO_INCLUDE_LOCATION` Podfile ENV var to exclude the KlaviyoLocation pod. See [Geofencing](#geofencing) below. Default: `false` (geofencing disabled)|
|`ios.formsEnabled`| boolean | optional | Controls whether the full forms module (in-app forms rendering with WebView) is included on iOS. When `false`, sets the `KLAVIYO_INCLUDE_FORMS` Podfile ENV var to exclude the module. Default: `true`|
|`ios.inboxEnabled`| boolean | optional | Includes the Mobile Inbox module, which stores Klaviyo pushes on the device for your app to show. Requires `klaviyo-react-native-sdk` 2.9.0 or higher, older versions ignore it. Sets the `KLAVIYO_INCLUDE_INBOX` Podfile ENV var. iOS captures each push in the Notification Service Extension, so this needs `ios.includeNotificationServiceExtension` to stay `true` (the plugin warns if it is `false`). Default: `false`|
|`ios.includeNotificationServiceExtension`| boolean | optional | Controls whether the Notification Service Extension (NSE) target is automatically set up. Set to `false` if you already have an NSE (e.g., from another SDK) to prevent conflicts — iOS only executes one NSE per app. Default: `true`|
|`ios.automaticPushTokenForwarding`| boolean | optional | Forwards the APNs push token to Klaviyo automatically. Opt-in, because on iOS this relies on app-delegate swizzling. When `false`, call `Klaviyo.setPushToken(...)` yourself. Default: `false` |

> **⚠️ Important:** The two `android.automaticPush*` props require `klaviyo-react-native-sdk` version
> **2.5.0 or higher**, which bundles the native Android SDK that reads them. On older versions the
> generated manifest flags are ignored: opens are not tracked (the `MainActivity` code generation that
> used to do this was removed in v1.0.0), and setting either prop to `false` does not opt you out.
> Make sure you have the correct version installed:
> ```bash
> npm install klaviyo-react-native-sdk@^2.5.0
> ```

**Note:** unlike `automaticPushOpenTracking`, this plugin does not inject a default value for
`automaticPushTokenForwarding` — omitting it leaves the manifest flag unset, which forwards a token
reactively (whenever FCM delivers one) but does not fetch proactively at startup. Set this prop to
`true` if you want the SDK to also fetch the token at initialize/foreground.

iOS push opens are tracked automatically and need no configuration, which is why there is no
`ios.automaticPushOpenTracking` prop.

Note: If you do not need to specify any of these for your project, it will use the defaults defined here. If you do not specify any of these props, you can add the plugin without additional arguments:
```
{
  "expo": {
    "plugins": [
        //... other plugins
        "klaviyo-expo-plugin"
    ]
  }
}
```

#### Debug mode

If you'd like to see debug logs of your prebuild, add the following to your build command:

```bash
EXPO_DEBUG=true npx expo prebuild

EXPO_DEBUG=true npx expo run:platform
```

Please attach these to any build issues you have to help the team debug.

### Required config values

In your configuration file, set the following:

| Property | Details |
|----------|---------|
| `version` | Your app version. Used by the plugin for `CFBundleShortVersionString` and `MARKETING_VERSION` on iOS. Format: `"X.X.X"` (e.g. `"1.0"` or `"2.3.1"`). Default: `"1.0"` if not set. |
| `ios.buildNumber` | Build number for your iOS app. Used by the plugin for `CFBundleVersion` and `CURRENT_PROJECT_VERSION`. Format: `"42"`. Default: `"1"` if not set. |
| `ios.bundleIdentifier` | Bundle identifier for your iOS app. Format: `"com.companyname.appname"` |
| `ios.infoPlist.UIBackgroundModes` | set this to `["remote-notification"]` to ensure you can receive background push notifications |
| `android.package` | Package name for your Android app. Format: `"com.companyname.appname"` |

These values are used in various native configuration files and must be properly set for the plugin to work correctly.

In addition, this plugin adds a `KlaviyoNotificationServiceExtension` target to support Notification Service Extension capabilities on iOS and utilizes [app groups](https://developer.apple.com/documentation/Xcode/configuring-app-groups) to sync and share data across the Klaviyo SDK modules. To support this added target and app group in your Expo configuration file, add:

```
"appExtensions": [
  {
    "targetName": "KlaviyoNotificationServiceExtension",
    "bundleIdentifier": "{YOUR_BUNDLE_ID}.KlaviyoNotificationServiceExtension",
    "entitlements": {
      "com.apple.security.application-groups": ["group.{YOUR_BUNDLE_ID}.KlaviyoNotificationServiceExtension.shared"]
    }
  }
]
```
to the `extra.eas.build.experimental.ios` body of your app config where `{YOUR_BUNDLE_ID}` is your own app's bundle id. (See [our example](https://github.com/klaviyo/klaviyo-expo-plugin/blob/d00e12aca1b4c077a9803f4d0c62d2b2e174ce79/example/app.json#L62-L82) app config.)

## Native iOS SDK source

<!-- Legacy CocoaPods path, removed at the May 2027 sunset (MAGE-1879). Grep MAGE-1879 for the other pieces. -->

CocoaPods trunk is read-only, so native iOS SDK releases after 5.6.0 are served from the `Specs/` folder of the [klaviyo-swift-sdk](https://github.com/klaviyo/klaviyo-swift-sdk) repository, as a CocoaPods source, until the May 2027 release.

You usually don't need to do anything. When you run `npx expo prebuild` and your installed `klaviyo-react-native-sdk` pins a native iOS SDK newer than 5.6.0, the plugin writes this block at the top of `ios/Podfile`:

```ruby
# @klaviyo-legacy-pods begin
source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'
source 'https://cdn.cocoapods.org/'
# @klaviyo-legacy-pods end
```

- Keep both lines. The second keeps CocoaPods trunk for your other pods. If your Podfile already declares `source` lines, the plugin adds only the Klaviyo line, above yours, and leaves yours as they are.
- Running `prebuild` again replaces the block, so edit your Podfile outside the markers. If you manage `ios/Podfile` yourself and don't run prebuild, add the same lines to the top of your Podfile.
- The plugin pins `pod 'KlaviyoSwiftExtension'` to the exact native version your `klaviyo-react-native-sdk` pins, so the extension and the app run the same version. Run prebuild again after you upgrade the RN SDK. A `pod 'KlaviyoSwiftExtension'` line you set yourself is left as it is.
- If `pod install` can't find a version that was published recently, your local copy of the source is out of date. Run `pod install --repo-update`.
- Do not set `KLAVIYO_NATIVE_VIA_SPM` in an Expo app. The RN SDK's Swift Package Manager opt-in can't be shared with this plugin's module yet.

## Universal Links

Universal Links (iOS) and App Links (Android) allow you to navigate to a particular page within your app when users tap on links from outside your app, such as from emails, websites, or push notifications. Klaviyo uses universal links for click tracking in email campaigns, allowing you to track user engagement while seamlessly directing them to your app.

The Klaviyo SDK provides the `handleUniversalTrackingLink()` method to automatically handle click tracking for Klaviyo universal links and redirect users to the intended destination within your app.

> **⚠️ Important:** Universal link tracking requires `klaviyo-react-native-sdk` version **2.1.0 or higher**. Make sure you have the correct version installed:
> ```bash
> npm install klaviyo-react-native-sdk@^2.1.0
> ```

### iOS Setup

To enable universal links on iOS, you need to configure Associated Domains in your app configuration:

1. Add the `associatedDomains` array to your `ios` configuration in `app.json`:

```json
{
  "expo": {
    "ios": {
      "bundleIdentifier": "com.yourcompany.yourapp",
      "associatedDomains": [
        "applinks:trk.your-domain.com"
      ]
    }
  }
}
```

2. Verify domain ownership by hosting an `apple-app-site-association` file on your domain. This file must be accessible at `https://trk.your-domain.com/.well-known/apple-app-site-association` or `https://trk.your-domain.com/apple-app-site-association`.

For more details on setting up Associated Domains, see [Apple's documentation](https://developer.apple.com/documentation/xcode/supporting-associated-domains).

### Android Setup

To enable App Links on Android, you need to configure intent filters in your app configuration:

1. Add intent filters to your `android` configuration in `app.json`:

```json
{
  "expo": {
    "android": {
      "package": "com.yourcompany.yourapp",
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [
            {
              "scheme": "https",
              "host": "trk.your-domain.com",
              "pathPrefix": "/u"
            }
          ],
          "category": ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  }
}
```

2. Verify domain ownership by hosting a Digital Asset Links JSON file on your domain. This file must be accessible at `https://trk.your-domain.com/.well-known/assetlinks.json`.

For more details on setting up Android App Links, see [Android's documentation](https://developer.android.com/training/app-links).

### React Native Code

In your React Native code, use Expo's `expo-linking` library to handle both universal links and custom deep links:

```typescript
import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { Klaviyo } from 'klaviyo-react-native-sdk';

export default function App() {
  useEffect(() => {
    const handleUrl = (url: string) => {
      // Check if this is a Klaviyo universal tracking link
      if (Klaviyo.handleUniversalTrackingLink(url)) {
        // Klaviyo SDK is handling the tracking link
        // It will track the click and redirect to the destination URL
        console.log('Klaviyo tracking link processed:', url);
        return;
      }

      // Handle other deep links in your app (both custom schemes and universal links)
      // This will be called after Klaviyo redirects from the tracking link to your destination
      console.log('Navigating to destination:', url);
      // Add your navigation logic here (e.g., using React Navigation)
    };

    // Handle the initial URL if the app was opened with a link
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleUrl(url);
      }
    });

    // Listen for deep link events while the app is running
    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleUrl(url);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Rest of your app code
  return (
    // Your app components
  );
}
```

**How it works:**

1. When a user taps a Klaviyo tracking link (format: `https://trk.your-domain.com/u/...`), your app opens
2. The `handleUrl` function receives the URL
3. `Klaviyo.handleUniversalTrackingLink()` checks if it's a Klaviyo tracking link:
   - If **true**: The SDK tracks the click event and resolves the tracking link to its destination URL, which triggers another call to `handleUrl` with the destination
   - If **false**: The URL is not a Klaviyo tracking link, so you should handle it as a regular deep link
4. Your app navigates to the appropriate screen based on the destination URL

For more information on deep linking with Expo, see [Expo's Linking documentation](https://docs.expo.dev/guides/linking/).

## Geofencing

Geofencing enables location-based marketing by allowing Klaviyo to trigger events when users enter or exit specific geographic regions.

### Configuration

To enable geofencing support, add the `geofencingEnabled` property to your plugin props:

```json
{
  "expo": {
    "plugins": [
      [
        "klaviyo-expo-plugin",
        {
          "android": {
            "geofencingEnabled": true
          },
          "ios": {
            "geofencingEnabled": true
          }
        }
      ]
    ]
  }
}
```

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `ios.geofencingEnabled` | boolean | optional | Enables geofencing support on iOS. When `true`, injects the necessary dependencies to set up registering for geofencing on app launch. Default: `false` |
| `android.geofencingEnabled` | boolean | optional | Enables geofencing support on Android. When `true`, includes the full location module with geofencing and location permissions. When `false`, only the lightweight location-core module is included. Default: `false` |

When geofencing is enabled on iOS, the plugin will:
- Import `KlaviyoLocation` and call `KlaviyoSDK().registerGeofencing()` in the app delegate
- Add `location` to `UIBackgroundModes` in Info.plist

When geofencing is disabled on iOS (default), the plugin sets the `KLAVIYO_INCLUDE_LOCATION` Podfile ENV var to `'false'`, which tells the RN SDK's podspec to exclude the KlaviyoLocation pod dependency.

When geofencing is enabled on Android, the plugin will:
- Set the `klaviyoIncludeLocation` gradle property to `true`, which includes the full location module with geofencing support and location permissions

### iOS location purpose strings (required)

The plugin does not write any `NSLocation*UsageDescription` keys, so you can word them for your app. With `ios.geofencingEnabled` set to `true`, your `Info.plist` must contain both of these:

| Key | Shown when |
|-----|------------|
| `NSLocationWhenInUseUsageDescription` | The app asks for foreground ("While Using the App") location access |
| `NSLocationAlwaysAndWhenInUseUsageDescription` | The app asks for background ("Always") location access, which geofencing needs |

iOS terminates the app when it requests location permission and the matching key is missing, and App Store review rejects builds with missing or vague purpose strings.

Set the strings through the `expo-location` config plugin. `expo-location` is an optional peer dependency of this plugin, so npm does not install it for you. Install it first with `npx expo install expo-location`, then list it in `plugins` next to `klaviyo-expo-plugin`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-location",
        {
          "locationWhenInUsePermission": "We use your location to show offers for stores near you.",
          "locationAlwaysAndWhenInUsePermission": "We use your location in the background to notify you about offers when you are near one of our stores."
        }
      ],
      [
        "klaviyo-expo-plugin",
        {
          "ios": {
            "geofencingEnabled": true
          }
        }
      ]
    ]
  }
}
```

If `expo-location` is installed but not listed in `plugins`, Expo still applies its config plugin with a generic default string ("Allow $(PRODUCT_NAME) to access your location"). Replace it with text that explains how your app uses location.

If you don't use `expo-location`, set the keys directly with `ios.infoPlist`:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSLocationWhenInUseUsageDescription": "We use your location to show offers for stores near you.",
        "NSLocationAlwaysAndWhenInUseUsageDescription": "We use your location in the background to notify you about offers when you are near one of our stores."
      }
    }
  }
}
```

Run `npx expo prebuild` again after you change either one. On Expo SDK 57 and later this erases and regenerates the `ios/` and `android/` folders, so add `--no-clean` if you keep native changes there that the plugin does not generate (see [Installation](#installation)).

### Requesting Permissions

Users must grant location permissions at runtime. We recommend using `expo-location` (see docs [here](https://docs.expo.dev/versions/latest/sdk/location/)) to request permissions:

```typescript
import * as Location from 'expo-location';

async function requestLocationPermissions() {
  // First request foreground permission
  const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
  
  if (foregroundStatus !== 'granted') {
    console.log('Foreground location permission denied');
    return;
  }

  // Then request background permission for geofencing
  const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
  
  if (backgroundStatus !== 'granted') {
    console.log('Background location permission denied');
    return;
  }

  console.log('Location permissions granted for geofencing');
}
```

See the example app for a complete implementation.

## In-App Forms

By default, the full forms module is included on both platforms, which enables in-app form rendering via WebView. If your app does not use Klaviyo in-app forms, you can exclude the full module to reduce your app size:

```json
{
  "expo": {
    "plugins": [
      [
        "klaviyo-expo-plugin",
        {
          "android": {
            "formsEnabled": false
          },
          "ios": {
            "formsEnabled": false
          }
        }
      ]
    ]
  }
}
```

When disabled on Android, only the lightweight `forms-core` module is included. On iOS, the `KLAVIYO_INCLUDE_FORMS` Podfile ENV var is set to `'false'`, which tells the RN SDK's podspec to exclude the KlaviyoForms pod dependency. The SDK will still function normally on both platforms, but any calls to forms APIs will no-op gracefully.

### Personalized Forms

> Personalized forms require `klaviyo-react-native-sdk` `2.6.0` or later (native Android SDK `4.6.0` and iOS SDK `5.5.0`).

Personalized In-App Forms show content from the signed-in user's Klaviyo profile. Your app proves who the user is with a JSON Web Token (JWT).

To set up personalization, see [Set up authentication for dynamic content in forms](https://developers.klaviyo.com/en/docs/set_up_authentication_for_dynamic_content_in_forms) for the OAuth and token endpoint setup, and [How to add dynamic content to a form](https://help.klaviyo.com/hc/en-us/articles/60520185362971) for building the form.

The plugin needs no extra props for personalization. Keep `formsEnabled` at its default (`true`), then register a token provider with the React Native SDK after initializing it:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.registerAuthTokenProvider(async () => {
  // Replace with your own call. Apply a timeout to the request.
  return await authService.fetchKlaviyoJWT();
});
```

On logout, call `Klaviyo.resetProfile()`. For the provider requirements, see the [React Native SDK's Personalized Forms Authentication documentation](https://github.com/klaviyo/klaviyo-react-native-sdk#personalized-forms-authentication). The [example app](./example/README.md#personalized-forms-with-a-pasted-jwt) has a pasted-JWT demo.

## Mobile Inbox

Mobile Inbox keeps the Klaviyo pushes delivered to a device in an on-device inbox, so your app can show them in its own UI. It is not included by default. To turn it on, set `inboxEnabled` for each platform you ship, then run prebuild again:

```json
{
  "expo": {
    "plugins": [
      [
        "klaviyo-expo-plugin",
        {
          "android": {
            "inboxEnabled": true
          },
          "ios": {
            "inboxEnabled": true
          }
        }
      ]
    ]
  }
}
```

On Android the plugin sets the `klaviyoIncludeInbox` gradle property, and nothing more is needed. On iOS the plugin sets the `KLAVIYO_INCLUDE_INBOX` Podfile ENV var and adds the `KlaviyoInboxExtension` pod to the Notification Service Extension it generates, whose code stores each push. That needs `ios.includeNotificationServiceExtension` to stay `true`. If you use your own extension instead, follow the iOS setup in the [React Native SDK's Mobile Inbox documentation](https://github.com/klaviyo/klaviyo-react-native-sdk#mobile-inbox) to add the capture call yourself.

For fetching messages, updating their state and observing changes, see the [React Native SDK's Mobile Inbox documentation](https://github.com/klaviyo/klaviyo-react-native-sdk#mobile-inbox). The example app has an Inbox tab that shows a minimal implementation.

## Example app

We created an example app to show how to use this plugin in coordination with the `klaviyo-react-native-sdk`. Set this up and run based on whichever platform you'd like to test on:

```sh
// from repo directory
cd example
npm run clean-android // for android
npm run clean-ios // for ios
npm run reset-all // deletes node modules and built folders
```

## Troubleshooting

Common issues and solutions:

1. **Push Notifications Not Working**
   - Verify FCM/APNs setup
   - Check notification permissions
   - Ensure proper configuration in app.json
      - You may need to add the `aps-environment` to your `ios.entitlements` in your app config if it is not there already
        ```
        ios: {
          entitlements: {
          'aps-environment': 'development', // or 'production'
          // ... other entitlements
          }
        }
        ```

2. **Deep Links / Universal Links Not Working**
   - **Custom URL schemes**: Verify URL scheme configuration in your app.json
   - **Universal Links (iOS)**:
     - Verify `associatedDomains` is configured correctly in your app.json
     - Ensure your `apple-app-site-association` file is properly hosted and accessible
     - Test the domain verification using Apple's [app-site-association verification tool](https://search.developer.apple.com/appsearch-validation-tool/)
     - Make sure your domain supports HTTPS
   - **App Links (Android)**:
     - Check intent filters are configured with `autoVerify: true` in your app.json
     - Ensure your `assetlinks.json` file is properly hosted at `https://your-domain.com/.well-known/assetlinks.json`
     - Test the domain verification using the command: `adb shell pm get-app-links your.package.name`
     - Verify the domain supports HTTPS
   - **Testing Universal Links**:
     - Universal links will NOT work when tapped from within the same app or in simulator under certain conditions
     - Test by sending yourself an email with the link or using the Notes app
     - On Android, use `adb shell am start -a android.intent.action.VIEW -d "https://your-tracking-link"` to test

3. **Build Errors**
   - Clean and rebuild the project
   - Verify Expo SDK version compatibility
   - Check native dependencies
  
4. **iOS pod install errors about KlaviyoSwift**
   - `None of your spec sources contain a spec satisfying the dependency: KlaviyoSwift`: the Klaviyo source lines are missing from `ios/Podfile`, or your local copy of the source is out of date. See [Native iOS SDK source](#native-ios-sdk-source). If you upgraded `klaviyo-react-native-sdk` without upgrading this plugin, see [Migrating to v1.2.0](./MIGRATION_GUIDE.md#migrating-to-v120).
   - `Redefinition of module 'KlaviyoSwift'`, or duplicate symbol errors: the RN SDK linked the native SDK through Swift Package Manager (`KLAVIYO_NATIVE_VIA_SPM`) next to the plugin's CocoaPods copy. Remove that setting. See [Native iOS SDK source](#native-ios-sdk-source).

5. **EAS Errors**
   - (iOS) Check your Identifiers in the Apple Developer Console and ensure the main app target has Push Notifications and App Group capabilities checked, and your Notification Service Extension target has App Groups capability checked. Check that both App Group capabilities have the app group name with the appended `.KlaviyoNotificationServiceExtension.shared` suffix
   - (iOS) You should have two different provisioning profiles generated for this project. One for the main target, one for the Notification Service Extension.
   - (iOS) Ensure the correct provisioning profiles are being recognized by EAS, and declare the Notification Service Extension in the `extra.eas.build.experimental.ios.appExtensions` of your app config as mentioned [here](https://docs.expo.dev/build-reference/app-extensions/#managed-projects-experimental-support)

## License

The Klaviyo Expo Plugin is available under the terms of the [MIT license](LICENSE).
