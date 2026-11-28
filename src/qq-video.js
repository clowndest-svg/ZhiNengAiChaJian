import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { storage } from './config.js';
import { asrStatus, transcribeWav } from './asr.js';
import { fetchSafeImage, imageType, resolveQqImageHost } from './net.js';

const runFile = promisify(execFile);
const MAX_VIDEO_BYTES = 32 * 1024 * 1024;
const MAX_AUDIO_SECONDS = 30;

export function videoFrameTimes(duration, count = 3) {
  const seconds = Number(duration);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('视频时长未能读取');
  const size = Math.min(3, Math.max(1, Math.floor(Number(count) || 1)));
  return Array.from({ length: size }, (_, index) => {
    const fraction = size === 1 ? 0.5 : 0.1 + index * 0.8 / (size - 1);
    return Math.round(Math.min(Math.max(0, seconds - 0.05), seconds * fraction) * 1000) / 1000;
  });
}

function mediaTools() {
  const ffmpeg = process.env.BIZHI_FFMPEG || 'ffmpeg';
  const sibling = path.join(path.dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  const ffprobe = process.env.BIZHI_FFPROBE || (fs.existsSync(sibling) ? sibling : 'ffprobe');
  return { ffmpeg, ffprobe };
}

function isVideo(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return false;
  return buffer.toString('ascii', 4, 8) === 'ftyp'
    || buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
    || buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'AVI ';
}

export async function readQqVideo(video, {
  maxFrames = 3, listen = true, signal, refreshVideo, assertActive = () => {},
  fetchMedia = fetchSafeImage, runMedia = runFile, transcribe = transcribeWav,
} = {}) {
  const deadline = AbortSignal.timeout(60000);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const check = () => { combined.throwIfAborted(); assertActive(); };
  let work;
  try {
    check();
    const download = async source => {
      const url = source?.url || (/^https?:\/\//i.test(source?.file || '') ? source.file : '');
      if (!url) throw new Error('视频下载地址尚未取得');
      const bytes = await fetchMedia(url, { maxBytes: MAX_VIDEO_BYTES, timeoutMs: 35000, signal: combined, resolveHost: resolveQqImageHost });
      if (bytes.length > MAX_VIDEO_BYTES) throw new Error('视频超过 32 MB 处理上限');
      if (!isVideo(bytes)) throw new Error('下载内容未识别为 MP4、WebM 或 AVI 视频');
      return bytes;
    };
    let bytes;
    try { bytes = await download(video); }
    catch (error) {
      check();
      if (!refreshVideo) throw error;
      bytes = await download(await refreshVideo());
    }
    check();
    fs.mkdirSync(storage.temp, { recursive: true });
    work = fs.mkdtempSync(path.join(storage.temp, 'qq-video-'));
    const input = path.join(work, 'input.video');
    fs.writeFileSync(input, bytes, { flag: 'wx' });
    const { ffmpeg, ffprobe } = mediaTools();
    const inputOptions = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,matroska,webm,avi'];
    const options = { windowsHide: true, signal: combined, timeout: 10000, maxBuffer: 1024 * 1024 };
    const probe = await runMedia(ffprobe, ['-v', 'error', ...inputOptions, '-show_entries', 'format=duration:stream=codec_type,duration', '-of', 'json', input], options);
    check();
    const info = JSON.parse(probe.stdout);
    if (!info.streams?.some(stream => stream.codec_type === 'video')) throw new Error('文件中没有可读取的视频画面');
    const duration = Number(info.format?.duration) || Math.max(0, ...info.streams.map(stream => Number(stream.duration) || 0));
    const times = videoFrameTimes(duration, maxFrames);
    const frames = [];
    for (const [index, atSeconds] of times.entries()) {
      check();
      const output = path.join(work, `frame-${index}.jpg`);
      await runMedia(ffmpeg, ['-nostdin', '-v', 'error', ...inputOptions, '-ss', String(atSeconds), '-i', input,
        '-map', '0:v:0', '-frames:v', '1', '-vf', "scale=448:448:force_original_aspect_ratio=decrease", '-threads', '2', '-q:v', '5', output], options);
      const frame = fs.readFileSync(output);
      if (imageType(frame) !== 'image/jpeg' || frame.length > 512 * 1024) throw new Error('视频采样画面未能解码');
      frames.push({ atSeconds, image: `data:image/jpeg;base64,${frame.toString('base64')}` });
    }
    check();
    let audio = { status: 'unavailable', text: '', reason: '本地语音识别尚未就绪' };
    if (!info.streams.some(stream => stream.codec_type === 'audio')) audio = { status: 'absent', text: '' };
    else if (!listen) audio = { status: 'disabled', text: '' };
    else if (transcribe !== transcribeWav || asrStatus().ready) {
      try {
        const wav = path.join(work, 'audio.wav');
        const durationSeconds = Math.min(duration, MAX_AUDIO_SECONDS);
        await runMedia(ffmpeg, ['-nostdin', '-v', 'error', ...inputOptions, '-i', input, '-map', '0:a:0',
          '-t', String(durationSeconds), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-threads', '2', wav], options);
        const heard = await transcribe(wav, { signal: combined });
        check();
        const text = String(heard.text || '').trim().slice(0, 500);
        audio = { status: text ? 'transcribed' : 'unrecognized', text, startSeconds: 0, durationSeconds };
      } catch (error) {
        if (signal?.aborted) throw error;
        assertActive();
        audio = { status: 'error', text: '', reason: '视频音轨本次未能转写' };
      }
    }
    return { status: 'sampled', durationSeconds: duration, bytes: bytes.length, frames, audio };
  } catch (error) {
    if (signal?.aborted) throw error;
    assertActive();
    let reason = '视频本次未能解析';
    if (deadline.aborted || /aborted|timeout|超时/i.test(error.message)) reason = '视频下载或解析超时';
    else if (error.code === 'ENOENT') reason = '本机视频解码工具或文件尚未就绪';
    else if (/下载|HTTP|地址|DNS|连接|内网|上限|32 MB|时长|没有可读取|未识别为/.test(error.message)) reason = error.message.replace(/图片/g, '视频').slice(0, 180);
    return { status: 'unavailable', reason, frames: [], audio: { status: 'unavailable', text: '' } };
  } finally {
    if (work && path.dirname(path.resolve(work)) === path.resolve(storage.temp)) fs.rmSync(work, { recursive: true, force: true });
  }
}
