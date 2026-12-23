/**
 * WebAudio 合成引擎
 *
 * 只依赖 WebAudio API，不引入任何采样文件。
 * 三条总线：VoiceBus（人声）/ RitualBus（法器）/ AmbienceBus（环境）。
 */
                                                 
import { AUDIO_SPECS,                } from './specs.js'
import { LEVEL_GAIN } from '../types.js'

/** 最小 WebAudio 类型声明，避免依赖 DOM lib */
                            
                     
               
                        
                        
                                        
                                    
                                             
               
                             
                   
                       
                
                                            
                                  
                                                    
                         
 

                             
                 
 

export class RitualAudio {
          ctx                          = null
          master                  = null
          ritualBus                  = null
          voiceBus                  = null
          ambienceBus                  = null
          convolver                       = null
          buffers                           = new Map()
          muted = false

          factory                                      

  constructor(factory                         ) {
    this.factory = factory
  }

  /** 惰性初始化（浏览器需用户手势后才能 resume） */
          ensure()                   {
    if (this.ctx) return this.ctx
    const Ctor      =
      this.factory ??
      (globalThis       ).AudioContext ??
      (globalThis       ).webkitAudioContext
    if (!Ctor) throw new Error('当前环境不支持 WebAudio')
    this.ctx = new Ctor()                    

    const ctx = this.ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0.9

    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 6

    this.master.connect(comp)
    comp.connect(ctx.destination)

    this.ritualBus = ctx.createGain()
    this.voiceBus = ctx.createGain()
    this.ambienceBus = ctx.createGain()
    this.ritualBus.gain.value = 1
    this.voiceBus.gain.value = 1
    this.ambienceBus.gain.value = 0.5

    // 禅堂混响：短噪声脉冲响应
    this.convolver = ctx.createConvolver()
    this.convolver.buffer = this.makeImpulse(ctx, 1.6, 2.5)

    this.ritualBus.connect(this.master)
    this.voiceBus.connect(this.master)
    this.ambienceBus.connect(this.master)
    return ctx
  }

  /** 生成混响脉冲响应 */
          makeImpulse(ctx                  , seconds        , decay        )              {
    const rate = 44100
    const len = Math.floor(rate * seconds)
    const buf = ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) {
        const t = i / len
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.5
      }
    }
    return buf
  }

  async unlock()                {
    const ctx = this.ensure()
    if (ctx.state === 'suspended') await ctx.resume()
  }

  /** 硬静音：立即归零，不留尾巴（紧急停止用） */
  hardMute()       {
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(0, now)
    this.muted = true
  }

  unmute(level = 0.9)       {
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(level, now)
    this.muted = false
  }

  isMuted()          {
    return this.muted
  }

  setBusGain(bus                                 , value        )       {
    const target =
      bus === 'ritual' ? this.ritualBus : bus === 'voice' ? this.voiceBus : this.ambienceBus
    if (!target || !this.ctx) return
    target.gain.setValueAtTime(value, this.ctx.currentTime)
  }

  /** 播放法器音 */
  play(id         , level        = 'normal')       {
    const spec = AUDIO_SPECS[id]
    if (!spec) return
    const ctx = this.ensure()
    const gain = LEVEL_GAIN[level]
    if (gain <= 0) return

    const repeats = spec.repeats ?? 1
    const gap = (spec.repeatGap ?? 200) / 1000
    for (let i = 0; i < repeats; i++) {
      this.playOnce(ctx, spec, gain, ctx.currentTime + i * gap)
    }
  }

          playOnce(
    ctx                  ,
    spec           ,
    gainValue        ,
    at        ,
  )       {
    const bus = this.ritualBus 
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(gainValue, at + spec.attack / 1000)
    env.gain.exponentialRampToValueAtTime(0.0001, at + spec.decay / 1000)

    let source                   = null

    switch (spec.method) {
      case 'bandpass-noise': {
        const buf = this.noiseBuffer(ctx, spec.noiseDur ?? 0.05)
        const src = ctx.createBufferSource()
        src.buffer = buf
        source = src
        break
      }
      case 'sweep-noise': {
        const buf = this.noiseBuffer(ctx, spec.noiseDur ?? 0.3)
        const src = ctx.createBufferSource()
        src.buffer = buf
        source = src
        break
      }
      case 'pulse': {
        const osc = ctx.createOscillator()
        osc.type = 'square'
        osc.frequency.setValueAtTime(spec.freq, at)
        source = osc
        break
      }
      case 'detuned-sine': {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(spec.freq, at)
        source = osc
        break
      }
      case 'fm-metal': {
        const carrier = ctx.createOscillator()
        carrier.type = 'sine'
        carrier.frequency.setValueAtTime(spec.freq, at)
        const mod = ctx.createOscillator()
        mod.type = 'sine'
        mod.frequency.setValueAtTime(spec.modFreq ?? spec.freq * 1.41, at)
        const modGain = ctx.createGain()
        modGain.gain.setValueAtTime(spec.modIndex ?? 200, at)
        mod.connect(modGain)
        modGain.connect(carrier.frequency)
        source = carrier
        ;(source       ).__mod = mod
        break
      }
    }

    if (!source) return

    // 滤波器
    let node            = source
    if (spec.filter !== 'none') {
      const f = ctx.createBiquadFilter()
      f.type = spec.filter
      f.frequency.setValueAtTime(spec.cutoff ?? spec.freq, at)
      if (spec.q) f.Q.setValueAtTime(spec.q, at)
      node.connect(f)
      node = f
    }

    // 分音（detuned-sine / fm 的附加泛音）
    if (spec.method === 'detuned-sine' && spec.partials) {
      const detune = spec.detune ?? 0.007
      spec.partials.forEach((f, i) => {
        const p = ctx.createOscillator()
        p.type = 'sine'
        p.frequency.setValueAtTime(f * (1 + detune * (i % 2 === 0 ? 1 : -1)), at)
        const g = ctx.createGain()
        g.gain.setValueAtTime(1 / (i + 2), at)
        p.connect(g)
        g.connect(env)
        p.start(at)
        p.stop(at + spec.decay / 1000 + 0.1)
      })
    }

    node.connect(env)
    env.connect(bus)

    // 混响送出
    if (spec.reverb > 0 && this.convolver) {
      const send = ctx.createGain()
      send.gain.setValueAtTime(spec.reverb, at)
      env.connect(send)
      send.connect(this.convolver)
      this.convolver.connect(this.master )
    }

    source.start(at)
    source.stop(at + spec.decay / 1000 + 0.1)

    // FM 的调制器同步启停
    const mod = (source       ).__mod
    if (mod) {
      mod.start(at)
      mod.stop(at + spec.decay / 1000 + 0.1)
    }
  }

          noiseBuffer(ctx                  , dur        )              {
    const key = dur.toFixed(3)
    const cached = this.buffers.get(key)
    if (cached) return cached
    const rate = 44100
    const len = Math.max(1, Math.floor(rate * dur))
    const buf = ctx.createBuffer(1, len, rate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    this.buffers.set(key, buf)
    return buf
  }

  /** 语音总线接口（供 TTS 使用） */
  get voiceOutput()                   {
    this.ensure()
    return this.voiceBus
  }

  dispose()       {
    this.ctx = null
    this.master = null
    this.ritualBus = null
    this.voiceBus = null
    this.ambienceBus = null
    this.convolver = null
    this.buffers.clear()
  }
}
