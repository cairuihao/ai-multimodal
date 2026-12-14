// 麦克风采集 → 重采样为 16kHz → 转 16bit PCM，按帧回调
// ------------------------------------------------------------------
// 与后端 / 火山三方统一格式：16kHz / 16bit / 单声道 / 小端 PCM。
// 使用 ScriptProcessorNode 采集（兼容性最好）；如需更低延迟可替换为
// AudioWorklet，重采样与 PCM 转换逻辑不变。
// ------------------------------------------------------------------

const TARGET_RATE = 16000

// Float32 采样 → Int16 PCM
const floatTo16 = (f32) => {
  const out = new Int16Array(f32.length)
  for (let i = 0; i < f32.length; i++) {
    const s = Math.max(-1, Math.min(1, f32[i]))
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return out
}

// 线性插值重采样到 16kHz
const resample = (input, inputRate) => {
  if (inputRate === TARGET_RATE) return input
  const ratio = inputRate / TARGET_RATE
  const newLen = Math.floor(input.length / ratio)
  const out = new Float32Array(newLen)
  for (let i = 0; i < newLen; i++) {
    const idx = i * ratio
    const i0 = Math.floor(idx)
    const i1 = Math.min(i0 + 1, input.length - 1)
    const w = idx - i0
    out[i] = input[i0] * (1 - w) + input[i1] * w
  }
  return out
}

export class PcmRecorder {
  constructor() {
    this.ctx = null
    this.stream = null
    this.source = null
    this.node = null
  }

  /**
   * 申请麦克风并开始采集
   * @param {(chunk:ArrayBuffer)=>void} onChunk 每帧 PCM（16k/16bit/mono）回调
   */
  async start(onChunk) {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
    })
    const AC = window.AudioContext || window.webkitAudioContext
    this.ctx = new AC()
    this.source = this.ctx.createMediaStreamSource(this.stream)

    const bufferSize = 4096
    this.node = this.ctx.createScriptProcessor(bufferSize, 1, 1)
    const inputRate = this.ctx.sampleRate
    this.node.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0)
      const pcm = floatTo16(resample(input, inputRate))
      if (pcm.length) onChunk(pcm.buffer)
    }
    // 必须连接到 destination 才会触发 onaudioprocess（未写入输出，故不回放）
    this.source.connect(this.node)
    this.node.connect(this.ctx.destination)
  }

  // 停止采集并释放资源
  stop() {
    try {
      this.node?.disconnect()
      this.source?.disconnect()
    } catch {
      // ignore
    }
    try {
      this.stream?.getTracks().forEach((t) => t.stop())
    } catch {
      // ignore
    }
    try {
      this.ctx?.close()
    } catch {
      // ignore
    }
    this.node = this.source = this.stream = this.ctx = null
  }
}

export default PcmRecorder
