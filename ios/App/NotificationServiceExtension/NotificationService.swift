import UserNotifications

// Notification Service Extension: adjunta la foto del negocio, evento o
// tour a la notificación. El servidor manda `mutable-content: 1` y
// `image_url` (foto principal) en el payload APNs; aquí se descarga y se
// adjunta. Si algo falla (sin imagen, red, formato), la notificación se
// entrega igual, sin imagen: nunca se pierde el aviso.
class NotificationService: UNNotificationServiceExtension {

    var contentHandler: ((UNNotificationContent) -> Void)?
    var bestAttemptContent: UNMutableNotificationContent?

    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
    ) {
        self.contentHandler = contentHandler
        bestAttemptContent = (request.content.mutableCopy() as? UNMutableNotificationContent)

        guard let bestAttemptContent = bestAttemptContent else {
            contentHandler(request.content)
            return
        }

        guard let imageUrlString = request.content.userInfo["image_url"] as? String,
              let imageUrl = URL(string: imageUrlString),
              imageUrl.scheme == "https" else {
            contentHandler(bestAttemptContent)
            return
        }

        let task = URLSession.shared.downloadTask(with: imageUrl) { location, response, _ in
            defer { contentHandler(bestAttemptContent) }
            guard let location = location else { return }

            // UNNotificationAttachment exige extensión de archivo conocida:
            // se deduce del Content-Type o de la URL; si no, .jpg.
            let ext = Self.fileExtension(for: response, url: imageUrl)
            let tmpUrl = FileManager.default.temporaryDirectory
                .appendingPathComponent(UUID().uuidString)
                .appendingPathExtension(ext)
            do {
                try FileManager.default.moveItem(at: location, to: tmpUrl)
                let attachment = try UNNotificationAttachment(
                    identifier: "image",
                    url: tmpUrl,
                    options: nil
                )
                bestAttemptContent.attachments = [attachment]
            } catch {
                // Fallback: aviso sin imagen.
            }
        }
        task.resume()
    }

    override func serviceExtensionTimeWillExpire() {
        if let contentHandler = contentHandler, let bestAttemptContent = bestAttemptContent {
            contentHandler(bestAttemptContent)
        }
    }

    private static func fileExtension(for response: URLResponse?, url: URL) -> String {
        switch response?.mimeType?.lowercased() {
        case "image/png": return "png"
        case "image/gif": return "gif"
        case "image/webp": return "webp"
        case "image/jpeg", "image/jpg": return "jpg"
        default:
            let ext = url.pathExtension.lowercased()
            return ["png", "gif", "webp", "jpg", "jpeg"].contains(ext) ? ext : "jpg"
        }
    }
}
