#include <jni.h>
#include <atomic>
#include <algorithm>
#include <fstream>
#include <memory>
#include <vector>
#include <string>
#include "whisper.h"

// One inference at a time, including while the Activity is being recreated.
static std::atomic<bool> stopped(false);
extern "C" JNIEXPORT void JNICALL
Java_com_luofu125_frameglean_Speech_setCancelled(JNIEnv *, jobject, jboolean value) {
    stopped.store(value);
}

static std::string pathString(JNIEnv *env, jstring value) {
    const char *p = env->GetStringUTFChars(value, nullptr);
    std::string result(p ? p : "");
    if (p) env->ReleaseStringUTFChars(value, p);
    return result;
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_luofu125_frameglean_Speech_decode(JNIEnv *env, jobject, jstring model,
        jstring pcm, jstring lang, jint threads) {
    try {
        std::ifstream input(pathString(env, pcm), std::ios::binary);
        if (!input || stopped) return nullptr;
        auto params = whisper_context_default_params();
        params.use_gpu = false;
        std::unique_ptr<whisper_context, decltype(&whisper_free)> ctx(
            whisper_init_from_file_with_params(pathString(env, model).c_str(), params), whisper_free);
        if (!ctx || stopped) return nullptr;
        auto language = pathString(env, lang);
        auto p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
        p.n_threads = std::clamp<int>(threads, 1, 4);
        p.language = language.c_str();
        p.no_context = true;
        p.print_progress = p.print_realtime = p.print_special = p.print_timestamps = false;
        p.abort_callback = [](void *) { return stopped.load(); };
        // Bound RAM even for long recordings. Timestamps in whisper are centiseconds.
        std::vector<int16_t> raw(WHISPER_SAMPLE_RATE * 300);
        std::vector<float> audio(raw.size());
        int64_t offset = 0;
        std::string lines;
        while (!stopped && input) {
            input.read(reinterpret_cast<char *>(raw.data()), raw.size() * sizeof(int16_t));
            const int n = input.gcount() / sizeof(int16_t);
            if (n == 0) break;
            for (int i = 0; i < n; ++i) audio[i] = raw[i] / 32768.f;
            if (whisper_full(ctx.get(), p, audio.data(), n) != 0) return nullptr;
            for (int j = 0; j < whisper_full_n_segments(ctx.get()); ++j) {
                std::string text = whisper_full_get_segment_text(ctx.get(), j);
                std::replace(text.begin(), text.end(), '\n', ' ');
                lines += std::to_string(offset + 10 * whisper_full_get_segment_t0(ctx.get(), j)) + "\t" +
                    std::to_string(offset + 10 * whisper_full_get_segment_t1(ctx.get(), j)) + "\t" + text + "\n";
            }
            offset += int64_t(n) * 1000 / WHISPER_SAMPLE_RATE;
        }
        if (input.bad() || stopped || lines.size() > 16 * 1024 * 1024) return nullptr;
        auto bytes = env->NewByteArray(static_cast<jsize>(lines.size()));
        if (bytes) env->SetByteArrayRegion(bytes, 0, lines.size(), reinterpret_cast<const jbyte *>(lines.data()));
        return bytes;
    } catch (...) { return nullptr; }
}
