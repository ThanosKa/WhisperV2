// SystemAudioDump: captures what the Mac plays through ScreenCaptureKit and
// writes it to stdout as mono signed 16-bit little-endian PCM at 16 kHz
// (PCM_FORMAT in src/shared/pcm-format.ts), until it is killed or its reader
// goes away. Messages go to stderr.
// Build: scripts/build-system-audio-dump.sh

import CoreMedia
import Foundation
import ScreenCaptureKit

let outputSampleRate = 16_000

func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("SystemAudioDump: \(message)\n".utf8))
  exit(1)
}

// A failed write means the reader is gone, so there is no one left to serve.
func writeToStdout(_ bytes: UnsafeRawBufferPointer) {
  guard var next = bytes.baseAddress else { return }
  var left = bytes.count
  while left > 0 {
    let written = write(STDOUT_FILENO, next, left)
    if written < 0 {
      if errno == EINTR { continue }
      exit(0)
    }
    next += written
    left -= written
  }
}

// ScreenCaptureKit hands over Float32 audio, one buffer per channel or one
// interleaved buffer. Channels are averaged into one.
func monoInt16(from sampleBuffer: CMSampleBuffer) throws -> [Int16] {
  guard
    let format = sampleBuffer.formatDescription,
    let description = format.audioStreamBasicDescription
  else { fail("an audio sample buffer has no stream description") }
  guard description.mFormatID == kAudioFormatLinearPCM,
    description.mFormatFlags & kAudioFormatFlagIsFloat != 0,
    description.mBitsPerChannel == 32
  else { fail("unexpected audio format \(description)") }
  guard description.mSampleRate == Double(outputSampleRate) else {
    fail("asked for \(outputSampleRate) Hz audio, got \(description.mSampleRate) Hz")
  }

  let frames = sampleBuffer.numSamples
  let planar = description.mFormatFlags & kAudioFormatFlagIsNonInterleaved != 0
  let channels = Int(description.mChannelsPerFrame)
  var pcm = [Int16](repeating: 0, count: frames)

  try sampleBuffer.withAudioBufferList { buffers, _ in
    func sample(channel: Int, frame: Int) -> Float {
      if planar {
        return buffers[channel].mData!.assumingMemoryBound(to: Float.self)[frame]
      }
      return buffers[0].mData!.assumingMemoryBound(to: Float.self)[
        frame * channels + channel]
    }
    for frame in 0..<frames {
      var sum: Float = 0
      for channel in 0..<channels { sum += sample(channel: channel, frame: frame) }
      let value = max(-1, min(1, sum / Float(channels)))
      pcm[frame] = Int16((value * 32_767).rounded())
    }
  }
  return pcm
}

final class AudioWriter: NSObject, SCStreamOutput, SCStreamDelegate, Sendable {
  func stream(
    _ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer,
    of type: SCStreamOutputType
  ) {
    guard type == .audio, sampleBuffer.isValid, sampleBuffer.numSamples > 0
    else { return }
    do {
      let pcm = try monoInt16(from: sampleBuffer)
      pcm.withUnsafeBytes(writeToStdout)
    } catch {
      fail("could not read an audio sample buffer: \(error)")
    }
  }

  func stream(_ stream: SCStream, didStopWithError error: any Error) {
    fail("capture stopped: \(error.localizedDescription)")
  }
}

let content: SCShareableContent
do {
  content = try await SCShareableContent.excludingDesktopWindows(
    false, onScreenWindowsOnly: true)
} catch {
  fail(
    "no Screen Recording permission (\(error.localizedDescription)). "
      + "Allow it in System Settings > Privacy & Security > Screen Recording.")
}
guard let display = content.displays.first else { fail("no display to capture") }

let configuration = SCStreamConfiguration()
configuration.capturesAudio = true
configuration.sampleRate = outputSampleRate
configuration.channelCount = 1
configuration.excludesCurrentProcessAudio = true
// The stream must name a display, but its video is never read: keep it tiny.
configuration.width = 2
configuration.height = 2
configuration.minimumFrameInterval = CMTime(value: 1, timescale: 1)

let writer = AudioWriter()
let stream = SCStream(
  filter: SCContentFilter(display: display, excludingWindows: []),
  configuration: configuration, delegate: writer)
do {
  try stream.addStreamOutput(
    writer, type: .audio,
    sampleHandlerQueue: DispatchQueue(label: "SystemAudioDump.audio"))
} catch {
  fail("could not add the audio output: \(error.localizedDescription)")
}
stream.startCapture { error in
  if let error { fail("could not start capture: \(error.localizedDescription)") }
}

while true {
  try await Task.sleep(for: .seconds(3_600))
}
