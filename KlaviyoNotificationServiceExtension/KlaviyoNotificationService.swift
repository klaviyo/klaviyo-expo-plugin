import UserNotifications
import KlaviyoSwiftExtension
#if canImport(KlaviyoInboxExtension)
import KlaviyoInboxExtension
#endif

class KlaviyoNotificationService: UNNotificationServiceExtension {
    var request: UNNotificationRequest!
    var contentHandler: ((UNNotificationContent) -> Void)?
    var bestAttemptContent: UNMutableNotificationContent?
    #if canImport(KlaviyoInboxExtension)
    private var captureTask: Task<Void, Never>?
    #endif

    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.request = request
        self.contentHandler = contentHandler
        bestAttemptContent = (request.content.mutableCopy() as? UNMutableNotificationContent)

        if let bestAttemptContent = bestAttemptContent {
            #if canImport(KlaviyoInboxExtension)
            // Mobile Inbox: store the push first and wait for that to finish before Klaviyo's rich push
            // handling, because that handling calls the content handler, which ends the extension's time.
            captureTask = Task {
                await KlaviyoInboxExtensionSDK.capture(userInfo: request.content.userInfo)
                guard !Task.isCancelled else { return }
                KlaviyoExtensionSDK.handleNotificationServiceDidReceivedRequest(
                    request: request,
                    bestAttemptContent: bestAttemptContent,
                    contentHandler: contentHandler)
            }
            #else
            KlaviyoExtensionSDK.handleNotificationServiceDidReceivedRequest(
                request: self.request,
                bestAttemptContent: bestAttemptContent,
                contentHandler: contentHandler)
            #endif
        }
    }

    override func serviceExtensionTimeWillExpire() {
        #if canImport(KlaviyoInboxExtension)
        // Out of time before the capture finished: stop it from handing off later, so the content
        // handler is called once, by the expiry path below.
        captureTask?.cancel()
        #endif
        if let contentHandler = contentHandler,
           let bestAttemptContent = bestAttemptContent {
            KlaviyoExtensionSDK.handleNotificationServiceExtensionTimeWillExpireRequest(
                request: request,
                bestAttemptContent: bestAttemptContent,
                contentHandler: contentHandler)
        }
    }
}
