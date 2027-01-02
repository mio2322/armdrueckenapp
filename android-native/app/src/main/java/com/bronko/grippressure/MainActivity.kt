package com.bronko.grippressure

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    companion object {
        private const val LIVE_URL = "https://mio2322.github.io/armdrueckenapp/demo-16x9.html"
        private const val OFFLINE_URL = "https://appassets.androidplatform.net/assets/public/demo-16x9.html"
    }

    private lateinit var webView: WebView
    private lateinit var hapticsBridge: AndroidHapticsBridge
    private var fellBackToOffline = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep screen awake during matches + edge-to-edge immersive fullscreen
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveFullscreen()

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#070A12"))
        setContentView(webView)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        hapticsBridge = AndroidHapticsBridge(this)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            // Always fetch freshest GitHub Pages version on launch (auto-updates without new APK!)
            cacheMode = WebSettings.LOAD_NO_CACHE
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            displayZoomControls = false
        }

        webView.addJavascriptInterface(hapticsBridge, "AndroidHaptics")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                if (request.url.host == "appassets.androidplatform.net") {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
                return null
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val host = request.url.host ?: return false
                // Keep our own app URLs inside WebView; open external links (e.g. GitHub) in browser
                if (host == "mio2322.github.io" || host == "appassets.androidplatform.net") {
                    return false
                }
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (_: Throwable) {}
                return true
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                // Automatic offline fallback if no internet connection on launch!
                if (request.isForMainFrame && !fellBackToOffline && request.url.host == "mio2322.github.io") {
                    fellBackToOffline = true
                    view.loadUrl(OFFLINE_URL)
                }
            }
        }

        // Load live GitHub Pages URL (supports ?room= deep links if passed via Intent)
        val deepLinkRoom = intent?.data?.getQueryParameter("room")
        val targetUrl = if (!deepLinkRoom.isNullOrBlank()) {
            "$LIVE_URL?room=${Uri.encode(deepLinkRoom)}"
        } else {
            LIVE_URL
        }
        webView.loadUrl(targetUrl)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
        }
    }

    override fun onPause() {
        super.onPause()
        hapticsBridge.cancel()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        applyImmersiveFullscreen()
    }

    override fun onDestroy() {
        hapticsBridge.cancel()
        webView.destroy()
        super.onDestroy()
    }

    private fun applyImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
}

class AndroidHapticsBridge(private val activity: AppCompatActivity) {

    private val vibrator: Vibrator? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    @Volatile
    private var lastTensionMs: Long = 0L

    @Volatile
    private var tensionActive: Boolean = false

    @JavascriptInterface
    fun isNative(): Boolean = true

    @JavascriptInterface
    fun isLiveSync(): Boolean = true

    @JavascriptInterface
    fun hasAmplitudeControl(): Boolean {
        return try {
            vibrator?.hasAmplitudeControl() == true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun pulse(durationMs: Int, amplitude: Int) {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return
        val dur = durationMs.coerceIn(8, 500).toLong()
        val amp = amplitude.coerceIn(1, 255)
        try {
            val effect = if (vib.hasAmplitudeControl()) {
                VibrationEffect.createOneShot(dur, amp)
            } else {
                VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE)
            }
            vib.vibrate(effect)
        } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun pattern(durationsCsv: String, amplitudesCsv: String) {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return
        try {
            val durs = durationsCsv.split(",").mapNotNull { it.trim().toLongOrNull()?.coerceIn(0L, 600L) }
            val amps = amplitudesCsv.split(",").mapNotNull { it.trim().toIntOrNull()?.coerceIn(0, 255) }
            if (durs.isEmpty() || durs.size != amps.size) return
            val effect = if (vib.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(durs.toLongArray(), amps.toIntArray(), -1)
            } else {
                VibrationEffect.createWaveform(durs.toLongArray(), -1)
            }
            vib.vibrate(effect)
        } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun setTension(level: Float) {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return

        if (level <= 0.04f) {
            if (tensionActive) {
                tensionActive = false
                try { vib.cancel() } catch (_: Throwable) {}
            }
            return
        }

        val now = System.currentTimeMillis()
        val clamped = level.coerceIn(0f, 1f)

        if (vib.hasAmplitudeControl()) {
            if (now - lastTensionMs < 80L) return
            lastTensionMs = now
            tensionActive = true
            val amp = (24 + (clamped * clamped * 231)).toInt().coerceIn(24, 255)
            try {
                vib.vibrate(VibrationEffect.createOneShot(115L, amp))
            } catch (_: Throwable) {}
        } else {
            val interval = (380 - clamped * 260).toLong()
            if (now - lastTensionMs < interval) return
            lastTensionMs = now
            tensionActive = true
            val dur = (14 + clamped * 24).toLong()
            try {
                vib.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
            } catch (_: Throwable) {}
        }
    }

    @JavascriptInterface
    fun cancel() {
        tensionActive = false
        try {
            vibrator?.cancel()
        } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun shareInvite(title: String, text: String) {
        activity.runOnUiThread {
            try {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                activity.startActivity(Intent.createChooser(intent, title))
            } catch (_: Throwable) {}
        }
    }
}
