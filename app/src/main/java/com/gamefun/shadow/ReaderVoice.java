package com.gamefun.shadow;

import android.app.Activity;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;

/** Speaks only the active reader segment. All state belongs to the UI thread. */
public final class ReaderVoice {
    private final Activity activity;
    private final WebView web;
    private TextToSpeech voice;
    private boolean ready, closed;
    private String token, pending;
    private float speed;

    ReaderVoice(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface public void speak(String id, String text, double rate) {
        if (id == null || text == null || text.length() > 1000 || id.length() > 40) return;
        activity.runOnUiThread(() -> {
            if (closed) return;
            stop();
            token = id;
            if (!web.isShown() || !web.hasWindowFocus()) {
                report(id, "error", 0);
                return;
            }
            pending = text;
            speed = (float) Math.max(0.5, Math.min(2, rate));
            if (ready) play();
            else if (voice == null) {
                voice = new TextToSpeech(activity, status ->
                    web.post(() -> initialize(status)));
            }
        });
    }

    private void initialize(int status) {
        if (closed) return;
        if (status != TextToSpeech.SUCCESS) {
            voice.shutdown();
            voice = null;
            if (token != null) report(token, "error", 0);
            return;
        }
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { report(id, "done", 0); }
            @Override public void onError(String id) { report(id, "error", 0); }
            @Override public void onRangeStart(String id, int start, int end, int frame) {
                report(id, "range", start, end);
            }
        });
        ready = true;
        if (pending != null) play();
    }

    private void play() {
        voice.setSpeechRate(speed);
        if (voice.speak(pending, TextToSpeech.QUEUE_FLUSH, null, token) == TextToSpeech.ERROR)
            report(token, "error", 0);
        pending = null;
    }

    private void report(String id, String event, int position) {
        report(id, event, position, position);
    }

    private void report(String id, String event, int position, int end) {
        web.post(() -> {
            if (closed || !id.equals(token)) return;
            if (!event.equals("range")) token = null;
            web.evaluateJavascript("window.readerSpeech?.(" + JSONObject.quote(id) + "," +
                JSONObject.quote(event) + "," + position + "," + end + ")", null);
        });
    }

    @JavascriptInterface public void cancel() { activity.runOnUiThread(this::stop); }

    void stop() {
        pending = token = null;
        if (ready) voice.stop();
    }

    void close() {
        closed = true;
        stop();
        if (voice != null) voice.shutdown();
    }
}
