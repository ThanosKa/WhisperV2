class PcmCollector extends AudioWorkletProcessor {
  process(inputs: Float32Array[][]): boolean {
    const samples = inputs[0]?.[0];
    if (samples !== undefined && samples.length > 0)
      this.port.postMessage(samples.slice());
    return true;
  }
}

registerProcessor("pcm-collector", PcmCollector);
