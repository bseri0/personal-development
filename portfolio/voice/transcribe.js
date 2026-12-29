// Backup speech to text. Runs OpenAI's Whisper (tiny, English) inside the visitor's browser, so the recording never leaves the device.
// Only loaded when the browser's own speech service returns nothing. The first use downloads about 40 MB, then it is cached.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
let model;
onmessage = async e => {
  try {
    model ||= pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8', device: 'wasm', progress_callback: p => { if (p.status === 'progress' && p.total > 1e6) postMessage({ loading: Math.round(p.progress) }); } });
    const run = await model; postMessage({ working: true });
    const out = await run(e.data, { chunk_length_s: 30, stride_length_s: 5 });
    postMessage({ text: out.text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() });
  } catch (err) { model = null; postMessage({ error: String(err) }); }
};
