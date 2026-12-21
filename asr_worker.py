"""
whisper 转录 worker
由 asr.js 以子进程方式调用，逐段把结果打到 stdout，父进程据此算进度。

用法：
  python -u asr_worker.py <audio> <model> <lang|auto> <task> <out.json>
"""

import json
import sys

try:
    import whisper
except Exception as e:  # noqa: BLE001
    sys.stderr.write("whisper 不可用: %s\n" % e)
    sys.exit(3)


def main() -> None:
    audio, model_name, lang, task, out = sys.argv[1:6]

    model = whisper.load_model(model_name)

    kwargs = dict(
        task=task,
        verbose=True,      # 逐段打印，父进程解析时间戳算进度
        fp16=False,        # CPU 上必须关掉
        condition_on_previous_text=False,  # 长音频更稳，不容易循环重复
    )
    if lang and lang != "auto":
        kwargs["language"] = lang

    result = model.transcribe(audio, **kwargs)

    segs = []
    for s in result.get("segments", []):
        text = (s.get("text") or "").strip()
        if not text:
            continue
        segs.append({
            "start": float(s.get("start") or 0),
            "end": float(s.get("end") or 0),
            "text": text,
        })

    with open(out, "w", encoding="utf-8") as f:
        json.dump({"segments": segs, "language": result.get("language", "")},
                  f, ensure_ascii=False)


if __name__ == "__main__":
    main()
