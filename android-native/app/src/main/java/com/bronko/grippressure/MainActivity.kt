package com.bronko.grippressure

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.WindowManager
import android.webkit.JavascriptInterface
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

    private lateinit var webView: WebView
    private lateinit var hapticsBridge: AndroidHapticsBridge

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
            cacheMode = WebSettings.LOAD_DEFAULT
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
                return assetLoader.shouldInterceptRequest(request.url)
            }
        }

        webView.loadUrl("https://appassets.androidplatform.net/assets/public/demo-16x9.html")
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
    fun hasAmplitudeControl(): Boolean {
        return try {
            vibrator?.hasAmplitudeControl() == true
        } catch (_: Throwable) {
            false
        }
    }

    // Crisp one-shot haptic impulse with exact amplitude (1..255)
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

    // Multi-segment waveform with exact per-segment amplitudes (CSV strings)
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

    // Smooth continuous distance-tension vibration (level: 0.0 = calm .. 1.0 = maximum pull!)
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
            // Smooth continuous amplitude modulation updated every ~85ms!
            if (now - lastTensionMs < 80L) return
            lastTensionMs = now
            tensionActive = true
            // Non-linear curve: gentle tactile hum at low tension, heavy muscle pull at high tension
            val amp = (24 + (clamped * clamped * 231)).toInt().coerceIn(24, 255)
            try {
                vib.vibrate(VibrationEffect.createOneShot(115L, amp))
            } catch (_: Throwable) {}
        } else {
            // Fallback for older motors without amplitude control: faster pulses as tension rises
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

    // Native Android Share Sheet so "Einladungslink teilen" opens WhatsApp directly from the APK!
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
