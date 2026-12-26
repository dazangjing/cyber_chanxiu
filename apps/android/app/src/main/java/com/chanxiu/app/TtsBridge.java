package com.chanxiu.app;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;

import java.util.Locale;

/**
 * 原生语音桥（仪轨开始时念出其名）
 *
 * <p>页面侧：{@code window.chanxiuTts}，与 {@code chanxiuAlarm}／
 * {@code chanxiuNative} 同一套形状（{@code addJavascriptInterface} 直接调方法）。
 *
 * <p><b>为何要原生</b>：WebView 里的 {@code speechSynthesis} 在安卓上
 * 多半没有可用音色（念了没声），而「每一支香开始时念一声它的名字」
 * 是核心体验。故须由原生 TextToSpeech 出声。
 *
 * <p><b>念诵节奏（chant）</b>：慢一线（语速 ×0.85）、句读处留白。
 * 音高在安卓 TextToSpeech 无从调（{@code setPitch} 自 API 21 起才有，
 * 但音高受音色限制且各机不一，故此处只调语速与留白）——
 * 三端之<b>语速与留白一致</b>，音高以 iOS／鸿蒙为准。
 */
public class TtsBridge {

    /** 念诵时语速再乘的系数（与鸿蒙、iOS 同一值） */
    private static final float CHANT_RATE = 0.85f;

    private final Context ctx;
    private TextToSpeech tts;
    private boolean ready = false;
    /** 上次初始化失败（不再重试，避免每次都卡） */
    private boolean failed = false;
    /** 引擎就绪前先记下要念的话，就绪后补念 */
    private String pending = null;
    private boolean pendingChant = false;
    private float pendingRate = 1.0f;
    /** 语速倍率（页面给的 0.7 / 0.85 / 1 / 1.15） */
    private float rate = 1.0f;

    public TtsBridge(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    /**
     * 初始化引擎。
     *
     * 延迟到第一次念的时候才建——壳一启动就建 TTS，
     * 会拖慢首屏（本机无中文音色时更慢）。
     */
    private synchronized void ensureReady() {
        if (ready || failed) {
            return;
        }
        try {
            tts = new TextToSpeech(ctx, status -> {
                if (status != TextToSpeech.SUCCESS) {
                    failed = true;
                    return;
                }
                try {
                    // 中文优先；本机若无中文音色，退回默认（仍会发声，只是音色不同）
                    int r = tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                    if (r == TextToSpeech.LANG_MISSING_DATA
                            || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                        tts.setLanguage(Locale.getDefault());
                    }
                    // 装好后语音数据未必就绪，onInit 之后要等一段
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String id) {
                        }

                        @Override
                        public void onDone(String id) {
                        }

                        @Override
                        public void onError(String id) {
                        }

                        @Override
                        public void onError(String id, int errorCode) {
                        }
                    });
                    ready = true;
                    // 就绪前攒下的话，此刻补念
                    if (pending != null) {
                        String p = pending;
                        boolean pc = pendingChant;
                        float pr = pendingRate;
                        pending = null;
                        utter(p, pr, pc);
                    }
                } catch (Exception e) {
                    failed = true;
                }
            });
        } catch (Exception e) {
            failed = true;
        }
    }

    /**
     * 念一句。
     *
     * @param text  要念的文本
     * @param rate  语速倍率（页面给的设定值）
     * @param chant 是否为唱诵节奏（慢一线、句读留白）
     */
    @JavascriptInterface
    public void speak(String text, double rate, boolean chant) {
        if (text == null || text.trim().isEmpty()) {
            return;
        }
        ensureReady();
        if (!ready || tts == null) {
            // 引擎还没就绪：先记下，就绪后补念。
            // 此坑已踩，勿复：直接丢掉的话，**第一支香永远念不出来**
            // （TTS 初始化要几百毫秒，而页面入座后立刻就要念）。
            pending = text;
            pendingRate = rate > 0 ? (float) rate : 1.0f;
            pendingChant = chant;
            return;
        }
        utter(text, rate > 0 ? (float) rate : 1.0f, chant);
    }

    /** 真正出声（引擎已就绪） */
    private void utter(String text, float rate, boolean chant) {
        this.rate = rate > 0 ? (float) rate : 1.0f;
        // 唱诵：文本留白 + 语速再慢一线
        String spoken = chant ? chantText(text) : text;
        float speed = chant ? this.rate * CHANT_RATE : this.rate;
        try {
            tts.setSpeechRate(speed);
            // QUEUE_ADD：多支香连着念时排队，不互相打断
            tts.speak(spoken, TextToSpeech.QUEUE_ADD, null, "chanxiu-" + System.nanoTime());
        } catch (Exception e) {
            // 念不出来：静默，不打断坐香
        }
    }

    /** 停掉当前播报 */
    @JavascriptInterface
    public void stop() {
        try {
            if (tts != null) {
                tts.stop();
            }
        } catch (Exception e) {
            // 忽略
        }
    }

    /**
     * 唱诵节奏：句读处拉开留白，语尾稍拖。
     *
     * 与鸿蒙之 {@code chantText}、iOS 之 {@code chantText} 同一套规则。
     */
    static String chantText(String text) {
        return "　" + text
                .replace("，", "，，")
                .replace("。", "。　")
                .replace("！", "！　")
                .replace("？", "？　");
    }
}
