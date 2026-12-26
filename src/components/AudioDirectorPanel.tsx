import React, { useState } from 'react';
import { AudioLines, Brain, Copy, LoaderCircle, WandSparkles } from 'lucide-react';

type Segment = { start: number; end: number; speaker?: string; text?: string; event?: string; emotion?: string; visual?: string };
type Analysis = { summary?: string; durationSec?: number; segments?: Segment[]; scriptText?: string; notes?: string[] };

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const encoded = dataUrl.split(',')[1] || '';
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodePcmWav(buffer: AudioBuffer): Uint8Array {
  const rate = 16000;
  const length = Math.ceil(buffer.duration * rate);
  const mono = new Float32Array(length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const pos = i * buffer.sampleRate / rate;
      const left = Math.floor(pos);
      const frac = pos - left;
      const a = src[Math.min(left, src.length - 1)] || 0;
      const b = src[Math.min(left + 1, src.length - 1)] || 0;
      mono[i] += (a + (b - a) * frac) / buffer.numberOfChannels;
    }
  }
  const out = new ArrayBuffer(44 + length * 2);
  const view = new DataView(out);
  const write = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); write(8, 'WAVE'); write(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, 'data'); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, mono[i]));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
  }
  return new Uint8Array(out);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function stamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const AudioDirectorPanel: React.FC<{ audioDataUrl?: string; audioName?: string }> = ({ audioDataUrl, audioName }) => {
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState('');

  const analyze = async () => {
    if (!audioDataUrl) return;
    setBusy(true); setError(''); setAnalysis(null);
    let context: AudioContext | null = null;
    try {
      const original = dataUrlToBytes(audioDataUrl);
      context = new AudioContext();
      const audioBytes = new Uint8Array(original);
      const decoded = await context.decodeAudioData(audioBytes.buffer as ArrayBuffer);
      const wav = encodePcmWav(decoded);
      const response = await fetch('/api/audio-director', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: toBase64(wav), mimeType: 'audio/wav', durationSec: decoded.duration, fileName: audioName || 'audio-full' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Analisis audio gagal.');
      setAnalysis(payload as Analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio tidak dapat dianalisis.');
    } finally {
      await context?.close().catch(() => {});
      setBusy(false);
    }
  };

  const copyScript = async () => {
    if (!analysis?.scriptText) return;
    await navigator.clipboard.writeText(analysis.scriptText);
  };

  return <section className="px-3 py-3 border-b border-[#2A303B] bg-[#171C24] text-[#E6E9EF] space-y-2">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="flex items-center gap-2"><Brain className="w-4 h-4 text-[#8DBBFF]"/><div><div className="text-xs font-semibold">AI Audio Director</div><div className="text-[10px] text-[#8D96A5]">Baca audio, buat transkrip bertimestamp, dan rancangan adegan.</div></div></div>
      <button type="button" disabled={!audioDataUrl || busy} onClick={analyze} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2869A8] hover:bg-[#347DBF] disabled:opacity-40 text-white text-xs font-semibold">
        {busy ? <LoaderCircle className="w-3.5 h-3.5 animate-spin"/> : <WandSparkles className="w-3.5 h-3.5"/>}{busy ? 'Menganalisis...' : 'Analisis Audio'}
      </button>
    </div>
    {!audioDataUrl && <div className="text-[11px] text-[#AAB4C2]">Impor Audio Full terlebih dahulu untuk memulai analisis.</div>}
    {busy && <div className="text-[11px] text-[#AAB4C2]">Audio sedang dikonversi ke format ringan, lalu dianalisis. Waktu proses bergantung pada durasi audio dan koneksi.</div>}
    {error && <div className="rounded border border-[#713B42] bg-[#321F24] p-2 text-[11px] text-[#FFB8BD]">{error}</div>}
    {analysis && <div className="space-y-2">
      <div className="rounded border border-[#303B4A] bg-[#11161D] p-2"><div className="text-[11px] font-semibold mb-1">Ringkasan audio</div><div className="text-[11px] text-[#C8CFD9]">{analysis.summary || 'Analisis selesai.'}</div><div className="text-[10px] text-[#8D96A5] mt-1">Durasi: {stamp(analysis.durationSec || 0)} · Segmen: {analysis.segments?.length || 0}</div></div>
      <div className="max-h-56 overflow-auto rounded border border-[#303B4A] divide-y divide-[#2A303B]">
        {(analysis.segments || []).map((s, i) => <div key={`${s.start}-${i}`} className="grid grid-cols-[86px_1fr] gap-2 p-2 text-[10px]">
          <span className="font-mono text-[#8DBBFF]">{stamp(s.start)}–{stamp(s.end)}</span>
          <div><div className="text-[#E6E9EF]">{s.speaker ? `${s.speaker}: ` : ''}{s.text || s.event || 'Suara / jeda'}</div><div className="text-[#8D96A5]">{[s.emotion, s.visual].filter(Boolean).join(' · ')}</div></div>
        </div>)}
      </div>
      {analysis.scriptText && <div className="space-y-1"><div className="flex items-center justify-between"><span className="text-[11px] font-semibold">Naskah sesuai parser</span><button onClick={copyScript} className="inline-flex items-center gap-1 text-[10px] text-[#8DBBFF]"><Copy className="w-3 h-3"/> Salin naskah</button></div><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border border-[#303B4A] bg-[#11161D] p-2 text-[10px] text-[#C8CFD9]">{analysis.scriptText}</pre></div>}
      {analysis.notes?.length ? <div className="text-[10px] text-[#D6B77A]">Catatan: {analysis.notes.join(' ')}</div> : null}
      <div className="text-[10px] text-[#8D96A5] flex items-center gap-1"><AudioLines className="w-3 h-3"/> Timestamp adalah hasil estimasi model; dengarkan ulang dan koreksi sebelum produksi final.</div>
    </div>}
  </section>;
};
