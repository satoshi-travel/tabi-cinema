import SwiftUI
import WebKit
import Photos

@main
struct TabiCinemaApp: App {
    var body: some Scene {
        WindowGroup {
            CinemaView()
                .preferredColorScheme(.light)
        }
    }
}

struct CinemaView: UIViewRepresentable {
    func makeCoordinator() -> CinemaBridge { CinemaBridge() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.add(context.coordinator, name: "tabi")
        let view = WKWebView(frame: .zero, configuration: configuration)
        context.coordinator.webView = view
        view.navigationDelegate = context.coordinator
        view.backgroundColor = .white
        view.scrollView.backgroundColor = .white
        if let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Windows") {
            view.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        } else {
            view.loadHTMLString("<html lang='ja'><p>アプリの画面を読み込めませんでした。</p></html>", baseURL: nil)
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: CinemaBridge) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "tabi")
    }
}

@MainActor
final class CinemaBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    weak var webView: WKWebView?
    private var saving = false

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.isFileURL || url.scheme == "about" { return .allow }
        return .cancel
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let values = message.body as? [String: Any],
              let type = values["type"] as? String else { return }

        switch type {
        case "save":
            guard let size = values["size"] as? Int, size > 0, size <= 160_000_000, !saving else { return }
            saving = true
            Task { await saveMovie(size: size) }
        default:
            break
        }
    }

    private func saveMovie(size: Int) async {
        let file = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
        defer {
            saving = false
            try? FileManager.default.removeItem(at: file)
        }
        do {
            guard await PHPhotoLibrary.requestAuthorization(for: .addOnly) == .authorized else {
                await reply(false, "設定から写真への追加を許可してください。")
                return
            }
            guard let webView = webView, FileManager.default.createFile(atPath: file.path, contents: nil) else {
                await reply(false, "保存用ファイルを用意できませんでした。")
                return
            }
            let handle = try FileHandle(forWritingTo: file)
            defer { try? handle.close() }
            let chunkSize = 256 * 1024
            for offset in stride(from: 0, to: size, by: chunkSize) {
                let length = min(chunkSize, size - offset)
                let result = try await webView.callAsyncJavaScript(
                    "return await window.tabiMovieChunk(offset, length)",
                    arguments: ["offset": offset, "length": length],
                    contentWorld: .page
                )
                guard let encoded = result as? String, let data = Data(base64Encoded: encoded),
                      data.count == length else {
                    await reply(false, "完成動画を読み込めませんでした。")
                    return
                }
                try handle.write(contentsOf: data)
            }
            try handle.synchronize()
            try await PHPhotoLibrary.shared().performChanges {
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: file)
            }
            await reply(true, "")
        } catch {
            await reply(false, "アルバムへの保存に失敗しました。")
        }
    }

    private func reply(_ ok: Bool, _ message: String) async {
        _ = try? await webView?.callAsyncJavaScript(
            "window.tabiSaved(ok, message)",
            arguments: ["ok": ok, "message": message],
            contentWorld: .page
        )
    }
}
