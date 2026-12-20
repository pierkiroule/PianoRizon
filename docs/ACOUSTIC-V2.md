# PianoRizon 2 beta — acoustic studio

## Signal chain

- The existing CLP-825 MIDI binding keeps Local Control OFF while connected, restores it on disconnect, routes incoming channel 1 to exactly one CFX program on channel 2. At mix zero the physical piano remains. No parallel software piano attack, microphone monitoring or USB return capture in live mode. The adaptive arpeggiator is available solely for historical scores; new O•° play no supplementary pitch.
- The auxiliary audio graph preloads 16 real CC0 FreePats soft upright samples, only tails with the hammer attack removed, then pans every note according to register. Two virtual microphone perspectives are modelled by the direct panner, filtered early reflections and adjustable distance. Legacy delay and chorus affect only the complementary graph and are not enabled in the current Atelier. Voice limits and a shared effects budget protect mobile performance. The output follows the system route unless one uniquely identified Yamaha sink can be selected by the browser. Actual USB transport latency and native local-control behaviour must be checked on the instrument.
- A MIDI take stores performance and acoustic recipe automation. The deterministic arpeggiator expands the score before capture. The shared live context is suspended before opening the USB recording input and remains suspended through each capture pass. Nothing monitors the input. Capture happens at conservative native volume, retrying on peaks above -1.4 dBFS. The full primary capture remains the reference. Selected register passes are aligned to the capture and only a bounded side contribution is added; candidates with poor cross-correlation are rejected. Successfully aligned tracks are archived independently. These are independent replays, not perfect multitrack separation of the full capture.
- The offline acoustic graph is scheduled against the measured/estimated capture pre-roll, with no audio input. Resonance energy is capped relative to the piano. Automatic width choice is constrained by mono compatibility. A linked finishing stage then measures K-weighted gated loudness and estimated 4x true peak; target -20 LUFS with true peak ceiling -1.6 dBTP (peak headroom takes priority). A raw-versus-final listening comparison is available; independent source and resonance WAVs are pre-master tracks, not signals to stack on the final master.
- Existing MIDI takes and saved study entries are not deleted or rewritten. Legacy takes replay their original morph; a recalled legacy study is translated into an acoustic V2 recipe when played. New factory settings use a separate storage key. The sunset and Crown animation are retained.

## Hardware validation (still required for physical performance claims)

1. On the CLP-825, start at low physical speaker volume. Connect Android by USB. Play 60 with the mix at 0, then 100%. Verify a single primary attack in both cases; only the decay/space should change. No activation of an audio input while playing. Disconnect and confirm the piano plays normally.
2. Confirm Android routes the auxiliary audio to the piano speakers, not the phone speaker. Browser latencyHint is only a request and the displayed base latency is not round-trip latency. Measure acoustic latency and listen for comb filtering when using real hardware.
3. Try quiet playing, full sustain, rapid repetition, thick chords, release pedal, both arp modes and extreme texture settings. Test interrupted USB cable and browser backgrounding. No stuck notes or surges.
4. Capture an impro containing low, middle and high notes. Confirm input is the intended piano, no live monitoring, source status reflects mono/stereo truth, aligned register tracks and resonance WAVs can be exported. A weakly correlated register must be skipped. Compare raw and processed by loudness-matched listening using external tools; check mono fold-down, meter, export WAV24/MP3 and video. Repeat with a 3-minute take on the target phone.
5. The web release can be tested now. Physical listening, USB latency and actual stereo quality still require verification on the CLP-825. No mastering button is needed; production runs automatically after successful capture.

## Dependencies and sources

Context7 `/mdn/content`: AudioBufferSourceNode scheduling, StereoPannerNode, AudioParam scheduling, OfflineAudioContext rendering, AudioContext latency and output sink semantics. Bank provenance and license in `public/resonances/README.txt` and `manifest.json`.

## Software validation

Node test suite: 161 tests passing. Vite and the full PWA build completed. The
mobile viewport (390×844) was opened in Chromium and the Home, Piano, Labo and
the Organique control were exercised without runtime errors. A real Web Audio
render decoded the committed FLAC samples at 48 kHz, rendered two channels with
no signal before the scheduled note, and passed an offline master through the
level worker. With an artificial reference signal used only for the test,
the final level measured −20.0 LUFS; no clipping or substantial mono-fold loss
was observed. This is a software test, not a CLP-825 listening or latency test.

## Release 2.1.2

167 automated tests and full production build passed. A 390×844 Chromium hardware-fixture test exercised MIDI connection, O•° creation, recording, selective USB replays (simulated input), actual offline audio processing, stereo 24-bit WAV download, MP3 encoding, diagnostics and Local Control restoration. No JavaScript error. The fixture is not a physical Yamaha measurement.
